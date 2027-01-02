/** Mettre toute l'île en vacances, changer les dates ou rentrer plus tôt. */
import { useState, type FormEvent } from 'react'
import * as A from '../engine/actions.ts'
import { addDays } from '../engine/dates.ts'
import { currentVacation, isAway, vacationProblem } from '../engine/vacation.ts'
import { useApi } from './context.ts'
import { shortDate } from './derive.ts'

const PROBLEMS = {
  date: 'Choisis les deux dates.',
  past: 'Ces jours sont déjà passés.',
  order: 'Le retour est avant le départ.',
  long: "C'est plus d'un an : vérifie les dates.",
}

export function VacationForm() {
  const api = useApi()
  const { data } = api
  const planned = currentVacation(data)
  const away = isAway(data, data.today)
  const [from, setFrom] = useState(planned?.from ?? data.today)
  const [to, setTo] = useState(planned?.to ?? addDays(data.today, 7))
  const problem = vacationProblem(data, from, to)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (problem) return
    const { after } = api.act((d, ctx) => A.setVacation(d, from, to, ctx))
    api.close()
    api.toast({ text: isAway(after, after.today) ? `L'île est en vacances jusqu'au ${shortDate(to)}` : `L'île partira en vacances le ${shortDate(from)}`, ms: 3200 })
  }
  const stop = () => {
    api.act((d, ctx) => A.endVacation(d, ctx))
    api.close()
    api.toast(away ? "Bon retour ! L'île reprend aujourd'hui" : 'Vacances annulées')
  }

  return (
    <form onSubmit={submit}>
      <p className="lead">Pendant les vacances, personne ne dépérit et ta flamme attend ton retour. Une habitude faite quand même compte en bonus.</p>
      {away ? (
        <p className="lead"><strong>Partis depuis le {shortDate(from)}.</strong></p>
      ) : (
        <div className="field">
          <label htmlFor="vac-from">Premier jour</label>
          <input id="vac-from" type="date" required min={data.today} value={from} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value) }} />
        </div>
      )}
      <div className="field">
        <label htmlFor="vac-to">Dernier jour</label>
        <input id="vac-to" type="date" required min={from > data.today ? from : data.today} value={to} onChange={(e) => setTo(e.target.value)} />
        {problem && <small role="alert">{PROBLEMS[problem]}</small>}
      </div>
      <div className="actions">
        {planned && <button className="btn" type="button" onClick={stop}>{away ? 'Je suis rentré' : 'Annuler'}</button>}
        <button className="btn primary" type="submit" disabled={!!problem}>{planned ? 'Changer les dates' : 'Partir en vacances'}</button>
      </div>
    </form>
  )
}
