import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { residents } from '../engine/model.ts'
import { visitorToday } from '../engine/actions.ts'
import { climberOf } from '../engine/catalog.ts'
import type { IslandScene, SceneCallbacks } from '../scene/runtime.js'
import type { Store } from '../storage/store.ts'
import * as C from './commands.ts'
import { IslandContext, type IslandApi, type SheetState, type Toast } from './context.ts'
import { BottomBar, Hud } from './Hud.tsx'
import { IslandCanvas } from './IslandCanvas.tsx'
import { Sheet } from './Sheets.tsx'
import { UpdatePanel } from './UpdatePanel.tsx'
import { useIsland } from './useIsland.ts'
import { DeletionReminder, useSyncBridge } from './sync/index.ts'
import type { VisitedIsland } from '../sync/cloud.ts'
import { Visit } from './Visit.tsx'
import * as A from '../engine/actions.ts'

/** L'appli : l'île en 3D, le tableau de bord par-dessus, les feuilles qui glissent du bas. */
export function App({ store, demo = false }: { store: Store; demo?: boolean }) {
  const { data, act, replace } = useIsland(store, demo)
  useSyncBridge(store, demo, replace)
  const [visited, setVisited] = useState<VisitedIsland | null>(null)
  const sceneRef = useRef<IslandScene | null>(null)
  const [sheet, setSheet] = useState<SheetState | null>(null)
  const [toast, setToast] = useState<(Toast & { key: number }) | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const showToast = useCallback((t: Toast | string) => {
    const tt = typeof t === 'string' ? { text: t } : t
    setToast({ ...tt, key: Date.now() })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), tt.ms ?? (tt.action ? 4200 : 2600))
  }, [])

  const open = useCallback((s: SheetState) => {
    if (s.kind === 'chronicle') {
      // On retient ce qui était déjà lu, pour mettre en avant les nouvelles, puis tout passe en lu.
      const { before } = act((d) => A.markChronicleSeen(d))
      setSheet({ kind: 'chronicle', since: s.since ?? before.chronicleSeen })
      return
    }
    setSheet(s)
  }, [act])

  const api: IslandApi = useMemo(() => ({
    data, act, replace, open, close: () => setSheet(null), toast: showToast, scene: () => sceneRef.current, demo,
    visit: (island) => { setSheet(null); setVisited(island) },
  }), [data, act, replace, open, showToast, demo])

  const callbacks: SceneCallbacks = useMemo(() => ({
    onLantern: (id) => C.toggleHabit(api, id),
    onResident: (id) => setSheet({ kind: 'resident', id }),
    onTask: (id) => C.completeTask(api, id),
    onGoal: (id) => setSheet({ kind: 'goal', id }),
    onRefuge: () => setSheet({ kind: 'refuge' }),
  }), [api])

  // Message d'accueil : un visiteur, des nouvelles, ou comment se déplacer.
  const greeted = useRef(false)
  useEffect(() => {
    if (greeted.current) return
    greeted.current = true
    const vis = visitorToday(data)
    const unread = data.chronicle.length - data.chronicleSeen
    const t = setTimeout(() => showToast({
      text: vis ? `${climberOf(vis.climber).name} est de passage au village !`
        : unread > 0 && residents(data).length ? `${unread} nouvelle${unread > 1 ? 's' : ''} dans la chronique de l'île`
          : 'Glisse un doigt pour te déplacer, deux doigts pour tourner, pince pour zoomer',
      ms: 3800,
    }), 1200)
    return () => clearTimeout(t)
  }, [data, showToast])

  const empty = residents(data).length === 0 && data.goals.length === 0 && data.tasks.length === 0

  if (visited) {
    return (
      <IslandContext.Provider value={api}>
        <div className="app"><Visit island={visited} onLeave={() => setVisited(null)} /></div>
      </IslandContext.Provider>
    )
  }

  return (
    <IslandContext.Provider value={api}>
      <div className="app">
        <IslandCanvas sceneRef={sceneRef} callbacks={callbacks} />
        <Hud />
        <div className={`toast${toast ? ' on' : ''}`} role="status" aria-live="polite">
          {toast?.text}
          {toast?.action && <button onClick={() => { toast.action!.run(); setToast(null) }}>{toast.action.label}</button>}
        </div>
        {!empty && <BottomBar />}
        {demo && <div className="demo-banner">Île de démonstration</div>}
        {empty && !sheet && (
          <div className="welcome">
            <h2>Bienvenue sur ton île</h2>
            <p>Chaque habitude fait vivre un habitant : tiens ton rythme et il prospère, lâche-le et il décline. Tes objectifs sont des cordées qui grimpent les sommets, tes tâches des moutons égarés.</p>
            <div className="actions" style={{ padding: 0 }}>
              <button className="btn primary" onClick={() => setSheet({ kind: 'habitForm' })}>Installer mon premier habitant</button>
            </div>
            <div className="actions" style={{ padding: '8px 0 0' }}>
              <a className="btn" href={`${import.meta.env.BASE_URL}?demo`} style={{ display: 'grid', placeItems: 'center', color: 'inherit', textDecoration: 'none' }}>Voir une île de démonstration</a>
            </div>
          </div>
        )}
        {!demo && <DeletionReminder free={!sheet} />}
        <UpdatePanel free={!sheet} />
        <Sheet state={sheet} />
      </div>
    </IslandContext.Provider>
  )
}
