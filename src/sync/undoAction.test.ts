import { describe, expect, it } from 'vitest'
import { targetLabel, toStoredPayload, type AgentAction } from '../../supabase/functions/_shared/island.ts'
import { addGoal, addHabit, addTask, advanceGoal, completeTask, setHabitDone } from '../engine/actions.ts'
import { emptyData, type Context } from '../engine/model.ts'
import { applyAgentActions } from './applyActions.ts'
import { undoAgentAction } from './undoAction.ts'

// Le vrai moteur : ce que l'agent a fait doit se défaire exactement.
const at = (today: string, id = 'x'): Context => ({ today, now: `${today}T12:00:00Z`, newId: () => id })
const ctx = at('2027-01-01')
const row = (action: AgentAction) => ({ id: 'r', created_at: '', ...toStoredPayload(action) })

const start = () => {
  let d = addHabit(emptyData(ctx.today), { name: 'Lire', role: 'fermier', residentName: 'Lou', timesPerWeek: 7 }, at(ctx.today, 'h'))
  d = addGoal(d, { name: 'Marathon', months: 6 }, at(ctx.today, 'g'))
  d = addTask(d, { name: 'Poste' }, at(ctx.today, 't'))
  return addTask(d, { name: 'Impôts' }, at(ctx.today, 'fini'))
}
const sansDates = (v: unknown) => JSON.parse(JSON.stringify(v, (k, x: unknown) => (k === 'updatedAt' ? undefined : x))) as unknown

describe('undoAgentAction', () => {
  const event = start().chronicle[0]!.id
  const cases: [AgentAction, string][] = [
    [{ kind: 'set_habit_done', habitId: 'h', date: ctx.today, done: true }, 'Lire'],
    [{ kind: 'add_task', taskId: 'n', name: 'Pain', urgent: true }, 'Pain'],
    [{ kind: 'complete_task', taskId: 't' }, 'Poste'],
    [{ kind: 'reach_milestone', goalId: 'g' }, 'Marathon'],
    [{ kind: 'write_story', eventId: event, text: 'Lou arrive.' }, 'Lou arrive.'],
  ]
  it.each(cases)('défait %j', (action, label) => {
    const before = start()
    const { data, results } = applyAgentActions(before, [row(action)], ctx)
    expect(results[0]?.result).toBe('ok')
    expect(targetLabel(data, action)).toBe(label)
    const undone = undoAgentAction(data, row(action), ctx)
    expect(sansDates(undone)).toEqual(sansDates(before))
    expect(undoAgentAction(undone!, row(action), ctx)).toBeNull()
  })

  it('recoche une habitude décochée par l’agent', () => {
    const done = setHabitDone(start(), 'h', ctx.today, true, ctx)
    const action = row({ kind: 'set_habit_done', habitId: 'h', date: ctx.today, done: false })
    const { data } = applyAgentActions(done, [action], ctx)
    expect(undoAgentAction(data, action, ctx)?.habits[0]?.doneDates).toEqual([ctx.today])
  })

  it('ne touche ni un jour vécu, ni un sommet atteint, ni ce que Victor a changé', () => {
    const d = start()
    expect(undoAgentAction({ ...d, today: '2027-01-02' }, row({ kind: 'set_habit_done', habitId: 'h', date: ctx.today, done: true }), at('2027-01-02'))).toBeNull()
    const summit = [1, 2, 3, 4].reduce((x) => advanceGoal(x, 'g', ctx), d)
    expect(undoAgentAction(summit, row({ kind: 'reach_milestone', goalId: 'g' }), ctx)).toBeNull()
    expect(undoAgentAction(completeTask(d, 't', ctx), row({ kind: 'add_task', taskId: 't', name: 'Poste', urgent: false }), ctx)).toBeNull()
    expect(undoAgentAction(d, row({ kind: 'write_story', eventId: event, text: 'Autre' }), ctx)).toBeNull()
    expect(undoAgentAction(d, { id: 'r', created_at: '', kind: 'complete_task', payload: {} }, ctx)).toBeNull()
  })
})
