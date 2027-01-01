import { useCallback, useEffect, useRef, useState } from 'react';

import type { ActionCompte, EtatCompte, ReponseCompte } from './types';

export * from './mots';
export type * from './types';

/** L'écran « Compte ». `appeler` envoie une demande au serveur de l'appli, ou aucune pour seulement lire. */
export function useCompte(appeler: (action?: ActionCompte) => Promise<ReponseCompte>) {
  const [etat, setEtat] = useState<EtatCompte | null>(null), [occupe, setOccupe] = useState(false), [souci, setSouci] = useState('');
  const porte = useRef(appeler);

  /** Rend la réponse, ou null si ça n'a pas marché : `souci` dit alors pourquoi. */
  const agir = useCallback(async (action?: ActionCompte): Promise<ReponseCompte | null> => {
    setOccupe(true); setSouci('');
    try { const r = await porte.current(action); setEtat(r.etat); return r; }
    catch (e) { setSouci(typeof (e as { status?: number }).status === 'number' ? (e as Error).message : 'Il faut une connexion pour ça.'); return null; }
    finally { setOccupe(false); }
  }, []);
  useEffect(() => { porte.current().then((r) => setEtat(r.etat)).catch(() => setSouci('Il faut une connexion pour voir cette page.')); }, []);
  return { etat, occupe, souci, agir, oublier: useCallback(() => setSouci(''), []) };
}
