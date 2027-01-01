import { useCallback, useEffect, useRef, useState } from 'react';

import type { Action, Etat } from './types';

export * from './mots';
export type * from './types';

export type Reponse = { etat: Etat; valeur?: string };

/** L'écran « Accès ». `appeler` envoie une demande au serveur de l'appli, ou aucune pour seulement lire. */
export function useAcces(appeler: (action?: Action) => Promise<Reponse>, nomTelephone?: string | null) {
  const [etat, setEtat] = useState<Etat | null>(null), [occupe, setOccupe] = useState(false), [souci, setSouci] = useState('');
  const porte = useRef(appeler), nom = useRef(nomTelephone);

  /** Rend le secret à montrer une seule fois (chaîne vide s'il n'y en a pas), ou null si ça n'a pas marché. */
  const agir = useCallback(async (action?: Action): Promise<string | null> => {
    setOccupe(true); setSouci('');
    try { const r = await porte.current(action); setEtat(r.etat); return r.valeur ?? ''; }
    catch (e) { setSouci(typeof (e as { status?: number }).status === 'number' ? (e as Error).message : 'Il faut une connexion pour ça.'); return null; }
    finally { setOccupe(false); }
  }, []);
  useEffect(() => {
    porte.current().then(async (r) => {
      setEtat(r.etat);
      // Un téléphone relié avant que l'appli retienne les noms prend le sien ici.
      const n = nom.current?.trim().slice(0, 40);
      if (n && r.etat.telephones.some((t) => t.ici && t.nom === 'Téléphone')) setEtat((await porte.current({ genre: 'nommer', nom: n })).etat);
    }).catch(() => setSouci('Il faut une connexion pour voir cette page.'));
  }, []);
  return { etat, occupe, souci, agir };
}
