/**
 * Le temps qui passe sur l'île : chaque jour vécu met à jour les habitants, la flamme, la banque
 * et écrit la chronique. Tout est déterministe : le hasard d'un jour dépend de sa date.
 */
import { addDays } from './dates.ts'
import { climberOf, FESTS, itemName, roleOf } from './catalog.ts'
import { dayValue } from './day.ts'
import type { AppData, ChronicleEvent, Context, Habit } from './model.ts'
import { finishedGoals } from './model.ts'
import { dayScore, isActive, isDoneOn, stepResident, tierOf } from './residents.ts'
import { hashSeed, pickIndex, seededRng } from './random.ts'
import { isAway, vacationNews } from './vacation.ts'
import { CALM, CROSS, fill, ROLE_STORIES, WORLD } from './stories.ts'

/** La chronique garde ses 600 derniers événements. */
export const CHRONICLE_LIMIT = 600

/** Valeur de la journée en cours (0 à 1). */
export function todayValue(data: AppData): number {
  const value = dayValue(dayScore(data.habits, data.today, data.days))
  if (!isAway(data, data.today)) return value
  // En vacances, rien n'est attendu : seule une journée vraiment faite, et pleine, compte.
  return value >= 1 && data.habits.some((h) => isActive(h) && isDoneOn(h, data.today)) ? 1 : 0
}

export function appendEvents(data: AppData, events: ChronicleEvent[]): AppData {
  if (events.length === 0) return data
  const chronicle = [...data.chronicle, ...events]
  const overflow = Math.max(0, chronicle.length - CHRONICLE_LIMIT)
  return {
    ...data,
    chronicle: overflow ? chronicle.slice(overflow) : chronicle,
    chronicleSeen: Math.max(0, data.chronicleSeen - overflow),
  }
}

/** Vit la journée `data.today` jusqu'au bout et passe au lendemain. */
export function endDay(data: AppData, ctx: Pick<Context, 'newId' | 'now'>): AppData {
  const d = data.today
  const r = seededRng(hashSeed(d) + 13)
  const events: ChronicleEvent[] = []
  const ev = (e: Omit<ChronicleEvent, 'id' | 'date'>) => events.push({ id: ctx.newId(), date: d, ...e })

  const away = isAway(data, d)
  const value = todayValue(data)
  const hasResidents = data.habits.some(isActive)
  const days = hasResidents || (away && data.habits.length > 0)
    ? { ...data.days, [d]: { value, ...(away ? { vacation: true } : {}) } }
    : data.days
  const festGauge = value >= 1 && hasResidents ? Math.min(5, data.festGauge + 1) : data.festGauge

  const habits: Habit[] = data.habits.map((h) => {
    if (!isActive(h)) return h
    const { habit: nh, changes } = stepResident(h, d, days)
    const done = isDoneOn(h, d)
    for (const c of changes) {
      if (c[0] === 'level') ev({ kind: 'level', habitId: h.id, variant: c[1] })
      if (c[0] === 'death') ev({ kind: 'death', habitId: h.id })
    }
    if (!nh.dead && !away) {
      const stories = ROLE_STORIES[h.role]
      const tier = tierOf(nh.forme)
      if (done && r() < 0.4) ev({ kind: 'good', habitId: h.id, variant: pickIndex(stories.good.length, r) })
      else if (!done && tier === 1 && r() < 0.35) ev({ kind: 'bad', habitId: h.id, variant: pickIndex(stories.bad.length, r) })
      else if (!done && tier === 0 && r() < 0.55) ev({ kind: 'worse', habitId: h.id, variant: pickIndex(stories.worse.length, r) })
      if (tier === 0 && r() < 0.3) {
        const others = data.habits.filter((o) => o.id !== h.id && isActive(o) && CROSS[h.role]?.[o.role])
        const other = others[pickIndex(others.length, r)]
        if (other) ev({ kind: 'cross', habitId: h.id, otherHabitId: other.id })
      }
    }
    return { ...nh, updatedAt: nh === h ? h.updatedAt : ctx.now }
  })

  if (!away && r() < 0.3) {
    const k = pickIndex(WORLD.length, r)
    const h = habits.find((x) => x.role === WORLD[k]!.role && isActive(x))
    if (h) ev({ kind: 'world', habitId: h.id, variant: k, ok: h.forme >= 50 })
  }
  let visitor = data.visitor
  const alumni = finishedGoals(data)
  if (alumni.length && r() < 0.14) {
    const g = alumni[pickIndex(alumni.length, r)]!
    ev({ kind: 'visit', goalId: g.id })
    visitor = { date: addDays(d, 1), goalId: g.id }
  }
  const dayHasNews = events.length > 0 || data.chronicle.some((e) => e.date === d)
  if (!dayHasNews && !away) ev({ kind: 'calm', variant: pickIndex(CALM.length, r) })

  events.push(...vacationNews(away, isAway(data, addDays(d, 1)), addDays(d, 1), ctx))

  return appendEvents(
    { ...data, habits, days, bank: data.bank + (hasResidents ? value : 0), festGauge, visitor, today: addDays(d, 1) },
    events,
  )
}

