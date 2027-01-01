/**
 * Mises à jour de l'appli : le service worker télécharge en silence, puis on choisit le moment de recharger.
 * Mêmes règles que les autres applis de Victor (dépôt « socle », brique expo/mises-a-jour).
 */
export interface UpdateState {
  /** Une nouvelle version est téléchargée et attend d'être installée. */
  ready: boolean
  installing: boolean
  failed: boolean
  /** Ce que la version prête apporte. */
  news?: string | undefined
  /** Ce qu'apporte la version qui vient de s'ouvrir pour la première fois. */
  updated?: string | undefined
}

const CHECK_AFTER = 2 * 60_000
const INSTALL_AFTER = 30 * 60_000
const INSTALL_TIMEOUT = 10_000
export const SEEN_KEY = 'ascent-version-vue'

/** Au retour dans l'appli : chercher après une pause, installer sans rien demander après une longue absence. */
export function onReturn(absence: number, ready: boolean, free: boolean): 'install' | 'check' | null {
  if (ready && free && absence >= INSTALL_AFTER) return 'install'
  return absence > CHECK_AFTER ? 'check' : null
}

/** La phrase publiée à côté de l'appli, si elle dit autre chose que celle de la version ouverte. */
export function parseNews(value: unknown, current: string): string | undefined {
  const news = (value as { news?: unknown } | null)?.news
  return typeof news === 'string' && news.trim() && news.trim() !== current ? news.trim() : undefined
}

/** La phrase à montrer une seule fois après une mise à jour. Rien à la toute première ouverture de l'appli. */
export function freshNews(storage: Pick<Storage, 'getItem' | 'setItem'>, current: string, known: boolean): string | undefined {
  try {
    const seen = storage.getItem(SEEN_KEY)
    if (seen === current) return undefined
    storage.setItem(SEEN_KEY, current)
    return seen !== null || known ? current : undefined
  } catch {
    return undefined
  }
}

type Register = (options: {
  immediate: boolean
  onNeedRefresh: () => void
  onRegisteredSW: (url: string, registration: ServiceWorkerRegistration | undefined) => void
}) => (reload?: boolean) => Promise<void>

let state: UpdateState = { ready: false, installing: false, failed: false }
const listeners = new Set<() => void>()
let registration: ServiceWorkerRegistration | undefined
let apply: ((reload?: boolean) => Promise<void>) | undefined
let free = () => false

const set = (next: Partial<UpdateState>) => {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}
export const getUpdates = () => state
export const subscribeUpdates = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
/** L'interface dit si l'appli peut se recharger seule : aucune feuille ouverte, donc aucune saisie en cours. */
export const setFree = (f: () => boolean) => { free = f }

export function installUpdate(): void {
  if (!apply) return
  set({ installing: true, failed: false })
  // La page se recharge dès que la nouvelle version a pris la main. Sinon, on propose de réessayer.
  setTimeout(() => set({ installing: false, failed: true }), INSTALL_TIMEOUT)
  apply(true).catch(() => set({ installing: false, failed: true }))
}
export const postponeUpdate = () => set({ ready: false, failed: false })
export const dismissNews = () => set({ updated: undefined })

/** Cherche une nouvelle version. Vrai si une autre version arrive ou attend déjà, null sans réponse. `asked` : Victor l'a demandé, on remontre le panneau même après « Plus tard ». */
export async function checkUpdate(asked = false): Promise<boolean | null> {
  if (!registration) return null
  try {
    await registration.update()
    const found = !!(registration.installing ?? registration.waiting)
    if (asked && registration.waiting) set({ ready: true })
    return found
  } catch {
    return null
  }
}

export async function startUpdates(register: Register, options: { base: string; news: string; known: boolean }): Promise<void> {
  set({ updated: freshNews(localStorage, options.news, options.known) })
  // Téléchargée la fois d'avant : on l'installe tout de suite, avant que Victor ait commencé quoi que ce soit.
  const before = await navigator.serviceWorker?.getRegistration().catch(() => undefined)
  let atLaunch = !!before?.waiting
  apply = register({
    immediate: true,
    onNeedRefresh: () => {
      if (atLaunch) { atLaunch = false; installUpdate(); return }
      void fetch(`${options.base}version.json`, { cache: 'no-store' })
        .then((r) => r.json()).then((v) => parseNews(v, options.news), () => undefined)
        .then((news) => set({ ready: true, news }))
    },
    onRegisteredSW: (_url, r) => {
      registration = r
      if (r) setInterval(() => void checkUpdate(), 60 * 60_000)
    },
  })
  let left = 0
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { left = Date.now(); return }
    if (!left) return
    const what = onReturn(Date.now() - left, !!registration?.waiting, free())
    left = 0
    if (what === 'install') installUpdate()
    else if (what) void checkUpdate()
  })
}
