import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { createLocalStore, DEMO_STORAGE_KEY, STORAGE_KEY } from './storage/store.ts'
import { surveiller } from './socle/erreurs/index.ts'
import { SUPABASE_URL } from './sync/config.ts'
import { App } from './ui/App.tsx'
import { CrashGuard } from './ui/CrashGuard.tsx'
import { startUpdates } from './update/updates.ts'
import './ui/styles.css'

// Ce qui plante est signalé à la fonction « veille », sans donnée de l'île. L'écran : le titre de la feuille ouverte.
if (import.meta.env.PROD) {
  surveiller({
    appli: 'ascent', version: __APP_VERSION__, plateforme: 'web', projet: SUPABASE_URL,
    ecran: () => document.querySelector('.sheet.on header b')?.textContent || 'île', coffre: localStorage,
  })
}

// Nouvelle version publiée : le service worker la télécharge, puis l'appli l'annonce (voir src/update).
void startUpdates(registerSW, { base: import.meta.env.BASE_URL, news: __NEWS__, known: localStorage.getItem(STORAGE_KEY) !== null })

// ?demo : une île de démonstration, rangée à part, qui ne touche jamais la vraie.
const demo = new URLSearchParams(location.search).has('demo')
const store = createLocalStore(globalThis.localStorage, demo ? DEMO_STORAGE_KEY : STORAGE_KEY)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashGuard><App store={store} demo={demo} /></CrashGuard>
  </StrictMode>,
)
