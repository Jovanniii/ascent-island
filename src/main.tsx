import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { createLocalStore, DEMO_STORAGE_KEY, STORAGE_KEY } from './storage/store.ts'
import { App } from './ui/App.tsx'
import { startUpdates } from './update/updates.ts'
import './ui/styles.css'

// Nouvelle version publiée : le service worker la télécharge, puis l'appli l'annonce (voir src/update).
void startUpdates(registerSW, { base: import.meta.env.BASE_URL, news: __NEWS__, known: localStorage.getItem(STORAGE_KEY) !== null })

// ?demo : une île de démonstration, rangée à part, qui ne touche jamais la vraie.
const demo = new URLSearchParams(location.search).has('demo')
const store = createLocalStore(globalThis.localStorage, demo ? DEMO_STORAGE_KEY : STORAGE_KEY)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App store={store} demo={demo} />
  </StrictMode>,
)
