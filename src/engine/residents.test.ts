import { describe, expect, it } from 'vitest'
import type { Habit } from './model.ts'
import { dayScore, doneThisWeek, expectedOn, last7, levelOf, mood, stepResident, tierOf, xpToNextLevel } from './residents.ts'

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h', name: 'Sport', role: 'skieur', residentName: 'Léo', timesPerWeek: 7, createdOn: '2026-12-01', updatedAt: '',
  doneDates: [], forme: 60, xp: 0, dead: false, paused: false, archived: false, ...over,
})

describe('habitants', () => {
  it('donne une humeur, un palier et un niveau', () => {
    expect(mood(90).name).toBe('épanoui')
    expect(mood(5).name).toBe('mourant')
    expect([60, 40, 10].map(tierOf)).toEqual([2, 1, 0])
    expect([0, 5, 13.9, 80, 500].map(levelOf)).toEqual([0, 1, 1, 5, 5])
    expect(xpToNextLevel(3)).toBe(2)
    expect(xpToNextLevel(80)).toBeNull()
  })

  it('prospère quand le rythme est tenu', () => {
    const h = habit({ doneDates: ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21'] })
    const { habit: n } = stepResident(h, '2026-12-21')
    expect(n.forme).toBeGreaterThan(h.forme)
    expect(n.xp).toBe(1)
  })

  it("ne compte que les séances voulues pour un rythme hebdomadaire", () => {
    const h = habit({ timesPerWeek: 2, doneDates: ['2026-12-16', '2026-12-20'] })
    expect(last7(h, '2026-12-21')).toBe(2)
    expect(stepResident(h, '2026-12-21').habit.forme).toBeGreaterThan(60)
    expect(stepResident(h, '2026-12-20').habit.xp).toBe(3.5)
  })

  it('décline, puis meurt quand la forme tombe à zéro', () => {
    const { habit: n, changes } = stepResident(habit({ forme: 5 }), '2026-12-21')
    expect(n.dead).toBe(true)
    expect(n.deadOn).toBe('2026-12-21')
    expect(changes).toContainEqual(['death'])
    expect(stepResident(habit({ forme: 14 }), '2026-12-21').changes).toContainEqual(['down', 'mourant'])
  })

  it('signale les changements de niveau', () => {
    const { changes } = stepResident(habit({ xp: 4.5, doneDates: ['2026-12-21'] }), '2026-12-21')
    expect(changes).toContainEqual(['level', 1])
  })

  it("laisse tranquille un habitant en pause, mort ou parti", () => {
    for (const h of [habit({ paused: true }), habit({ dead: true }), habit({ archived: true })]) {
      expect(stepResident(h, '2026-12-21').habit).toBe(h)
      expect(expectedOn(h, '2026-12-21')).toBe(false)
    }
  })

  it("n'attend une habitude hebdomadaire que si elle est nécessaire pour tenir le rythme", () => {
    // Semaine du lundi 14 au dimanche 20 décembre 2026.
    const h = habit({ timesPerWeek: 2 })
    expect(expectedOn(h, '2026-12-14')).toBe(false)
    expect(expectedOn(h, '2026-12-19')).toBe(true)
    const done = habit({ timesPerWeek: 2, doneDates: ['2026-12-14', '2026-12-15'] })
    expect(expectedOn(done, '2026-12-19')).toBe(false)
    expect(doneThisWeek(done, '2026-12-16')).toBe(2)
    expect(expectedOn(habit(), '2026-12-14')).toBe(true)
  })

  it('calcule la part de la journée, bonus compris', () => {
    const a = habit({ id: 'a', doneDates: ['2026-12-14'] })
    const b = habit({ id: 'b' })
    const weekly = habit({ id: 'c', timesPerWeek: 1, doneDates: ['2026-12-14'] })
    expect(dayScore([a, b], '2026-12-14')).toBe(0.5)
    expect(dayScore([a, b, weekly], '2026-12-14')).toBeCloseTo(2 / 3)
    expect(dayScore([habit({ timesPerWeek: 1 })], '2026-12-14')).toBe(1)
    expect(dayScore([], '2026-12-14')).toBe(0)
  })
})
