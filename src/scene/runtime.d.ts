/** Interface du moteur de rendu de l'île (runtime.js). */
import type { RoleId } from '../engine/model.ts'

export interface SceneResident {
  id: string
  role: RoleId
  /** Nom de l'habitude, pour le domaine. */
  name: string
  /** Prénom de l'habitant, pour l'étiquette. */
  who: string
  color: string
  /** Couleur de la pastille d'humeur. */
  dotColor: string
  /** Texte court de l'étiquette (« en forme », « en vacances », « ✝ »). */
  status: string
  forme: number
  level: number
  dead: boolean
  paused: boolean
  done: boolean
}

export interface SceneGoal {
  id: string
  /** Sommet : 0, 1 ou 2. */
  slot: number
  name: string
  color: string
  reached: number
}

export interface SceneTask {
  id: string
  name: string
  urgent: boolean
}

export interface SceneView {
  residents: SceneResident[]
  goals: SceneGoal[]
  tasks: SceneTask[]
  /** Décor à afficher (identifiants, répétés autant de fois que possédés). */
  items: string[]
  refugeColors: string[]
  visitorColor: string | null
  flame: { state: 'feu' | 'braise' | 'eteint'; streak: number; full: boolean }
}

export interface SceneCallbacks {
  onLantern?: (habitId: string) => void
  onResident?: (habitId: string) => void
  onTask?: (taskId: string) => void
  onGoal?: (goalId: string) => void
  onRefuge?: () => void
}

export interface IslandScene {
  sync(view: SceneView): void
  renderNow(dt?: number): void
  home(): void
  overview(): void
  focusResident(id: string): void
  focusGoal(id: string): void
  focusTask(id: string): void
  focusRefuge(): void
  focusFlame(): void
  focusLastItem(): void
  habitDone(id: string, color: string): void
  taskDone(id: string): void
  goalStep(id: string, reached: number): void
  celebrate(): void
  fanfare(): void
  pop(): void
  setSound(on: boolean): void
  dispose(): void
}

export function createIslandScene(
  canvas: HTMLCanvasElement,
  tags: HTMLElement,
  callbacks: SceneCallbacks,
  options?: { reduceMotion?: boolean; sound?: boolean; preserveDrawingBuffer?: boolean },
): IslandScene
