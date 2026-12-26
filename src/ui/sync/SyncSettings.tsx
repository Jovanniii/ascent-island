import { useEffect, useState, type FormEvent } from 'react'
import {
  agentKeyStatus,
  createAgentKey,
  revokeAgentKey,
  signIn,
  signOut,
  signUp,
  supabaseCloud,
  type AgentKeyStatus,
} from '../../sync/cloud.ts'
import { agentServerUrl } from '../../sync/config.ts'
import { syncController } from '../../sync/index.ts'
import { useApi } from '../context.ts'
import type { SyncOutcome } from '../../sync/syncIsland.ts'

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

function describe(outcome: SyncOutcome | null): string {
  if (!outcome) return 'Synchronisation en cours…'
  if (outcome.status === 'signed-out') return 'Non connecté.'
  if (outcome.status === 'error') return `Pas de synchro pour l'instant (${outcome.message}). Ton île reste sur ce téléphone.`
  const parts = ['Île sauvegardée en ligne.']
  if (outcome.applied) parts.push(`${outcome.applied} action${outcome.applied > 1 ? 's' : ''} de Dot appliquée${outcome.applied > 1 ? 's' : ''}.`)
  if (outcome.refused) parts.push(`${outcome.refused} refusée${outcome.refused > 1 ? 's' : ''}.`)
  return parts.join(' ')
}

/** Réglages « Compte et Dot » : connexion, synchro et accès de l'agent IA. */
export function SyncSettings() {
  const { demo } = useApi()
  if (demo) {
    return (
      <section className="sync-settings" aria-label="Compte et Dot">
        <div className="sec">Compte et Dot</div>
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
      <section className="sync-settings" aria-busy="true" aria-label="Compte et Dot">
        <div className="sec">Compte et Dot</div>
      </section>
    )
  }

  return (
    <section className="sync-settings" aria-label="Compte et Dot">
      <div className="sec">Compte et Dot</div>
      {email ? (
        <>
          <p className="lead">
            Connecté : <strong>{email}</strong>
          </p>
          <p className="lead" role="status">{describe(outcome)}</p>
          <button className="row" type="button" disabled={busy} onClick={() => void act(async () => void (await syncController()?.sync()))}>
            <div><b>Synchroniser</b><span>Envoie ton île et récupère ce que Dot a noté</span></div><strong>⟳</strong>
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
      <p className="lead">Ton île vit sur ce téléphone. Avec un compte, elle est aussi sauvegardée en ligne et ton agent Dot peut la lire.</p>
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

function AgentAccess() {
  const [status, setStatus] = useState<AgentKeyStatus | null | undefined>(undefined)
  const [url, setUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void agentKeyStatus().then(setStatus, () => setStatus(null))
  }, [])

  const create = async () => {
    setError(null)
    try {
      const key = await createAgentKey()
      setUrl(agentServerUrl(key))
      setStatus(await agentKeyStatus())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }
  const revoke = async () => {
    await revokeAgentKey()
    setUrl(null)
    setStatus(null)
  }
  const copy = async () => {
    if (!url) return
    await navigator.clipboard.writeText(url)
    setCopied(true)
  }

  return (
    <div className="agent-access">
      {url ? (
        <>
          <p className="lead">Voici l'adresse secrète de ton île pour Dot. Elle ne s'affichera qu'une fois : garde-la pour toi.</p>
          <p className="lead agent-url"><code>{url}</code></p>
          <button className="row can" type="button" onClick={() => void copy()}>
            <div><b>{copied ? 'Adresse copiée' : "Copier l'adresse"}</b><span>À coller dans ChatGPT</span></div><strong>⧉</strong>
          </button>
          <ol className="lead">
            <li>Dans ChatGPT (sur le web) : Réglages, Applis, Paramètres avancés, active le mode développeur.</li>
            <li>Crée une appli : nom « Ascent », colle l'adresse, authentification « Aucune ».</li>
            <li>Dans une discussion avec Dot, ajoute l'appli Ascent et demande-lui : « Lis mon île ».</li>
          </ol>
        </>
      ) : status ? (
        <p className="lead">
          Dot a une adresse depuis le {dateTime(status.createdAt)}
          {status.lastUsedAt ? `, dernière visite le ${dateTime(status.lastUsedAt)}.` : ", mais ne l'a pas encore utilisée."}
        </p>
      ) : status === null ? (
        <p className="lead">Donne à Dot l'accès à ton île : il pourra la lire, cocher tes habitudes, ajouter des tâches et écrire les histoires des habitants.</p>
      ) : null}
      <button className={status ? 'row' : 'row can'} type="button" onClick={() => void create()}>
        <div>
          <b>{status ? 'Nouvelle adresse pour Dot' : 'Connecter Dot'}</b>
          <span>{status ? "Remplace l'ancienne, qui cesse de marcher" : 'Une adresse secrète à coller dans ChatGPT'}</span>
        </div>
        <strong>›</strong>
      </button>
      {status && (
        <button className="row" type="button" onClick={() => void revoke()}>
          <div><b>Couper l'accès de Dot</b><span>Il ne pourra plus lire ni écrire ton île</span></div><strong>✕</strong>
        </button>
      )}
      {error && <p className="lead" role="alert">{error}</p>}
    </div>
  )
}
