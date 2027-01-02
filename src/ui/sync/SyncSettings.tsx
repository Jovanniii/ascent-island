import { useEffect, useState } from 'react'
import { enter, signOut, supabaseCloud } from '../../sync/cloud.ts'
import { syncController } from '../../sync/index.ts'
import { useApi } from '../context.ts'
import type { SyncOutcome } from '../../sync/syncIsland.ts'
import { AgentAccess } from './AgentAccess.tsx'
import { Deletion } from './Deletion.tsx'
import { Entrance } from './Entrance.tsx'
import { Partner } from './Partner.tsx'
import { Protection } from './Protection.tsx'

function describe(outcome: SyncOutcome | null): string {
  if (!outcome) return 'Synchronisation en cours…'
  if (outcome.status === 'signed-out') return 'Non connecté.'
  if (outcome.status === 'error') return `Pas de synchro pour l'instant (${outcome.message}). Ton île reste sur ce téléphone.`
  const parts = ['Île sauvegardée en ligne.']
  if (outcome.applied) parts.push(`${outcome.applied} action${outcome.applied > 1 ? 's' : ''} de tes agents appliquée${outcome.applied > 1 ? 's' : ''}.`)
  if (outcome.refused) parts.push(`${outcome.refused} refusée${outcome.refused > 1 ? 's' : ''}.`)
  return parts.join(' ')
}

/** Réglages « Compte et agents » : connexion, synchro, liaison avec une autre personne et accès des agents IA. */
export function SyncSettings() {
  const { demo } = useApi()
  if (demo) {
    return (
      <section className="sync-settings" aria-label="Compte et agents">
        <div className="sec">Compte et agents</div>
        <p className="lead">L'île de démonstration reste sur cet appareil : elle n'est jamais envoyée en ligne.</p>
      </section>
    )
  }
  return <AccountAndAgent />
}

function AccountAndAgent() {
  const [email, setEmail] = useState<string | null | undefined>(undefined)
  const [outcome, setOutcome] = useState<SyncOutcome | null>(() => syncController()?.last() ?? null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    void supabaseCloud.userEmail().then((e) => alive && setEmail(e), () => alive && setEmail(null))
    const off = syncController()?.onChange(setOutcome)
    return () => {
      alive = false
      off?.()
    }
  }, [])

  const act = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(typeof (e as { status?: number }).status === 'number' ? (e as Error).message : 'Il faut une connexion pour ça.')
    } finally {
      setBusy(false)
    }
  }

  if (email === undefined) {
    return (
      <section className="sync-settings" aria-busy="true" aria-label="Compte et agents">
        <div className="sec">Compte et agents</div>
      </section>
    )
  }

  return (
    <section className="sync-settings" aria-label="Compte et agents">
      <div className="sec">Compte et agents</div>
      {email ? (
        <>
          <p className="lead">
            Connecté : <strong>{email}</strong>
          </p>
          <p className="lead" role="status">{describe(outcome)}</p>
          <button className="row" type="button" disabled={busy} onClick={() => void act(async () => void (await syncController()?.sync()))}>
            <div><b>Synchroniser</b><span>Envoie ton île et récupère ce que tes agents ont noté</span></div><strong>⟳</strong>
          </button>
          <button className="row" type="button" disabled={busy} onClick={() => void act(async () => { await signOut(); setEmail(null) })}>
            <div><b>Se déconnecter</b><span>Ton île reste sur ce téléphone</span></div><strong>›</strong>
          </button>
          <Partner />
          <AgentAccess />
          <Protection />
          <Deletion />
        </>
      ) : (
        <Entrance
          busy={busy}
          onEnter={(entry) =>
            act(async () => {
              await enter(entry)
              setEmail(await supabaseCloud.userEmail())
              setOutcome((await syncController()?.sync()) ?? null)
            })
          }
        />
      )}
      {error && <p className="lead" role="alert">{error}</p>}
    </section>
  )
}
