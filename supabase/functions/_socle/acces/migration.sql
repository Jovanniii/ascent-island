-- Brique « acces » du socle : agents et téléphones nommés, droits, journal, annulation, clé de secours.
-- SCHEMA, DONNEES et ROLE sont remplacés au moment de la copie (voir docs/acces.md du socle). SCHEMA : les clés et le journal. DONNEES : les tables de l'appli, souvent le même.
-- Attend DONNEES.personnes, SCHEMA.cles et SCHEMA.codes.
alter table SCHEMA.cles
  add column nom text not null default 'Agent' check (char_length(nom) between 1 and 40),
  add column droits text not null default 'tout' check (droits in ('pause', 'lire', 'ajouter', 'tout')),
  -- La version des outils que l'agent a lue en dernier
  add column version_vue text check (char_length(version_vue) <= 40);
update SCHEMA.cles set nom = 'Téléphone' where usage = 'appli';
alter table SCHEMA.cles drop constraint cles_usage_check;
alter table SCHEMA.cles add constraint cles_usage_check check (usage in ('appli', 'agent', 'secours'));
create unique index cles_agent_nom_idx on SCHEMA.cles (personne_id, lower(nom)) where usage = 'agent';
create unique index cles_secours_idx on SCHEMA.cles (personne_id) where usage = 'secours';

-- Un geste = un outil appelé par un agent, ou une annulation faite dans l'appli.
create table SCHEMA.gestes (
  id uuid primary key default gen_random_uuid(),
  personne_id uuid not null references DONNEES.personnes (id) on delete cascade,
  cle_id uuid references SCHEMA.cles (id) on delete set null,
  auteur text not null,
  titre text not null,
  lecture boolean not null default false,
  etat text not null default 'encours' check (etat in ('encours', 'ok', 'refus')),
  annule_le timestamptz,
  cree_le timestamptz not null default now()
);
create index gestes_personne_idx on SCHEMA.gestes (personne_id, cree_le desc);
create index gestes_cle_idx on SCHEMA.gestes (cle_id, cree_le desc);

-- Chaque ligne changée pendant un geste, avant et après.
create table SCHEMA.traces (
  id bigint generated always as identity primary key,
  geste_id uuid not null references SCHEMA.gestes (id) on delete cascade,
  tab text not null,
  cle jsonb not null,
  avant jsonb,
  apres jsonb
);
create index traces_geste_idx on SCHEMA.traces (geste_id, id);

alter table SCHEMA.gestes enable row level security;
alter table SCHEMA.traces enable row level security;
create policy "la fonction seulement" on SCHEMA.gestes for all to ROLE using (true) with check (true);
create policy "la fonction seulement" on SCHEMA.traces for all to ROLE using (true) with check (true);
grant select, insert, update, delete on SCHEMA.gestes, SCHEMA.traces to ROLE;

-- Le fuseau est fixé : une date écrite en texte doit se comparer à elle-même plus tard.
create function SCHEMA.tracer() returns trigger language plpgsql set search_path = '' set timezone = 'UTC' as $$
declare a jsonb; b jsonb;
  -- Le geste vient de la transaction ou, pour une fonction qui passe par l'API REST de Supabase, d'un en-tête que seule la clé de service peut donner.
  g text := coalesce(nullif(current_setting('socle.geste', true), ''), case when current_setting('role', true) = 'service_role' then nullif(current_setting('request.headers', true), '')::json ->> 'x-geste' end);
begin
  if coalesce(g, '') = '' then return null; end if;
  if tg_op <> 'INSERT' then a := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then b := to_jsonb(new); end if;
  if a is distinct from b then
    insert into SCHEMA.traces (geste_id, tab, cle, avant, apres)
    values (g::uuid, tg_table_name, (select jsonb_object_agg(k, coalesce(b, a) -> k) from unnest(tg_argv) k), a, b);
  end if;
  return null;
end $$;

-- Les tables suivies. « libres » : les colonnes que l'appli remplit toute seule, et qui n'empêchent pas d'annuler.
create table SCHEMA.suivies (tab text primary key, libres text[] not null default '{}');
alter table SCHEMA.suivies enable row level security;
create policy "la fonction seulement" on SCHEMA.suivies for select to ROLE using (true);
grant select on SCHEMA.suivies to ROLE;

-- À appeler dans une migration pour chaque table que les agents modifient.
create function SCHEMA.suivre(tab text, libres text[] default '{}') returns void language plpgsql set search_path = '' as $$
declare cles text;
begin
  select string_agg(quote_literal(a.attname), ', ') into strict cles from pg_catalog.pg_index i
    join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
    where i.indrelid = format('DONNEES.%I', tab)::regclass and i.indisprimary;
  insert into SCHEMA.suivies values (tab, libres);
  -- La majuscule compte : les déclencheurs passent par ordre de nom, et celui-ci doit venir après les cascades (« RI_… ») mais avant ceux de l'appli.
  execute format('create trigger "Socle_trace" after insert or update or delete on DONNEES.%I for each row execute function SCHEMA.tracer(%s)', tab, cles);
