import { useState } from 'react'
import { askVisit, type AccountAction } from '../../sync/cloud.ts'
import { beauCode, invitation, lireCode, questionPartage } from '../../socle/comptes/index.ts'
import { useApi } from '../context.ts'
import type { AccountHandle } from './useAccount.ts'

/** Se relier à une autre personne : chacun garde son île, et choisit si l'autre peut la visiter. */
export function Partner({ account: { state, busy: occupe, send } }: { account: AccountHandle }) {
  const api = useApi()
  const [visiting, setVisiting] = useState(false)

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
    if (confirm(`Te séparer de ${name} ? Vos comptes ne seront plus reliés, dans aucune appli. Chacun garde son île et une copie de ce qui était à vous deux.`)) void send({ genre: 'separer' })
  }
  const stop = (name: string) => {
    if (confirm(`Ne plus partager Ascent avec ${name} ? Les visites s'arrêtent. Vos autres applis ne changent pas.`)) void send({ genre: 'partager', oui: false })
  }
  // Sans compte unique, il n'y a rien à relier : l'invitation à y passer est juste au-dessus.
  if (!state || (!state.etat.email && !state.etat.lien)) return null
  const { etat, visite } = state
  const question = questionPartage(etat, 'Ascent')

  return (
    <div>
      <div className="sec">À deux</div>
      {etat.lien ? (
        <>
          <p className="lead">Tu es relié à <strong>{etat.lien.prenom}</strong>. Chacun a son île.</p>
          <button className="row can" type="button" disabled={visiting || !visite.possible} onClick={() => void visit()}>
            <div><b>Visiter l'île de {etat.lien.prenom}</b><span>{visite.possible ? 'Ses habitants et ses cordées, sans rien pouvoir changer' : `${etat.lien.prenom} n'a pas ouvert son île aux visites`}</span></div><strong>›</strong>
          </button>
          <button className="row" type="button" role="switch" aria-checked={visite.ouverte} disabled={occupe} onClick={() => void send({ genre: 'visite', ouverte: !visite.ouverte })}>
            <div><b>Laisser {etat.lien.prenom} visiter mon île</b><span>Tes habitudes et tes objectifs se voient. Le nom de tes tâches et ta chronique restent à toi.</span></div>
            <strong>{visite.ouverte ? 'Oui' : 'Non'}</strong>
          </button>
          {etat.relie && (
            <button className="row" type="button" disabled={occupe} onClick={() => stop(etat.lien!.prenom)}>
              <div><b>Ne plus partager Ascent</b><span>Vos autres applis ne changent pas</span></div><strong>›</strong>
            </button>
          )}
          <button className="row" type="button" disabled={occupe} onClick={() => split(etat.lien!.prenom)}>
            <div><b>{etat.relie ? 'Se séparer partout' : 'Se séparer'}</b><span>Chacun garde son île</span></div><strong>›</strong>
          </button>
        </>
      ) : question && etat.relie ? (
        <>
          <p className="lead"><strong>{question.texte}</strong> Chacun garde son île, et décide si l'autre peut la visiter.</p>
          <div className="actions">
            {etat.relie.moi !== false && <button className="btn" type="button" disabled={occupe} onClick={() => void send({ genre: 'partager', oui: false })}>{question.attend ? 'Changer d’avis' : 'Non, pas ici'}</button>}
            {!question.attend && <button className="btn primary" type="button" disabled={occupe} onClick={() => void send({ genre: 'partager', oui: true })}>Partager Ascent</button>}
          </div>
          <button className="row" type="button" disabled={occupe} onClick={() => split(etat.relie!.prenom)}>
            <div><b>Se séparer partout</b><span>Vos comptes ne seront plus reliés</span></div><strong>›</strong>
          </button>
        </>
      ) : (
        <Invite busy={occupe} pending={!!etat.invitation_expire_le} ask={send} />
      )}
    </div>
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
