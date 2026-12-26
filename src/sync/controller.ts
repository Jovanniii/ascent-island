/**
 * Fait tourner la synchro en arrière-plan : au démarrage, après chaque sauvegarde (avec un court
 * délai), au retour du réseau et quand l'appli revient au premier plan.
 */
import { syncNow, type SyncDeps, type SyncOutcome } from './syncIsland.ts'

export interface SyncController {
  /** Lance une synchro tout de suite (ou après celle en cours). */
  sync(): Promise<SyncOutcome>
  last(): SyncOutcome | null
  onChange(listener: (outcome: SyncOutcome) => void): () => void
  stop(): void
}

export interface ControllerOptions {
  delayMs?: number
  /** Évènements de l'environnement (fenêtre du navigateur) ; absent dans les tests. */
  target?: Pick<Window, 'addEventListener' | 'removeEventListener'> & { document?: Document }
}

export function startSync(deps: SyncDeps, options: ControllerOptions = {}): SyncController {
  const delay = options.delayMs ?? 3000
  const listeners = new Set<(outcome: SyncOutcome) => void>()
  let last: SyncOutcome | null = null
  let running: Promise<SyncOutcome> | null = null
  let again = false
  let selfSaving = false
  // Dernière île écrite par la synchro : quand l'interface la sauvegarde à son tour, rien n'a changé.
  let lastSynced: unknown = null
  let timer: ReturnType<typeof setTimeout> | undefined

  // Les sauvegardes faites par la synchro elle-même sont repérées (l'abonnement est appelé pendant save).
  const syncDeps: SyncDeps = {
    ...deps,
    store: {
      load: () => deps.store.load(),
      subscribe: (listener) => deps.store.subscribe(listener),
      save(data) {
        selfSaving = true
        lastSynced = data
        try {
          deps.store.save(data)
        } finally {
          selfSaving = false
        }
      },
    },
  }

  const run = (): Promise<SyncOutcome> => {
    if (running) {
      again = true
      return running
    }
    running = (async () => {
      let outcome: SyncOutcome
      do {
        again = false
        outcome = await syncNow(syncDeps)
      } while (again)
      last = outcome
      for (const l of listeners) l(outcome)
      return outcome
    })().finally(() => {
      running = null
    })
    return running
  }

  const unsubscribe = deps.store.subscribe((data) => {
    if (selfSaving || data === lastSynced) return
    deps.state.save({ ...deps.state.load(), dirty: true })
    clearTimeout(timer)
    timer = setTimeout(() => void run(), delay)
  })

  const onOnline = () => void run()
  const onVisible = () => {
    if (options.target?.document?.visibilityState === 'visible') void run()
  }
  options.target?.addEventListener('online', onOnline)
  options.target?.addEventListener('visibilitychange', onVisible)
  void run()

  return {
    sync: run,
    last: () => last,
    onChange(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    stop() {
      clearTimeout(timer)
      unsubscribe()
      options.target?.removeEventListener('online', onOnline)
      options.target?.removeEventListener('visibilitychange', onVisible)
    },
  }
}