end $$;

-- Remet les lignes d'un geste comme avant. Tout ou rien : si ce qu'il a écrit a changé depuis, rien ne bouge.
create function SCHEMA.annuler(geste uuid, par uuid) returns void language plpgsql set search_path = '' set timezone = 'UTC' as $$
declare retour uuid; reste bigint[]; encore bigint[]; n bigint; r SCHEMA.traces; ou text; cols text; vals text; la jsonb; touchees text[]; libres text[];
begin
  perform 1 from SCHEMA.gestes g where g.id = geste and g.personne_id = par and g.annule_le is null and g.etat <> 'encours' for update;
  if not found then raise exception 'introuvable' using errcode = 'SO001'; end if;
  select array_agg(t.id order by t.id desc) into reste from SCHEMA.traces t where t.geste_id = geste;
  if reste is null then raise exception 'introuvable' using errcode = 'SO001'; end if;
  insert into SCHEMA.gestes (personne_id, auteur, titre, etat) values (par, 'Toi', 'Annulation', 'ok') returning id into retour;
  -- Les déclencheurs de l'appli qui écrivent d'eux-mêmes doivent se taire quand socle.annulation vaut 1 : leurs lignes sont déjà dans les traces.
  perform set_config('socle.geste', retour::text, true), set_config('socle.annulation', '1', true);
  while cardinality(reste) > 0 loop
    encore := '{}';
    foreach n in array reste loop
      select * into strict r from SCHEMA.traces t where t.id = n;
      select string_agg(format('x.%1$I = (jsonb_populate_record(null::DONNEES.%2$I, $1)).%1$I', k, r.tab), ' and ') into ou from jsonb_object_keys(r.cle) k;
      execute format('select to_jsonb(x) from DONNEES.%I x where %s for update', r.tab, ou) into la using r.cle;
      select x.libres into strict libres from SCHEMA.suivies x where x.tab = r.tab;
      -- Une modification ne regarde et ne remet que les colonnes qu'elle a changées.
      touchees := case when r.avant is not null and r.apres is not null then array(select e.key from jsonb_each(r.apres) e where e.value is distinct from r.avant -> e.key) end;
      if (la is null) <> (r.apres is null) or exists (
        select 1 from jsonb_each(r.apres) e where (touchees is null or e.key = any (touchees)) and e.key <> all (libres) and e.value is distinct from la -> e.key
      ) then raise exception 'modifié depuis' using errcode = 'SO002'; end if;
      select string_agg(format('%I', a.attname), ', '), string_agg(format('v.%I', a.attname), ', ') into cols, vals
        from pg_catalog.pg_attribute a where a.attrelid = format('DONNEES.%I', r.tab)::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and (touchees is null or a.attname = any (touchees));
      begin
        if r.avant is null then execute format('delete from DONNEES.%I x where %s', r.tab, ou) using r.cle;
        elsif r.apres is null then execute format('insert into DONNEES.%1$I (%2$s) overriding system value select %3$s from jsonb_populate_record(null::DONNEES.%1$I, $1) v', r.tab, cols, vals) using r.avant;
        else execute format('update DONNEES.%1$I x set (%2$s) = (select %3$s from jsonb_populate_record(null::DONNEES.%1$I, $2) v) where %4$s', r.tab, cols, vals, ou) using r.cle, r.avant;
        end if;
      -- La ligne dont celle-ci dépend n'est pas encore revenue : on y repasse.
      exception when foreign_key_violation then encore := encore || n;
      end;
    end loop;
    if cardinality(encore) = cardinality(reste) then raise exception 'modifié depuis' using errcode = 'SO002'; end if;
    reste := encore;
  end loop;
  -- Retirer une ligne ne doit rien emporter d'autre, par exemple ce que la personne y a ajouté ensuite.
  if exists (select 1 from SCHEMA.traces a where a.geste_id = retour and not exists (select 1 from SCHEMA.traces b where b.geste_id = geste and b.tab = a.tab and b.cle = a.cle))
    then raise exception 'modifié depuis' using errcode = 'SO002'; end if;
  update SCHEMA.gestes set annule_le = now() where id = geste;
  perform set_config('socle.geste', '', true), set_config('socle.annulation', '', true);
end $$;
revoke all on function SCHEMA.tracer(), SCHEMA.suivre(text, text[]), SCHEMA.annuler(uuid, uuid) from public;
grant execute on function SCHEMA.tracer(), SCHEMA.annuler(uuid, uuid) to ROLE;
