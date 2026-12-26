/** Formulaires : créer ou modifier une habitude (un habitant), un objectif (une cordée), une tâche (un mouton). */
import { useState } from 'react'
import * as A from '../engine/actions.ts'
import { CLIMBERS, climberOf, ROLES, roleOf } from '../engine/catalog.ts'
import type { RoleId } from '../engine/model.ts'
import { useApi } from './context.ts'
import { rhythmLabel } from './derive.ts'

export function HabitForm({ id }: { id?: string }) {
  const api = useApi()
  const { data } = api
  const editing = id ? data.habits.find((h) => h.id === id) : undefined
  const free = A.freeRoles(data)
  const [name, setName] = useState(editing?.name ?? '')
  const [times, setTimes] = useState(editing?.timesPerWeek ?? 7)
  const [role, setRole] = useState<RoleId | undefined>(editing?.role ?? free[0])
  const [who, setWho] = useState(editing?.residentName ?? (free[0] ? roleOf(free[0]).defaultName : ''))
  const [whoTouched, setWhoTouched] = useState(!!editing)
  const [confirmLeave, setConfirmLeave] = useState(false)

  const pickRole = (r: RoleId) => {
    setRole(r)
    if (!whoTouched) setWho(roleOf(r).defaultName)
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !role) return
    if (editing) {
      api.act((d, ctx) => A.editHabit(d, editing.id, { name, residentName: who, timesPerWeek: times }, ctx))
      api.open({ kind: 'resident', id: editing.id })
      api.toast('Habitude modifiée')
      return
    }
    const { after } = api.act((d, ctx) => A.addHabit(d, { name, role, residentName: who, timesPerWeek: times }, ctx))
    const h = after.habits.at(-1)
    api.close()
    if (h) {
      setTimeout(() => api.scene()?.focusResident(h.id), 150)
      api.scene()?.fanfare()
      api.toast({ text: `${h.residentName}, ${roleOf(h.role).job}, s'installe sur l'île !`, ms: 3200 })
    }
  }

  return (
    <form onSubmit={submit}>
      {!editing && <p className="lead">Une habitude sans fin fait vivre un habitant. Tiens ton rythme : il prospère et son domaine grandit. Lâche-le : il décline.</p>}
      <div className="field">
        <label htmlFor="hname">Ton habitude</label>
        <input id="hname" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Marcher 20 min, lire, piscine…" maxLength={80} autoComplete="off" required />
      </div>
      <div className="field">
        <span className="lbl" id="hrythm">Rythme : {rhythmLabel(times)}</span>
        <div className="chips" role="radiogroup" aria-labelledby="hrythm">
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <button type="button" key={n} role="radio" aria-checked={times === n} onClick={() => setTimes(n)} aria-label={rhythmLabel(n)}>{n === 7 ? 'Chaque jour' : `${n}×`}</button>
          ))}
        </div>
        <small>Par semaine. « 2× » : l'habitude n'est attendue que si tu en as besoin pour tenir ton rythme.</small>
      </div>
      <div className="field">
        <span className="lbl" id="hrole">{editing ? 'Son métier' : 'Qui va vivre de cette habitude ?'}</span>
        <div className="roles" role="radiogroup" aria-labelledby="hrole">
          {ROLES.map((r) => {
            const available = editing ? r.id === editing.role : free.includes(r.id)
            return (
              <button type="button" key={r.id} role="radio" aria-checked={role === r.id} disabled={!available} onClick={() => pickRole(r.id)}>
                <i className="av" style={{ background: r.color }} aria-hidden="true">{r.job.replace(/^(le |la |l')/, '')[0]!.toUpperCase()}</i>
                <div><b>{r.job.replace(/^./, (c) => c.toUpperCase())}</b><span>{available ? r.hint : 'déjà sur l\u2019île'}</span></div>
              </button>
            )
          })}
        </div>
        {!editing && free.length === 0 && <small>Tous les métiers sont pris : retire une habitude pour en accueillir une autre.</small>}
      </div>
      <div className="field">
        <label htmlFor="hwho">Son prénom</label>
        <input id="hwho" type="text" value={who} onChange={(e) => { setWho(e.target.value); setWhoTouched(true) }} maxLength={40} autoComplete="off" />
      </div>
      <div className="actions">
        <button type="submit" className="btn primary" disabled={!name.trim() || !role}>{editing ? 'Enregistrer' : `Installer ${who.trim() || 'l\u2019habitant'}`}</button>
      </div>
      {editing && (
        <div className="actions">
          <button type="button" className="btn danger" onClick={() => {
            if (!confirmLeave) { setConfirmLeave(true); return }
            api.act((d, ctx) => A.archiveHabit(d, editing.id, ctx))
            api.close()
            api.toast(`${editing.residentName} a quitté l'île. Ses histoires restent dans la chronique.`)
          }}>{confirmLeave ? `Confirmer : ${editing.residentName} quitte l'île` : "Retirer l'habitude"}</button>
        </div>
      )}
    </form>
  )
}

const DURATIONS = [1, 3, 6, 12, 24]

export function GoalForm({ id }: { id?: string }) {
  const api = useApi()
  const { data } = api
  const editing = id ? data.goals.find((g) => g.id === id) : undefined
  const climberId = editing?.climber ?? A.nextClimber(data)
  const climber = climberId ? climberOf(climberId) : CLIMBERS[0]!
  const [name, setName] = useState(editing?.name ?? '')
  const [months, setMonths] = useState(editing?.months ?? 3)
  const [steps, setSteps] = useState<string[]>(editing ? [...editing.milestones] : ['', '', '', ''])
  const [confirmDrop, setConfirmDrop] = useState(false)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    if (editing) {
      api.act((d, ctx) => A.editGoal(d, editing.id, { name, months, milestones: steps }, ctx))
      api.open({ kind: 'goal', id: editing.id })
      api.toast('Objectif modifié')
      return
    }
    const { before, after } = api.act((d, ctx) => A.addGoal(d, { name, months, milestones: steps }, ctx))
    if (before === after) return
    const g = after.goals.at(-1)!
    api.close()
    setTimeout(() => api.scene()?.focusGoal(g.id), 150)
    api.toast({ text: `${climber.name} prend la tête de la cordée : « ${g.name} »`, ms: 3200 })
  }

  return (
    <form onSubmit={submit}>
      <div className="card">
        <i className="av big" style={{ background: climber.color }}>{climber.name[0]}</i>
        <div><b>{climber.name}, {climber.trait}</b><p>{climber.bio}</p><span>{editing ? 'mène cette cordée' : 'mènera cette cordée'}</span></div>
      </div>
      <div className="field">
        <label htmlFor="gname">Ton objectif</label>
        <input id="gname" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Courir un semi, apprendre l'espagnol…" maxLength={80} autoComplete="off" required />
      </div>
      <div className="field">
        <span className="lbl" id="gdur">Durée prévue</span>
        <div className="chips" role="radiogroup" aria-labelledby="gdur">
          {DURATIONS.map((m) => <button type="button" key={m} role="radio" aria-checked={months === m} onClick={() => setMonths(m)}>{m === 12 ? '1 an' : m === 24 ? '2 ans' : `${m} mois`}</button>)}
        </div>
        <small>À partir de 6 mois, la récompense finale est spectaculaire (aurore boréale, montgolfières, téléphérique).</small>
      </div>
      <div className="field">
        <span className="lbl">Les étapes (facultatif)</span>
        {[0, 1, 2, 3].map((k) => (
          <input key={k} type="text" aria-label={k === 3 ? 'Arrivée' : `Étape ${k + 1}`} value={steps[k] ?? ''} maxLength={60} autoComplete="off"
            placeholder={k === 3 ? 'Sommet' : `Camp ${k + 1}`} disabled={!!editing && k < editing.reached}
            onChange={(e) => setSteps((s) => s.map((x, i) => (i === k ? e.target.value : x)))} />
        ))}
      </div>
      <div className="actions">
        <button type="submit" className="btn primary" disabled={!name.trim()}>{editing ? 'Enregistrer' : 'Partir en cordée'}</button>
      </div>
      {editing && !editing.completedOn && (
        <div className="actions">
          <button type="button" className="btn danger" onClick={() => {
            if (!confirmDrop) { setConfirmDrop(true); return }
            api.act((d) => A.dropGoal(d, editing.id))
            api.close()
            api.toast(`${climber.name} redescend. L'objectif est abandonné.`)
          }}>{confirmDrop ? "Confirmer l'abandon" : "Abandonner l'objectif"}</button>
        </div>
      )}
    </form>
  )
}

