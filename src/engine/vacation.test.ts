import { describe, expect, it } from 'vitest'
import { addHabit, endVacation, setHabitDone, setPaused, setVacation } from './actions.ts'
import { addDays } from './dates.ts'
import { bestStreak, flameState } from './day.ts'
import { emptyData, type AppData } from './model.ts'
import { expectedOn } from './residents.ts'
import { testCtx } from './testing.ts'
import { currentVacation, isAway, vacationProblem } from './vacation.ts'
import { catchUp, storyText, storyTone, todayValue } from './world.ts'

const START = '2026-12-21'
const ctx = testCtx(START)
const island = (timesPerWeek = 7): AppData =>
  addHabit(emptyData(START), { name: 'Marcher', role: 'fermier', residentName: 'Marius', timesPerWeek }, ctx)

/** Coche l'habitude chaque jour, de `data.today` jusqu'à la veille de `until`. */
function regular(data: AppData, until: string): AppData {
  let d = data
  while (d.today < until) {
    const day = testCtx(d.today)
    d = setHabitDone(d, d.habits[0]!.id, d.today, true, day)
    d = catchUp(d, testCtx(addDays(d.today, 1)))
  }
  return d
}
const flame = (d: AppData) => flameState(d.days, d.today, todayValue(d), d.recoveredWeeks)

