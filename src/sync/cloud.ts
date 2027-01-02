/**
 * Accès à Supabase : compte, instantané de l'île, actions des agents, agents et leurs droits.
 * Le client Supabase n'est chargé qu'à la première utilisation, pour ne pas alourdir le démarrage.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { StoredAgentAction } from '../../supabase/functions/_shared/island.ts'
import type { AppData } from '../engine/model.ts'
import type { ActionResult } from './applyActions.ts'
import type { Action, Reponse } from '../socle/acces/index.ts'
import { effacePasse, type ActionCompte, type Entree, type ReponseCompte } from '../socle/comptes/index.ts'
import { parseAppData } from '../storage/store.ts'
import { agentServerUrl, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config.ts'

export interface RemoteIsland {
  data: AppData
  revision: number
}

/** Une action d'agent telle que l'historique la montre. */
export interface LoggedAction extends StoredAgentAction {
  agent: string | null
  label: string | null
  applied_at: string | null
  result: string | null
}

/** Résultat d'une action que Victor a annulée. */
export const UNDONE = 'annulée'

/** Ce dont la synchronisation a besoin : une interface, pour la tester sans réseau. */
export interface Cloud {
  userEmail(): Promise<string | null>
  pull(): Promise<RemoteIsland | null>
  /**
   * Envoie l'île. `expected` est la révision connue (null si l'île n'existe pas encore en ligne).
   * Rend la nouvelle révision, ou 'conflict' si un autre appareil a envoyé entre-temps.
   */
  push(data: AppData, expected: number | null, timeZone: string): Promise<number | 'conflict'>
  pendingActions(): Promise<StoredAgentAction[]>
  markApplied(results: ActionResult[]): Promise<void>
}

let clientPromise: Promise<SupabaseClient> | null = null

export function getClient(): Promise<SupabaseClient> {
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ascent-island-auth' },
    }),
  )
  return clientPromise
}

function check<T>(response: { data: T; error: { message: string } | null }): T {
  if (response.error) throw new Error(response.error.message)
  return response.data
}

function fail(response: { error: { message: string } | null }): void {
  if (response.error) throw new Error(response.error.message)
}

async function currentUserId(db: SupabaseClient): Promise<string> {
  const { data } = await db.auth.getSession()
  const id = data.session?.user.id
  if (!id) throw new Error('Non connecté')
  return id
}

export const supabaseCloud: Cloud = {
  async userEmail() {
    const db = await getClient()
    const { data } = await db.auth.getSession()
    return data.session?.user.email ?? null
  },

  async pull() {
    const db = await getClient()
    const row = check(await db.from('islands').select('data,revision').maybeSingle()) as RemoteIsland | null
    return row ? { data: row.data, revision: Number(row.revision) } : null
  },

  async push(data, expected, timeZone) {
    const db = await getClient()
    const user_id = await currentUserId(db)
    const fields = { data, schema_version: data.schemaVersion, time_zone: timeZone, updated_at: new Date().toISOString() }
    if (expected === null) {
      const { error } = await db.from('islands').insert({ user_id, ...fields, revision: 1 })
      if (error) return error.code === '23505' ? 'conflict' : Promise.reject(new Error(error.message))
      return 1
    }
    const rows = check(
      await db.from('islands').update({ ...fields, revision: expected + 1 }).eq('user_id', user_id).eq('revision', expected).select('revision'),
    )
    return rows?.length ? expected + 1 : 'conflict'
  },

  async pendingActions() {
    const db = await getClient()
    return check(
      await db.from('agent_actions').select('id,kind,payload,created_at').is('applied_at', null).order('created_at'),
    ) as StoredAgentAction[]
  },

  async markApplied(results) {
    const db = await getClient()
    const applied_at = new Date().toISOString()
    for (const { id, result } of results) {
      check(await db.from('agent_actions').update({ applied_at, result: result.slice(0, 200) }).eq('id', id))
    }
  },
}

// --- Compte -----------------------------------------------------------------

/** Un refus du serveur ou une erreur dont le texte se montre : `status` la distingue d'une coupure de réseau. */
const refusal = (message: string, status = 403) => Object.assign(new Error(message), { status })

async function signIn(email: string, password: string): Promise<void> {
  const db = await getClient()
  const { error } = await db.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
  if (!error) return
  if (error.code === 'invalid_credentials') throw refusal('E-mail ou mot de passe incorrect.')
  if (error.status === 429) throw refusal('Trop d’essais. Réessaie un peu plus tard.')
  throw new Error(error.message)
}

