/**
 * Ce que l'interface affiche, calculé à partir des données : libellés, état de la scène 3D.
 * Fonctions pures, testées.
 */
import { addDays, isoWeekday, startOfIsoWeek, type LocalDate } from '../engine/dates.ts'
import { climberOf, roleOf } from '../engine/catalog.ts'
import { flameState, type FlameState } from '../engine/day.ts'
import { activeGoals, finishedGoals, openTasks, residents, type AppData, type Habit } from '../engine/model.ts'
import { dayScore, isDoneOn, levelOf, mood } from '../engine/residents.ts'
import { todayValue } from '../engine/world.ts'
import { visitorToday } from '../engine/actions.ts'
import { isAway } from '../engine/vacation.ts'
import type { SceneView } from '../scene/runtime.js'

export const rhythmLabel = (n: number): string => (n >= 7 ? 'tous les jours' : `${n} fois par semaine`)

export function residentStatus(h: Habit, away = false): string {
  if (h.dead) return 'disparu'
  if (h.paused || away) return 'en vacances'
  return mood(h.forme).name
}

export const flameOf = (data: AppData): FlameState => flameState(data.days, data.today, todayValue(data), data.recoveredWeeks)

/** Date en toutes lettres : « Samedi 26 décembre ». */
export function longDate(d: LocalDate): string {
  const [y, m, day] = d.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, day, 12))
    .toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .replace(/^./, (c) => c.toUpperCase())
}

/** « 26 déc. » */
export function shortDate(d: LocalDate): string {
  const [y, m, day] = d.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, day, 12)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

export const dayNumber = (d: LocalDate): number => Number(d.slice(8, 10))

export interface DayCell {
  date: LocalDate
  cls: string
  /** Part faite, pour le remplissage en camembert (0 à 100). */
  pct: number
  label: string
}

/** Une case du calendrier : pleine, en partie, rattrapée, repos, aujourd'hui ou à venir. */
export function dayCell(data: AppData, date: LocalDate): DayCell {
  const t = data.today
  const away = isAway(data, date)
  if (date > t && away) return { date, cls: 'vac', pct: 0, label: 'vacances prévues' }
  if (date > t) return { date, cls: 'fut', pct: 0, label: 'à venir' }
  if (date === t) {
    const full = todayValue(data) >= 1
    if (away && !full) return { date, cls: 'vac now', pct: 0, label: "aujourd'hui, en vacances" }
    const sc = dayScore(data.habits, t, data.days)
    return { date, cls: full ? 'now ok' : 'now', pct: Math.round(sc * 100), label: `aujourd'hui, ${Math.round(sc * 100)} %` }
  }
  const h = data.days[date]
  if (!h) return { date, cls: 'none', pct: 0, label: 'pas de données' }
  if (h.recovered) return { date, cls: 'rec', pct: 100, label: 'rattrapée' }
  if (h.value >= 1) return { date, cls: 'ok', pct: 100, label: 'journée pleine' }
  if (h.vacation) return { date, cls: 'vac', pct: 0, label: 'vacances' }
  if (h.value > 0) return { date, cls: 'part', pct: Math.round(h.value * 100), label: `${Math.round(h.value * 100)} %` }
  return { date, cls: 'none', pct: 0, label: 'repos' }
}

export const weekDays = (data: AppData): LocalDate[] => {
  const monday = startOfIsoWeek(data.today)
  return [0, 1, 2, 3, 4, 5, 6].map((k) => addDays(monday, k))
}

/** Les 4 dernières semaines, du lundi au dimanche, la semaine en cours comprise. */
export const monthDays = (data: AppData): LocalDate[] => {
  const start = addDays(startOfIsoWeek(data.today), -21)
  return Array.from({ length: 28 }, (_, k) => addDays(start, k))
}

export const WEEK_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as const
export const weekdayLetter = (d: LocalDate) => WEEK_LETTERS[isoWeekday(d) - 1]!

/** Objectifs visibles sur l'île : en cours, ou atteints aujourd'hui (pour voir la cordée arriver). */
export const visibleGoals = (data: AppData) => data.goals.filter((g) => !g.completedOn || g.completedOn === data.today)

/** Attribue à chaque objectif visible un sommet libre (0 à 2), en gardant ceux déjà attribués. */
export function assignSlots(ids: readonly string[], previous: ReadonlyMap<string, number>): Map<string, number> {
  const slots = new Map<string, number>()
  for (const id of ids) {
    const s = previous.get(id)
    if (s !== undefined) slots.set(id, s)
  }
  for (const id of ids) {
    if (slots.has(id)) continue
    const used = new Set(slots.values())
    let s = 0
    while (used.has(s)) s++
    slots.set(id, s)
  }
  return slots
}

/** Décor de l'île : achats et embellissements, plus les récompenses des étapes franchies. */
export function islandItems(data: AppData): string[] {
  const items: string[] = []
  for (const [k, n] of Object.entries(data.owned)) for (let i = 0; i < n; i++) items.push(k)
  for (const g of data.goals) for (let k = 0; k < g.reached; k++) items.push(g.rewards[k]!)
  return items
}

export function sceneView(data: AppData, slots: ReadonlyMap<string, number>): SceneView {
  const f = flameOf(data)
  const visitor = visitorToday(data)
  const away = isAway(data, data.today)
  return {
    residents: residents(data).map((h) => {
      const m = mood(h.forme)
      return {
        id: h.id,
        role: h.role,
        name: h.name,
        who: h.residentName,
        color: roleOf(h.role).color,
        dotColor: h.dead ? '#8a8494' : h.paused || away ? '#8fb4ff' : m.color,
        status: h.dead ? '✝' : h.paused || away ? 'en vacances' : m.name,
        forme: h.forme,
        level: levelOf(h.xp),
        dead: h.dead,
        paused: h.paused || away,
        done: isDoneOn(h, data.today),
      }
    }),
    goals: visibleGoals(data).map((g) => ({ id: g.id, slot: slots.get(g.id) ?? 0, name: g.name, color: climberOf(g.climber).color, reached: g.reached })),
    tasks: openTasks(data).map((t) => ({ id: t.id, name: t.name, urgent: t.urgent })),
    items: islandItems(data),
    refugeColors: finishedGoals(data).map((g) => climberOf(g.climber).color),
    visitorColor: visitor ? climberOf(visitor.climber).color : null,
    flame: { state: f.state, streak: f.streak, full: todayValue(data) >= 1 },
  }
}

export { activeGoals }
