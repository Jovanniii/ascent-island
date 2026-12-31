/** Le canevas 3D de l'île : crée la scène une fois, puis lui envoie l'état à chaque changement. */
import { useEffect, useRef, useState } from 'react'
import { createIslandScene, type IslandScene, type SceneCallbacks } from '../scene/runtime.js'
import { useApi } from './context.ts'
import { assignSlots, sceneView, visibleGoals } from './derive.ts'

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export function IslandCanvas({ sceneRef, callbacks }: { sceneRef: React.RefObject<IslandScene | null>; callbacks: SceneCallbacks }) {
  const { data } = useApi()
  const canvas = useRef<HTMLCanvasElement>(null)
  const tags = useRef<HTMLDivElement>(null)
  const slots = useRef(new Map<string, number>())
  const cbRef = useRef(callbacks)
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => { cbRef.current = callbacks }, [callbacks])

  useEffect(() => {
    if (!canvas.current || !tags.current) return
    let scene: IslandScene
    try {
      const relay: SceneCallbacks = {
        onLantern: (id) => cbRef.current.onLantern?.(id),
        onResident: (id) => cbRef.current.onResident?.(id),
        onTask: (id) => cbRef.current.onTask?.(id),
        onGoal: (id) => cbRef.current.onGoal?.(id),
        onRefuge: () => cbRef.current.onRefuge?.(),
      }
      scene = createIslandScene(canvas.current, tags.current, relay, {
        reduceMotion: reduceMotion(),
        sound: true,
        preserveDrawingBuffer: new URLSearchParams(location.search).has('capture'),
      })
    } catch (e) {
      console.error(e)
      queueMicrotask(() => setFailed(true))
      return
    }
    sceneRef.current = scene
    const t = setTimeout(() => setLoaded(true), 300)
    return () => { clearTimeout(t); scene.dispose(); sceneRef.current = null }
  }, [sceneRef])

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    slots.current = assignSlots(visibleGoals(data).map((g) => g.id), slots.current)
    scene.sync(sceneView(data, slots.current))
    scene.setSound(data.settings.sound)
  }, [data, sceneRef, loaded])

  return (
    <>
      <canvas ref={canvas} id="gl" tabIndex={0} aria-label="Île en 3D. Glisser un doigt pour se déplacer, deux doigts pour tourner et incliner, pincer pour zoomer, flèches du clavier pour tourner. Toucher un habitant ouvre sa fiche, toucher une lanterne coche son habitude, toucher un mouton égaré ou un orage termine la tâche." />
      <div className="tags" ref={tags} aria-hidden="true" />
      {failed && <div className="nogl">Ton navigateur ne peut pas afficher l'île en 3D. Tes habitudes restent utilisables ci-dessous.</div>}
      <div className={`load${loaded || failed ? ' off' : ''}`}>Le soleil se lève sur l'île…</div>
    </>
  )
}
