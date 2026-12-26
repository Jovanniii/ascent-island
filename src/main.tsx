import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { createLocalStore, DEMO_STORAGE_KEY, STORAGE_KEY } from './storage/store.ts'
import { App } from './ui/App.tsx'
import './ui/styles.css'

// Nouvelle version publiée : le service worker la télécharge, puis la page se
// recharge d'elle-même. La version est aussi vérifiée toutes les heures.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (registration) setInterval(() => void registration.update(), 60 * 60 * 1000)
  },
})

// ?demo : une île de démonstration, rangée à part, qui ne touche jamais la vraie.
const demo = new URLSearchParams(location.search).has('demo')
const store = createLocalStore(globalThis.localStorage, demo ? DEMO_STORAGE_KEY : STORAGE_KEY)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App store={store} demo={demo} />
  </StrictMode>,
)
