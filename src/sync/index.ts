/**
 * Point d'entrée de la synchro : à démarrer une fois au lancement de l'appli, avec le stockage local.
 */
import { toLocalDate } from '../engine/dates.ts'
import { emptyData, type Context } from '../engine/model.ts'
import type { Store } from '../storage/store.ts'
import { supabaseCloud } from './cloud.ts'
import { startSync, type SyncController } from './controller.ts'
import { localSyncState } from './syncIsland.ts'

let controller: SyncController | null = null

const context = (): Context => ({
  today: toLocalDate(new Date()),
  now: new Date().toISOString(),
  newId: () => crypto.randomUUID(),
})

export function initSync(store: Store): SyncController {
  controller ??= startSync(
    {
      store,
      cloud: supabaseCloud,
      state: localSyncState(localStorage),
      context,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris',
      empty: (ctx) => emptyData(ctx.today),
    },
    { target: window },
  )
  return controller
}

export const syncController = (): SyncController | null => controller
