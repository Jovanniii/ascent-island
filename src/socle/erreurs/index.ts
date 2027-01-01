// Ce qui plante sur le téléphone part tout seul vers la fonction « veille » du projet Supabase. Sans React Native : sert aussi aux sites.
type Coffre = { getItem: (k: string) => unknown; setItem: (k: string, v: string) => unknown };
export type Reglages = {
  appli: string; version: string; plateforme: string;
  /** L'adresse du projet Supabase de l'appli. */
  projet: string;
  /** L'écran ouvert, sans identifiant ni texte de la personne. */
  ecran: () => string;
  /** Pour ne rien perdre quand l'appli se ferme ou que le réseau manque. */
  coffre: Coffre;
};
type Erreur = { message: string; pile: string; ecran: string };

const CLE = 'erreurs-a-envoyer', MAX = 10;
/** Une coupure de réseau n'est pas un défaut de l'appli. */
const RESEAU = /network request failed|failed to fetch|load failed|networkerror|aborted|timed out/i;
let reglages: Reglages | null = null, file: Erreur[] = [], pret: Promise<void> = Promise.resolve();
const vues = new Set<string>();

/** Un envoi à la fois : ce qui arrive pendant ce temps part avec le suivant. */
let envoi: Promise<void> = Promise.resolve();
const envoyer = () => (envoi = envoi.then(envoyerFile));
async function envoyerFile() {
  const r = reglages, lot = file;
  if (!r || !lot.length) return;
  try {
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), 10_000);
    const v = await fetch(`${r.projet}/functions/v1/veille/erreur`, { method: 'POST', signal: arret.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ appli: r.appli, version: r.version, plateforme: r.plateforme, erreurs: lot }) }).finally(() => clearTimeout(minuteur));
    // Une panne du serveur : on réessaiera à la prochaine ouverture. Un refus : inutile d'insister.
    if (v.status >= 500) return;
    file = file.filter((e) => !lot.includes(e));
    await r.coffre.setItem(CLE, JSON.stringify(file));
  } catch { /* pas de réseau : la file attend la prochaine ouverture */ }
}

/** Signale une erreur, une seule fois par ouverture de l'appli. */
export async function signaler(e: unknown): Promise<void> {
  const r = reglages, x = e instanceof Error ? e : new Error(typeof e === 'string' ? e : 'Erreur sans message');
  const message = `${x.name}: ${x.message}`.slice(0, 500);
  if (!r || RESEAU.test(message) || vues.has(message) || vues.size >= MAX) return;
  vues.add(message);
  let ecran = '';
  try { ecran = r.ecran(); } catch { /* l'écran n'est qu'un indice */ }
  await pret;
  file = [...file, { message, pile: (x.stack ?? '').slice(0, 4000), ecran: ecran.slice(0, 100) }].slice(-MAX);
  try { await r.coffre.setItem(CLE, JSON.stringify(file)); } catch { /* elle partira quand même */ }
  await envoyer();
}

type Gestionnaire = (e: unknown, fatale?: boolean) => void;
type Monde = {
  ErrorUtils?: { getGlobalHandler: () => Gestionnaire; setGlobalHandler: (f: Gestionnaire) => void };
  HermesInternal?: { enablePromiseRejectionTracker?: (o: { allRejections: boolean; onUnhandled: (id: number, e: unknown) => void }) => void };
  addEventListener?: (quoi: string, f: (e: { error?: unknown; reason?: unknown }) => void) => void;
};

/** À appeler une fois, au tout début de l'appli, et jamais en développement. */
export function surveiller(r: Reglages) {
  if (reglages) return;
  reglages = r;
  pret = (async () => { try { const l = JSON.parse(String(await r.coffre.getItem(CLE) ?? '[]')); if (Array.isArray(l)) file = [...l, ...file].slice(-MAX); } catch { /* file abîmée : on repart de rien */ } })();
  pret.then(envoyer);
  const g = globalThis as unknown as Monde;
  if (g.ErrorUtils) {
    const avant = g.ErrorUtils.getGlobalHandler();
    // Une erreur fatale ferme l'appli : on lui laisse le temps d'être notée, une seconde au plus.
    g.ErrorUtils.setGlobalHandler((e, fatale) => { Promise.race([signaler(e), new Promise((f) => setTimeout(f, 1000))]).finally(() => avant(e, fatale)); });
    g.HermesInternal?.enablePromiseRejectionTracker?.({ allRejections: true, onUnhandled: (_, e) => { signaler(e); } });
  }
  // Dans un navigateur, ErrorUtils peut exister sans rien recevoir. Les doublons s'arrêtent dans « signaler ».
  if (typeof g.addEventListener === 'function') {
    g.addEventListener('error', (e) => { if (e.error) signaler(e.error); });
    g.addEventListener('unhandledrejection', (e) => { signaler(e.reason); });
  }
}
