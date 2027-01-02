/**
 * Actions : tout ce que Victor (ou son agent) peut faire sur l'île.
 * Fonctions pures : elles reçoivent les données et renvoient de nouvelles données, sans rien modifier.
 * Une action impossible renvoie les données telles quelles.
 */
import { addDays, startOfIsoWeek, type LocalDate } from './dates.ts'
import { CLIMBERS, defaultRewards, FESTS, MAX_ACTIVE_GOALS, ROLES, SHOP } from './catalog.ts'
import { flameState } from './day.ts'
import type { AppData, ChronicleEvent, ClimberId, Context, Goal, Habit, Id, RoleId, Task } from './model.ts'
import { activeGoals, residents } from './model.ts'
import { isAway, currentVacation, vacationNews, vacationProblem } from './vacation.ts'
import { appendEvents, todayValue } from './world.ts'

type EventInput = Omit<ChronicleEvent, 'id' | 'date'>
const withEvent = (data: AppData, ctx: Context, e: EventInput): AppData =>
  appendEvents(data, [{ id: ctx.newId(), date: ctx.today, ...e }])

const clampInt = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)))
const clean = (s: string) => s.trim().replace(/\s+/g, ' ').slice(0, 80)

function updateHabit(data: AppData, id: Id, ctx: Context, f: (h: Habit) => Habit): AppData {
  return { ...data, habits: data.habits.map((h) => (h.id === id ? { ...f(h), updatedAt: ctx.now } : h)) }
}

/* ---------- habitudes et habitants ---------- */

/** Métiers encore libres : un seul habitant par métier, chacun a son domaine sur l'île. */
export const freeRoles = (data: AppData): RoleId[] => {
  const taken = new Set(residents(data).map((h) => h.role))
  return ROLES.map((r) => r.id).filter((id) => !taken.has(id))
}

export interface HabitInput {
  name: string
  role: RoleId
  residentName: string
  timesPerWeek: number
}

export function addHabit(data: AppData, input: HabitInput, ctx: Context): AppData {
  const name = clean(input.name)
  if (!name || !freeRoles(data).includes(input.role)) return data
  const habit: Habit = {
    id: ctx.newId(),
    name,
    role: input.role,
    residentName: clean(input.residentName) || (ROLES.find((r) => r.id === input.role)?.defaultName ?? 'Sans nom'),
    timesPerWeek: clampInt(input.timesPerWeek, 1, 7),
    createdOn: ctx.today,
    updatedAt: ctx.now,
    doneDates: [],
    // Un nouvel habitant arrive en forme, mais pas encore épanoui.
    forme: 65,
    xp: 0,
    dead: false,
    paused: false,
    archived: false,
  }
  return withEvent({ ...data, habits: [...data.habits, habit] }, ctx, { kind: 'arrival', habitId: habit.id })
}

/** Change le nom, le prénom ou le rythme (pas le métier : le domaine reste où il est). */
export function editHabit(data: AppData, id: Id, input: Partial<Omit<HabitInput, 'role'>>, ctx: Context): AppData {
  return updateHabit(data, id, ctx, (h) => ({
    ...h,
    name: input.name !== undefined ? clean(input.name) || h.name : h.name,
    residentName: input.residentName !== undefined ? clean(input.residentName) || h.residentName : h.residentName,
    timesPerWeek: input.timesPerWeek !== undefined ? clampInt(input.timesPerWeek, 1, 7) : h.timesPerWeek,
  }))
}

/** Retire l'habitude : l'habitant quitte l'île, ses histoires restent dans la chronique. */
export function archiveHabit(data: AppData, id: Id, ctx: Context): AppData {
  const h = data.habits.find((x) => x.id === id)
  if (!h || h.archived) return data
  return withEvent(updateHabit(data, id, ctx, (x) => ({ ...x, archived: true })), ctx, { kind: 'departure', habitId: id })
}

/**
 * Coche ou décoche une habitude un jour donné (aujourd'hui pour l'appli ; l'agent peut viser un autre jour).
 * Un habitant mort ne peut pas être coché ; cocher un habitant en pause le fait revenir de vacances.
 * Les jours futurs et les jours déjà vécus par l'île (avant `data.today`) ne changent plus la forme :
 * seul le jour en cours est accepté.
 */