export function TaskForm({ id }: { id?: string }) {
  const api = useApi()
  const editing = id ? api.data.tasks.find((t) => t.id === id) : undefined
  const [name, setName] = useState(editing?.name ?? '')
  const [urgent, setUrgent] = useState(editing?.urgent ?? false)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    if (editing) {
      api.act((d, ctx) => A.editTask(d, editing.id, { name, urgent }, ctx))
      api.open({ kind: 'tasks' })
      return
    }
    const { after } = api.act((d, ctx) => A.addTask(d, { name, urgent }, ctx))
    const t = after.tasks.at(-1)
    api.close()
    if (t) {
      setTimeout(() => api.scene()?.focusTask(t.id), 150)
      api.toast(urgent ? `Un orage se forme au-dessus de l'île : ${t.name}` : `Un mouton s'est égaré : ${t.name}`)
    }
  }
  return (
    <form onSubmit={submit}>
      <div className="field">
        <label htmlFor="tname">La tâche</label>
        <input id="tname" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Appeler le garage…" maxLength={80} autoComplete="off" required />
      </div>
      <div className="field">
        <div className="chips">
          <button type="button" aria-pressed={urgent} onClick={() => setUrgent((u) => !u)}>⚡ Urgente</button>
        </div>
        <small>Une tâche urgente devient un orage silencieux au-dessus de l'île.</small>
      </div>
      <div className="actions">
        <button type="submit" className="btn primary" disabled={!name.trim()}>{editing ? 'Enregistrer' : 'Ajouter'}</button>
      </div>
      {editing && (
        <div className="actions">
          <button type="button" className="btn danger" onClick={() => { api.act((d) => A.deleteTask(d, editing.id)); api.open({ kind: 'tasks' }) }}>Supprimer la tâche</button>
        </div>
      )}
    </form>
  )
}
