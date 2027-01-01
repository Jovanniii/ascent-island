/**
 * Annule dans l'île une action déposée par un agent et déjà appliquée, avec les fonctions du moteur.
 * Fonction pure : elle rend la nouvelle île, ou null s'il n'y a plus rien à annuler (jour vécu,
 * sommet atteint, ou changé depuis par Victor).
 */
import { parseStoredAction, type StoredAgentAction } from '../../supabase/functions/_shared/island.ts'
import { deleteTask, reopenTask, setEventText, setHabitDone, undoGoalStep } from '../engine/actions.ts'
import type { AppData, Context } from '../engine/model.ts'

export function undoAgentAction(data: AppData, row: StoredAgentAction, ctx: Context): AppData | null {
  const action = parseStoredAction(row)
  const undo = (): AppData => {
    switch (action?.kind) {
      case 'set_habit_done':
        return setHabitDone(data, action.habitId, action.date, !action.done, ctx)
      case 'add_task':
        return data.tasks.some((t) => t.id === action.taskId && !t.doneOn) ? deleteTask(data, action.taskId) : data
      case 'complete_task':
        return data.tasks.some((t) => t.id === action.taskId && t.doneOn) ? reopenTask(data, action.taskId, ctx) : data
      case 'reach_milestone':
        return undoGoalStep(data, action.goalId, ctx)
      case 'write_story':
        return data.chronicle.some((e) => e.id === action.eventId && e.text === action.text) ? setEventText(data, action.eventId, '') : data
      default:
        return data
    }
  }
  const next = undo()
  return next === data ? null : next
}
