/**
 * Habitants : une habitude = un habitant qui vit selon la régularité de Victor.
 * La forme (0 à 100) suit la part des séances faites sur les 7 derniers jours, rapportée au rythme voulu :
 * « piscine 2 fois par semaine » ne compte que 2 séances, les autres jours ne pèsent pas.
 */
import { addDays, startOfIsoWeek, daysBetween, type LocalDate } from './dates.ts'
import type { DayRecord, Habit } from './model.ts'

type Days = Record<LocalDate, DayRecord>

/** Seuils de niveau, en « jours d'habitude » cumulés. */
export const LEVELS = [0, 5, 14, 30, 50, 80] as const

export type MoodName = 'épanoui' | 'en forme' | 'fatigué' | 'mal en point' | 'mourant'
export const MOODS: readonly (readonly [number, MoodName, string])[] = [
  [80, 'épanoui', '#7be0a0'],
  [55, 'en forme', '#c8e870'],
  [30, 'fatigué', '#ffd46b'],
  [12, 'mal en point', '#ff9a5a'],
  [0, 'mourant', '#ff6b6b'],
]

export function mood(forme: number): { name: MoodName; color: string } {
  const m = MOODS.find((x) => forme >= x[0]) ?? MOODS[MOODS.length - 1]!
  return { name: m[1], color: m[2] }
}

/** 2 : va bien, 1 : fatigué, 0 : va mal. */
export const tierOf = (forme: number): 0 | 1 | 2 => (forme >= 55 ? 2 : forme >= 30 ? 1 : 0)

export const levelOf = (xp: number): number => LEVELS.filter((t) => xp >= t).length - 1

/** Jours d'habitude qui restent avant le niveau suivant (null au niveau maximal). */
export function xpToNextLevel(xp: number): number | null {
  const next = LEVELS[levelOf(xp) + 1]
  return next === undefined ? null : Math.ceil(next - xp)
}

export const isDoneOn = (h: Habit, date: LocalDate): boolean => h.doneDates.includes(date)

/** Séances faites entre deux jours inclus. */
export function doneBetween(h: Habit, from: LocalDate, to: LocalDate): number {
  return h.doneDates.filter((d) => from <= d && d <= to).length
}

/** Séances faites sur les 7 derniers jours (le jour donné compris). */
export const last7 = (h: Habit, date: LocalDate): number => doneBetween(h, addDays(date, -6), date)

/** Séances faites sur les 7 derniers jours vécus : les jours de vacances ne comptent pas. */
function last7Lived(h: Habit, date: LocalDate, days: Days): number {
  let done = 0
  let d = date
  for (let lived = 0; lived < 7; d = addDays(d, -1)) {
    if (days[d]?.vacation) continue
    lived++
    if (isDoneOn(h, d)) done++
  }
  return done
}

/** L'habitant peut-il vivre aujourd'hui (ni mort, ni en pause, ni parti) ? */
export const isActive = (h: Habit): boolean => !h.dead && !h.paused && !h.archived

export type ResidentChange = ['level', number] | ['up' | 'down', string] | ['death']

/**
 * Un jour qui passe pour un habitant : la forme et l'expérience évoluent selon ce qui a été fait.
 * Un jour de vacances ne fait jamais baisser la forme ; une séance faite quand même est un bonus.
 * Renvoie le nouvel état et ce qui a changé (pour la chronique).
 */
export function stepResident(h: Habit, date: LocalDate, days: Days = {}): { habit: Habit; changes: ResidentChange[] } {
  if (!isActive(h)) return { habit: h, changes: [] }
  const done = isDoneOn(h, date)
  const n: Habit = { ...h }
  const changes: ResidentChange[] = []
  if (done) {
    n.xp += 7 / h.timesPerWeek
    n.forme += 2
  }
  const ratio = Math.min(1.2, last7Lived(h, date, days) / h.timesPerWeek)
  const drift = days[date]?.vacation ? 0 : 12 * (ratio - 0.65)
  n.forme = Math.max(0, Math.min(100, n.forme + drift))
  const l0 = levelOf(h.xp)
  const l1 = levelOf(n.xp)
  if (l1 > l0) changes.push(['level', l1])
  const m0 = mood(h.forme).name
  const m1 = mood(n.forme).name
  if (m0 !== m1) changes.push([n.forme > h.forme ? 'up' : 'down', m1])
  if (n.forme <= 0) {
    n.dead = true
    n.deadOn = date
    changes.push(['death'])
  }
  return { habit: n, changes }
}

/**
 * Attendue ce jour-là : quotidienne, ou séance encore nécessaire pour tenir le rythme de la semaine.
 * Une semaine entamée par des vacances demande moins de séances.
 */
export function expectedOn(h: Habit, date: LocalDate, days: Days = {}): boolean {
  if (!isActive(h)) return false
  if (h.timesPerWeek >= 7) return true
  const monday = startOfIsoWeek(date)
  const doneBefore = date === monday ? 0 : doneBetween(h, monday, addDays(date, -1))
  const daysLeft = 7 - daysBetween(monday, date)
  let away = 0
  for (let d = monday; d < date; d = addDays(d, 1)) if (days[d]?.vacation) away++
  return Math.ceil((h.timesPerWeek * (7 - away)) / 7) - doneBefore >= daysLeft
}

/** Séances faites cette semaine (du lundi au jour donné). */
export const doneThisWeek = (h: Habit, date: LocalDate): number => doneBetween(h, startOfIsoWeek(date), date)

/**
 * Part de la journée faite : les habitudes attendues, plus celles faites en bonus.
 * Un jour où rien n'est attendu compte comme plein (repos mérité) ; sans aucun habitant, rien ne compte.
 */
export function dayScore(habits: readonly Habit[], date: LocalDate, days: Days = {}): number {
  const living = habits.filter(isActive)
  if (living.length === 0) return 0
  let total = 0
  let got = 0
  for (const h of living) {
    const done = isDoneOn(h, date)
    if (expectedOn(h, date, days) || done) {
      total++
      if (done) got++
    }
  }
  return total ? got / total : 1
}
