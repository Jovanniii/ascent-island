-- Le compte unique : une adresse, un mot de passe, une clé de secours et une liaison pour toutes les applis.
-- Une seule fois, dans la base qui porte la fonction « compte ». Chaque appli garde ses données, ses téléphones et ses agents chez elle.
create role commun_appli nologin;
grant commun_appli to postgres;
create schema commun;
grant usage on schema commun to commun_appli;

create table commun.comptes (
  id uuid primary key default gen_random_uuid(),
  prenom text not null check (char_length(prenom) between 1 and 40),
  email text not null unique check (email = lower(email) and char_length(email) between 3 and 254),
  sel bytea not null,
  empreinte bytea not null,
  -- L'empreinte de la clé de secours, jamais la clé.
  secours bytea unique,
  secours_le timestamptz,
  -- La personne reliée, des deux côtés. « hote » : celle qui a invité.
  lien uuid unique references commun.comptes (id) on delete set null check (lien <> id),
  hote boolean not null default false,
  -- Monte à chaque changement : une appli ne revient jamais à un état plus ancien.
  version bigint not null default 1,
  cree_le timestamptz not null default now()
);

-- Les applis où ce compte est ouvert.
create table commun.presences (
  compte_id uuid not null references commun.comptes (id) on delete cascade,
  appli text not null check (appli ~ '^[a-z-]{1,30}$'),
  -- Partager cette appli avec la personne reliée : vide tant que la question attend.
  partage boolean,
  cree_le timestamptz not null default now(),
  primary key (compte_id, appli)
);

-- L'empreinte de ce que le serveur d'une appli présente pour parler au nom de la personne. Plusieurs à la fois : deux téléphones peuvent se connecter au même instant.
create table commun.cartes (
  empreinte bytea primary key,
  id bigint generated always as identity,
  compte_id uuid not null,
  appli text not null,
  foreign key (compte_id, appli) references commun.presences (compte_id, appli) on delete cascade
);
create index cartes_presence_idx on commun.cartes (compte_id, appli, id);

create table commun.invitations (
  compte_id uuid primary key references commun.comptes (id) on delete cascade,
  appli text not null,
  empreinte bytea not null unique,
  expire_le timestamptz not null
);

-- « quoi » est une empreinte : aucune adresse n'est lisible ici.
create table commun.essais (
  id bigint generated always as identity primary key,
  quoi bytea not null,
  le timestamptz not null default now()
);
create index essais_quoi_idx on commun.essais (quoi, le);
create index essais_le_idx on commun.essais (le);

create table commun.effacements (
  compte_id uuid primary key references commun.comptes (id) on delete cascade,
  le timestamptz not null default date_trunc('day', now(), 'UTC') + interval '8 days 3 hours'
);

do $$ declare t text; begin
  foreach t in array array['comptes', 'presences', 'cartes', 'invitations', 'essais', 'effacements'] loop
    execute format('alter table commun.%I enable row level security', t);
    execute format('create policy "la fonction seulement" on commun.%I for all to commun_appli using (true) with check (true)', t);
  end loop;
end $$;
grant select, insert, update, delete on commun.comptes, commun.presences, commun.cartes, commun.invitations, commun.essais to commun_appli;
-- Aucun droit sur la date : la fonction ne peut pas l'avancer.
grant select, insert (compte_id), delete on commun.effacements to commun_appli;

-- Chaque appli efface ses propres données la même nuit : elle a été prévenue au moment de la demande.
create function commun.effacer_echus() returns integer language plpgsql set search_path = '' as $$
declare n integer;
begin
  perform pg_advisory_xact_lock(hashtext('commun liaison'));
  update commun.comptes set lien = null, hote = false, version = version + 1 where lien in (select compte_id from commun.effacements where le <= now());
  delete from commun.comptes where id in (select compte_id from commun.effacements where le <= now());
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function commun.effacer_echus() from public;
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    execute $c$select cron.schedule('effacer-commun', '23 3 * * *', 'select commun.effacer_echus()')$c$;
  end if;
end $$;
