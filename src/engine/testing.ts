/** Outils partagés par les tests du moteur. */
import type { Context } from './model.ts'

export function testCtx(today = '2026-12-21'): Context {
  let n = 0
  return { today, now: `${today}T09:00:00.000Z`, newId: () => `id-${++n}` }
}
