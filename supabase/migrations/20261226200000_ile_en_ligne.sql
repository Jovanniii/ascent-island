-- Ascent · l'île en ligne : instantané de l'île, boîte d'actions de l'agent, clé de l'agent.
-- Principe : l'appli (le téléphone) est la seule à écrire l'île. L'agent IA lit l'instantané
-- et dépose des actions que l'appli applique avec le moteur à la synchro suivante.

-- 1. Instantané de l'île : un document AppData par compte.
create table public.islands (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  schema_version int not null,
  -- Compteur incrémenté à chaque envoi : sert de verrou optimiste entre appareils.
  revision bigint not null default 1,
  -- Fuseau de l'appareil (ex. Europe/Paris) : l'agent en déduit « aujourd'hui ».
  time_zone text not null default 'Europe/Paris' check (length(time_zone) <= 64),
  updated_at timestamptz not null default now(),
  constraint islands_data_size check (pg_column_size(data) < 2000000)
);

alter table public.islands enable row level security;

create policy "islands: lire la sienne" on public.islands
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "islands: créer la sienne" on public.islands
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "islands: modifier la sienne" on public.islands
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 2. Boîte d'actions de l'agent.
create table public.agent_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('set_habit_done', 'add_task', 'complete_task', 'reach_milestone', 'write_story')),
  payload jsonb not null check (pg_column_size(payload) < 8000),
  created_at timestamptz not null default now(),
  -- Rempli par l'appli : appliquée (ok) ou refusée (raison courte).
  applied_at timestamptz,
  result text check (result is null or length(result) <= 200)
);

create index agent_actions_pending on public.agent_actions (user_id, created_at) where applied_at is null;

alter table public.agent_actions enable row level security;

-- L'appli lit ses actions et les marque appliquées. Seule la fonction de l'agent (clé de service) en crée.
create policy "agent_actions: lire les siennes" on public.agent_actions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "agent_actions: marquer les siennes" on public.agent_actions
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke insert, delete, truncate on public.agent_actions from anon, authenticated;
revoke update on public.agent_actions from anon, authenticated;
grant update (applied_at, result) on public.agent_actions to authenticated;
revoke all on public.islands from anon;
revoke delete, truncate on public.islands from authenticated;

-- 3. Clé secrète de l'agent : seule son empreinte est gardée, la clé n'est montrée qu'une fois.
create table public.agent_keys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

alter table public.agent_keys enable row level security;
-- Aucune politique : ni l'appli ni le public n'y accèdent directement.
revoke all on public.agent_keys from anon, authenticated;

create extension if not exists pgcrypto with schema extensions;

-- Crée (ou remplace) la clé de l'agent du compte connecté et la rend une seule fois.
create function public.create_agent_key()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  new_key text;
begin
  if uid is null then
    raise exception 'Connexion requise';
  end if;
  new_key := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.agent_keys (user_id, key_hash)
  values (uid, encode(extensions.digest(new_key, 'sha256'), 'hex'))
  on conflict (user_id) do update set key_hash = excluded.key_hash, created_at = now(), last_used_at = null;
  return new_key;
end;
$$;

-- Coupe l'accès de l'agent.
create function public.revoke_agent_key()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.agent_keys where user_id = auth.uid();
$$;

-- Dit si une clé existe, et quand elle a servi pour la dernière fois.
create function public.agent_key_status()
returns table (created_at timestamptz, last_used_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select k.created_at, k.last_used_at from public.agent_keys k where k.user_id = auth.uid();
$$;

revoke execute on function public.create_agent_key() from public, anon;
revoke execute on function public.revoke_agent_key() from public, anon;
revoke execute on function public.agent_key_status() from public, anon;
grant execute on function public.create_agent_key() to authenticated;
grant execute on function public.revoke_agent_key() to authenticated;
grant execute on function public.agent_key_status() to authenticated;

-- Retrouve le compte d'une clé (appelée par la fonction de l'agent avec la clé de service).
create function public.user_of_agent_key(key text)
returns uuid
language sql
security definer
set search_path = ''
as $$
  update public.agent_keys set last_used_at = now()
  where key_hash = encode(extensions.digest(key, 'sha256'), 'hex')
  returning user_id;
$$;

revoke execute on function public.user_of_agent_key(text) from public, anon, authenticated;
grant execute on function public.user_of_agent_key(text) to service_role;
