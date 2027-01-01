import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { DROITS, etapes, quand, useAcces, type Agent, type Droits } from '../../socle/acces/index.ts'
import { askAccess, markUndone, recentActions, UNDONE, type LoggedAction } from '../../sync/cloud.ts'
import { agentServerUrl } from '../../sync/config.ts'
import { syncController } from '../../sync/index.ts'
import { undoAgentAction } from '../../sync/undoAction.ts'
import { useApi } from '../context.ts'
import { makeContext } from '../useIsland.ts'

// « Ajouter » ne servirait à rien ici : aucun outil n'efface, et tout s'annule.
const LEVELS: { id: Droits; detail: string }[] = [
  { id: 'tout', detail: 'Il lit ton île, coche tes habitudes, tient tes tâches et écrit les histoires.' },
  { id: 'lire', detail: DROITS.lire.detail },
  { id: 'pause', detail: DROITS.pause.detail },
]

const VERBS: Record<LoggedAction['kind'], string> = {
  set_habit_done: 'Habitude cochée',
  add_task: 'Tâche ajoutée',
  complete_task: 'Tâche finie',
  reach_milestone: 'Étape franchie',
  write_story: 'Histoire écrite',
}

function describe(a: LoggedAction): string {
  const verb = a.kind === 'set_habit_done' && a.payload.done === false ? 'Habitude décochée' : VERBS[a.kind]
  return a.label ? `${verb} : ${a.label}` : verb
}

function state(a: LoggedAction): string {
  if (!a.applied_at) return ', en attente'
  if (a.result === 'ok') return ''
  return a.result === UNDONE ? ', annulé' : `, refusé (${a.result})`
}

/** Mes agents, leurs droits, et ce qu'ils ont fait sur l'île. */
export function AgentAccess() {
  const { etat, occupe, souci, agir } = useAcces(askAccess)
  const [adding, setAdding] = useState(false)
  const [address, setAddress] = useState<{ name: string; url: string } | null>(null)
  const [openId, setOpenId] = useState('')

  const create = async (name: string) => {
    const known = etat?.agents.some((a) => a.nom.toLowerCase() === name.toLowerCase())
    if (known && !confirm(`Nouvelle adresse pour ${name} ? L'ancienne cessera de marcher.`)) return
    const key = await agir({ genre: 'ajouter_agent', nom: name, droits: 'tout' })
    if (!key) return
    setAddress({ name, url: agentServerUrl(key) })
    setAdding(false)
  }
  const cut = (a: Agent) => {
    if (confirm(`Couper ${a.nom} ? Il ne pourra plus lire ni écrire ton île.`)) void agir({ genre: 'retirer', id: a.id })
  }

  return (
    <div className="agent-access">
      <div className="sec">Mes agents</div>
      {souci && <p className="lead" role="alert">{souci}</p>}
      {!etat ? !souci && <p className="lead" role="status">Un instant…</p> : address ? (
        <NewAddress {...address} onDone={() => setAddress(null)} />
      ) : adding || !etat.agents.length ? (
        <ChooseAgent busy={occupe} onChoose={(name) => void create(name)} onCancel={etat.agents.length ? () => setAdding(false) : undefined} />
      ) : (
        <>
          {etat.agents.map((a) => (
            <div key={a.id} className="agent">
              <button className="row" type="button" aria-expanded={openId === a.id} onClick={() => setOpenId(openId === a.id ? '' : a.id)}>
                <div><b>{a.nom}</b><span>{a.vu_le ? `${DROITS[a.droits].titre}, vu ${quand(a.vu_le)}` : 'Pas encore venu'}</span></div>
                <strong>{openId === a.id ? '×' : '›'}</strong>
              </button>
              {a.ancien && <p className="lead">L'île a de nouveaux outils. Dans {a.nom}, actualise Ascent.</p>}
              {openId === a.id && (
                <>
                  <div className="chips" role="radiogroup" aria-label={`Droits de ${a.nom}`}>
                    {LEVELS.map((l) => (
                      <button key={l.id} type="button" role="radio" aria-checked={l.id === a.droits} disabled={occupe} onClick={() => void agir({ genre: 'droits', id: a.id, droits: l.id })}>
                        {DROITS[l.id].titre}
                      </button>
                    ))}
                  </div>
                  <p className="lead">{LEVELS.find((l) => l.id === a.droits)?.detail}</p>
                  <div className="actions">
                    <button className="btn danger" type="button" disabled={occupe} onClick={() => cut(a)}>Couper son accès</button>
                  </div>
                </>
              )}
            </div>
          ))}
          <button className="row" type="button" onClick={() => setAdding(true)}>
            <div><b>Relier un autre agent</b><span>Chacun a sa propre adresse</span></div><strong>+</strong>
          </button>
        </>
      )}
      <AgentLog />
    </div>
  )
}

function ChooseAgent({ busy, onChoose, onCancel }: { busy: boolean; onChoose: (name: string) => void; onCancel?: () => void }) {
  const [name, setName] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim()) onChoose(name.trim())
  }
  return (
    <form onSubmit={submit}>
      <p className="lead">Un agent peut lire ton île, cocher tes habitudes, ajouter des tâches et écrire les histoires des habitants. Lequel relier ?</p>
      <div className="actions">
        {['Dot', 'Claude'].map((n) => <button key={n} className="btn primary" type="button" disabled={busy} onClick={() => onChoose(n)}>{n}</button>)}
      </div>
      <div className="field">
        <label htmlFor="agent-name">Un autre agent</label>
        <input id="agent-name" type="text" autoComplete="off" maxLength={40} placeholder="Son nom" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="actions">
        {onCancel && <button className="btn" type="button" onClick={onCancel}>Retour</button>}
        <button className="btn" type="submit" disabled={busy || !name.trim()}>Relier</button>
      </div>
    </form>
  )
}

