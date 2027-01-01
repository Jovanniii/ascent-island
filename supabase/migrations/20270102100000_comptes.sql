-- Un compte par personne, et la visite de l'île de l'autre (brique « comptes » du socle 0.9.0, version comptes Supabase).
-- Se relier ne met rien en commun : chacun garde son île, et décide si l'autre peut la visiter.

-- Une personne naît à sa première visite de l'écran « Mon compte ». « lien » : la personne à qui elle est reliée, des deux côtés.
create table prive.personnes (
  id uuid primary key references auth.users (id) on delete cascade,
  prenom text not null default '' check (char_length(prenom) <= 40),
  lien uuid unique references prive.personnes (id) on delete set null check (lien <> id),
  -- Fermé tant que la personne ne l'a pas ouvert elle-même.
  visite boolean not null default false
);
alter table prive.personnes enable row level security;
create policy "la fonction seulement" on prive.personnes for all to ascent_appli using (true) with check (true);
grant select, insert, update, delete on prive.personnes to ascent_appli;

-- Brique « comptes » du socle : un compte propre à cette appli, et la liaison de deux personnes.
-- prive : les comptes. prive : le schéma de « personnes ». ascent_appli : celui de l'appli. Passer après la migration de la brique « acces ».
-- L'appli écrit aussi deux fonctions, ouvertes à ascent_appli seulement :
--   prive.relier(hote uuid, invite uuid) : met en commun. Une erreur de code SO003 est montrée telle quelle à la personne.
--   prive.separer(personne uuid) : chacun repart avec ses affaires et une copie du commun.
-- Une seule invitation à la fois par personne. Seule l'empreinte du code est gardée.
create table prive.invitations (
  personne_id uuid primary key references prive.personnes (id) on delete cascade,
  empreinte bytea not null unique,
  expire_le timestamptz not null
);

-- Les essais récents, pour ralentir quelqu'un qui devine. « quoi » est une empreinte : aucune adresse n'est lisible ici.
create table prive.essais (
  id bigint generated always as identity primary key,
  quoi bytea not null,
  le timestamptz not null default now()
);
create index essais_quoi_idx on prive.essais (quoi, le);
create index essais_le_idx on prive.essais (le);

alter table prive.invitations enable row level security;
alter table prive.essais enable row level security;
create policy "la fonction seulement" on prive.invitations for all to ascent_appli using (true) with check (true);
create policy "la fonction seulement" on prive.essais for all to ascent_appli using (true) with check (true);
grant select, insert, update, delete on prive.invitations, prive.essais to ascent_appli;

create function prive.relier(hote uuid, invite uuid) returns void language sql set search_path = '' as $$
  update prive.personnes set lien = case id when hote then invite else hote end, visite = false where id in (hote, invite)
$$;
-- Chacun garde son île : il n'y a rien à copier, seulement la visite à fermer.
create function prive.separer(personne uuid) returns void language sql set search_path = '' as $$
  update prive.personnes set lien = null, visite = false where personne in (id, lien)
$$;

-- Cette adresse a-t-elle déjà un compte ?
create function prive.adresse_prise(adresse text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where lower(email) = lower(adresse))
$$;
revoke all on function prive.adresse_prise(text), prive.relier(uuid, uuid), prive.separer(uuid) from public;
grant execute on function prive.adresse_prise(text), prive.relier(uuid, uuid), prive.separer(uuid) to ascent_appli;
