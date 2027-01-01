import { useState, type FormEvent } from 'react'
import { avantEffacer, estLeMot, MOT_EFFACER, prevu, useCompte, useRappelEffacement } from '../../socle/comptes/index.ts'
import { askAccount } from '../../sync/cloud.ts'
import { useApi } from '../context.ts'

/** En bas des réglages du compte : demander l'effacement, ou changer d'avis. */
export function Deletion() {
  const { toast } = useApi()
  const { etat, occupe, souci, agir } = useCompte(askAccount)
  const [open, setOpen] = useState(false)
  const [word, setWord] = useState('')

  const erase = async (e: FormEvent) => {
    e.preventDefault()
    if (!(await agir({ genre: 'effacer' }))) return
    setWord('')
    setOpen(false)
  }

  // Une coupure se lit déjà au-dessus, dans « À deux ».
  if (!etat) return null
  return (
    <div>
      <div className="sec">Effacer mon compte</div>
      {souci && <p className="lead" role="alert">{souci}</p>}
      {etat.efface_le ? (
        <>
          <p className="lead" role="status"><strong>{prevu(etat.efface_le)}</strong> D'ici là, tout marche comme avant.</p>
          <div className="actions">
            <button className="btn primary" type="button" disabled={occupe} onClick={() => void agir({ genre: 'garder' }).then((r) => r && toast('Ton compte est gardé'))}>Garder mon compte</button>
          </div>
        </>
      ) : open ? (
        <form onSubmit={(e) => void erase(e)}>
          <p className="lead">{avantEffacer(etat.lien, 'son île')} L'île en ligne et tes agents partent. Celle de ce téléphone reste.</p>
          <div className="field">
            <label htmlFor="erase-word">Écris {MOT_EFFACER} pour confirmer</label>
            <input id="erase-word" type="text" autoComplete="off" autoCapitalize="characters" maxLength={20} value={word} onChange={(e) => setWord(e.target.value)} />
          </div>
          <div className="actions">
            <button className="btn" type="button" onClick={() => { setOpen(false); setWord('') }}>Annuler</button>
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
  const { date, occupe, souci, fermer, garder } = useRappelEffacement(askAccount)
  if (!date || !free) return null
  return (
    <div className="update" role="status">
      <h2>{prevu(date)}</h2>
      <p>{souci || "Tu peux encore changer d'avis."}</p>
      <div className="actions" style={{ padding: 0 }}>
        <button className="btn" type="button" onClick={fermer}>D'accord</button>
        <button className="btn primary" type="button" disabled={occupe} onClick={() => void garder().then((ok) => ok && toast('Ton compte est gardé'))}>Le garder</button>
      </div>
    </div>
  )
}
