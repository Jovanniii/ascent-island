import { useCallback, useEffect, useRef, useState } from 'react';

import type { ActionCompte, EtatCompte, ReponseCompte } from './types';

export * from './mots';
export type * from './types';

// Le rappel et l'écran « Compte » peuvent être ouverts ensemble : ce que l'un apprend, l'autre le montre.
const abonnes = new Set<(e: EtatCompte) => void>();

/** L'écran « Compte ». `appeler` envoie une demande au serveur de l'appli, ou aucune pour seulement lire. */
export function useCompte(appeler: (action?: ActionCompte) => Promise<ReponseCompte>) {
  const [etat, setEtat] = useState<EtatCompte | null>(null), [occupe, setOccupe] = useState(false), [souci, setSouci] = useState('');
  const porte = useRef(appeler);

  /** Rend la réponse, ou null si ça n'a pas marché : `souci` dit alors pourquoi. */
  const agir = useCallback(async (action?: ActionCompte): Promise<ReponseCompte | null> => {
    setOccupe(true); setSouci('');
    try { const r = await porte.current(action); abonnes.forEach((f) => f(r.etat)); return r; }
    catch (e) { setSouci(typeof (e as { status?: number }).status === 'number' ? (e as Error).message : 'Il faut une connexion pour ça.'); return null; }
    finally { setOccupe(false); }
  }, []);
  useEffect(() => { abonnes.add(setEtat); return () => { abonnes.delete(setEtat); }; }, []);
  useEffect(() => { porte.current().then((r) => setEtat(r.etat)).catch(() => setSouci('Il faut une connexion pour voir cette page.')); }, []);
  return { etat, occupe, souci, agir, oublier: useCallback(() => setSouci(''), []) };
}

/** Le rappel, à l'ouverture de l'appli, tant qu'un effacement est prévu : personne ne perd son compte sans l'avoir vu venir. À monter une fois, pour une personne connectée. */
export function useRappelEffacement(appeler: (action?: ActionCompte) => Promise<ReponseCompte>) {
  const { etat, occupe, souci, agir } = useCompte(appeler), [vu, setVu] = useState<boolean | null>(null);
  // Une demande faite à l'instant se lit déjà sur l'écran « Compte » : le rappel attend la prochaine ouverture.
  useEffect(() => { if (etat && vu === null) setVu(!etat.efface_le); }, [etat, vu]);
  return { date: vu === false ? etat?.efface_le ?? null : null, tout: !!etat?.efface_tout, occupe, souci, fermer: () => setVu(true), garder: async () => !!(await agir({ genre: 'garder' })) };
}
