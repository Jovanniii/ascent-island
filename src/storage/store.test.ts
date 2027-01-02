import { describe, expect, it, vi } from 'vitest'
import { emptyData } from '../engine/model.ts'
import { createLocalStore, parseAppData } from './store.ts'

function memory() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}

describe('stockage local', () => {
  it('sauvegarde, relit et prévient les abonnés', () => {
    const mem = memory()
    const store = createLocalStore(mem)
    expect(store.load()).toBeNull()
    const spy = vi.fn()
    const off = store.subscribe(spy)
    const d = emptyData('2026-12-21')
    store.save(d)
    expect(store.load()).toEqual(d)
    expect(spy).toHaveBeenCalledWith(d)
    off()
    store.save(d)
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('ignore des données abîmées ou d’une autre version', () => {
    const mem = memory()
    mem.setItem('ascent-island-v1', '{pas du json')
    expect(createLocalStore(mem).load()).toBeNull()
    expect(parseAppData({ ...emptyData('2026-12-21'), schemaVersion: 99 })).toBeNull()
    expect(parseAppData({ schemaVersion: 1 })).toBeNull()
    expect(parseAppData(null)).toBeNull()
  })

  it('complète les champs manquants', () => {
    const rest: Record<string, unknown> = { ...emptyData('2026-12-21') }
    delete rest.settings
    delete rest.owned
    expect(parseAppData(rest)?.settings.sound).toBe(true)
    expect(parseAppData(rest)?.owned).toEqual({})
  })

  it('garde les vacances lisibles, et oublie les autres', () => {
    const vacation = { from: '2026-12-24', to: '2027-01-02', updatedAt: '2026-12-21T09:00:00Z' }
    expect(parseAppData({ ...emptyData('2026-12-21'), vacation })?.vacation).toEqual(vacation)
    expect(parseAppData({ ...emptyData('2026-12-21'), vacation: { ...vacation, to: 'jamais' } })).not.toHaveProperty('vacation')
  })

  it("continue quand le stockage est plein", () => {
    const store = createLocalStore({ getItem: () => null, setItem: () => { throw new Error('plein') } })
    expect(() => store.save(emptyData('2026-12-21'))).not.toThrow()
    expect(createLocalStore(undefined).load()).toBeNull()
  })
})
