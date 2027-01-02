/**
 * Protocole entre l'appli et l'agent IA de Victor (Dot, dans ChatGPT).
 *
 * Code TypeScript pur, sans dépendance : il est utilisé à la fois par la fonction Supabase
 * de l'agent (Deno) et par l'appli (src/sync), et testé avec Vitest.
 *
 * Principe : l'appli est la seule à écrire l'île (AppData). L'agent lit un instantané et
 * dépose des actions (AgentAction) que l'appli applique avec le moteur à la synchro suivante.
 */

// ---------------------------------------------------------------------------
// Actions de l'agent
// ---------------------------------------------------------------------------

export type AgentAction =
  /** Cocher (done = true) ou décocher une habitude pour un jour. */
  | { kind: 'set_habit_done'; habitId: string; date: string; done: boolean }
  | { kind: 'add_task'; taskId: string; name: string; urgent: boolean }
  | { kind: 'complete_task'; taskId: string }
  /** Franchir l'étape suivante d'un objectif (camp 1, 2, 3 puis sommet). */
  | { kind: 'reach_milestone'; goalId: string }
  /** Texte d'un événement de la chronique, écrit par l'agent. */
  | { kind: 'write_story'; eventId: string; text: string }

export type AgentActionKind = AgentAction['kind']

/** Action telle qu'elle est stockée dans la table agent_actions. */
export interface StoredAgentAction {
  id: string
  kind: AgentActionKind
  payload: Record<string, unknown>
  created_at: string
}

export const LIMITS = {
  taskName: 80,
  storyText: 600,
  /** L'agent peut cocher jusqu'à 7 jours en arrière, pas dans le futur. */
  pastDays: 7,
} as const

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const isString = (v: unknown): v is string => typeof v === 'string'
const isNonEmpty = (v: unknown, max: number): v is string => isString(v) && v.trim().length > 0 && v.length <= max

/** Relit une action stockée ; renvoie null si elle est mal formée. */
export function parseStoredAction(row: StoredAgentAction): AgentAction | null {
  const p = row.payload ?? {}
  switch (row.kind) {
    case 'set_habit_done':
      return isString(p.habitId) && isString(p.date) && DATE_PATTERN.test(p.date) && typeof p.done === 'boolean'
        ? { kind: row.kind, habitId: p.habitId, date: p.date, done: p.done }
        : null
    case 'add_task':
      return isString(p.taskId) && isNonEmpty(p.name, LIMITS.taskName) && typeof p.urgent === 'boolean'
        ? { kind: row.kind, taskId: p.taskId, name: p.name.trim(), urgent: p.urgent }
        : null
    case 'complete_task':
      return isString(p.taskId) ? { kind: row.kind, taskId: p.taskId } : null
    case 'reach_milestone':
      return isString(p.goalId) ? { kind: row.kind, goalId: p.goalId } : null
    case 'write_story':
      return isString(p.eventId) && isNonEmpty(p.text, LIMITS.storyText)
        ? { kind: row.kind, eventId: p.eventId, text: p.text.trim() }
        : null
    default:
      return null
  }
}

/** Sépare le type de l'action de ses données, pour l'écrire dans agent_actions. */
export function toStoredPayload(action: AgentAction): { kind: AgentActionKind; payload: Record<string, unknown> } {
  const { kind, ...payload } = action
  return { kind, payload }
}

// ---------------------------------------------------------------------------
// Lecture de l'île pour l'agent
// ---------------------------------------------------------------------------

/**
 * Sous-ensemble d'AppData (src/engine/model.ts) dont l'agent a besoin. Le document vient de la
 * base : chaque champ est relu prudemment.
 */
interface IslandLike {
  today?: unknown
  habits?: unknown
  goals?: unknown
  tasks?: unknown
  days?: unknown
  chronicle?: unknown
  vacation?: unknown
}

type Obj = Record<string, unknown>
const asArray = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter((x): x is Obj => !!x && typeof x === 'object') : [])
const str = (v: unknown): string | undefined => (isString(v) ? v : undefined)
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isString) : [])

/** Jour calendaire AAAA-MM-JJ d'un instant, dans un fuseau donné. */
export function localDateIn(instant: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant)
  } catch {
    return instant.toISOString().slice(0, 10)
  }
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Lundi de la semaine ISO qui contient la date. */
function mondayOf(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, day === 0 ? -6 : 1 - day)
}

export function isDateInWindow(date: string, today: string): boolean {
  return DATE_PATTERN.test(date) && date <= today && date >= addDays(today, -LIMITS.pastDays)
}

