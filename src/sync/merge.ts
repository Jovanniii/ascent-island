/**
 * Fusion de deux versions de l'île, quand deux appareils l'ont modifiée chacun de leur côté.
 * Fonction pure : chaque entité (habitude, objectif, tâche) garde sa version la plus récente
 * (updatedAt) ; la chronique et les journées sont réunies ; le reste suit l'appareil le plus avancé.
 */
import type { AppData, ChronicleEvent, Context, DayRecord } from '../engine/model.ts'
import { catchUp } from '../engine/world.ts'

interface Versioned {
  id: string
  updatedAt: string
}

function mergeById<T extends Versioned>(local: T[], remote: T[]): T[] {
  const result = new Map<string, T>()
  for (const item of local) result.set(item.id, item)
  for (const item of remote) {
    const mine = result.get(item.id)
    if (!mine || item.updatedAt > mine.updatedAt) result.set(item.id, item)
  }
  return [...result.values()]
}

function mergeChronicle(local: ChronicleEvent[], remote: ChronicleEvent[]): ChronicleEvent[] {
  const byId = new Map(local.map((e) => [e.id, e]))
  for (const e of remote) {
    const mine = byId.get(e.id)
    // Une histoire écrite (par l'agent) l'emporte sur le texte par défaut.
    if (!mine) byId.set(e.id, e)
    else if (!mine.text && e.text) byId.set(e.id, { ...mine, text: e.text })
  }
  // Tri stable par date : l'ordre d'arrivée est gardé dans une même journée.
  return [...byId.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

function mergeDays(local: Record<string, DayRecord>, remote: Record<string, DayRecord>): Record<string, DayRecord> {
  const days: Record<string, DayRecord> = { ...local }
  for (const [date, rec] of Object.entries(remote)) {
    const mine = days[date]
    if (!mine) days[date] = rec
    else {
      const recovered = mine.recovered || rec.recovered
      const vacation = mine.vacation || rec.vacation
      days[date] = { value: Math.max(mine.value, rec.value), ...(recovered ? { recovered: true } : {}), ...(vacation ? { vacation: true } : {}) }
    }
  }
  return days
}

const HARDSHIPS = new Set<ChronicleEvent['kind']>(['bad', 'worse', 'cross', 'world', 'death'])

/**
 * Un appareil a pu vivre des jours sans savoir que l'île était en vacances, et y perdre des habitants.
 * La vie des habitants suit alors l'appareil qui connaît les vacances ; les malheurs de l'autre n'ont pas eu lieu.
 */
function mergeAroundVacation(a: AppData, b: AppData, ctx: Context): AppData {
  const [knows, ignores] = (a.vacation?.updatedAt ?? '') > (b.vacation?.updatedAt ?? '') ? [a, b] : [b, a]
  const v = knows.vacation!
  const truth = catchUp(knows, ctx)
  const other = catchUp(ignores, ctx)
  const lives = new Map(truth.habits.map((h) => [h.id, h]))
  return {
    ...other,
    vacation: v,
    habits: other.habits.map((h) => {
      const t = lives.get(h.id)
      if (!t) return h
      const fixed = { ...h, forme: t.forme, xp: t.xp, dead: t.dead }
      delete fixed.deadOn
      return t.deadOn ? { ...fixed, deadOn: t.deadOn } : fixed
    }),
    days: mergeDays(other.days, truth.days),
    chronicle: other.chronicle.filter((e) => e.date < v.from || !HARDSHIPS.has(e.kind)),
  }
}

export function mergeIslands(mine: AppData, theirs: AppData, ctx: Context): AppData {
  let local = mine
  let remote = theirs
  const mineAt = mine.vacation?.updatedAt ?? ''
  const theirsAt = theirs.vacation?.updatedAt ?? ''
  if (mineAt !== theirsAt) {
    const newest = mineAt > theirsAt ? mine.vacation! : theirs.vacation!
    if (newest.from <= newest.to && newest.from < ctx.today) {
      const healed = mergeAroundVacation(mine, theirs, ctx)
      if (mineAt > theirsAt) [local, remote] = [catchUp(mine, ctx), healed]
      else [local, remote] = [healed, catchUp(theirs, ctx)]
    }
  }
  // L'appareil qui a vécu le plus de jours mène pour les valeurs globales (banque, jauge…).
  const leader = remote.today > local.today ? remote : local
  const vacation = mineAt > theirsAt ? mine.vacation : theirs.vacation
  return {
    ...leader,
    ...(vacation ? { vacation } : {}),
    settings: local.settings,
    habits: mergeById(local.habits, remote.habits),
    goals: mergeById(local.goals, remote.goals),
    tasks: mergeById(local.tasks, remote.tasks),
    days: mergeDays(local.days, remote.days),
    recoveredWeeks: [...new Set([...local.recoveredWeeks, ...remote.recoveredWeeks])].sort(),
    chronicle: mergeChronicle(local.chronicle, remote.chronicle),
    chronicleSeen: Math.max(local.chronicleSeen, remote.chronicleSeen),
  }
}
