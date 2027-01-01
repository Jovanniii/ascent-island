-- Une île, Dot déjà relié et une action déjà faite, comme avant la migration « acces ».
insert into auth.users (id) values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
insert into public.islands (user_id, data, schema_version) values ('00000000-0000-4000-8000-000000000001', jsonb_build_object(
  'today', to_char(now() at time zone 'Europe/Paris', 'YYYY-MM-DD'), 'habits', '[{"id":"h","name":"Lire","residentName":"Lou","doneDates":[],"timesPerWeek":7,"forme":70}]'::jsonb,
  'goals', '[{"id":"g","name":"Marathon","reached":0}]'::jsonb, 'tasks', '[{"id":"t","name":"Poste"}]'::jsonb, 'chronicle', '[{"id":"e","kind":"arrival"}]'::jsonb), 1);
insert into public.agent_keys (user_id, key_hash, last_used_at) values ('00000000-0000-4000-8000-000000000001', encode(sha256(convert_to(repeat('a', 48), 'UTF8')), 'hex'), now());
insert into public.agent_actions (user_id, kind, payload, applied_at, result) values ('00000000-0000-4000-8000-000000000001', 'add_task', '{}', now(), 'ok');
