import { useState, type FormEvent } from 'react'
import { DEJA, emailComplet, MOT_MINIMUM, SANS_EMAIL, UN_COMPTE } from '../../socle/comptes/index.ts'
import { useApi } from '../context.ts'
import type { AccountHandle } from './useAccount.ts'

/** Une île d'avant le compte unique : en créer un avec elle, ou la rattacher à celui d'une autre appli. Rien ne se perd. */
export function Joining({ account: { state, busy, send }, known }: { account: AccountHandle; known: string }) {
  const { toast } = useApi()
  const [open, setOpen] = useState(false)
  const [existing, setExisting] = useState(false)
  const [name, setName] = useState('')
  const [mail, setMail] = useState(known.endsWith('.invalid') ? '' : known)
  const [password, setPassword] = useState('')
  const nameless = !existing && !state?.prenom
  const ready = emailComplet(mail) && (existing ? !!password : password.length >= MOT_MINIMUM && (!nameless || !!name.trim()))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!ready) return
    if (nameless && !(await send({ genre: 'prenom', prenom: name.trim() }))) return
    if (await send({ genre: existing ? 'rattacher' : 'proteger', email: mail, mot_de_passe: password })) toast('Ton compte est prêt')
  }

  if (!open) {
    return (
      <button className="row can" type="button" onClick={() => setOpen(true)}>
        <div><b>Passer au compte unique</b><span>Le même pour Ascent et tes autres applis. Ton île ne change pas.</span></div><strong>›</strong>
      </button>
    )
  }
  return (
    <form onSubmit={(e) => void submit(e)}>
      <p className="lead">{existing ? DEJA : `${UN_COMPTE} ${SANS_EMAIL}`}</p>
      {nameless && (
        <div className="field">
          <label htmlFor="join-name">Ton prénom</label>
          <input id="join-name" type="text" autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      )}
      <div className="field">
        <label htmlFor="join-mail">E-mail</label>
        <input id="join-mail" type="email" autoComplete="email" maxLength={254} value={mail} onChange={(e) => setMail(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="join-password">{existing ? 'Mot de passe' : 'Choisis un mot de passe'}</label>
        <input id="join-password" type="password" autoComplete={existing ? 'current-password' : 'new-password'} maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />
        {!existing && <small>{MOT_MINIMUM} caractères au moins.</small>}
      </div>
      <div className="actions">
        <button className="btn" type="button" disabled={busy} onClick={() => { setExisting(!existing); setPassword('') }}>{existing ? 'Créer un compte' : 'J’ai déjà un compte'}</button>
        <button className="btn primary" type="submit" disabled={busy || !ready}>{existing ? 'Utiliser ce compte' : 'Créer'}</button>
      </div>
    </form>
  )
}
