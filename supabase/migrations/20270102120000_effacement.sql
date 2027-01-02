-- Effacer son compte.
-- L'autre garde son île, et les visites se ferment. Le compte Supabase emporte l'île en ligne, les agents et leur journal.
create function prive.effacer(personne uuid) returns void language plpgsql set search_path = '' as $$
begin
  perform prive.separer(personne);
  delete from auth.users where id = personne;
end $$;
revoke all on function prive.effacer(uuid) from public;

-- Effacer un compte, avec sept jours pour changer d'avis (brique « comptes » 0.10.0).
-- L'appli écrit aussi prive.effacer(personne uuid) : sépare d'abord, pour que l'autre garde sa copie du commun, puis efface la personne et tout ce qui reste à elle.
create table prive.effacements (
  personne_id uuid primary key references prive.personnes (id) on delete cascade,
  -- Juste avant le passage de 3 h 23, sept jours au moins après la demande.
  le timestamptz not null default date_trunc('day', now(), 'UTC') + interval '8 days 3 hours'
);
alter table prive.effacements enable row level security;
create policy "la fonction seulement" on prive.effacements for all to ascent_appli using (true) with check (true);
-- Aucun droit sur la date : l'appli ne peut pas l'avancer.
grant select, insert (personne_id), delete on prive.effacements to ascent_appli;

-- Lancée par la base elle-même, jamais par l'appli.
create function prive.effacer_echus() returns integer language plpgsql set search_path = '' as $$
declare p uuid; n integer := 0;
begin
  -- Le verrou de la brique : jamais pendant une liaison ou une séparation.
  perform pg_advisory_xact_lock(hashtext('prive liaison'));
  for p in select personne_id from prive.effacements where le <= now() for update skip locked loop
    -- Un compte qui résiste n'empêche pas les autres, et se signale à la veille.
    begin
      perform prive.effacer(p);
      n := n + 1;
    exception when others then
      raise warning 'Effacement impossible dans prive : %', sqlerrm;
      if to_regprocedure('socle.noter(text,text,text,text,text,text,text)') is not null then
        execute 'select socle.noter($1, $2, $3, '''', '''', ''base'', ''1'')' using 'socle', encode(sha256(convert_to('effacement prive', 'UTF8')), 'hex'), left('Effacement impossible dans prive : ' || sqlerrm, 500);
      end if;
    end;
  end loop;
  return n;
end $$;
revoke all on function prive.effacer_echus() from public;

-- Chaque nuit, dans la base : rien à héberger ni à renouveler. Sans pg_cron (base d'essai), c'est l'essai qui lance la fonction.
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    execute $c$select cron.schedule('effacer-prive', '23 3 * * *', 'select prive.effacer_echus()')$c$;
  end if;
end $$;
