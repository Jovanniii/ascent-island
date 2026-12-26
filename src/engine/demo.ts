/**
 * Île de démonstration : trois habitants avec trois semaines d'histoire, deux cordées, trois tâches.
 * Sert au mode démo (adresse avec ?demo) et aux tests. Elle ne touche jamais aux vraies données.
 */
import { addDays } from './dates.ts'
import { addGoal, addHabit, addTask, advanceGoal, setHabitDone } from './actions.ts'
import { emptyData, type AppData, type Context } from './model.ts'
import { catchUp } from './world.ts'

export function demoData(ctx: Context): AppData {
  const start = addDays(ctx.today, -21)
  const at = (date: string): Context => ({ ...ctx, today: date })
  let d = emptyData(start)
  d = addHabit(d, { name: 'Marcher 20 min', role: 'fermier', residentName: 'Marius', timesPerWeek: 7 }, at(start))
  d = addHabit(d, { name: 'Cuisiner maison', role: 'boulangere', residentName: 'Rose', timesPerWeek: 5 }, at(start))
  d = addHabit(d, { name: 'Sport', role: 'skieur', residentName: 'Léo', timesPerWeek: 2 }, at(start))
  d = addGoal(d, { name: 'Courir un semi', months: 3 }, at(start))
  d = addGoal(d, { name: "Apprendre l'espagnol", months: 12 }, at(start))
  const [marius, rose, leo] = d.habits.map((h) => h.id) as [string, string, string]
  const [semi, espagnol] = d.goals.map((g) => g.id) as [string, string]
  // Marius est régulier, Rose décroche depuis une semaine, Léo fait son sport deux fois par semaine.
  for (let k = 21; k >= 1; k--) {
    const day = addDays(ctx.today, -k)
    d = catchUp(d, at(day))
    if (k % 6 !== 0) d = setHabitDone(d, marius, day, true, at(day))
    if (k > 7 ? k % 3 !== 0 : k === 5) d = setHabitDone(d, rose, day, true, at(day))
    if (k % 4 === 1) d = setHabitDone(d, leo, day, true, at(day))
    if (k === 14) d = advanceGoal(d, semi, at(day))
    if (k === 10) d = advanceGoal(d, espagnol, at(day))
    if (k === 4) d = advanceGoal(d, semi, at(day))
  }
  d = catchUp(d, ctx)
  d = addTask(d, { name: 'Appeler le garage' }, ctx)
  d = addTask(d, { name: 'Rendre le livre' }, ctx)
  d = addTask(d, { name: "Payer la facture d'électricité", urgent: true }, ctx)
  return { ...d, bank: Math.max(d.bank, 6.5), festGauge: 3, chronicleSeen: Math.max(0, d.chronicle.length - 6) }
}
