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

  if (email === undefined) return <section className="sync-settings" aria-busy="true"><h2>Compte et Dot</h2></section>

  return (
    <section className="sync-settings" aria-labelledby="sync-title">
      <h2 id="sync-title">Compte et Dot</h2>
      {email ? (
        <>
          <p>
            Connecté : <strong>{email}</strong>
          </p>
          <p role="status">{describe(outcome)}</p>
          <div className="sync-row">
            <button type="button" disabled={busy} onClick={() => void act(async () => void (await syncController()?.sync()))}>
              Synchroniser
            </button>
            <button type="button" disabled={busy} onClick={() => void act(async () => { await signOut(); setEmail(null) })}>
              Se déconnecter
            </button>
          </div>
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
      {error && <p role="alert">{error}</p>}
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
      <p>Ton île vit sur ce téléphone. Avec un compte, elle est aussi sauvegardée en ligne et ton agent Dot peut la lire.</p>
      <label>
        E-mail
        <input type="email" autoComplete="email" required value={mail} onChange={(e) => setMail(e.target.value)} />
      </label>
      <label>
        Mot de passe
        <input type="password" autoComplete="current-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <div className="sync-row">
        <button type="submit" disabled={busy}>Se connecter</button>
        <button type="button" disabled={busy || !mail || password.length < 8} onClick={() => submit(true)()}>
          Créer mon compte
        </button>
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
      <h3>Ton agent Dot</h3>
      {url ? (
        <>
          <p>Voici l'adresse secrète de ton île pour Dot. Elle ne s'affichera qu'une fois : garde-la pour toi.</p>
          <p className="agent-url"><code>{url}</code></p>
          <button type="button" onClick={() => void copy()}>{copied ? 'Copiée' : "Copier l'adresse"}</button>
          <ol>
            <li>Dans ChatGPT (sur le web) : Réglages, Applis, Paramètres avancés, active le mode développeur.</li>
            <li>Crée une appli : nom « Ascent », colle l'adresse, authentification « Aucune ».</li>
            <li>Dans une discussion avec Dot, ajoute l'appli Ascent et demande-lui : « Lis mon île ».</li>
          </ol>
        </>
      ) : status ? (
        <p>
          Dot a une adresse depuis le {dateTime(status.createdAt)}
          {status.lastUsedAt ? `, dernière visite le ${dateTime(status.lastUsedAt)}.` : ", mais ne l'a pas encore utilisée."}
        </p>
      ) : status === null ? (
        <p>Donne à Dot l'accès à ton île : il pourra la lire, cocher tes habitudes, ajouter des tâches et écrire les histoires des habitants.</p>
      ) : null}
      <div className="sync-row">
        <button type="button" onClick={() => void create()}>{status ? 'Nouvelle adresse' : 'Connecter Dot'}</button>
        {status && <button type="button" onClick={() => void revoke()}>Couper l'accès</button>}
      </div>
      {status && !url && <p className="meta">Une nouvelle adresse remplace l'ancienne, qui cesse de marcher.</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