export function setHabitDone(data: AppData, id: Id, date: LocalDate, done: boolean, ctx: Context): AppData {
  const h = data.habits.find((x) => x.id === id)
  if (!h || h.dead || h.archived || date !== data.today) return data
  const has = h.doneDates.includes(date)
  if (has === done) return data
  const doneDates = done ? [...h.doneDates, date].sort() : h.doneDates.filter((d) => d !== date)
  const next = updateHabit(data, id, ctx, (x) => ({ ...x, doneDates, paused: done ? false : x.paused }))
  return done && h.paused ? withEvent(next, ctx, { kind: 'resume', habitId: id }) : next
}

export const toggleHabit = (data: AppData, id: Id, ctx: Context): AppData => {
  const h = data.habits.find((x) => x.id === id)
  return h ? setHabitDone(data, id, data.today, !h.doneDates.includes(data.today), ctx) : data
}

export function setPaused(data: AppData, id: Id, paused: boolean, ctx: Context): AppData {
  const h = data.habits.find((x) => x.id === id)
  if (!h || h.dead || h.archived || h.paused === paused) return data
  return withEvent(updateHabit(data, id, ctx, (x) => ({ ...x, paused })), ctx, { kind: paused ? 'pause' : 'resume', habitId: id })
}

/** Fait revenir un habitant disparu : il revient avec une forme de 40 et garde son niveau. */
export function revive(data: AppData, id: Id, ctx: Context): AppData {
  const h = data.habits.find((x) => x.id === id)
  if (!h || !h.dead) return data
  const next = updateHabit(data, id, ctx, (x) => {
    const rest = { ...x, dead: false, forme: 40 }
    delete rest.deadOn
    return rest
  })
  return withEvent(next, ctx, { kind: 'revive', habitId: id })
}

/* ---------- vacances de toute l'île ---------- */

function withVacation(data: AppData, from: LocalDate, to: LocalDate, ctx: Context): AppData {
  const next: AppData = { ...data, vacation: { from, to, updatedAt: ctx.now } }
  return appendEvents(next, vacationNews(isAway(data, data.today), isAway(next, data.today), data.today, ctx))
}

/** Met toute l'île en vacances, ou change les dates. Des vacances commencées gardent leur premier jour. */
export function setVacation(data: AppData, from: LocalDate, to: LocalDate, ctx: Context): AppData {
  const start = isAway(data, data.today) ? data.vacation!.from : from
  return vacationProblem(data, start, to) ? data : withVacation(data, start, to, ctx)
}

/** Retour anticipé (l'île reprend aujourd'hui), ou vacances annulées avant le départ. */
export function endVacation(data: AppData, ctx: Context): AppData {
  const v = currentVacation(data)
  return v ? withVacation(data, v.from, addDays(v.from > data.today ? v.from : data.today, -1), ctx) : data
}

/* ---------- objectifs et grimpeurs ---------- */

/** Prochain grimpeur disponible : celui qui n'est pas déjà en cordée, en privilégiant ceux qui n'ont jamais grimpé. */
export function nextClimber(data: AppData): ClimberId | null {
  const busy = new Set(activeGoals(data).map((g) => g.climber))
  const free = CLIMBERS.filter((c) => !busy.has(c.id))
  const never = free.filter((c) => !data.goals.some((g) => g.climber === c.id))
  return (never[0] ?? free[0])?.id ?? null
}

export interface GoalInput {
  name: string
  months: number
  milestones?: string[]
}

export function addGoal(data: AppData, input: GoalInput, ctx: Context): AppData {
  const name = clean(input.name)
  const climber = nextClimber(data)
  if (!name || !climber || activeGoals(data).length >= MAX_ACTIVE_GOALS) return data
  const months = clampInt(input.months, 1, 60)
  const m = input.milestones ?? []
  const goal: Goal = {
    id: ctx.newId(),
    name,
    climber,
    months,
    milestones: [clean(m[0] ?? '') || 'Camp 1', clean(m[1] ?? '') || 'Camp 2', clean(m[2] ?? '') || 'Camp 3', clean(m[3] ?? '') || 'Sommet'],
    reached: 0,
    rewards: defaultRewards(months),
    createdOn: ctx.today,
    updatedAt: ctx.now,
  }
  return { ...data, goals: [...data.goals, goal] }
}