/** Fait vivre à l'île tous les jours écoulés depuis la dernière visite. */
export function catchUp(data: AppData, ctx: Context): AppData {
  let next = data
  // Garde-fou : au-delà d'un an d'absence, on ne rejoue que la dernière année.
  if (next.today < addDays(ctx.today, -366)) next = { ...next, today: addDays(ctx.today, -366) }
  while (next.today < ctx.today) next = endDay(next, ctx)
  return next
}

/* ---------- du journal (données) au texte ---------- */

const capitalize = (s: string) => s.replace(/^./, (c) => c.toUpperCase())

/** Le texte d'un événement de la chronique. */
export function storyText(e: ChronicleEvent, data: AppData): string {
  if (e.text) return e.text
  const h = data.habits.find((x) => x.id === e.habitId)
  const n = h?.residentName
  const s = h ? ROLE_STORIES[h.role] : null
  const pick = (arr: readonly string[]) => arr[(e.variant ?? 0) % arr.length] ?? ''
  const fem = h ? roleOf(h.role).feminine : false
  const goal = data.goals.find((g) => g.id === e.goalId)
  switch (e.kind) {
    case 'good':
      return s ? fill(pick(s.good), { n }) : ''
    case 'bad':
      return s ? fill(pick(s.bad), { n }) : ''
    case 'worse':
      return s ? fill(pick(s.worse), { n }) : ''
    case 'death':
      return s ? fill(s.death, { n }) : ''
    case 'revive':
      return s ? fill(s.revive, { n }) : ''
    case 'level':
      return s ? fill(s.levels[e.variant ?? 0] ?? '', { n }) : ''
    case 'pause':
      return `${n} est parti${fem ? 'e' : ''} en vacances. Sa maison attend son retour.`
    case 'resume':
      return `${n} est de retour, tout${fem ? 'e' : ''} bronzé${fem ? 'e' : ''}.`
    case 'arrival':
      return h ? `${n}, ${roleOf(h.role).job}, s'installe sur l'île. Bienvenue !` : ''
    case 'departure':
      return `${n} a fait ses valises et quitte l'île. Sa maison reste vide.`
    case 'cross': {
      const b = data.habits.find((x) => x.id === e.otherHabitId)
      const t = h && b ? CROSS[h.role]?.[b.role] : undefined
      return t ? fill(t, { a: n, b: b?.residentName }) : ''
    }
    case 'world': {
      const w = WORLD[(e.variant ?? 0) % WORLD.length]!
      return fill(e.ok ? w.ok : w.ko, { n })
    }
    case 'visit':
      return goal ? climberOf(goal.climber).visit : 'Un ancien grimpeur est de passage au village.'
    case 'calm':
      return CALM[(e.variant ?? 0) % CALM.length] ?? ''
    case 'fest':
      return `${FESTS[e.variant ?? 0]?.name ?? 'Fête'} au village ! Tout le monde a repris des forces.`
    case 'upgrade':
      return `Grâce à ta régularité, l'île s'embellit : ${itemName(e.item ?? '').toLowerCase()}.`
    case 'buy':
      return `${capitalize(itemName(e.item ?? ''))} rejoint l'île.`
    case 'goal': {
      if (!goal) return 'Une cordée a atteint le sommet.'
      const c = climberOf(goal.climber)
      return `${c.name} a mené la cordée au sommet de « ${goal.name} ». ${c.feminine ? 'Elle' : 'Il'} range sa corde et part vers d'autres montagnes. Son histoire est au refuge.`
    }
    case 'away':
      return "Toute l'île part en vacances. Les maisons attendent leur retour, la flamme aussi."
    case 'back':
      return 'Tout le monde est rentré de vacances, reposé et bronzé.'
    case 'recover':
      return 'Hier est rattrapé : la flamme du village repart.'
  }
}

/** Couleur de la ligne : bonne nouvelle, mauvaise, ou décès. */
export function storyTone(e: ChronicleEvent): 'up' | 'down' | 'dead' | '' {
  switch (e.kind) {
    case 'good': case 'level': case 'revive': case 'fest': case 'upgrade': case 'goal': case 'resume': case 'recover': case 'arrival': case 'back':
      return 'up'
    case 'bad': case 'worse': case 'cross': case 'departure':
      return 'down'
    case 'death':
      return 'dead'
    case 'world':
      return e.ok ? 'up' : 'down'
    default:
      return ''
  }
}
