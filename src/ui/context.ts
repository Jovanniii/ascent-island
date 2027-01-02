/** Ce que les écrans partagent : les données, les actions, la scène 3D et les messages. */
import { createContext, useContext } from 'react'
import type { AppData } from '../engine/model.ts'
import type { IslandScene } from '../scene/runtime.js'
import type { VisitedIsland } from '../sync/cloud.ts'
import type { Action } from './useIsland.ts'

export type SheetState =
  | { kind: 'resident'; id: string }
  | { kind: 'goal'; id: string }
  | { kind: 'habitForm'; id?: string }
  | { kind: 'goalForm'; id?: string }
  | { kind: 'taskForm'; id?: string }
  | { kind: 'chronicle'; since?: number }
  | { kind: 'people' | 'refuge' | 'flame' | 'day' | 'shop' | 'bonus' | 'tasks' | 'vacation' }

export interface Toast {
  text: string
  ms?: number
  action?: { label: string; run: () => void }
}

export interface IslandApi {
  data: AppData
  act: (action: Action) => { before: AppData; after: AppData }
  replace: (data: AppData) => void
  open: (sheet: SheetState) => void
  close: () => void
  toast: (t: Toast | string) => void
  scene: () => IslandScene | null
  demo: boolean
  /** Part visiter l'île de la personne reliée. */
  visit: (island: VisitedIsland) => void
}

export const IslandContext = createContext<IslandApi | null>(null)

export function useApi(): IslandApi {
  const api = useContext(IslandContext)
  if (!api) throw new Error("useApi doit être utilisé dans l'appli")
  return api
}
