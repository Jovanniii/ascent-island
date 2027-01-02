/**
 * Synchronisation de l'île avec Supabase. L'appli reste maîtresse : elle marche hors ligne, envoie
 * son île après chaque sauvegarde et, à chaque synchro, récupère les changements d'un autre appareil
 * et les actions de l'agent.
 */
import type { AppData, Context } from '../engine/model.ts'
import type { Store } from '../storage/store.ts'
import { applyAgentActions } from './applyActions.ts'
import type { Cloud } from './cloud.ts'
import { mergeIslands } from './merge.ts'

/** Ce que l'appareil retient entre deux synchros. */
export interface SyncState {
  /** Révision en ligne sur laquelle repose l'île locale (null : jamais synchronisée). */
  revision: number | null
  /** Vrai si l'île locale a changé depuis le dernier envoi réussi. */
  dirty: boolean
}

export interface SyncStateStore {
  load(): SyncState
  save(state: SyncState): void
}

export type SyncOutcome =
  | { status: 'signed-out' }
  /** `data` : la nouvelle île, quand la synchro l'a changée (à afficher). */
  | { status: 'synced'; applied: number; refused: number; data?: AppData }
  | { status: 'error'; message: string }

export interface SyncDeps {
  store: Store
  cloud: Cloud
  state: SyncStateStore
  context: () => Context
  timeZone: string
  /** Île de départ s'il n'y en a ni sur l'appareil ni en ligne. */
  empty: (ctx: Context) => AppData
}

const MAX_ATTEMPTS = 3

/** Une synchro complète : tirer, fusionner, appliquer les actions de l'agent, envoyer. */
export async function syncNow(deps: SyncDeps): Promise<SyncOutcome> {
  const { store, cloud, state } = deps
  try {
    if (!(await cloud.userEmail())) return { status: 'signed-out' }
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const ctx = deps.context()
      const known = state.load()
      const remote = await cloud.pull()
      const local = store.load()

      let data: AppData
      if (!remote) data = local ?? deps.empty(ctx)
      else if (!local) data = remote.data
      else if (remote.revision === known.revision) data = local
      else if (!known.dirty) data = remote.data
      else data = mergeIslands(local, remote.data, ctx)

      const pending = await cloud.pendingActions()
      const { data: next, results } = applyAgentActions(data, pending, ctx)

      const changedLocally = next !== local
      // L'île en ligne est déjà à jour si on vient de la prendre telle quelle, ou si rien n'a bougé ici.
      const upToDate = !!remote && (data === remote.data || (remote.revision === known.revision && !known.dirty))
      const mustPush = !upToDate || next !== data
      let revision = remote?.revision ?? null
      if (mustPush) {
        const pushed = await cloud.push(next, revision, deps.timeZone)
        if (pushed === 'conflict') continue
        revision = pushed
      }
      // Sauvegarde locale après l'envoi : l'abonnement de la synchro voit alors un état propre.
      state.save({ revision, dirty: false })
      if (changedLocally) store.save(next)
      if (results.length) await cloud.markApplied(results)
      const applied = results.filter((r) => r.result === 'ok').length
      const outcome: SyncOutcome = { status: 'synced', applied, refused: results.length - applied }
      return changedLocally ? { ...outcome, data: next } : outcome
    }
    return { status: 'error', message: 'Trop de conflits, nouvel essai plus tard.' }
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) }
  }
}

/** Mémoire de la synchro dans le navigateur. */
export function localSyncState(storage: Storage, key = 'ascent-island-sync'): SyncStateStore {
  return {
    load() {
      try {
        const raw = JSON.parse(storage.getItem(key) ?? 'null') as Partial<SyncState> | null
        return { revision: typeof raw?.revision === 'number' ? raw.revision : null, dirty: raw?.dirty === true }
      } catch {
        return { revision: null, dirty: false }
      }
    },
    save(state) {
      storage.setItem(key, JSON.stringify(state))
    },
  }
}
