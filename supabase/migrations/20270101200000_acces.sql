-- Accès : plusieurs agents, chacun avec son nom et ses droits, et l'auteur de chaque action.
-- Les clés vont dans « prive », que l'API n'expose pas. Les comptes restent ceux de Supabase Auth.
create schema prive;
create role ascent_appli nologin;
grant ascent_appli to postgres;
grant usage on schema prive to ascent_appli;

create table prive.cles (
  id uuid primary key default gen_random_uuid(),
  personne_id uuid not null references auth.users (id) on delete cascade,
  usage text not null constraint cles_usage_check check (usage in ('appli', 'agent')),
  empreinte bytea not null unique,
  cree_le timestamptz not null default now(),
  utilisee_le timestamptz
);
create index cles_personne_idx on prive.cles (personne_id);
alter table prive.cles enable row level security;
create policy "la fonction seulement" on prive.cles for all to ascent_appli using (true) with check (true);
grant select, insert, update, delete on prive.cles to ascent_appli;

-- Copie de la brique « serveur/acces » du socle 0.4.0. Ses traces et son annulation ne servent pas ici : seule l'appli écrit l'île.
alter table prive.cles
  add column nom text not null default 'Agent' check (char_length(nom) between 1 and 40),
  add column droits text not null default 'tout' check (droits in ('pause', 'lire', 'ajouter', 'tout')),
  -- La version des outils que l'agent a lue en dernier
  add column version_vue text check (char_length(version_vue) <= 40);
update prive.cles set nom = 'Téléphone' where usage = 'appli';
alter table prive.cles drop constraint cles_usage_check;
alter table prive.cles add constraint cles_usage_check check (usage in ('appli', 'agent', 'secours'));
create unique index cles_agent_nom_idx on prive.cles (personne_id, lower(nom)) where usage = 'agent';
create unique index cles_secours_idx on prive.cles (personne_id) where usage = 'secours';

-- Un geste = un outil appelé par un agent, ou une annulation faite dans l'appli.
create table prive.gestes (
  id uuid primary key default gen_random_uuid(),
  personne_id uuid not null references auth.users (id) on delete cascade,
  cle_id uuid references prive.cles (id) on delete set null,
  auteur text not null,
  titre text not null,
  lecture boolean not null default false,
  etat text not null default 'encours' check (etat in ('encours', 'ok', 'refus')),
  annule_le timestamptz,
  cree_le timestamptz not null default now()
);
create index gestes_personne_idx on prive.gestes (personne_id, cree_le desc);
create index gestes_cle_idx on prive.gestes (cle_id, cree_le desc);

-- Chaque ligne changée pendant un geste, avant et après.
create table prive.traces (
  id bigint generated always as identity primary key,
  geste_id uuid not null references prive.gestes (id) on delete cascade,
  tab text not null,
  cle jsonb not null,
  avant jsonb,
  apres jsonb
);
create index traces_geste_idx on prive.traces (geste_id, id);

alter table prive.gestes enable row level security;
alter table prive.traces enable row level security;
create policy "la fonction seulement" on prive.gestes for all to ascent_appli using (true) with check (true);
create policy "la fonction seulement" on prive.traces for all to ascent_appli using (true) with check (true);
grant select, insert, update, delete on prive.gestes, prive.traces to ascent_appli;

-- Le fuseau est fixé : une date écrite en texte doit se comparer à elle-même plus tard.
create function prive.tracer() returns trigger language plpgsql set search_path = '' set timezone = 'UTC' as $$
declare a jsonb; b jsonb;
  -- Le geste vient de la transaction ou, pour une fonction qui passe par l'API REST de Supabase, d'un en-tête que seule la clé de service peut donner.
  g text := coalesce(nullif(current_setting('socle.geste', true), ''), case when current_setting('role', true) = 'service_role' then nullif(current_setting('request.headers', true), '')::json ->> 'x-geste' end);
