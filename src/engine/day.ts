/**
 * Journée, flamme de régularité et braise.
 * Une journée est pleine à 80 % des habitudes attendues, quel que soit leur nombre.
 */
import { addDays, startOfIsoWeek, type LocalDate } from './dates.ts'
import type { DayRecord } from './model.ts'

export const FULL = 0.8

/** Jours gagnés : 1 pour une journée pleine, sinon la part faite (arrondie au centième). */
export const dayValue = (score: number): number => (score >= FULL - 1e-9 ? 1 : Math.round(score * 100) / 100)

/** Une journée compte pour la flamme si elle est pleine ou rattrapée. */
export const isOk = (d: DayRecord | undefined): boolean => !!d && (d.value >= 1 || !!d.recovered)

/** Vacances sans journée pleine : la série passe par-dessus, sans grandir ni casser. */
const isSkipped = (d: DayRecord | undefined): boolean => !!d?.vacation && !isOk(d)

/** Longueur de la série qui se termine le jour donné. */
export function streakEnding(days: Record<LocalDate, DayRecord>, date: LocalDate): number {
  let n = 0
  let d = date
  while (isOk(days[d]) || isSkipped(days[d])) {
    if (isOk(days[d])) n++
    d = addDays(d, -1)
  }
  return n
}

export function bestStreak(days: Record<LocalDate, DayRecord>): number {
  let best = 0
  let run = 0
  let prev: LocalDate | null = null
  for (const d of Object.keys(days).sort()) {
    if (prev === null || addDays(prev, 1) !== d) run = 0
    if (isOk(days[d])) run++
    else if (!isSkipped(days[d])) run = 0
    best = Math.max(best, run)
    prev = d
  }
  return best
}

export type FlameState =
  | { state: 'feu'; streak: number; canRecover: false }
  | { state: 'braise'; streak: number; canRecover: true; missed: LocalDate }
  | { state: 'eteint'; streak: 0; canRecover: false }

/**
 * État de la flamme.
 * - feu : la série continue (aujourd'hui ne casse rien tant qu'il n'est pas fini).
 * - braise : hier n'a pas été plein, mais la série d'avant peut être sauvée par un rattrapage
 *   (le lendemain seulement, une fois par semaine, et seulement s'il y a une série à sauver).
 * - eteint : pas de série en cours ; la prochaine journée pleine rallume la flamme.
 */
export function flameState(
  days: Record<LocalDate, DayRecord>,
  today: LocalDate,
  todayValue: number,
  recoveredWeeks: readonly LocalDate[],
): FlameState {
  // « Hier » est le dernier jour vécu : on retrouve sa flamme en rentrant de vacances.
  let yesterday = addDays(today, -1)
  while (isSkipped(days[yesterday])) yesterday = addDays(yesterday, -1)
  const full = todayValue >= 1
  if (isOk(days[yesterday])) {
    return { state: 'feu', streak: streakEnding(days, yesterday) + (full ? 1 : 0), canRecover: false }
  }
  const saved = streakEnding(days, addDays(yesterday, -1))
  if (days[yesterday] && saved > 0 && !recoveredWeeks.includes(startOfIsoWeek(yesterday))) {
    return { state: 'braise', streak: saved, canRecover: true, missed: yesterday }
  }
  return full ? { state: 'feu', streak: 1, canRecover: false } : { state: 'eteint', streak: 0, canRecover: false }
}

/** Durée lisible d'un prix en jours. */
export function durationLabel(d: number): string {
  if (d === 7) return '1 semaine'
  if (d === 14) return '2 semaines'
  if (d === 30) return '1 mois'
  if (d === 45) return '1 mois et demi'
  if (d % 30 === 0) return `${d / 30} mois`
  return `${d} jour${d > 1 ? 's' : ''}`
}

/** « 2,5 jours » */
export function formatDays(x: number): string {
  const r = Math.round(x * 10) / 10
  return `${r.toLocaleString('fr-FR')} jour${r >= 2 ? 's' : ''}`
}