/** Vacances de toute l'île qui ne sont pas finies ce jour-là. */
function vacationOf(data: IslandLike, today: string): IslandDigest['vacances'] {
  const v = data.vacation && typeof data.vacation === 'object' ? (data.vacation as Obj) : {}
  const du = str(v.from)
  const au = str(v.to)
  return du && au && du <= au && au >= today ? { du, au, en_cours: du <= today } : null
}

export interface IslandDigest {
  aujourdhui: string
  derniere_synchro: string | null
  /** Vacances de toute l'île, en cours ou à venir : rien n'est attendu entre ces dates. */
  vacances: { du: string; au: string; en_cours: boolean } | null
  habitants: {
    habitude_id: string
    habitude: string
    habitant: string
    metier: string
    rythme_par_semaine: number
    forme: number | null
    etat: 'en forme' | 'fragile' | 'au plus mal' | 'mort' | 'en pause'
    fait_aujourdhui: boolean
    fait_cette_semaine: number
    reste_cette_semaine: number
    dernier_jour_fait: string | null
  }[]
  objectifs: {
    objectif_id: string
    objectif: string
    grimpeur: string
    etapes_franchies: number
    prochaine_etape: string | null
  }[]
  taches: { tache_id: string; tache: string; urgente: boolean; depuis: string | null }[]
  journees_recentes: { jour: string; part: number }[]
  chronique: {
    evenement_id: string
    jour: string
    type: string
    habitant: string | null
    objectif: string | null
    texte: string | null
  }[]
  actions_en_attente: { action: string; donnees: Record<string, unknown>; deposee_le: string }[]
}

/** Résumé de l'île pour l'agent, en français, avec les identifiants dont il a besoin pour agir. */
export function buildDigest(
  data: IslandLike,
  opts: { today: string; syncedAt: string | null; pending: StoredAgentAction[]; chronicleLimit?: number },
): IslandDigest {
  const { today } = opts
  const vacances = vacationOf(data, today)
  const monday = mondayOf(today)
  const habits = asArray(data.habits).filter((h) => h.archived !== true)
  const habitName = new Map(asArray(data.habits).map((h) => [str(h.id), str(h.residentName) ?? str(h.name) ?? '']))
  const goals = asArray(data.goals)
  const goalName = new Map(goals.map((g) => [str(g.id), str(g.name) ?? '']))

  const habitants = habits.map((h) => {
    const done = strings(h.doneDates)
    const forme = num(h.forme) ?? null
    const timesPerWeek = num(h.timesPerWeek) ?? 7
    const thisWeek = done.filter((d) => d >= monday && d <= today).length
    const etat: IslandDigest['habitants'][number]['etat'] =
      h.dead === true ? 'mort' : h.paused === true || vacances?.en_cours ? 'en pause' : forme === null || forme >= 60 ? 'en forme' : forme >= 30 ? 'fragile' : 'au plus mal'
    const last = done.filter((d) => d <= today).sort().at(-1) ?? null
    return {
      habitude_id: str(h.id) ?? '',
      habitude: str(h.name) ?? '',
      habitant: str(h.residentName) ?? '',
      metier: str(h.role) ?? '',
      rythme_par_semaine: timesPerWeek,
      forme,
      etat,
      fait_aujourdhui: done.includes(today),
      fait_cette_semaine: thisWeek,
      reste_cette_semaine: vacances?.en_cours ? 0 : Math.max(0, timesPerWeek - thisWeek),
      dernier_jour_fait: last,
    }
  })

  const objectifs = goals
    .filter((g) => !g.completedOn)
    .map((g) => {
      const reached = num(g.reached) ?? 0
      const milestones = strings(g.milestones)
      return {
        objectif_id: str(g.id) ?? '',
        objectif: str(g.name) ?? '',
        grimpeur: str(g.climber) ?? '',
        etapes_franchies: reached,
        prochaine_etape: milestones[reached] ?? null,
      }
    })

  const taches = asArray(data.tasks)
    .filter((t) => !t.doneOn)
    .map((t) => ({ tache_id: str(t.id) ?? '', tache: str(t.name) ?? '', urgente: t.urgent === true, depuis: str(t.createdOn) ?? null }))
    .sort((a, b) => Number(b.urgente) - Number(a.urgente))

  const days = data.days && typeof data.days === 'object' ? (data.days as Record<string, unknown>) : {}
  const journees_recentes = Array.from({ length: 7 }, (_, i) => addDays(today, i - 7))
    .map((jour) => {
      const rec = days[jour]
      const part = rec && typeof rec === 'object' ? (num((rec as Obj).value) ?? 0) : 0
      return { jour, part: Math.round(part * 100) / 100 }
    })

  const chronique = asArray(data.chronicle)
    .slice(-(opts.chronicleLimit ?? 20))
    .reverse()
    .map((e) => ({
      evenement_id: str(e.id) ?? '',
      jour: str(e.date) ?? '',
      type: str(e.kind) ?? '',
      habitant: habitName.get(str(e.habitId)) || null,
      objectif: goalName.get(str(e.goalId)) || null,
      texte: str(e.text) ?? null,
    }))

  return {
    aujourdhui: today,
    derniere_synchro: opts.syncedAt,
    vacances,
    habitants,
    objectifs,
    taches,
    journees_recentes,
    chronique,
    actions_en_attente: opts.pending.map((a) => ({ action: a.kind, donnees: a.payload, deposee_le: a.created_at })),
  }
}

