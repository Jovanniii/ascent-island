import { describe, expect, it, vi } from 'vitest'
import type { StoredAgentAction } from '../../supabase/functions/_shared/island.ts'
import type { AppData } from '../engine/model.ts'
import type { Store } from '../storage/store.ts'
import type { Cloud } from './cloud.ts'
import { startSync } from './controller.ts'
import { localSyncState, syncNow, type SyncDeps, type SyncState } from './syncIsland.ts'
import { habit, island } from './testData.ts'

// Application des actions simulée : une action « write_story » ajoute un point à la banque.
vi.mock('./applyActions.ts', () => ({
  applyAgentActions: (data: AppData, rows: StoredAgentAction[]) => ({
    data: rows.length ? { ...data, bank: data.bank + rows.length } : data,
    results: rows.map((r) => ({ id: r.id, result: 'ok' })),
  }),
}))

function memoryStore(initial: AppData | null) {
  let data = initial
  const listeners = new Set<(d: AppData) => void>()
  const store: Store & { saves: number } = {
    saves: 0,
    load: () => data,
    save(d) {
      data = d
      store.saves++
      for (const l of listeners) l(d)
    },
    subscribe(l) {
      listeners.add(l)
      return () => listeners.delete(l)
    },
  }
  return store
}

function fakeCloud(remote: { data: AppData; revision: number } | null, options: { email?: string | null; conflicts?: number; actions?: StoredAgentAction[] } = {}) {
  let conflicts = options.conflicts ?? 0
  let actions = options.actions ?? []
  const cloud: Cloud & { remote: typeof remote; pushes: number; marked: string[] } = {
    remote,
    pushes: 0,
    marked: [],
    userEmail: async () => (options.email === undefined ? 'victor@example.com' : options.email),
    pull: async () => cloud.remote,
    async push(data, expected) {
      cloud.pushes++
      if (conflicts > 0) {
        conflicts--
        cloud.remote = { data: cloud.remote?.data ?? data, revision: (cloud.remote?.revision ?? 0) + 1 }
        return 'conflict'
      }
      if ((cloud.remote?.revision ?? null) !== expected) return 'conflict'
      cloud.remote = { data, revision: (expected ?? 0) + 1 }
      return cloud.remote.revision
    },
    pendingActions: async () => actions,
    async markApplied(results) {
      cloud.marked.push(...results.map((r) => r.id))
      actions = actions.filter((a) => !results.some((r) => r.id === a.id))
    },
  }
  return cloud
}

function memoryState(initial: SyncState = { revision: null, dirty: false }) {
  let state = initial
  return { load: () => state, save: (s: SyncState) => void (state = s) }
}

const deps = (store: Store, cloud: Cloud, state = memoryState()): SyncDeps => ({
  store,
  cloud,
  state,
  context: () => ({ today: '2026-12-26', now: '2026-12-26T12:00:00Z', newId: () => 'id' }),
  timeZone: 'Europe/Paris',
  empty: () => island(),
})

const action = (id: string): StoredAgentAction => ({ id, kind: 'write_story', payload: {}, created_at: '' })