function NewAddress({ name, url, onDone }: { name: string; url: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(url)
    setCopied(true)
  }
  return (
    <>
      <p className="lead">L'adresse secrète pour <strong>{name}</strong>. Elle ouvre ton île : ne la colle pas dans une conversation. Elle ne s'affichera plus.</p>
      <p className="lead agent-url"><code>{url}</code></p>
      <ol className="lead">{etapes(name, 'Ascent').map((e) => <li key={e}>{e}</li>)}</ol>
      <div className="actions">
        <button className="btn" type="button" onClick={onDone}>C'est fait</button>
        <button className="btn primary" type="button" onClick={() => void copy()}>{copied ? 'Copiée' : "Copier l'adresse"}</button>
      </div>
    </>
  )
}

/** Ce que les agents ont fait. L'annulation passe par l'appli, seule à écrire l'île. */
function AgentLog() {
  const { data, act, toast } = useApi()
  const [log, setLog] = useState<LoggedAction[]>([])
  const [busy, setBusy] = useState(false)
  const [all, setAll] = useState(false)

  const reload = useCallback(() => recentActions().then(setLog, () => undefined), [])
  useEffect(() => {
    void reload()
    return syncController()?.onChange(() => void reload())
  }, [reload])

  const undo = async (a: LoggedAction) => {
    setBusy(true)
    try {
      if (await markUndone(a.id)) {
        act((d, ctx) => undoAgentAction(d, a, ctx) ?? d)
        toast('Annulé')
      }
      await reload()
    } catch {
      toast('Il faut une connexion pour annuler.')
    } finally {
      setBusy(false)
    }
  }

  if (!log.length) return null
  const ctx = makeContext()
  return (
    <>
      <div className="sec">Ce qu'ils ont fait</div>
      {log.slice(0, all ? undefined : 5).map((a) => (
        <div key={a.id} className="row">
          <div><b>{describe(a)}</b><span>{`${a.agent ?? 'Agent'}, ${quand(a.created_at)}${state(a)}`}</span></div>
          {a.result === 'ok' && undoAgentAction(data, a, ctx) && (
            <button className="undo" type="button" disabled={busy} aria-label={`Annuler ${describe(a)}`} onClick={() => void undo(a)}>Annuler</button>
          )}
        </div>
      ))}
      {log.length > 5 && <button className="row" type="button" onClick={() => setAll(!all)}><div><b>{all ? 'Voir moins' : 'Voir plus'}</b></div></button>}
    </>
  )
}