begin
  if coalesce(g, '') = '' then return null; end if;
  if tg_op <> 'INSERT' then a := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then b := to_jsonb(new); end if;
  if a is distinct from b then
    insert into prive.traces (geste_id, tab, cle, avant, apres)
    values (g::uuid, tg_table_name, (select jsonb_object_agg(k, coalesce(b, a) -> k) from unnest(tg_argv) k), a, b);
  end if;
  return null;
end $$;

-- Les tables suivies. « libres » : les colonnes que l'appli remplit toute seule, et qui n'empêchent pas d'annuler.
create table prive.suivies (tab text primary key, libres text[] not null default '{}');
alter table prive.suivies enable row level security;
create policy "la fonction seulement" on prive.suivies for select to ascent_appli using (true);
grant select on prive.suivies to ascent_appli;

-- À appeler dans une migration pour chaque table que les agents modifient.
create function prive.suivre(tab text, libres text[] default '{}') returns void language plpgsql set search_path = '' as $$
declare cles text;
begin
  select string_agg(quote_literal(a.attname), ', ') into strict cles from pg_catalog.pg_index i
    join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
    where i.indrelid = format('public.%I', tab)::regclass and i.indisprimary;
  insert into prive.suivies values (tab, libres);
  -- La majuscule compte : les déclencheurs passent par ordre de nom, et celui-ci doit venir après les cascades (« RI_… ») mais avant ceux de l'appli.
  execute format('create trigger "Socle_trace" after insert or update or delete on public.%I for each row execute function prive.tracer(%s)', tab, cles);
end $$;

-- Remet les lignes d'un geste comme avant. Tout ou rien : si ce qu'il a écrit a changé depuis, rien ne bouge.
create function prive.annuler(geste uuid, par uuid) returns void language plpgsql set search_path = '' set timezone = 'UTC' as $$
declare retour uuid; reste bigint[]; encore bigint[]; n bigint; r prive.traces; ou text; cols text; vals text; la jsonb; touchees text[]; libres text[];
begin
  perform 1 from prive.gestes g where g.id = geste and g.personne_id = par and g.annule_le is null and g.etat <> 'encours' for update;
  if not found then raise exception 'introuvable' using errcode = 'SO001'; end if;
  select array_agg(t.id order by t.id desc) into reste from prive.traces t where t.geste_id = geste;
  if reste is null then raise exception 'introuvable' using errcode = 'SO001'; end if;
  insert into prive.gestes (personne_id, auteur, titre, etat) values (par, 'Toi', 'Annulation', 'ok') returning id into retour;
  -- Les déclencheurs de l'appli qui écrivent d'eux-mêmes doivent se taire quand socle.annulation vaut 1 : leurs lignes sont déjà dans les traces.
  perform set_config('socle.geste', retour::text, true), set_config('socle.annulation', '1', true);
  while cardinality(reste) > 0 loop
    encore := '{}';
    foreach n in array reste loop
      select * into strict r from prive.traces t where t.id = n;
      select string_agg(format('x.%1$I = (jsonb_populate_record(null::public.%2$I, $1)).%1$I', k, r.tab), ' and ') into ou from jsonb_object_keys(r.cle) k;
      execute format('select to_jsonb(x) from public.%I x where %s for update', r.tab, ou) into la using r.cle;
      select x.libres into strict libres from prive.suivies x where x.tab = r.tab;
      -- Une modification ne regarde et ne remet que les colonnes qu'elle a changées.
      touchees := case when r.avant is not null and r.apres is not null then array(select e.key from jsonb_each(r.apres) e where e.value is distinct from r.avant -> e.key) end;
      if (la is null) <> (r.apres is null) or exists (
        select 1 from jsonb_each(r.apres) e where (touchees is null or e.key = any (touchees)) and e.key <> all (libres) and e.value is distinct from la -> e.key
      ) then raise exception 'modifié depuis' using errcode = 'SO002'; end if;
      select string_agg(format('%I', a.attname), ', '), string_agg(format('v.%I', a.attname), ', ') into cols, vals
        from pg_catalog.pg_attribute a where a.attrelid = format('public.%I', r.tab)::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and (touchees is null or a.attname = any (touchees));
      begin
        if r.avant is null then execute format('delete from public.%I x where %s', r.tab, ou) using r.cle;
        elsif r.apres is null then execute format('insert into public.%1$I (%2$s) overriding system value select %3$s from jsonb_populate_record(null::public.%1$I, $1) v', r.tab, cols, vals) using r.avant;
        else execute format('update public.%1$I x set (%2$s) = (select %3$s from jsonb_populate_record(null::public.%1$I, $2) v) where %4$s', r.tab, cols, vals, ou) using r.cle, r.avant;
        end if;
      -- La ligne dont celle-ci dépend n'est pas encore revenue : on y repasse.
      exception when foreign_key_violation then encore := encore || n;
      end;
    end loop;
    if cardinality(encore) = cardinality(reste) then raise exception 'modifié depuis' using errcode = 'SO002'; end if;
    reste := encore;
  end loop;
  -- Retirer une ligne ne doit rien emporter d'autre, par exemple ce que la personne y a ajouté ensuite.
  if exists (select 1 from prive.traces a where a.geste_id = retour and not exists (select 1 from prive.traces b where b.geste_id = geste and b.tab = a.tab and b.cle = a.cle))
    then raise exception 'modifié depuis' using errcode = 'SO002'; end if;
  update prive.gestes set annule_le = now() where id = geste;
  perform set_config('socle.geste', '', true), set_config('socle.annulation', '', true);