describe('syncNow', () => {
  it('ne fait rien sans compte', async () => {
    const cloud = fakeCloud(null, { email: null })
    expect(await syncNow(deps(memoryStore(island()), cloud))).toEqual({ status: 'signed-out' })
    expect(cloud.pushes).toBe(0)
  })

  it("envoie l'île locale la première fois", async () => {
    const local = island({ habits: [habit('h')] })
    const store = memoryStore(local)
    const cloud = fakeCloud(null)
    const state = memoryState()
    expect(await syncNow(deps(store, cloud, state))).toEqual({ status: 'synced', applied: 0, refused: 0 })
    expect(cloud.remote).toEqual({ data: local, revision: 1 })
    expect(state.load()).toEqual({ revision: 1, dirty: false })
    expect(store.saves).toBe(0)
  })

  it("crée une île vide s'il n'y en a nulle part", async () => {
    const store = memoryStore(null)
    const cloud = fakeCloud(null)
    await syncNow(deps(store, cloud))
    expect(store.load()).toEqual(island())
  })

  it("récupère l'île en ligne sur un nouvel appareil", async () => {
    const remote = island({ bank: 4 })
    const store = memoryStore(null)
    const cloud = fakeCloud({ data: remote, revision: 3 })
    await syncNow(deps(store, cloud))
    expect(store.load()).toBe(remote)
    expect(cloud.pushes).toBe(0)
  })

  it("prend l'île en ligne si rien n'a changé ici, et fusionne sinon", async () => {
    const remote = island({ habits: [habit('a', { updatedAt: '2026-12-26T10:00:00Z' })] })
    const local = island({ habits: [habit('b')] })

    const clean = memoryStore(local)
    await syncNow(deps(clean, fakeCloud({ data: remote, revision: 5 }), memoryState({ revision: 4, dirty: false })))
    expect(clean.load()).toBe(remote)

    const dirty = memoryStore(local)
    const cloud = fakeCloud({ data: remote, revision: 5 })
    await syncNow(deps(dirty, cloud, memoryState({ revision: 4, dirty: true })))
    expect(dirty.load()?.habits.map((h) => h.id)).toEqual(['b', 'a'])
    expect(cloud.remote?.revision).toBe(6)
  })

  it("n'envoie rien quand tout est à jour", async () => {
    const local = island()
    const cloud = fakeCloud({ data: local, revision: 2 })
    await syncNow(deps(memoryStore(local), cloud, memoryState({ revision: 2, dirty: false })))
    expect(cloud.pushes).toBe(0)
  })

  it("applique les actions de l'agent, sauvegarde, envoie et les marque", async () => {
    const local = island()
    const store = memoryStore(local)
    const cloud = fakeCloud({ data: local, revision: 2 }, { actions: [action('a1'), action('a2')] })
    const outcome = await syncNow(deps(store, cloud, memoryState({ revision: 2, dirty: false })))
    expect(outcome).toMatchObject({ status: 'synced', applied: 2, refused: 0, data: { bank: 2 } })
    expect(store.load()?.bank).toBe(2)
    expect(cloud.remote).toMatchObject({ revision: 3, data: { bank: 2 } })
    expect(cloud.marked).toEqual(['a1', 'a2'])
  })

  it('recommence après un conflit, puis abandonne', async () => {
    const cloud = fakeCloud({ data: island(), revision: 1 }, { conflicts: 1 })
    expect(await syncNow(deps(memoryStore(island()), cloud, memoryState({ revision: 1, dirty: true })))).toMatchObject({ status: 'synced' })
    expect(cloud.pushes).toBe(2)

    const stubborn = fakeCloud({ data: island(), revision: 1 }, { conflicts: 9 })
    expect(await syncNow(deps(memoryStore(island()), stubborn, memoryState({ revision: 1, dirty: true })))).toEqual({
      status: 'error', message: 'Trop de conflits, nouvel essai plus tard.',
    })
  })

  it('rend une erreur lisible quand le réseau manque', async () => {
    const cloud = fakeCloud(null)
    cloud.pull = () => Promise.reject(new Error('Failed to fetch'))
    expect(await syncNow(deps(memoryStore(island()), cloud))).toEqual({ status: 'error', message: 'Failed to fetch' })
    cloud.pull = () => Promise.reject('hors ligne')
    expect(await syncNow(deps(memoryStore(island()), cloud))).toEqual({ status: 'error', message: 'hors ligne' })
  })
})

describe('localSyncState', () => {
  it('retient la révision et relit prudemment', () => {
    const map = new Map<string, string>()
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) } as Storage
    const s = localSyncState(storage)
    expect(s.load()).toEqual({ revision: null, dirty: false })
    s.save({ revision: 4, dirty: true })
    expect(s.load()).toEqual({ revision: 4, dirty: true })
    map.set('ascent-island-sync', '{oups')
    expect(s.load()).toEqual({ revision: null, dirty: false })
  })
})

describe('startSync', () => {
  it('synchronise au démarrage, puis après chaque sauvegarde de l’utilisateur', async () => {
    vi.useFakeTimers()
    const store = memoryStore(island())
    const cloud = fakeCloud(null, { actions: [action('a1')] })
    const state = memoryState()
    const seen: string[] = []
    const controller = startSync(deps(store, cloud, state), { delayMs: 1000 })
    controller.onChange((o) => seen.push(o.status))
    await vi.runAllTimersAsync()
    const first = controller.last()
    expect(first).toMatchObject({ status: 'synced', applied: 1, refused: 0 })
    // La sauvegarde faite par la synchro ne marque pas l'île comme modifiée, ni l'interface qui la ressauvegarde.
    expect(state.load().dirty).toBe(false)
    if (first?.status === 'synced' && first.data) store.save(first.data)
    expect(state.load().dirty).toBe(false)

    store.save(island({ bank: 10 }))
    expect(state.load().dirty).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    expect(cloud.remote?.data.bank).toBe(10)
    expect(state.load().dirty).toBe(false)
    expect(seen).toEqual(['synced', 'synced'])

    controller.stop()
    store.save(island({ bank: 11 }))
    await vi.runAllTimersAsync()
    expect(cloud.remote?.data.bank).toBe(10)
    vi.useRealTimers()
  })

  it('regroupe les demandes pendant une synchro et écoute le réseau', async () => {
    const store = memoryStore(island())
    const cloud = fakeCloud(null)
    const handlers = new Map<string, () => void>()
    const target = {
      addEventListener: (name: string, fn: () => void) => void handlers.set(name, fn),
      removeEventListener: (name: string) => void handlers.delete(name),
      document: { visibilityState: 'visible' } as Document,
    }
    const controller = startSync(deps(store, cloud), { target: target as never })
    const again = controller.sync()
    await again
    expect(cloud.pushes).toBe(1)
    handlers.get('online')?.()
    handlers.get('visibilitychange')?.()
    await controller.sync()
    expect(controller.last()?.status).toBe('synced')
    controller.stop()
    expect(handlers.size).toBe(0)
  })
})
