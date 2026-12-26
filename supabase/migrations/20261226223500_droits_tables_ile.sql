-- Ce projet ne donne aucun droit par défaut sur les nouvelles tables (ni à l'appli, ni à la fonction
-- de l'agent) : sans ces GRANT, tout échoue avec « permission denied », RLS ou pas.
-- Les règles RLS de la première migration restent ce qui limite chaque compte à sa propre île.
grant select, insert, update on public.islands to authenticated;
grant select on public.agent_actions to authenticated;
grant update (applied_at, result) on public.agent_actions to authenticated;
grant select, insert, update, delete on public.islands, public.agent_actions, public.agent_keys to service_role;