end $$;
revoke all on function prive.tracer(), prive.suivre(text, text[]), prive.annuler(uuid, uuid) from public;
grant execute on function prive.tracer(), prive.annuler(uuid, uuid) to ascent_appli;

-- Dot garde son adresse et tous ses droits.
insert into prive.cles (personne_id, usage, nom, empreinte, cree_le, utilisee_le)
  select user_id, 'agent', 'Dot', decode(key_hash, 'hex'), created_at, last_used_at from public.agent_keys;

-- Qui a déposé l'action, et sur quoi, avec les mots du moment : l'habitude a pu changer de nom depuis.
alter table public.agent_actions
  add column agent text check (length(agent) <= 40),
  add column label text check (length(label) <= 200);
update public.agent_actions set agent = 'Dot';
create index agent_actions_recent on public.agent_actions (user_id, created_at desc);

-- Les anciennes portes lisent la nouvelle table : une appli ou une fonction pas encore à jour continue de marcher.
create or replace function public.create_agent_key() returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); new_key text;
begin
  if uid is null then raise exception 'Connexion requise'; end if;
  new_key := encode(extensions.gen_random_bytes(24), 'hex');
  delete from prive.cles where personne_id = uid and usage = 'agent' and lower(nom) = 'dot';
  insert into prive.cles (personne_id, usage, nom, empreinte) values (uid, 'agent', 'Dot', extensions.digest(new_key, 'sha256'));
  return new_key;
end $$;
create or replace function public.revoke_agent_key() returns void language sql security definer set search_path = '' as $$
  delete from prive.cles where personne_id = auth.uid() and usage = 'agent' and lower(nom) = 'dot';
$$;
create or replace function public.agent_key_status() returns table (created_at timestamptz, last_used_at timestamptz) language sql stable security definer set search_path = '' as $$
  select c.cree_le, c.utilisee_le from prive.cles c where c.personne_id = auth.uid() and c.usage = 'agent' and lower(c.nom) = 'dot';
$$;
create or replace function public.user_of_agent_key(key text) returns uuid language sql security definer set search_path = '' as $$
  update prive.cles set utilisee_le = now() where empreinte = extensions.digest(key, 'sha256') and usage = 'agent' and droits = 'tout' returning personne_id;
$$;
drop table public.agent_keys;
