import { useState, type FormEvent } from 'react'
import { emailComplet, MOT_MINIMUM, SANS_EMAIL, UN_COMPTE, type Entree } from '../../socle/comptes/index.ts'

const TITLES = { creer: 'Créer mon compte', connecter: 'J’ai déjà un compte', secours: 'J’ai une clé de secours' } as const
type Way = keyof typeof TITLES

/** Sans compte : en créer un, retrouver le sien, ou le rouvrir avec la clé de secours. */
export function Entrance({ busy, onEnter }: { busy: boolean; onEnter: (entry: Entree) => Promise<void> }) {
  const [way, setWay] = useState<Way>('creer')
  const [name, setName] = useState('')
  const [mail, setMail] = useState('')
  const [password, setPassword] = useState('')
  const [key, setKey] = useState('')
  const ready =
    way === 'secours' ? key.replace(/[^a-z0-9]/gi, '').length === 24
      : emailComplet(mail) && (way === 'connecter' ? password.length > 0 : !!name.trim() && password.length >= MOT_MINIMUM)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ready) return
    void onEnter(
      way === 'secours' ? { genre: 'secours', code: key }
        : way === 'connecter' ? { genre: 'connecter', email: mail, mot_de_passe: password }
          : { genre: 'creer', prenom: name.trim(), email: mail, mot_de_passe: password },
    )
  }
  return (
    <form onSubmit={submit}>
      <p className="lead">Ton île vit sur ce téléphone. Avec un compte, elle est aussi sauvegardée en ligne, tes agents peuvent la lire, et tu peux te relier à quelqu'un.</p>
      <p className="lead">{way === 'creer' ? `${UN_COMPTE} ${SANS_EMAIL}` : way === 'connecter' ? 'Le compte créé dans une autre de tes applis marche aussi ici.' : 'Elle ouvre ton compte, dans toutes tes applis.'}</p>
      {way === 'creer' && (
        <div className="field">
          <label htmlFor="sync-name">Ton prénom</label>
          <input id="sync-name" type="text" autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      )}
      {way === 'secours' ? (
        <div className="field">
          <label htmlFor="sync-key">Clé de secours</label>
          <input id="sync-key" type="text" autoComplete="off" autoCapitalize="characters" maxLength={40} value={key} onChange={(e) => setKey(e.target.value)} />
        </div>
      ) : (
        <>
          <div className="field">
            <label htmlFor="sync-mail">E-mail</label>
            <input id="sync-mail" type="email" autoComplete="email" maxLength={254} value={mail} onChange={(e) => setMail(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="sync-password">Mot de passe</label>
            <input id="sync-password" type="password" autoComplete={way === 'creer' ? 'new-password' : 'current-password'} maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />
            {way === 'creer' && <small>{MOT_MINIMUM} caractères au moins.</small>}
          </div>
        </>
      )}
      <div className="actions">
        <button className="btn primary" type="submit" disabled={busy || !ready}>{busy ? 'Un instant…' : way === 'creer' ? 'Créer mon compte' : 'Ouvrir mon compte'}</button>
      </div>
      {(Object.keys(TITLES) as Way[]).filter((w) => w !== way).map((w) => (
        <button key={w} className="row" type="button" onClick={() => setWay(w)}><div><b>{TITLES[w]}</b></div><strong>›</strong></button>
      ))}
    </form>
  )
}
