import { useState, type FormEvent } from 'react'
import { askAccount, askVisit, type Account, type AccountAction } from '../../sync/cloud.ts'
import { beauCode, invitation, lireCode, useCompte } from '../../socle/comptes/index.ts'
import { useApi } from '../context.ts'

/** Se relier à une autre personne : chacun garde son île, et choisit si l'autre peut la visiter. */
export function Partner() {
  const api = useApi()
  const [account, setAccount] = useState<Account | null>(null)
  const { etat, occupe, souci, agir } = useCompte(async (action) => {
    const r = await askAccount(action)
    setAccount(r)
    return r
  })
  const [visiting, setVisiting] = useState(false)
  // La brique ne connaît que les demandes communes : le prénom et la visite passent par la même porte.
  const send = (action: AccountAction) => agir(action as Parameters<typeof agir>[0])

  const visit = async () => {
    setVisiting(true)
    try {
      api.visit(await askVisit())
    } catch (e) {
      api.toast(typeof (e as { status?: number }).status === 'number' ? (e as Error).message : 'Il faut une connexion pour visiter.')
    } finally {
      setVisiting(false)
    }
  }
  const split = (name: string) => {
    if (confirm(`Te séparer de ${name} ? Chacun garde son île, et les visites s'arrêtent.`)) void send({ genre: 'separer' })
  }

  return (
    <div>
      <div className="sec">À deux</div>
      {souci && <p className="lead" role="alert">{souci}</p>}
      {!etat || !account ? !souci && <p className="lead" role="status">Un instant…</p> : etat.lien ? (
        <>
          <p className="lead">Tu es relié à <strong>{etat.lien.prenom}</strong>. Chacun a son île.</p>
          <button className="row can" type="button" disabled={visiting || !account.visite.possible} onClick={() => void visit()}>
            <div><b>Visiter l'île de {etat.lien.prenom}</b><span>{account.visite.possible ? 'Ses habitants et ses cordées, sans rien pouvoir changer' : `${etat.lien.prenom} n'a pas ouvert son île aux visites`}</span></div><strong>›</strong>
          </button>
          <button className="row" type="button" role="switch" aria-checked={account.visite.ouverte} disabled={occupe} onClick={() => void send({ genre: 'visite', ouverte: !account.visite.ouverte })}>
            <div><b>Laisser {etat.lien.prenom} visiter mon île</b><span>Tes habitudes et tes objectifs se voient. Le nom de tes tâches et ta chronique restent à toi.</span></div>
            <strong>{account.visite.ouverte ? 'Oui' : 'Non'}</strong>
          </button>
          <button className="row" type="button" disabled={occupe} onClick={() => split(etat.lien!.prenom)}>
            <div><b>Se séparer</b><span>Chacun garde son île</span></div><strong>›</strong>
          </button>
        </>
      ) : account.prenom ? (
        <Invite busy={occupe} pending={!!etat.invitation_expire_le} ask={send} />
      ) : (
        <FirstName busy={occupe} onSave={(prenom) => void send({ genre: 'prenom', prenom })} />
      )}
    </div>
  )
}

function FirstName({ busy, onSave }: { busy: boolean; onSave: (name: string) => void }) {
  const [name, setName] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim()) onSave(name.trim())
  }
  return (
    <form onSubmit={submit}>
      <p className="lead">Relie ton île à celle d'une autre personne, pour vous rendre visite. Dis-lui d'abord qui tu es.</p>
      <div className="field">
        <label htmlFor="first-name">Ton prénom</label>
        <input id="first-name" type="text" autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="actions"><button className="btn primary" type="submit" disabled={busy || !name.trim()}>Continuer</button></div>
    </form>
  )
}

function Invite({ busy, pending, ask }: { busy: boolean; pending: boolean; ask: (action: AccountAction) => Promise<{ code?: string; de?: string } | null> }) {
  const { toast } = useApi()
  const [code, setCode] = useState('')
  const [received, setReceived] = useState('')
  const [from, setFrom] = useState('')

  const share = async () => {
    const text = invitation('Ascent', code).replace('« Mon compte »', '« Les habitants », « À deux »').replace('Installe l’appli', `Ouvre ${location.origin}${import.meta.env.BASE_URL}`)
    try {
      if (navigator.share) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        toast('Invitation copiée')
      }
    } catch {
      // Partage refermé sans rien envoyer : le code reste affiché.
    }
  }

  return (
    <>
      {code ? (
        <>
          <p className="link-code" aria-label={code.split('').join(' ')}>{beauCode(code)}</p>
          <p className="lead">Valable 24 heures, une seule fois.</p>
          <div className="actions">
            <button className="btn" type="button" disabled={busy} onClick={() => void ask({ genre: 'annuler_invitation' }).then((r) => r && setCode(''))}>Annuler ce code</button>
            <button className="btn primary" type="button" onClick={() => void share()}>Envoyer</button>
          </div>
        </>
      ) : (
        <button className="row can" type="button" disabled={busy} onClick={() => void ask({ genre: 'inviter' }).then((r) => r?.code && setCode(r.code))}>
          <div><b>Inviter quelqu'un</b><span>{pending ? 'Un code attend déjà une réponse. En créer un autre le remplace.' : "Un code à lui envoyer. Chacun garde son île, et décide si l'autre peut la visiter."}</span></div><strong>＋</strong>
        </button>
      )}
      {from ? (
        <>
          <p className="lead"><strong>{from}</strong> t'invite à relier vos îles. Chacun garde la sienne.</p>
          <div className="actions">
            <button className="btn" type="button" disabled={busy} onClick={() => { setFrom(''); setReceived('') }}>Non merci</button>
            <button className="btn primary" type="button" disabled={busy} onClick={() => void ask({ genre: 'accepter', code: received }).then((r) => { if (!r) { setFrom(''); setReceived('') } })}>Accepter</button>
          </div>
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void ask({ genre: 'voir', code: received }).then((r) => r?.de && setFrom(r.de)) }}>
          <div className="field">
            <label htmlFor="link-code">J'ai reçu un code</label>
            <input id="link-code" type="text" autoComplete="off" autoCapitalize="characters" placeholder="ABCD-EFGH" value={received.length > 4 ? `${received.slice(0, 4)}-${received.slice(4)}` : received} onChange={(e) => setReceived(lireCode(e.target.value))} />
          </div>
          <div className="actions"><button className="btn" type="submit" disabled={busy || received.length < 8}>Voir de qui il vient</button></div>
        </form>
      )}
    </>
  )
}