/** Ce que l'agent peut viser : sert à refuser un identifiant inconnu avant de déposer l'action. */
export function findTargets(data: IslandLike) {
  const ids = (v: unknown, keep: (o: Obj) => boolean = () => true) =>
    new Set(asArray(v).filter(keep).map((o) => str(o.id)).filter(isString))
  return {
    habits: ids(data.habits, (h) => h.archived !== true && h.dead !== true),
    openTasks: ids(data.tasks, (t) => !t.doneOn),
    activeGoals: ids(data.goals, (g) => !g.completedOn && (num(g.reached) ?? 0) < 4),
    events: ids(data.chronicle),
  }
}

/** Ce que vise une action, avec les mots de l'île : pour l'historique de l'appli. */
export function targetLabel(data: IslandLike, action: AgentAction): string | null {
  const name = (list: unknown, id: string) => str(asArray(list).find((o) => o.id === id)?.name)
  const label = () => {
    switch (action.kind) {
      case 'set_habit_done':
        return name(data.habits, action.habitId)
      case 'add_task':
        return action.name
      case 'complete_task':
        return name(data.tasks, action.taskId)
      case 'reach_milestone':
        return name(data.goals, action.goalId)
      case 'write_story':
        return action.text
    }
  }
  return label()?.slice(0, 200) ?? null
}

// ---------------------------------------------------------------------------
// Visite de l'île par la personne reliée
// ---------------------------------------------------------------------------

type Entry = Record<string, unknown>
const entries = (v: unknown): Entry[] => (Array.isArray(v) ? v.filter((x): x is Entry => !!x && typeof x === 'object') : [])
const pick = (o: Entry, keys: readonly string[]): Entry => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]))

const HABIT_KEYS = ['id', 'name', 'role', 'residentName', 'timesPerWeek', 'createdOn', 'updatedAt', 'forme', 'xp', 'dead', 'deadOn', 'paused', 'archived']
const GOAL_KEYS = ['id', 'name', 'climber', 'months', 'reached', 'rewards', 'createdOn', 'completedOn', 'updatedAt']

/**
 * Ce que voit un visiteur : une île au même format (AppData), réduite à ce qui la dessine.
 * Liste blanche : un champ ajouté plus tard au modèle reste privé tant qu'il n'est pas ajouté ici.
 * L'île en vacances se voit le jour même, mais les dates prévues restent privées.
 * Le nom des tâches, celui des étapes, la chronique et la réserve de jours ne sortent jamais.
 */
export function guestView(data: Entry): Entry {
  const away = vacationOf(data, str(data.today) ?? '')?.en_cours === true
  return {
    ...pick(data, ['schemaVersion', 'today', 'days', 'recoveredWeeks', 'owned', 'visitor']),
    habits: entries(data.habits)
      .filter((h) => !h.archived)
      .map((h) => ({ ...pick(h, HABIT_KEYS), ...(away ? { paused: true } : {}), doneDates: Array.isArray(h.doneDates) ? h.doneDates.slice(-31) : [] })),
    goals: entries(data.goals).map((g) => ({ ...pick(g, GOAL_KEYS), milestones: ['', '', '', ''] })),
    tasks: entries(data.tasks)
      .filter((t) => !t.doneOn)
      .map((t) => ({ ...pick(t, ['id', 'urgent', 'createdOn', 'updatedAt']), name: 'Une tâche' })),
    chronicle: [],
  }
}
