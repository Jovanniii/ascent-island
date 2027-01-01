import { useEffect, useState, type FormEvent } from 'react'
import { signIn, signOut, signUp, supabaseCloud } from '../../sync/cloud.ts'
import { syncController } from '../../sync/index.ts'
import { useApi } from '../context.ts'
import type { SyncOutcome } from '../../sync/syncIsland.ts'
import { AgentAccess } from './AgentAccess.tsx'

function describe(outcome: SyncOutcome | null): string {
  if (!outcome) return 'Synchronisation en cours…'
  if (outcome.status === 'signed-out') return 'Non connecté.'
  if (outcome.status === 'error') return `Pas de synchro pour l'instant (${outcome.message}). Ton île reste sur ce téléphone.`
  const parts = ['Île sauvegardée en ligne.']
  if (outcome.applied) parts.push(`${outcome.applied} action${outcome.applied > 1 ? 's' : ''} de tes agents appliquée${outcome.applied > 1 ? 's' : ''}.`)
  if (outcome.refused) parts.push(`${outcome.refused} refusée${outcome.refused > 1 ? 's' : ''}.`)
  return parts.join(' ')
}

/** Réglages « Compte et agents » : connexion, synchro et accès des agents IA. */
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
      setError(e instanceof Error ? e.message : String(e))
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
          <AgentAccess />
        </>
      ) : (
        <SignInForm
          busy={busy}
          onSubmit={(mail, password, create) =>
            act(async () => {
              if (create && (await signUp(mail, password))) {
                setError('Compte créé : valide le lien reçu par e-mail, puis connecte-toi ici.')
                return
              }
              if (!create) await signIn(mail, password)
              setEmail(mail)
              setOutcome((await syncController()?.sync()) ?? null)
            })
          }
        />
      )}
      {error && <p className="lead" role="alert">{error}</p>}
    </section>
  )
}

function SignInForm({ busy, onSubmit }: { busy: boolean; onSubmit: (email: string, password: string, create: boolean) => void }) {
  const [mail, setMail] = useState('')
  const [password, setPassword] = useState('')
  const submit = (create: boolean) => (e?: FormEvent) => {
    e?.preventDefault()
    onSubmit(mail.trim(), password, create)
  }
  return (
    <form onSubmit={submit(false)}>
      <p className="lead">Ton île vit sur ce téléphone. Avec un compte, elle est aussi sauvegardée en ligne et tes agents IA peuvent la lire.</p>
      <div className="field">
        <label htmlFor="sync-mail">E-mail</label>
        <input id="sync-mail" type="email" autoComplete="email" required value={mail} onChange={(e) => setMail(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="sync-password">Mot de passe</label>
        <input id="sync-password" type="password" autoComplete="current-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        <small>8 caractères au moins.</small>
      </div>
      <div className="actions">
        <button className="btn" type="button" disabled={busy || !mail || password.length < 8} onClick={() => submit(true)()}>
          Créer mon compte
        </button>
        <button className="btn primary" type="submit" disabled={busy}>Se connecter</button>
      </div>
    </form>
  )
}
