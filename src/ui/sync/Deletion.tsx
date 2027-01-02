import { useState, type FormEvent } from 'react'
import { avantEffacer, estLeMot, lesApplis, MOT_EFFACER, prevu, useRappelEffacement } from '../../socle/comptes/index.ts'
import { askAccount } from '../../sync/cloud.ts'
import { useApi } from '../context.ts'
import type { AccountHandle } from './useAccount.ts'

/** En bas des réglages du compte : effacer Ascent ou tout le compte, ou changer d'avis. */
export function Deletion({ account: { state, busy: occupe, send } }: { account: AccountHandle }) {
  const { toast } = useApi()
  const [open, setOpen] = useState(false)
  const [all, setAll] = useState<boolean | null>(null)
  const [word, setWord] = useState('')

  const etat = state?.etat
  // Un compte qui sert ailleurs : on demande d'abord ce qui part.
  const shared = !!etat?.applis.length
  const whole = !!etat?.email && all !== false
  const close = () => {
    setWord('')
    setAll(null)
    setOpen(false)
  }

  const erase = async (e: FormEvent) => {
    e.preventDefault()
    if (await send({ genre: 'effacer', tout: whole })) close()
  }

  // Une coupure se lit déjà en haut de la section.
  if (!etat) return null
  return (
    <div>
      <div className="sec">Effacer mon compte</div>
      {etat.efface_le ? (
        <>
          <p className="lead" role="status"><strong>{prevu(etat.efface_le, etat.efface_tout ? '' : 'Ascent')}</strong> D'ici là, tout marche comme avant.</p>
          <div className="actions">
            <button className="btn primary" type="button" disabled={occupe} onClick={() => void send({ genre: 'garder' }).then((r) => r && toast('Tout est gardé'))}>{etat.efface_tout ? 'Garder mon compte' : 'Tout garder'}</button>
          </div>
        </>
      ) : open && shared && all === null ? (
        <>
          <p className="lead">Ton compte sert aussi dans {lesApplis(etat.applis)}. Effacer quoi ?</p>
          <button className="row" type="button" onClick={() => setAll(false)}><div><b>Seulement Ascent</b><span>Ton compte et tes autres applis restent</span></div><strong>›</strong></button>
          <button className="row" type="button" onClick={() => setAll(true)}><div><b>Tout mon compte</b><span>Dans toutes tes applis</span></div><strong>›</strong></button>
          <div className="actions"><button className="btn" type="button" onClick={close}>Annuler</button></div>
        </>
      ) : open ? (
        <form onSubmit={(e) => void erase(e)}>
          {shared && <p className="lead"><strong>{whole ? 'Tout mon compte' : 'Seulement Ascent'}</strong></p>}
          <p className="lead">{avantEffacer(etat.lien, 'son île', whole && shared)} L'île en ligne et tes agents partent. Celle de ce téléphone reste.</p>
          <div className="field">
            <label htmlFor="erase-word">Écris {MOT_EFFACER} pour confirmer</label>
            <input id="erase-word" type="text" autoComplete="off" autoCapitalize="characters" maxLength={20} value={word} onChange={(e) => setWord(e.target.value)} />
          </div>
          <div className="actions">
            <button className="btn" type="button" onClick={close}>Annuler</button>
            <button className="btn danger" type="submit" disabled={occupe || !estLeMot(word)}>Effacer</button>
          </div>
        </form>
      ) : (
        <button className="row" type="button" onClick={() => setOpen(true)}><div><b>Effacer mon compte</b><span>Avec sept jours pour changer d'avis</span></div><strong>›</strong></button>
      )}
    </div>
  )
}

/** À l'ouverture, tant qu'un effacement est prévu. `free` : aucune feuille ouverte. */
export function DeletionReminder({ free }: { free: boolean }) {
  const { toast } = useApi()
  const { date, tout, occupe, souci, fermer, garder } = useRappelEffacement(askAccount)
  if (!date || !free) return null
  return (
    <div className="update" role="status">
      <h2>{prevu(date, tout ? '' : 'Ascent')}</h2>
      <p>{souci || "Tu peux encore changer d'avis."}</p>
      <div className="actions" style={{ padding: 0 }}>
        <button className="btn" type="button" onClick={fermer}>D'accord</button>
        <button className="btn primary" type="button" disabled={occupe} onClick={() => void garder().then((ok) => ok && toast('Tout est gardé'))}>{tout ? 'Le garder' : 'Tout garder'}</button>
      </div>
    </div>
  )
}
