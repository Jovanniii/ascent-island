/**
 * Application des actions déposées par l'agent IA, avec les fonctions du moteur.
 * Fonction pure : elle rend la nouvelle île et, pour chaque action, appliquée ou la raison du refus.
 */
import {
  parseStoredAction,
  type AgentAction,
  type StoredAgentAction,
} from '../../supabase/functions/_shared/island.ts'
import { addTask, advanceGoal, completeTask, setEventText, setHabitDone } from '../engine/actions.ts'
import type { AppData, Context } from '../engine/model.ts'
import { catchUp } from '../engine/world.ts'

export interface ActionResult {
  id: string
  /** « ok » ou la raison du refus, en quelques mots. */
  result: string
}

export interface ApplyOutcome {
  data: AppData
  results: ActionResult[]
}

function applyOne(data: AppData, action: AgentAction, ctx: Context): AppData | string {
  switch (action.kind) {
    case 'set_habit_done': {
      if (action.date < data.today) return 'jour déjà vécu par l’île'
      if (action.date > ctx.today) return 'jour dans le futur'
      // Un jour que l'île n'a pas encore vécu : elle le rattrape d'abord, puis l'action s'applique ce jour-là.
      const dayCtx: Context = { ...ctx, today: action.date }
      const lived = action.date > data.today ? catchUp(data, dayCtx) : data
      const next = setHabitDone(lived, action.habitId, action.date, action.done, dayCtx)
      return next === lived ? 'habitude introuvable ou déjà dans cet état' : next
    }
    case 'add_task': {
      if (data.tasks.some((t) => t.id === action.taskId)) return 'tâche déjà ajoutée'
      const next = addTask(data, { name: action.name, urgent: action.urgent }, { ...ctx, newId: () => action.taskId })
      return next === data ? 'tâche refusée' : next
    }
    case 'complete_task': {
      const next = completeTask(data, action.taskId, ctx)
      return next === data ? 'tâche introuvable ou déjà faite' : next
    }
    case 'reach_milestone': {
      const next = advanceGoal(data, action.goalId, ctx)
      return next === data ? 'objectif introuvable ou déjà atteint' : next
    }
    case 'write_story': {
      const next = setEventText(data, action.eventId, action.text)
      return next === data ? 'événement introuvable' : next
    }
  }
}

/** Date du jour d'une action datée, pour les ranger dans l'ordre où l'île les vit. */
const dayOf = (a: AgentAction, fallback: string): string => (a.kind === 'set_habit_done' ? a.date : fallback)

/**
 * Applique les actions dans l'ordre des jours (puis de dépôt), en faisant vivre à l'île les jours
 * intermédiaires, puis la fait vivre jusqu'à aujourd'hui.
 */
export function applyAgentActions(data: AppData, rows: StoredAgentAction[], ctx: Context): ApplyOutcome {
  const results: ActionResult[] = []
  const parsed: { row: StoredAgentAction; action: AgentAction }[] = []
  for (const row of rows) {
    const action = parseStoredAction(row)
    if (action) parsed.push({ row, action })
    else results.push({ id: row.id, result: 'action mal formée' })
  }
  // Les actions sans date (tâches, histoires…) passent au jour de l'île : elles ne la font pas avancer.
  const sorted = parsed
    .map((p, index) => ({ ...p, index, day: dayOf(p.action, data.today) }))
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.index - b.index))

  let current = data
  for (const { row, action } of sorted) {
    const next = applyOne(current, action, ctx)
    if (typeof next === 'string') results.push({ id: row.id, result: next })
    else {
      current = next
      results.push({ id: row.id, result: 'ok' })
    }
  }
  return { data: current.today < ctx.today ? catchUp(current, ctx) : current, results }
}
