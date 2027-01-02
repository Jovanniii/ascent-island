/**
 * Couche de stockage : l'appli ne parle qu'à cette interface.
 * Aujourd'hui le téléphone (localStorage) ; demain la synchronisation Supabase s'y branche
 * grâce à `subscribe`, appelé après chaque sauvegarde.
 */
import { isLocalDate } from '../engine/dates.ts'
import { SCHEMA_VERSION, type AppData } from '../engine/model.ts'

export interface Store {
  load(): AppData | null
  save(data: AppData): void
  subscribe(listener: (data: AppData) => void): () => void
}

export const STORAGE_KEY = 'ascent-island-v1'
export const DEMO_STORAGE_KEY = 'ascent-island-demo-v1'

/** Vérifie qu'un objet ressemble à des données de l'appli (import, lecture du stockage). */
export function parseAppData(value: unknown): AppData | null {
  if (!value || typeof value !== 'object') return null
  const d = value as Partial<AppData>
  if (d.schemaVersion !== SCHEMA_VERSION) return null
  if (typeof d.today !== 'string' || !Array.isArray(d.habits) || !Array.isArray(d.goals) || !Array.isArray(d.tasks)) return null
  if (!Array.isArray(d.chronicle) || typeof d.days !== 'object' || d.days === null) return null
  const { vacation: v, ...rest } = d
  // Des dates illisibles ne doivent pas figer l'île.
  const vacation = v && isLocalDate(v.from) && isLocalDate(v.to) && typeof v.updatedAt === 'string' ? { vacation: v } : {}
  return {
    ...rest,
    ...vacation,
    recoveredWeeks: d.recoveredWeeks ?? [],
    owned: d.owned ?? {},
    bank: d.bank ?? 0,
    festGauge: d.festGauge ?? 0,
    chronicleSeen: d.chronicleSeen ?? 0,
    settings: { sound: true, ...d.settings },
  } as AppData
}

interface KeyValue {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function createLocalStore(storage: KeyValue | undefined, key = STORAGE_KEY): Store {
  const listeners = new Set<(data: AppData) => void>()
  return {
    load() {
      try {
        const raw = storage?.getItem(key)
        return raw ? parseAppData(JSON.parse(raw)) : null
      } catch {
        return null
      }
    },
    save(data) {
      try {
        storage?.setItem(key, JSON.stringify(data))
      } catch {
        // Stockage plein ou interdit (navigation privée) : l'appli continue en mémoire.
      }
      listeners.forEach((l) => l(data))
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
