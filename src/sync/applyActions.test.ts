import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toStoredPayload, type AgentAction, type StoredAgentAction } from '../../supabase/functions/_shared/island.ts'
import type { AppData, Context } from '../engine/model.ts'
import { habit, island, task } from './testData.ts'

// Le moteur est simulé : ces tests vérifient l'ordre et les refus, pas les règles de l'île.
const calls: string[] = []
vi.mock('../engine/world.ts', () => ({
  catchUp: (data: AppData, ctx: Context) => {
    calls.push(`catchUp→${ctx.today}`)
    return { ...data, today: ctx.today }
  },
}))
vi.mock('../engine/actions.ts', () => ({
  setHabitDone: (data: AppData, id: string, date: string, done: boolean, ctx: Context) => {
    calls.push(`habit ${id} ${date} ${done} @${ctx.today}`)
    const h = data.habits.find((x) => x.id === id)
    if (!h || date !== data.today) return data
    return { ...data, habits: data.habits.map((x) => (x.id === id ? { ...x, doneDates: done ? [...x.doneDates, date] : [] } : x)) }
  },
  addTask: (data: AppData, input: { name: string; urgent?: boolean }, ctx: Context) =>
    input.name === 'interdit' ? data : { ...data, tasks: [...data.tasks, task(ctx.newId(), { name: input.name, urgent: !!input.urgent })] },
  completeTask: (data: AppData, id: string, ctx: Context) =>
    data.tasks.some((t) => t.id === id && !t.doneOn)
      ? { ...data, tasks: data.tasks.map((t) => (t.id === id ? { ...t, doneOn: ctx.today } : t)) }
      : data,
  advanceGoal: (data: AppData, id: string) => (data.goals.some((g) => g.id === id) ? { ...data, bank: data.bank + 1 } : data),
  setEventText: (data: AppData, id: string, text: string) =>
    data.chronicle.some((e) => e.id === id) ? { ...data, chronicle: data.chronicle.map((e) => (e.id === id ? { ...e, text } : e)) } : data,
}))

const { applyAgentActions } = await import('./applyActions.ts')

let n = 0
const row = (action: AgentAction): StoredAgentAction => ({ id: `r${++n}`, created_at: '', ...toStoredPayload(action) })
const ctx: Context = { today: '2026-12-26', now: '2026-12-26T12:00:00Z', newId: () => 'nouvel-id' }

beforeEach(() => {
  calls.length = 0
})

describe('applyAgentActions', () => {
  it("coche une habitude aujourd'hui", () => {
    const { data, results } = applyAgentActions(island({ habits: [habit('h')] }), [row({ kind: 'set_habit_done', habitId: 'h', date: '2026-12-26', done: true })], ctx)
    expect(data.habits[0]?.doneDates).toEqual(['2026-12-26'])
    expect(results.map((r) => r.result)).toEqual(['ok'])
    expect(calls).toEqual(['habit h 2026-12-26 true @2026-12-26'])
  })

  it("fait vivre à l'île les jours manquants, dans l'ordre des dates", () => {
    const start = island({ today: '2026-12-23', habits: [habit('h')] })
    const rows = [
      row({ kind: 'set_habit_done', habitId: 'h', date: '2026-12-25', done: true }),
      row({ kind: 'add_task', taskId: 't', name: 'Pain', urgent: false }),
      row({ kind: 'set_habit_done', habitId: 'h', date: '2026-12-24', done: true }),
    ]
    const { data, results } = applyAgentActions(start, rows, ctx)
    expect(calls).toEqual([
      'catchUp→2026-12-24',
      'habit h 2026-12-24 true @2026-12-24',
      'catchUp→2026-12-25',
      'habit h 2026-12-25 true @2026-12-25',
      'catchUp→2026-12-26',
    ])
    expect(data.today).toBe('2026-12-26')
    expect(data.tasks.map((t) => t.id)).toEqual(['t'])
    expect(results.every((r) => r.result === 'ok')).toBe(true)
  })

  it('refuse les jours figés, futurs, et les cibles introuvables', () => {
    const start = island({ habits: [habit('h')], tasks: [task('t', { doneOn: '2026-12-20' })] })
    const rows = [
      row({ kind: 'set_habit_done', habitId: 'h', date: '2026-12-25', done: true }),
      row({ kind: 'set_habit_done', habitId: 'h', date: '2026-12-27', done: true }),
      row({ kind: 'set_habit_done', habitId: 'inconnu', date: '2026-12-26', done: true }),
      row({ kind: 'complete_task', taskId: 't' }),
      row({ kind: 'reach_milestone', goalId: 'g' }),
      row({ kind: 'write_story', eventId: 'e', text: 'Il était une fois' }),
      row({ kind: 'add_task', taskId: 'x', name: 'interdit', urgent: false }),
    ]
    const { data, results } = applyAgentActions(start, rows, ctx)
    expect(data).toBe(start)
    expect(results.map((r) => r.result)).toEqual([
      'jour déjà vécu par l’île',
      'habitude introuvable ou déjà dans cet état',
      'tâche introuvable ou déjà faite',
      'objectif introuvable ou déjà atteint',
      'événement introuvable',
      'tâche refusée',
      'jour dans le futur',
    ])
  })

  it("n'ajoute pas deux fois la même tâche et garde l'identifiant donné par l'agent", () => {
    const action = { kind: 'add_task', taskId: 'dot-1', name: 'Pain', urgent: true } as const
    const once = applyAgentActions(island(), [row(action)], ctx).data
    expect(once.tasks).toMatchObject([{ id: 'dot-1', urgent: true }])
    const twice = applyAgentActions(once, [row(action)], ctx)
    expect(twice.results[0]?.result).toBe('tâche déjà ajoutée')
  })

  it('applique les autres actions', () => {
    const start = island({
      tasks: [task('t')],
      goals: [{ id: 'g', name: 'Semi', climber: 'nina', months: 3, milestones: ['a', 'b', 'c', 'd'], reached: 0, rewards: ['', '', '', ''], createdOn: '2026-12-01', updatedAt: '' }],
      chronicle: [{ id: 'e', date: '2026-12-25', kind: 'good' }],
    })
    const { data, results } = applyAgentActions(
      start,
      [row({ kind: 'complete_task', taskId: 't' }), row({ kind: 'reach_milestone', goalId: 'g' }), row({ kind: 'write_story', eventId: 'e', text: 'Récolte.' })],
      ctx,
    )
    expect(results.map((r) => r.result)).toEqual(['ok', 'ok', 'ok'])
    expect(data.tasks[0]?.doneOn).toBe('2026-12-26')
    expect(data.bank).toBe(1)
    expect(data.chronicle[0]?.text).toBe('Récolte.')
  })

  it('signale une action mal formée', () => {
    const bad = { id: 'x', kind: 'complete_task', payload: {}, created_at: '' } as StoredAgentAction
    expect(applyAgentActions(island(), [bad], ctx).results).toEqual([{ id: 'x', result: 'action mal formée' }])
  })
})
