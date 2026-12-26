/**
 * Accès à Supabase : compte, instantané de l'île, actions de l'agent et clé de l'agent.
 * Le client Supabase n'est chargé qu'à la première utilisation, pour ne pas alourdir le démarrage.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { StoredAgentAction } from '../../supabase/functions/_shared/island.ts'
import type { AppData } from '../engine/model.ts'
import type { ActionResult } from './applyActions.ts'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config.ts'

export interface RemoteIsland {
  data: AppData
  revision: number
}

export interface AgentKeyStatus {
  createdAt: string
  lastUsedAt: string | null
}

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

export async function signIn(email: string, password: string): Promise<void> {
  const db = await getClient()
  fail(await db.auth.signInWithPassword({ email, password }))
}

/** Crée le compte. Rend vrai si un e-mail de confirmation doit d'abord être validé. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const db = await getClient()
  const { data, error } = await db.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${location.origin}${import.meta.env.BASE_URL}` },
  })
  if (error) throw new Error(error.message)
  return !data.session
}

export async function signOut(): Promise<void> {
  const db = await getClient()
  fail(await db.auth.signOut())
}

// --- Clé de l'agent ---------------------------------------------------------

export async function createAgentKey(): Promise<string> {
  const db = await getClient()
  return check(await db.rpc('create_agent_key')) as string
}

export async function revokeAgentKey(): Promise<void> {
  const db = await getClient()
  check(await db.rpc('revoke_agent_key'))
}

export async function agentKeyStatus(): Promise<AgentKeyStatus | null> {
  const db = await getClient()
  const rows = check(await db.rpc('agent_key_status')) as { created_at: string; last_used_at: string | null }[] | null
  const row = rows?.[0]
  return row ? { createdAt: row.created_at, lastUsedAt: row.last_used_at } : null
}
