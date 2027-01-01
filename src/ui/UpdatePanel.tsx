/** Panneau de mise à jour : une version est prête, ou vient de s'ouvrir. */
import { useEffect, useSyncExternalStore } from 'react'
import { dismissNews, getUpdates, installUpdate, postponeUpdate, setFree, subscribeUpdates } from '../update/updates.ts'

export function UpdatePanel({ free }: { free: boolean }) {
  const u = useSyncExternalStore(subscribeUpdates, getUpdates)
  useEffect(() => setFree(() => free), [free])
  useEffect(() => {
    if (!u.updated) return
    const t = setTimeout(dismissNews, 9000)
    return () => clearTimeout(t)
  }, [u.updated])

  const view = u.installing ? { title: 'Installation…' }
    : u.failed ? { title: "La mise à jour n'est pas passée", text: 'Tes données sont intactes. Vérifie ta connexion.', ok: 'Réessayer' }
      : u.ready ? { title: 'Nouvelle version prête', text: u.news ?? "L'appli se relance en quelques secondes.", ok: 'Installer' }
        : u.updated ? { title: "C'est à jour", text: u.updated } : null
  // Une feuille ouverte passe d'abord : le panneau attend qu'elle se ferme.
  const shown = view && (free || u.installing) ? view : null

  return (
    <div role="status" aria-live="polite">
      {shown && (
        <div className="update">
          <h2>{shown.title}</h2>
          {shown.text && <p>{shown.text}</p>}
          {shown.ok && (
            <div className="actions" style={{ padding: 0 }}>
              <button className="btn" onClick={postponeUpdate}>Plus tard</button>
              <button className="btn primary" onClick={installUpdate}>{shown.ok}</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
