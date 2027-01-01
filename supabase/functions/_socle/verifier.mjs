// Vérifie que les fichiers du socle n'ont pas été modifiés dans l'appli. Copié avec les briques, à lancer depuis l'appli.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SUIVI = 'socle.json';
export const empreinte = (chemin) => createHash('sha256').update(readFileSync(chemin)).digest('hex');
export const fichiers = (dossier) => readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(dossier, join(f.parentPath, f.name)).split(sep).join('/')).sort();

/** Les écarts entre le dossier et ce qui a été copié : vide si tout va bien. */
export function ecarts(dossier) {
  const suivi = JSON.parse(readFileSync(join(dossier, SUIVI), 'utf8')).fichiers, la = fichiers(dossier).filter((f) => f !== SUIVI);
  return [
    ...Object.keys(suivi).filter((f) => !la.includes(f)).map((f) => `${f} : absent`),
    ...la.filter((f) => !(f in suivi)).map((f) => `${f} : ajouté`),
    ...la.filter((f) => f in suivi && empreinte(join(dossier, f)) !== suivi[f]).map((f) => `${f} : modifié`),
  ];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dossier = dirname(fileURLToPath(import.meta.url)), l = ecarts(dossier);
  if (l.length) { console.error(`Le socle se modifie dans son dépôt, pas ici :\n${l.join('\n')}`); process.exit(1); }
  console.log(`Socle ${JSON.parse(readFileSync(join(dossier, SUIVI), 'utf8')).version} intact.`);
}
