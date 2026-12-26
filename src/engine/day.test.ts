import { describe, expect, it } from 'vitest'
import { bestStreak, dayValue, durationLabel, flameState, formatDays, isOk, streakEnding } from './day.ts'
import type { DayRecord } from './model.ts'

const full = { value: 1 }
describe('journée et flamme', () => {
  it('une journée est pleine dès 80 %', () => {
    expect(dayValue(0.8)).toBe(1)
    expect(dayValue(0.79)).toBe(0.79)
    expect(dayValue(0)).toBe(0)
  })

  it('compte une journée rattrapée comme réussie', () => {
    expect(isOk({ value: 0.2, recovered: true })).toBe(true)
    expect(isOk({ value: 0.5 })).toBe(false)
    expect(isOk(undefined)).toBe(false)
  })

  it('mesure la série et le record', () => {
    const days: Record<string, DayRecord> = { '2026-12-01': full, '2026-12-02': full, '2026-12-03': { value: 0.4 }, '2026-12-04': full }
    expect(streakEnding(days, '2026-12-02')).toBe(2)
    expect(streakEnding(days, '2026-12-04')).toBe(1)
    expect(bestStreak(days)).toBe(2)
    expect(bestStreak({ '2026-12-01': full, '2026-12-03': full })).toBe(1)
  })

  it('garde le feu quand hier était plein', () => {
    const days = { '2026-12-20': full, '2026-12-19': full }
    expect(flameState(days, '2026-12-21', 0, [])).toEqual({ state: 'feu', streak: 2, canRecover: false })
    expect(flameState(days, '2026-12-21', 1, []).streak).toBe(3)
  })

  it('passe sous la braise quand hier a manqué, une fois par semaine', () => {
    const days = { '2026-12-18': full, '2026-12-19': full, '2026-12-20': { value: 0.3 } }
    expect(flameState(days, '2026-12-21', 0, [])).toEqual({ state: 'braise', streak: 2, canRecover: true, missed: '2026-12-20' })
    // 2026-12-20 est un dimanche : sa semaine commence le lundi 14.
    expect(flameState(days, '2026-12-21', 0, ['2026-12-14']).state).toBe('eteint')
  })

  it('rallume la flamme avec une journée pleine', () => {
    expect(flameState({}, '2026-12-21', 1, [])).toEqual({ state: 'feu', streak: 1, canRecover: false })
    expect(flameState({}, '2026-12-21', 0.5, [])).toEqual({ state: 'eteint', streak: 0, canRecover: false })
  })

  it('écrit les durées et les jours en français', () => {
    expect([1, 3, 7, 14, 30, 45, 60, 90].map(durationLabel)).toEqual(['1 jour', '3 jours', '1 semaine', '2 semaines', '1 mois', '1 mois et demi', '2 mois', '3 mois'])
    expect(formatDays(2.54)).toBe('2,5 jours')
    expect(formatDays(1)).toBe('1 jour')
  })
})
