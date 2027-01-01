/** L'île d'une autre personne, à regarder seulement : rien ici ne change une donnée. */
import { useMemo, useRef, useState } from 'react'
import { climberOf, roleOf } from '../engine/catalog.ts'
import { residents } from '../engine/model.ts'
import { levelOf, mood } from '../engine/residents.ts'
import type { IslandScene, SceneCallbacks } from '../scene/runtime.js'
import type { VisitedIsland } from '../sync/cloud.ts'
import { quand } from '../socle/acces/index.ts'
import { IslandContext, useApi, type IslandApi } from './context.ts'
import { flameOf, residentStatus, rhythmLabel, visibleGoals } from './derive.ts'
import { FlameIcon } from './Hud.tsx'
import { IslandCanvas } from './IslandCanvas.tsx'

export function Visit({ island, onLeave }: { island: VisitedIsland; onLeave: () => void }) {
  const mine = useApi()
  const { data, name } = island
  const sceneRef = useRef<IslandScene | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  // Le son suit mon réglage, pas le sien. Les actions ne font rien : cette île n'est pas à moi.
  const shown = useMemo(() => ({ ...data, settings: mine.data.settings }), [data, mine.data.settings])
  const api: IslandApi = useMemo(() => ({
    ...mine, data: shown, act: () => ({ before: shown, after: shown }), replace: () => {}, open: () => {}, scene: () => sceneRef.current,
  }), [mine, shown])
  const callbacks: SceneCallbacks = useMemo(() => ({ onResident: setChosen, onLantern: setChosen, onGoal: setChosen }), [])

  const list = residents(data)
  const goals = visibleGoals(data)
  const flame = flameOf(data)
  const resident = list.find((h) => h.id === chosen)
  const goal = goals.find((g) => g.id === chosen)

  return (
    <IslandContext.Provider value={api}>
      <IslandCanvas sceneRef={sceneRef} callbacks={callbacks} />
      <header className="visit-top">
        <div>
          <h1>L'île de {name}</h1>
          <p>{`Vue ${quand(island.seenAt)}`}{flame.state !== 'eteint' && <> · <FlameIcon state={flame.state} size={16} /> {flame.streak} jour{flame.streak > 1 ? 's' : ''}</>}</p>
        </div>
        <button className="btn primary" type="button" onClick={onLeave}>Rentrer</button>
      </header>
      <section className="visit-list" aria-label={`Les habitants de ${name}`}>
        <p className="lead" role="status">
          {resident
            ? <><strong>{resident.residentName}, {roleOf(resident.role).job}</strong>{` ${resident.dead ? 'n’est plus là' : residentStatus(resident)}, niveau ${levelOf(resident.xp)}. ${resident.name}, ${rhythmLabel(resident.timesPerWeek)}.`}</>
            : goal
              ? <><strong>{climberOf(goal.climber).name}</strong>{` mène « ${goal.name} » : ${goal.reached} étape${goal.reached > 1 ? 's' : ''} sur 4.`}</>
              : list.length || goals.length ? 'Touche un habitant ou une cordée.' : `${name} n'a pas encore d'habitant.`}
        </p>
        <div className="visit-row">
          {list.map((h) => (
            <button key={h.id} type="button" aria-pressed={chosen === h.id} onClick={() => { setChosen(h.id); sceneRef.current?.focusResident(h.id) }}>
              <i className="av" style={{ background: roleOf(h.role).color }}>{h.residentName[0]}</i>
              <span>{h.residentName}<u className="bar" style={{ '--f': `${h.dead ? 0 : h.forme}%`, '--c': mood(h.forme).color } as React.CSSProperties} /></span>
            </button>
          ))}
          {goals.map((g) => (
            <button key={g.id} type="button" aria-pressed={chosen === g.id} onClick={() => { setChosen(g.id); sceneRef.current?.focusGoal(g.id) }}>
              <i className="av" style={{ background: climberOf(g.climber).color }}>⛰</i><span>{g.name}</span>
            </button>
          ))}
        </div>
      </section>
    </IslandContext.Provider>
  )
}
