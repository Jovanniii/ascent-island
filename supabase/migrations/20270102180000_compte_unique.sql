-- Le compte unique (brique « comptes » 0.12.0). Passer après « effacement.sql ».
-- Ce que l'appli sait du compte : qui il est, et de quoi lui parler. L'adresse, le mot de passe et la liaison vivent dans la fonction « compte ».
create table prive.communs (
  personne_id uuid primary key references prive.personnes (id) on delete cascade,
  compte_id uuid not null unique,
  -- Ce que le serveur de l'appli présente pour parler au nom de la personne. Jamais envoyé au téléphone.
  carte text not null,
  version bigint not null default 0,
  -- La personne avec qui le compte unique partage cette appli.
  lie_a uuid references prive.personnes (id) on delete set null
);
create index communs_lie_a_idx on prive.communs (lie_a);
alter table prive.communs enable row level security;
create policy "la fonction seulement" on prive.communs for all to ascent_appli using (true) with check (true);
grant select, insert, update, delete on prive.communs to ascent_appli;

-- Vrai quand c'est le compte entier qui part : changer d'avis ailleurs l'annule ici aussi.
alter table prive.effacements add column tout boolean not null default false;
grant insert (tout), update (tout) on prive.effacements to ascent_appli;