/** Une demande à la fonction du serveur, qui reconnaît la personne à son compte. Seule « entrer » s'ouvre sans. */
async function ask<T>(door: 'acces' | 'compte' | 'entrer' | 'visite', content: object): Promise<T> {
  const token = door === 'entrer' ? 'aucun' : (await (await getClient()).auth.getSession()).data.session?.access_token
  if (!token) throw refusal('Connecte-toi d’abord.', 401)
  const response = await fetch(agentServerUrl(door), {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(content),
  })
  const body = (await response.json().catch(() => null)) as (T & { erreur?: string }) | null
  if (!response.ok || !body) throw refusal(body?.erreur ?? 'Le serveur ne répond pas.', response.status)
  return body
}

/** Créer son compte, retrouver le sien, ou le rouvrir avec la clé de secours. Aucun e-mail n'est envoyé. */
export async function enter(entry: Entree): Promise<void> {
  if (entry.genre === 'connecter') return signIn(entry.email, entry.mot_de_passe)
  const { jeton } = await ask<{ jeton: string }>('entrer', entry)
  if (entry.genre === 'creer') return signIn(entry.email, entry.mot_de_passe)
  const db = await getClient()
  fail(await db.auth.verifyOtp({ token_hash: jeton, type: 'email' }))
}

/** Ce que l'écran du compte ajoute à la brique commune : le prénom, et l'ouverture de l'île aux visites. */
export type AccountAction = ActionCompte | { genre: 'prenom'; prenom: string } | { genre: 'visite'; ouverte: boolean }
export interface Account extends ReponseCompte {
  prenom: string
  /** `ouverte` : je laisse visiter mon île. `possible` : l'autre me laisse visiter la sienne. */
  visite: { ouverte: boolean; possible: boolean }
}

/** Le jour où ce compte s'efface : passé ce jour, l'appareil ferme sa session sans attendre. L'île locale reste. */
const ERASED_ON = 'ascent-island-efface-le'

export async function askAccount(action?: AccountAction): Promise<Account> {
  const account = await ask<Account>('compte', { action }).catch(async (e: { status?: number }) => {
    if (e.status === 401 && effacePasse(localStorage.getItem(ERASED_ON))) {
      localStorage.removeItem(ERASED_ON)
      await (await getClient()).auth.signOut({ scope: 'local' })
    }
    throw e
  })
  if (account.etat.efface_le) localStorage.setItem(ERASED_ON, account.etat.efface_le)
  else localStorage.removeItem(ERASED_ON)
  // Un nouveau mot de passe ferme toutes les sessions : celle-ci se rouvre aussitôt.
  if (action?.genre === 'mot_de_passe') await signIn(account.etat.email ?? '', action.mot_de_passe)
  return account
}

/** L'île de la personne reliée, sans ce qui reste privé (voir guestView). */
export interface VisitedIsland {
  name: string
  seenAt: string
  data: AppData
}
export async function askVisit(): Promise<VisitedIsland> {
  const r = await ask<{ prenom: string; vue_le: string; ile: unknown }>('visite', {})
  const data = parseAppData(r.ile)
  if (!data) throw refusal('Cette île vient d’une autre version de l’appli. Mettez-vous tous les deux à jour.')
  return { name: r.prenom, seenAt: r.vue_le, data }
}

export async function signOut(): Promise<void> {
  const db = await getClient()
  fail(await db.auth.signOut())
}

// --- Agents -----------------------------------------------------------------

/** Mes agents et leurs droits. Le serveur reconnaît la personne à son compte. */
export const askAccess = (action?: Action): Promise<Reponse> => ask<Reponse>('acces', { action })

/** Les dernières actions des agents, la plus récente d'abord. */
export async function recentActions(): Promise<LoggedAction[]> {
  const db = await getClient()
  return check(
    await db.from('agent_actions').select('id,kind,payload,created_at,agent,label,applied_at,result').order('created_at', { ascending: false }).limit(20),
  ) as LoggedAction[]
}

/** Note l'annulation en ligne. Rend faux si l'action n'était plus à annuler (déjà fait sur un autre appareil). */
export async function markUndone(id: string): Promise<boolean> {
  const db = await getClient()
  const rows = check(await db.from('agent_actions').update({ result: UNDONE }).eq('id', id).eq('result', 'ok').select('id'))
  return !!rows?.length
}
