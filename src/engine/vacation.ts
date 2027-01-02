/**
 * Vacances de toute l'île : entre deux dates, personne ne dépérit et la flamme attend.
 * Un jour de vacances vécu est marqué dans `days` : la forme et la flamme sautent par-dessus.
 */
import { addDays, isLocalDate, type LocalDate } from './dates.ts'
import type { AppData, Context, Vacation } from './model.ts'

/** Au-delà, c'est une faute de frappe dans la date. */
export const MAX_VACATION_DAYS = 366

export const isAway = (data: Pick<AppData, 'vacation'>, date: LocalDate): boolean =>
  !!data.vacation && data.vacation.from <= date && date <= data.vacation.to

/** Vacances en cours ou à venir (des vacances finies ou annulées ne comptent plus). */
export const currentVacation = (data: AppData): Vacation | null =>
  data.vacation && data.vacation.from <= data.vacation.to && data.vacation.to >= data.today ? data.vacation : null

/** Pourquoi ces dates ne vont pas (null : elles vont). */
export function vacationProblem(data: AppData, from: LocalDate, to: LocalDate): 'date' | 'past' | 'order' | 'long' | null {
  if (!isLocalDate(from) || !isLocalDate(to)) return 'date'
  // Pendant des vacances, le premier jour est déjà vécu : il ne bouge plus.
  const start = isAway(data, data.today) ? data.vacation!.from : data.today
  if (from < start || to < data.today) return 'past'
  if (to < from) return 'order'
  return to > addDays(from, MAX_VACATION_DAYS) ? 'long' : null
}

/** Départ ou retour entre deux états de l'île, à raconter dans la chronique. */
export function vacationNews(before: boolean, after: boolean, date: LocalDate, ctx: Pick<Context, 'newId'>) {
  return before === after ? [] : [{ id: ctx.newId(), date, kind: after ? ('away' as const) : ('back' as const) }]
}
