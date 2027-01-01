/**
 * Adresse publique du projet Supabase d'Ascent (« Jovanniii's Project »).
 * La clé publiable n'est pas un secret : la sécurité repose sur les règles d'accès (RLS) de la base.
 * VITE_SUPABASE fait pointer l'appli vers la base d'essai (essais/lancer.sh avec RESTER=1).
 */
export const SUPABASE_URL: string = (import.meta.env.VITE_SUPABASE as string | undefined) ?? 'https://cgexgzumrugxasclhfjm.supabase.co'
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_53gWyXxXH9L_gsBO7z746w_k7ijCkVU'

/** Adresse du serveur MCP à donner à l'agent IA : elle contient sa clé secrète. */
export const agentServerUrl = (key: string): string => `${SUPABASE_URL}/functions/v1/agent/${key}`
