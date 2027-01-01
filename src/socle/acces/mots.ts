import type { Droits, Geste } from './types';

/** Les mêmes mots dans toutes les applis. */
export const DROITS: Record<Droits, { titre: string; detail: string }> = {
  tout: { titre: 'Tout', detail: 'Il lit, ajoute, modifie et supprime.' },
  ajouter: { titre: 'Ajouter', detail: 'Il lit et ajoute. Il ne modifie et ne supprime rien.' },
  lire: { titre: 'Lire', detail: 'Il lit, sans rien changer.' },
  pause: { titre: 'Pause', detail: 'Il ne peut plus rien faire, mais garde son adresse.' },
};
export const ORDRE: Droits[] = ['tout', 'ajouter', 'lire', 'pause'];

/** Comment coller l'adresse, selon l'agent. */
export const etapes = (agent: string, appli: string): string[] => ({
  Claude: ['Copie l’adresse.', 'Dans Claude, ouvre Réglages, puis Connecteurs, et ajoute un connecteur personnalisé.', `Colle l’adresse et nomme-le ${appli}.`],
  Dot: ['Copie l’adresse.', 'Sur ordinateur, ouvre chatgpt.com/plugins, touche « + », puis « Add custom MCP server ».', 'Colle l’adresse, choisis « No authentication », puis « Create as a plugin ».'],
}[agent] ?? ['Copie l’adresse.', 'Dans ton agent, ajoute un connecteur personnalisé (MCP).', 'Colle l’adresse. Il n’y a pas de mot de passe.']);

/** Ce que le geste a touché, en une ligne : « Bouillon, Rando et 3 autres ». */
export function resume({ quoi, nombre }: Pick<Geste, 'quoi' | 'nombre'>): string {
  const noms = quoi.slice(0, 2), reste = nombre - noms.length;
  if (!noms.length) return nombre ? `${nombre} changement${nombre > 1 ? 's' : ''}` : '';
  return noms.join(', ') + (reste > 0 ? ` et ${reste} autre${reste > 1 ? 's' : ''}` : '');
}

/** « à l'instant », « il y a 3 h », « hier », « le 2 janvier ». */
export function quand(date: string | null, maintenant = Date.now()): string {
  if (!date) return 'jamais';
  const d = new Date(date), min = Math.floor((maintenant - d.getTime()) / 60_000);
  if (min < 2) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  const jours = Math.round((new Date(maintenant).setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 864e5);
  return jours <= 0 ? `il y a ${Math.floor(min / 60)} h` : jours === 1 ? 'hier' : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
}
