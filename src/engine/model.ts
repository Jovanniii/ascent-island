/**
 * Modèle de données de l'appli (AppData).
 *
 * Pensé pour la suite : chaque entité a un identifiant unique (UUID) et une date de mise à jour,
 * pour la synchronisation Supabase et l'accès de l'agent IA de Victor. Le journal de l'île
 * (chronique) est une liste d'événements : le texte est fabriqué à l'affichage à partir des
 * modèles de stories.ts, sauf si un événement porte son propre texte (écrit plus tard par l'agent).
 */
import type { LocalDate } from './dates.ts'

export const SCHEMA_VERSION = 1

export type Id = string

/** Métier d'un habitant : chaque habitude fait vivre un habitant qui a son domaine sur l'île. */
export type RoleId = 'fermier' | 'boulangere' | 'skieur' | 'pecheur' | 'apicultrice' | 'jardiniere'

/** Personnalité d'un grimpeur, qui mène la cordée d'un objectif. */
export type ClimberId = 'nina' | 'paco' | 'hugo' | 'ines' | 'zoe'

/** Habitude sans fin = un habitant de l'île. */
export interface Habit {
  id: Id
  /** Ce que Victor fait (« Marcher 20 min »). */
  name: string
  role: RoleId
  /** Prénom de l'habitant (« Marius »). */
  residentName: string
  /** Rythme voulu : de 1 à 7 fois par semaine. */
  timesPerWeek: number
  createdOn: LocalDate
  updatedAt: string
  /** Jours où l'habitude a été faite. */
  doneDates: LocalDate[]
  /** Forme de l'habitant, de 0 (mourant) à 100 (épanoui). */
  forme: number
  /** Expérience en « jours d'habitude » cumulés : fait grandir son domaine. */
  xp: number
  dead: boolean
  deadOn?: LocalDate
  /** Vacances, maladie : rien ne bouge pour lui. */
  paused: boolean
  /** Habitude retirée : l'habitant quitte l'île, mais ses histoires restent dans la chronique. */
  archived: boolean
}

/** Objectif avec une fin = une cordée menée par un grimpeur, de camp en camp. */
export interface Goal {
  id: Id
  name: string
  climber: ClimberId
  /** Durée prévue en mois : décide de la taille de la récompense finale. */
  months: number
  /** Nom des 4 étapes (3 camps, puis l'arrivée). */
  milestones: [string, string, string, string]
  /** Étapes franchies, de 0 à 4. */
  reached: number
  /** Récompense choisie pour chaque étape (identifiants de décor). */
  rewards: [string, string, string, string]
  createdOn: LocalDate
  completedOn?: LocalDate
  updatedAt: string
}

/** Tâche ponctuelle = un mouton égaré ; un orage silencieux si elle est urgente. */
export interface Task {
  id: Id
  name: string
  urgent: boolean
  createdOn: LocalDate
  doneOn?: LocalDate
  updatedAt: string
}

/** Bilan d'une journée passée. */
export interface DayRecord {
  /** Part gagnée : 1 pour une journée pleine (80 % des habitudes attendues), sinon la part faite. */
  value: number
  /** Journée rattrapée grâce à la braise. */
  recovered?: boolean
  /** Jour de vacances : il ne casse ni la flamme ni la forme. */
  vacation?: boolean
}

/** Vacances de toute l'île, du premier au dernier jour compris. Annulées : `to` est avant `from`. */
export interface Vacation {
  from: LocalDate
  to: LocalDate
  updatedAt: string
}

export type EventKind =
  | 'good'
  | 'bad'
  | 'worse'
  | 'death'
  | 'revive'
  | 'level'
  | 'pause'
  | 'resume'
  | 'cross'
  | 'world'
  | 'visit'
  | 'calm'
  | 'fest'
  | 'upgrade'
  | 'buy'
  | 'goal'
  | 'recover'
  | 'arrival'
  | 'departure'
  | 'away'
  | 'back'

/** Une ligne de la chronique de l'île. */
export interface ChronicleEvent {
  id: Id
  date: LocalDate
  kind: EventKind
  habitId?: Id
  /** Second habitant concerné (quand un habitant qui va mal fait souffrir un autre). */
  otherHabitId?: Id
  goalId?: Id
  /** Variante de texte choisie au hasard, ou niveau atteint. */
  variant?: number
  /** Issue d'un événement de l'île : bien ou mal passé. */
  ok?: boolean
  /** Élément du décor concerné (achat, embellissement). */
  item?: string
  /** Texte écrit à la main (par l'agent IA) : remplace le modèle. */
  text?: string
}

export interface Settings {
  sound: boolean
}

export interface AppData {
  schemaVersion: typeof SCHEMA_VERSION
  /** Jour en cours de l'île : tous les jours d'avant ont été vécus. */
  today: LocalDate
  habits: Habit[]
  goals: Goal[]
  tasks: Task[]
  days: Record<LocalDate, DayRecord>
  /** Lundis des semaines où la braise a déjà servi (un rattrapage par semaine). */
  recoveredWeeks: LocalDate[]
  /** Jours gagnés, à dépenser dans la boutique. */
  bank: number
  /** Décor acheté ou offert : identifiant → nombre. */
  owned: Record<string, number>
  /** Jauge de fête : journées pleines accumulées, de 0 à 5. */
  festGauge: number
  chronicle: ChronicleEvent[]
  /** Nombre d'événements de la chronique déjà lus. */
  chronicleSeen: number
  /** Ancien grimpeur de passage au village. */
  visitor?: { date: LocalDate; goalId: Id }
  vacation?: Vacation
  settings: Settings
}

/** Ce dont les actions ont besoin du monde extérieur, pour rester des fonctions pures. */
export interface Context {
  today: LocalDate
  /** Instant présent, ISO 8601. */
  now: string
  newId: () => Id
}

export function emptyData(today: LocalDate): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    today,
    habits: [],
    goals: [],
    tasks: [],
    days: {},
    recoveredWeeks: [],
    bank: 0,
    owned: {},
    festGauge: 0,
    chronicle: [],
    chronicleSeen: 0,
    settings: { sound: true },
  }
}

/** Habitants encore sur l'île (morts compris : leur tombe reste). */
export const residents = (data: AppData): Habit[] => data.habits.filter((h) => !h.archived)
/** Objectifs en cours d'ascension. */
export const activeGoals = (data: AppData): Goal[] => data.goals.filter((g) => !g.completedOn)
/** Objectifs finis : leurs grimpeurs ont laissé leur histoire au refuge. */
export const finishedGoals = (data: AppData): Goal[] => data.goals.filter((g) => !!g.completedOn)
/** Tâches qui restent à faire. */
export const openTasks = (data: AppData): Task[] => data.tasks.filter((t) => !t.doneOn)
