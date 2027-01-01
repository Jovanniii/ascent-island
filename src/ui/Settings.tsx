/** Réglages : son, données (export, import), mode démo, compte et agent (à venir). */
import { useRef, useState } from 'react'
import { demoData } from '../engine/demo.ts'
import { catchUp } from '../engine/world.ts'
import { parseAppData } from '../storage/store.ts'
import { useApi } from './context.ts'
import { SyncSettings } from './sync/index.ts'
import { makeContext } from './useIsland.ts'
import { checkUpdate } from '../update/updates.ts'

export function Settings() {
  const api = useApi()
  const { data } = api
  const file = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<typeof data | null>(null)

  const exportData = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `ascent-ile-${data.today}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const onFile = async (f: File | undefined) => {
    if (!f) return
    try {
      const parsed = parseAppData(JSON.parse(await f.text()))
      if (!parsed) throw new Error('format')
      setPending(parsed)
    } catch {
      api.toast("Ce fichier n'est pas une sauvegarde de l'île.")
    }
  }

  return (
    <>
      <div className="sec">Son</div>
      <button className="row" onClick={() => api.act((d) => ({ ...d, settings: { ...d.settings, sound: !d.settings.sound } }))} aria-pressed={data.settings.sound}>
        <div><b>{data.settings.sound ? 'Couper le son' : 'Activer le son'}</b><span>Des sons doux ; les orages restent silencieux</span></div>
        <strong>{data.settings.sound ? '🔊' : '🔇'}</strong>
      </button>
      <SyncSettings />
      <div className="sec">Mes données</div>
      <p className="lead">Tes données restent sur ce téléphone. Exporte-les de temps en temps pour garder une copie.</p>
      <button className="row" onClick={exportData}><div><b>Exporter une sauvegarde</b><span>Un fichier JSON avec toute ton île</span></div><strong>⇩</strong></button>
      <button className="row" onClick={() => file.current?.click()}><div><b>Importer une sauvegarde</b><span>Remplace l'île de ce téléphone</span></div><strong>⇧</strong></button>
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
      {pending && (
        <button className="row can" onClick={() => { api.replace(catchUp(pending, makeContext())); setPending(null); api.close(); api.toast('Sauvegarde importée') }}>
          <div><b>Confirmer l'import</b><span>{pending.habits.filter((h) => !h.archived).length} habitants, {pending.goals.length} objectifs, {pending.tasks.length} tâches : l'île actuelle sera remplacée</span></div><strong>✓</strong>
        </button>
      )}
      <div className="sec">Démonstration</div>
      {api.demo ? (
        <>
          <button className="row" onClick={() => { api.replace(demoData(makeContext())); api.close(); api.toast("L'île de démonstration repart de zéro") }}>
            <div><b>Remettre la démo à zéro</b><span>Revenir à l'île du début, au jour d'aujourd'hui</span></div><strong>↺</strong>
          </button>
          <a className="row" href={import.meta.env.BASE_URL}><div><b>Quitter la démo</b><span>Retrouver ta vraie île</span></div><strong>›</strong></a>
        </>
      ) : (
        <a className="row" href={`${import.meta.env.BASE_URL}?demo`}><div><b>Voir l'île de démonstration</b><span>Trois habitants, deux cordées, et des boutons pour faire passer le temps. Ta vraie île n'est pas touchée.</span></div><strong>›</strong></a>
      )}
      <div className="sec">Mises à jour</div>
      <button className="row" onClick={() => void checkUpdate(true).then((found) => api.toast(found === null ? 'Pas de réponse. Réessaie avec une connexion.' : found ? 'Une nouvelle version arrive' : 'Tu as la dernière version'))}>
        <div><b>Chercher une mise à jour</b><span>L'appli le fait aussi toute seule</span></div><strong>↻</strong>
      </button>
      <p className="lead" style={{ opacity: 0.6, fontSize: 12 }}>Ascent · version {__APP_VERSION__}. Les animations suivent le réglage « réduire les animations » du téléphone.</p>
    </>
  )
}
