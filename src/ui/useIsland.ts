/**
 * État de l'île côté interface : chargement, passage des jours, actions et sauvegarde.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { toLocalDate } from '../engine/dates.ts'
import { demoData } from '../engine/demo.ts'
import { emptyData, type AppData, type Context } from '../engine/model.ts'
import { catchUp } from '../engine/world.ts'
import type { Store } from '../storage/store.ts'

const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

export function makeContext(now = new Date()): Context {
  return { today: toLocalDate(now), now: now.toISOString(), newId }
}

export function loadIsland(store: Store, demo: boolean): AppData {
  const ctx = makeContext()
  const saved = store.load()
  return catchUp(saved ?? (demo ? demoData(ctx) : emptyData(ctx.today)), ctx)
}

export type Action = (data: AppData, ctx: Context) => AppData

export function useIsland(store: Store, demo: boolean) {
  const [data, setData] = useState<AppData>(() => loadIsland(store, demo))
  const ref = useRef(data)

  // Sauvegarde à chaque changement ; la synchronisation en ligne s'abonnera au stockage.
  useEffect(() => {
    ref.current = data
    store.save(data)
  }, [data, store])

  // Minuit passe, ou l'appli revient au premier plan : l'île vit les jours écoulés.
  useEffect(() => {
    const tick = () => {
      const ctx = makeContext()
      if (ref.current.today >= ctx.today) return
      ref.current = catchUp(ref.current, ctx)
      setData(ref.current)
    }
    const onVisible = () => { if (!document.hidden) tick() }
    document.addEventListener('visibilitychange', onVisible)
    const timer = setInterval(tick, 60_000)
    return () => { document.removeEventListener('visibilitychange', onVisible); clearInterval(timer) }
  }, [])

  /** Applique une action ; renvoie les données avant et après, pour les animations. */
  const act = useCallback((action: Action): { before: AppData; after: AppData } => {
    const before = ref.current
    const after = action(before, makeContext())
    if (after !== before) {
      ref.current = after
      setData(after)
    }
    return { before, after }
  }, [])

  const replace = useCallback((next: AppData) => {
    ref.current = next
    setData(next)
  }, [])

  return { data, act, replace }
}
