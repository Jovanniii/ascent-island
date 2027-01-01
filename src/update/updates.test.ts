import { describe, expect, it } from 'vitest'
import { freshNews, onReturn, parseNews, SEEN_KEY } from './updates.ts'

const memory = (seen?: string) => {
  const m = new Map(seen === undefined ? [] : [[SEEN_KEY, seen]])
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}
const MIN = 60_000

describe('mises à jour', () => {
  it("s'installe seule seulement si elle est prête, l'appli libre, et l'absence longue", () => {
    expect(onReturn(45 * MIN, true, true)).toBe('install')
    expect(onReturn(45 * MIN, true, false)).toBe('check')
    expect(onReturn(45 * MIN, false, true)).toBe('check')
    expect(onReturn(5 * MIN, true, true)).toBe('check')
    expect(onReturn(30_000, true, true)).toBe(null)
  })
  it('ne répète pas la phrase de la version ouverte', () => {
    expect(parseNews({ news: ' Un musée ' }, 'Avant')).toBe('Un musée')
    for (const v of [{ news: 'Avant' }, { news: '' }, { news: 3 }, {}, null]) expect(parseNews(v, 'Avant')).toBeUndefined()
  })
  it('annonce chaque version une seule fois, et rien à la première ouverture', () => {
    const s = memory('Avant')
    expect(freshNews(s, 'Un musée', true)).toBe('Un musée')
    expect(freshNews(s, 'Un musée', true)).toBeUndefined()
    expect(freshNews(memory(), 'Un musée', false)).toBeUndefined()
    expect(freshNews(memory(), 'Un musée', true)).toBe('Un musée')
  })
})
