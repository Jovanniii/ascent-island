import { describe, expect, it } from 'vitest'
import { mergeIslands } from './merge.ts'
import { habit, island, task } from './testData.ts'

describe('mergeIslands', () => {
  it('garde la version la plus récente de chaque entité et réunit les nouvelles', () => {
    const local = island({
      habits: [habit('a', { forme: 80, updatedAt: '2026-12-26T10:00:00Z' }), habit('b', { updatedAt: '2026-12-26T09:00:00Z' })],
      tasks: [task('t1')],
    })
    const remote = island({
      habits: [habit('a', { forme: 50, updatedAt: '2026-12-26T08:00:00Z' }), habit('b', { forme: 10, updatedAt: '2026-12-26T11:00:00Z' }), habit('c')],
      tasks: [task('t2')],
    })
    const merged = mergeIslands(local, remote)
    expect(merged.habits.map((h) => [h.id, h.forme])).toEqual([['a', 80], ['b', 10], ['c', 70]])
    expect(merged.tasks.map((t) => t.id)).toEqual(['t1', 't2'])
  })

  it('réunit la chronique, triée par date, et garde les histoires écrites', () => {
    const local = island({ chronicle: [{ id: 'e1', date: '2026-12-24', kind: 'good' }, { id: 'e3', date: '2026-12-26', kind: 'bad' }] })
    const remote = island({
      chronicle: [{ id: 'e1', date: '2026-12-24', kind: 'good', text: 'Une belle récolte.' }, { id: 'e2', date: '2026-12-25', kind: 'world' }],
      chronicleSeen: 5,
    })
    const merged = mergeIslands(local, remote)
    expect(merged.chronicle.map((e) => e.id)).toEqual(['e1', 'e2', 'e3'])
    expect(merged.chronicle[0]?.text).toBe('Une belle récolte.')
    expect(merged.chronicleSeen).toBe(5)
    // Un texte déjà présent en local n'est pas écrasé.
    const again = mergeIslands(merged, { ...remote, chronicle: [{ id: 'e1', date: '2026-12-24', kind: 'good', text: 'Autre' }] })
    expect(again.chronicle[0]?.text).toBe('Une belle récolte.')
  })

  it('réunit les journées en gardant la meilleure part', () => {
    const local = island({ days: { '2026-12-24': { value: 0.5 }, '2026-12-25': { value: 1 } }, recoveredWeeks: ['2026-12-21'] })
    const remote = island({ days: { '2026-12-24': { value: 1, recovered: true }, '2026-12-23': { value: 0.2 } }, recoveredWeeks: ['2026-12-14', '2026-12-21'] })
    const merged = mergeIslands(local, remote)
    expect(merged.days).toEqual({ '2026-12-23': { value: 0.2 }, '2026-12-24': { value: 1, recovered: true }, '2026-12-25': { value: 1 } })
    expect(merged.recoveredWeeks).toEqual(['2026-12-14', '2026-12-21'])
  })

  it("suit l'appareil le plus avancé pour les valeurs globales, sauf les réglages", () => {
    const local = island({ today: '2026-12-25', bank: 3, settings: { sound: false } })
    const remote = island({ today: '2026-12-26', bank: 7, settings: { sound: true } })
    expect(mergeIslands(local, remote)).toMatchObject({ today: '2026-12-26', bank: 7, settings: { sound: false } })
    expect(mergeIslands(remote, local)).toMatchObject({ today: '2026-12-26', bank: 7, settings: { sound: true } })
  })
})
