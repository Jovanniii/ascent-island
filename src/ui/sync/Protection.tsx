import { useState, type FormEvent } from 'react'
import { quand, useAcces } from '../../socle/acces/index.ts'
import { MOT_MINIMUM } from '../../socle/comptes/index.ts'
import { askAccess, askAccount } from '../../sync/cloud.ts'
import { useApi } from '../context.ts'

/** La clé qui rouvre le compte quand le mot de passe est oublié, et le changement de mot de passe. */
export function Protection() {
  const { toast } = useApi()
  const { etat, occupe, souci, agir } = useAcces(askAccess)
  const [key, setKey] = useState('')
  const [changing, setChanging] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const create = async () => {
    if (etat?.secours_le && !confirm("Remplacer ta clé de secours ? L'ancienne ne marchera plus.")) return
    setKey((await agir({ genre: 'secours' })) ?? '')
  }
  const change = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await askAccount({ genre: 'mot_de_passe', mot_de_passe: password })
      setPassword('')
      setChanging(false)
      toast('Mot de passe changé')
    } catch (err) {
      setError(typeof (err as { status?: number }).status === 'number' ? (err as Error).message : 'Il faut une connexion pour ça.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="sec">Protéger mon compte</div>
      {souci && <p className="lead" role="alert">{souci}</p>}
      {key ? (
        <>
          <p className="lead agent-url"><code>{key}</code></p>
          <p className="lead">Garde-la ailleurs que sur ce téléphone. Elle ne s'affichera plus.</p>
          <div className="actions">
            <button className="btn" type="button" onClick={() => setKey('')}>Je l'ai rangée</button>
            <button className="btn primary" type="button" onClick={() => void navigator.clipboard.writeText(key).then(() => toast('Clé copiée'))}>Copier la clé</button>
          </div>
        </>
      ) : (
        <button className="row" type="button" disabled={occupe || !etat} onClick={() => void create()}>
          <div><b>{etat?.secours_le ? 'Nouvelle clé de secours' : 'Créer ma clé de secours'}</b><span>{etat?.secours_le ? `Créée ${quand(etat.secours_le)}` : 'Elle rouvre ton compte si tu oublies ton mot de passe'}</span></div><strong>›</strong>
        </button>
      )}
      {changing ? (
        <form onSubmit={(e) => void change(e)}>
          <div className="field">
            <label htmlFor="new-password">Nouveau mot de passe</label>
            <input id="new-password" type="password" autoComplete="new-password" maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />
            <small>{MOT_MINIMUM} caractères au moins. Tes autres appareils devront se reconnecter.</small>
          </div>
          {error && <p className="lead" role="alert">{error}</p>}
          <div className="actions">
            <button className="btn" type="button" onClick={() => setChanging(false)}>Retour</button>
            <button className="btn primary" type="submit" disabled={busy || password.length < MOT_MINIMUM}>Enregistrer</button>
          </div>
        </form>
      ) : (
        <button className="row" type="button" onClick={() => setChanging(true)}><div><b>Changer mon mot de passe</b></div><strong>›</strong></button>
      )}
    </div>
  )
}
