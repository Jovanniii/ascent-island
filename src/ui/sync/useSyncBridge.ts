import { useEffect } from 'react'
import type { AppData } from '../../engine/model.ts'
import type { Store } from '../../storage/store.ts'
import { initSync } from '../../sync/index.ts'

/**
 * Démarre la synchro en ligne (jamais pour l'île de démonstration) et affiche l'île
 * quand une synchro l'a changée (autre appareil, actions de Dot).
 */
export function useSyncBridge(store: Store, demo: boolean, replace: (data: AppData) => void): void {
  useEffect(() => {
    if (demo) return
    const controller = initSync(store)
    return controller.onChange((outcome) => {
      if (outcome.status === 'synced' && outcome.data) replace(outcome.data)
    })
  }, [store, demo, replace])
}
