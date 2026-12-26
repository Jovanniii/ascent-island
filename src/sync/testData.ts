// Fabriques de données pour les tests de la synchro.
import { emptyData, type AppData, type Habit, type Task } from '../engine/model.ts'

export const habit = (id: string, over: Partial<Habit> = {}): Habit => ({
  id, name: id, role: 'fermier', residentName: id, timesPerWeek: 3, createdOn: '2026-12-01',
  updatedAt: '2026-12-01T00:00:00Z', doneDates: [], forme: 70, xp: 0, dead: false, paused: false, archived: false, ...over,
})

export const task = (id: string, over: Partial<Task> = {}): Task => ({
  id, name: id, urgent: false, createdOn: '2026-12-01', updatedAt: '2026-12-01T00:00:00Z', ...over,
})

export const island = (over: Partial<AppData> = {}): AppData => ({ ...emptyData('2026-12-26'), ...over })