export function editGoal(data: AppData, id: Id, input: Partial<GoalInput>, ctx: Context): AppData {
  return {
    ...data,
    goals: data.goals.map((g) => {
      if (g.id !== id) return g
      const m = input.milestones
      return {
        ...g,
        name: input.name !== undefined ? clean(input.name) || g.name : g.name,
        months: input.months !== undefined ? clampInt(input.months, 1, 60) : g.months,
        milestones: m ? [0, 1, 2, 3].map((k) => clean(m[k] ?? '') || g.milestones[k]!) as Goal['milestones'] : g.milestones,
        updatedAt: ctx.now,
      }
    }),
  }
}

/** Franchit l'étape suivante. À la 4ᵉ, l'objectif est atteint : le grimpeur part et laisse son histoire au refuge. */
export function advanceGoal(data: AppData, id: Id, ctx: Context): AppData {
  const g = data.goals.find((x) => x.id === id)
  if (!g || g.completedOn) return data
  const reached = g.reached + 1
  const done = reached >= 4
  const next: AppData = {
    ...data,
    goals: data.goals.map((x) => (x.id === id ? { ...x, reached, completedOn: done ? ctx.today : undefined, updatedAt: ctx.now } : x)),
  }
  return done ? withEvent(next, ctx, { kind: 'goal', goalId: id }) : next
}

/** Annule la dernière étape (erreur de doigt), tant que l'objectif n'est pas atteint. */
export function undoGoalStep(data: AppData, id: Id, ctx: Context): AppData {
  const g = data.goals.find((x) => x.id === id)
  if (!g || g.completedOn || g.reached <= 0) return data
  return { ...data, goals: data.goals.map((x) => (x.id === id ? { ...x, reached: x.reached - 1, updatedAt: ctx.now } : x)) }
}

/** Abandonne un objectif en cours : il disparaît, sans trace au refuge. */
export function dropGoal(data: AppData, id: Id): AppData {
  const g = data.goals.find((x) => x.id === id)
  if (!g || g.completedOn) return data
  return { ...data, goals: data.goals.filter((x) => x.id !== id) }
}

export function setGoalReward(data: AppData, id: Id, step: number, reward: string, ctx: Context): AppData {
  return {
    ...data,
    goals: data.goals.map((g) => {
      if (g.id !== id || step < g.reached || step > 3) return g
      const rewards = [...g.rewards] as Goal['rewards']
      rewards[step] = reward
      return { ...g, rewards, updatedAt: ctx.now }
    }),
  }
}

/* ---------- tâches ---------- */

export function addTask(data: AppData, input: { name: string; urgent?: boolean }, ctx: Context): AppData {
  const name = clean(input.name)
  if (!name) return data
  const task: Task = { id: ctx.newId(), name, urgent: !!input.urgent, createdOn: ctx.today, updatedAt: ctx.now }
  return { ...data, tasks: [...data.tasks, task] }
}

export function editTask(data: AppData, id: Id, input: { name?: string; urgent?: boolean }, ctx: Context): AppData {
  return {
    ...data,
    tasks: data.tasks.map((t) =>
      t.id === id ? { ...t, name: input.name !== undefined ? clean(input.name) || t.name : t.name, urgent: input.urgent ?? t.urgent, updatedAt: ctx.now } : t,
    ),
  }
}

/** Le mouton rentre à la ferme (ou l'orage se dissipe). */
export function completeTask(data: AppData, id: Id, ctx: Context): AppData {
  const t = data.tasks.find((x) => x.id === id)
  if (!t || t.doneOn) return data
  return { ...data, tasks: data.tasks.map((x) => (x.id === id ? { ...x, doneOn: ctx.today, updatedAt: ctx.now } : x)) }
}

