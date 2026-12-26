/** Hasard reproductible : la même graine donne toujours la même suite (utile pour rejouer une journée). */
export type Rng = () => number

export function seededRng(seed: number): Rng {
  let s = Math.abs(Math.floor(seed)) % 2147483647 || 1
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

/** Graine tirée d'un texte (une date, un identifiant). */
export function hashSeed(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export const pickIndex = (length: number, rng: Rng): number => Math.floor(rng() * length) % Math.max(1, length)
