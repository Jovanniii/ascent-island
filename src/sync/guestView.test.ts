import { describe, expect, it } from 'vitest'
import { guestView } from '../../supabase/functions/_shared/island.ts'
import { demoData } from '../engine/demo.ts'
import { parseAppData } from '../storage/store.ts'
import { assignSlots, sceneView, visibleGoals } from '../ui/derive.ts'

let n = 0
const demo = demoData({ today: '2026-12-26', now: '2026-12-26T10:00:00Z', newId: () => `id${n++}` })

describe("l'île montrée à un visiteur", () => {
  it('se dessine comme la vraie, sans le nom des tâches', () => {
    const seen = parseAppData(JSON.parse(JSON.stringify(guestView({ ...demo }))))!
    const scene = (d: typeof demo) => sceneView(d, assignSlots(visibleGoals(d).map((g) => g.id), new Map()))
    const real = scene(demo)
    expect(scene(seen)).toEqual({ ...real, tasks: real.tasks.map((t) => ({ ...t, name: 'Une tâche' })) })
  })

  it('ne laisse sortir ni la chronique, ni les étapes, ni un champ inconnu', () => {
    const seen = guestView({
      ...demo,
      journal: 'secret',
      habits: [{ ...demo.habits[0], note: 'secret' }, { ...demo.habits[0], name: 'secret', archived: true }],
      goals: [{ ...demo.goals[0], milestones: ['secret', 'secret', 'secret', 'secret'] }],
      tasks: [{ id: 't', name: 'secret', urgent: true }, { id: 'u', name: 'secret', doneOn: '2026-12-25' }],
      chronicle: [{ id: 'e', text: 'secret' }],
    })
    expect(JSON.stringify(seen)).not.toContain('secret')
    expect(seen.tasks).toHaveLength(1)
    expect(seen).not.toHaveProperty('bank')
  })

  it('supporte une île incomplète', () => {
    expect(guestView({ habits: [{ id: 'h' }, null], tasks: 'x' })).toMatchObject({ habits: [{ id: 'h', doneDates: [] }], goals: [], tasks: [] })
  })

  it("montre l'île en vacances, sans donner les dates", () => {
    const vacation = { from: '2026-12-26', to: '2027-01-04', updatedAt: '' }
    const seen = guestView({ ...demo, vacation })
    expect((seen.habits as { paused: boolean }[]).every((h) => h.paused)).toBe(true)
    expect(JSON.stringify(seen)).not.toContain('2027-01-04')
    const planned = guestView({ ...demo, vacation: { ...vacation, from: '2026-12-30' } })
    expect((planned.habits as { paused: boolean }[]).some((h) => h.paused)).toBe(false)
  })
})