export function reopenTask(data: AppData, id: Id, ctx: Context): AppData {
  return {
    ...data,
    tasks: data.tasks.map((x) => {
      if (x.id !== id || !x.doneOn) return x
      const rest = { ...x, updatedAt: ctx.now }
      delete rest.doneOn
      return rest
    }),
  }
}

export const deleteTask = (data: AppData, id: Id): AppData => ({ ...data, tasks: data.tasks.filter((t) => t.id !== id) })

/* ---------- flamme, boutique, fêtes ---------- */

/** Rattrape hier grâce à la braise : la série continue (une fois par semaine). */
export function recoverYesterday(data: AppData, ctx: Context): AppData {
  const f = flameState(data.days, data.today, todayValue(data), data.recoveredWeeks)
  if (!f.canRecover) return data
  const rec = data.days[f.missed]!
  const gain = Math.max(0, 1 - rec.value)
  const next: AppData = {
    ...data,
    days: { ...data.days, [f.missed]: { ...rec, recovered: true } },
    bank: data.bank + gain,
    recoveredWeeks: [...data.recoveredWeeks, startOfIsoWeek(f.missed)],
  }
  return withEvent(next, ctx, { kind: 'recover' })
}

/** Jours disponibles pour la boutique : la banque plus la journée en cours. */
export const available = (data: AppData): number => data.bank + todayValue(data)

export const isSoldOut = (data: AppData, itemId: string): boolean =>
  !!SHOP.find((s) => s.id === itemId)?.unique && (data.owned[itemId] ?? 0) > 0

export function buyItem(data: AppData, itemId: string, ctx: Context): AppData {
  const item = SHOP.find((s) => s.id === itemId)
  if (!item || isSoldOut(data, itemId) || available(data) < item.days) return data
  const next: AppData = { ...data, bank: data.bank - item.days, owned: { ...data.owned, [itemId]: (data.owned[itemId] ?? 0) + 1 } }
  return withEvent(next, ctx, { kind: 'buy', item: itemId })
}

export const FEST_GAUGE_FULL = 5

/** Fête du village : tous les habitants vivants reprennent 12 points de forme. */
export function holdFest(data: AppData, festIndex: number, ctx: Context): AppData {
  if (data.festGauge < FEST_GAUGE_FULL || !FESTS[festIndex]) return data
  const habits = data.habits.map((h) => (h.dead || h.paused || h.archived ? h : { ...h, forme: Math.min(100, h.forme + 12), updatedAt: ctx.now }))
  return withEvent({ ...data, habits, festGauge: 0 }, ctx, { kind: 'fest', variant: festIndex })
}

/** Embellissement offert par la régularité, à la place d'une fête. */
export function takeUpgrade(data: AppData, itemId: string, ctx: Context): AppData {
  if (data.festGauge < FEST_GAUGE_FULL || isSoldOut(data, itemId)) return data
  const next: AppData = { ...data, festGauge: 0, owned: { ...data.owned, [itemId]: (data.owned[itemId] ?? 0) + 1 } }
  return withEvent(next, ctx, { kind: 'upgrade', item: itemId })
}

/* ---------- chronique ---------- */

export const markChronicleSeen = (data: AppData): AppData =>
  data.chronicleSeen === data.chronicle.length ? data : { ...data, chronicleSeen: data.chronicle.length }

/** Écrit (ou efface, avec un texte vide) le texte propre d'un événement : prévu pour l'agent IA. */
export function setEventText(data: AppData, eventId: Id, text: string): AppData {
  return {
    ...data,
    chronicle: data.chronicle.map((e) => {
      if (e.id !== eventId) return e
      const t = text.trim().slice(0, 600)
      const rest = { ...e }
      if (t) rest.text = t
      else delete rest.text
      return rest
    }),
  }
}

/** Ancien grimpeur de passage aujourd'hui, s'il y en a un. */
export function visitorToday(data: AppData): Goal | null {
  if (!data.visitor || data.visitor.date !== data.today) return null
  return data.goals.find((g) => g.id === data.visitor!.goalId) ?? null
}

export const yesterdayOf = (data: AppData): LocalDate => addDays(data.today, -1)
