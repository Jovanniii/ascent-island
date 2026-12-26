import { toLocalDate } from '../engine/dates.ts'

/**
 * Écran d'attente : la base technique est en place, l'île arrive une fois
 * le prototype validé.
 */
export function App() {
  return (
    <main className="placeholder">
      <h1>Ascent</h1>
      <p>L'île se prépare.</p>
      <p className="meta">
        Version {__APP_VERSION__} · {toLocalDate(new Date())}
      </p>
    </main>
  )
}
