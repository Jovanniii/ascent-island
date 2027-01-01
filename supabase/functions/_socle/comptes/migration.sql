-- Brique « comptes » du socle : un compte propre à cette appli, et la liaison de deux personnes.
-- SCHEMA : les comptes. DONNEES : le schéma de « personnes ». ROLE : celui de l'appli. Passer après la migration de la brique « acces ».
-- L'appli écrit aussi deux fonctions, ouvertes à ROLE seulement :
--   SCHEMA.relier(hote uuid, invite uuid) : met en commun. Une erreur de code SO003 est montrée telle quelle à la personne.
--   SCHEMA.separer(personne uuid) : chacun repart avec ses affaires et une copie du commun.
-- Une seule invitation à la fois par personne. Seule l'empreinte du code est gardée.
create table SCHEMA.invitations (
  personne_id uuid primary key references DONNEES.personnes (id) on delete cascade,
  empreinte bytea not null unique,
  expire_le timestamptz not null
);

-- Les essais récents, pour ralentir quelqu'un qui devine. « quoi » est une empreinte : aucune adresse n'est lisible ici.
create table SCHEMA.essais (
  id bigint generated always as identity primary key,
  quoi bytea not null,
  le timestamptz not null default now()
);
create index essais_quoi_idx on SCHEMA.essais (quoi, le);
create index essais_le_idx on SCHEMA.essais (le);

alter table SCHEMA.invitations enable row level security;
alter table SCHEMA.essais enable row level security;
create policy "la fonction seulement" on SCHEMA.invitations for all to ROLE using (true) with check (true);
create policy "la fonction seulement" on SCHEMA.essais for all to ROLE using (true) with check (true);
grant select, insert, update, delete on SCHEMA.invitations, SCHEMA.essais to ROLE;

-- TÉLÉPHONES : seulement pour une appli sans comptes Supabase.
create table SCHEMA.comptes (
  personne_id uuid primary key references DONNEES.personnes (id) on delete cascade,
  email text not null unique check (email = lower(email) and char_length(email) between 3 and 254),
  sel bytea not null,
  empreinte bytea not null,
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
alter table SCHEMA.comptes enable row level security;
create policy "la fonction seulement" on SCHEMA.comptes for all to ROLE using (true) with check (true);
grant select, insert, update, delete on SCHEMA.comptes to ROLE;
-- FIN TÉLÉPHONES