describe("vacances de toute l'île", () => {
  it('laisse la forme, la flamme et la réserve intactes pendant un mois', () => {
    const before = regular(island(), '2026-12-28')
    const left = setVacation(before, '2026-12-28', '2027-01-27', testCtx('2026-12-28'))
    const back = catchUp(left, testCtx('2027-01-28'))
    expect(back.habits[0]!.forme).toBe(before.habits[0]!.forme)
    expect(back.bank).toBe(before.bank)
    expect(back.festGauge).toBe(before.festGauge)
    expect(flame(back)).toMatchObject({ state: 'feu', streak: 7 })
    expect(bestStreak(back.days)).toBe(7)
    expect(back.chronicle.filter((e) => e.date >= '2026-12-28').map((e) => e.kind)).toEqual(['away', 'back'])
  })

  it('reprend sans punir : un habitant fragile remonte dès les premiers jours réguliers', () => {
    const before = regular(island(), '2026-12-28')
    const fragile = { ...before, habits: [{ ...before.habits[0]!, forme: 6 }] }
    const left = setVacation(fragile, '2026-12-28', '2027-01-10', testCtx('2026-12-28'))
    const d = regular(catchUp(left, testCtx('2027-01-11')), '2027-01-15')
    expect(d.habits[0]!.dead).toBe(false)
    expect(d.habits[0]!.forme).toBeGreaterThan(6)
    expect(flame(d).streak).toBe(11)
  })

  it('part le jour prévu, et la vie reprend le lendemain du retour', () => {
    const d = setVacation(island(), '2026-12-23', '2026-12-25', ctx)
    expect(isAway(d, d.today)).toBe(false)
    const after = catchUp(d, testCtx('2026-12-28'))
    expect(after.days['2026-12-22']).toEqual({ value: 0 })
    expect(after.days['2026-12-23']).toEqual({ value: 0, vacation: true })
    expect(after.days['2026-12-26']).toEqual({ value: 0 })
    expect(after.chronicle.filter((e) => e.kind === 'away' || e.kind === 'back').map((e) => [e.kind, e.date])).toEqual([['away', '2026-12-23'], ['back', '2026-12-26']])
    expect(currentVacation(after)).toBeNull()
  })

  it('compte en bonus une habitude faite en vacances', () => {
    let d = setVacation(island(), START, '2026-12-27', ctx)
    expect(todayValue(d)).toBe(0)
    d = setHabitDone(d, d.habits[0]!.id, START, true, ctx)
    expect(todayValue(d)).toBe(1)
    const next = catchUp(d, testCtx('2026-12-22'))
    expect(next.habits[0]).toMatchObject({ xp: 1, forme: 67 })
    expect(next.bank).toBe(1)
    expect(flame(next).streak).toBe(1)
  })

  it("ne donne rien pour une habitude hebdomadaire qui n'a pas été faite", () => {
    const d = catchUp(setVacation(island(2), START, '2026-12-27', ctx), testCtx('2026-12-28'))
    expect(d.bank).toBe(0)
    expect(bestStreak(d.days)).toBe(0)
  })

  it('garde la braise pour le retour', () => {
    let d = regular(island(), '2026-12-24')
    d = catchUp(d, testCtx('2026-12-25'))
    d = catchUp(setVacation(d, '2026-12-25', '2027-01-03', testCtx('2026-12-25')), testCtx('2027-01-04'))
    expect(flame(d)).toMatchObject({ state: 'braise', streak: 3, missed: '2026-12-24' })
  })

  it('demande moins de séances la semaine du retour', () => {
    // Retour le samedi 2 janvier 2027 : une séance suffit, le dimanche au plus tard.
    const d = catchUp(setVacation(island(3), START, '2027-01-01', ctx), testCtx('2027-01-02'))
    expect(expectedOn(d.habits[0]!, '2027-01-02', d.days)).toBe(false)
    expect(expectedOn(d.habits[0]!, '2027-01-03', d.days)).toBe(true)
  })

  it('change les dates sans déplacer un départ déjà vécu, et refuse les dates impossibles', () => {
    const away = catchUp(setVacation(island(), START, '2026-12-27', ctx), testCtx('2026-12-23'))
    const longer = setVacation(away, '2026-12-23', '2027-01-02', testCtx('2026-12-23'))
    expect(longer.vacation).toMatchObject({ from: START, to: '2027-01-02' })
    expect(longer.chronicle).toEqual(away.chronicle)
    const d = island()
    expect(vacationProblem(d, '', START)).toBe('date')
    expect(vacationProblem(d, '2026-12-20', START)).toBe('past')
    expect(vacationProblem(d, '2026-12-25', '2026-12-24')).toBe('order')
    expect(vacationProblem(d, START, '2036-12-21')).toBe('long')
    expect(setVacation(d, '2026-12-25', '2026-12-24', ctx)).toBe(d)
  })

  it('rentre plus tôt, ou annule avant le départ', () => {
    const away = catchUp(setVacation(island(), START, '2026-12-31', ctx), testCtx('2026-12-24'))
    const back = endVacation(away, testCtx('2026-12-24'))
    expect(isAway(back, '2026-12-24')).toBe(false)
    expect(isAway(back, '2026-12-23')).toBe(true)
    expect(back.chronicle.at(-1)?.kind).toBe('back')
    const planned = setVacation(island(), '2026-12-25', '2026-12-31', ctx)
    const cancelled = endVacation(planned, ctx)
    expect(currentVacation(cancelled)).toBeNull()
    expect(isAway(cancelled, '2026-12-25')).toBe(false)
    expect(endVacation(cancelled, ctx)).toBe(cancelled)
    expect(cancelled.chronicle).toEqual(planned.chronicle)
  })

  it('laisse en pause un habitant qui y était déjà', () => {
    let d = island()
    d = setPaused(d, d.habits[0]!.id, true, ctx)
    d = catchUp(setVacation(d, START, '2026-12-27', ctx), testCtx('2026-12-28'))
    expect(d.habits[0]!.paused).toBe(true)
  })

  it('raconte le départ et le retour', () => {
    const d = island()
    expect(storyText({ id: 'x', date: START, kind: 'away' }, d)).toContain('vacances')
    expect(storyText({ id: 'x', date: START, kind: 'back' }, d)).toContain('rentré')
    expect(storyTone({ id: 'x', date: START, kind: 'back' })).toBe('up')
  })
})
