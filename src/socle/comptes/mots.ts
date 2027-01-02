import type { EtatCompte } from './types';

/** ABCD-EFGH : plus facile à lire et à dicter. */
export const beauCode = (code: string) => code.replace(/^(.{4})(.{4})$/, '$1-$2');
export const lireCode = (saisie: string) => saisie.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
export const emailComplet = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
/** Le même minimum que le serveur. */
export const MOT_MINIMUM = 10;
/** Le message à envoyer à l'autre personne. */
export const invitation = (appli: string, code: string) => `Rejoins-moi sur ${appli}. Installe l’appli, crée ton compte (le même sert à toutes nos applis), puis ouvre « Mon compte » et entre ce code : ${beauCode(code)}. Il est valable 24 heures.`;
/** Le mot à écrire pour effacer son compte : impossible par un geste malheureux. */
export const MOT_EFFACER = 'EFFACER';
export const estLeMot = (saisie: string) => saisie.trim().toUpperCase() === MOT_EFFACER;
/** « vendredi 8 janvier » */
export const leJour = (date: string) => new Date(date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
/** Ce que l'écran dit avant d'effacer. `garde` : ce que garde la personne reliée. `tout` : le compte entier, et pas seulement cette appli. */
export const avantEffacer = (lien: { prenom: string } | null, garde: string, tout = false) => `${tout ? 'Ton compte et tes données partiront de toutes tes applis. ' : ''}Tu auras sept jours pour changer d’avis. Ensuite, rien ne pourra revenir.${lien ? ` ${lien.prenom} gardera ${garde}.` : ''} Les copies de sécurité disparaissent à leur tour dans les 60 jours.`;
/** `appli` : vide pour le compte entier. */
export const prevu = (date: string, appli = '') => `${appli ? `Tes données dans ${appli} seront effacées` : 'Ton compte sera effacé'} le ${leJour(date)}.`;
const NOMS: Record<string, string> = { tambouille: 'Tambouille', envies: 'Envies', 'prochain-depart': 'Prochain départ', ascent: 'Ascent' };
/** Ce que disent les écrans où l'on crée son compte, et ceux où l'on rattache celui qu'on a déjà. */
export const UN_COMPTE = 'Un seul compte pour Tambouille, Envies, Prochain départ et Ascent. Tu n’utilises que celles que tu veux.';
export const SANS_EMAIL = 'Ton adresse sert seulement à te connecter : tu ne recevras aucun e-mail.';
export const DEJA = 'Le compte créé dans une autre de tes applis marche aussi ici. Tu gardes tout ce que tu as déjà sur ce téléphone.';
/** « Envies et Ascent » */
export const lesApplis = (applis: string[]) => applis.map((a) => NOMS[a] ?? a).join(', ').replace(/, ([^,]*)$/, ' et $1');
/** Sous l'adresse, sur l'écran « Compte ». */
export const autresApplis = (applis: string[]) => (applis.length ? `Ce compte ouvre aussi ${lesApplis(applis)}.` : 'Ce compte ouvre aussi tes autres applis : choisis-y « J’ai déjà un compte ».');
/** La question du partage de cette appli. Vide si elle ne se pose pas : pas de personne reliée, ou déjà partagée. */
export const questionPartage = (e: Pick<EtatCompte, 'relie' | 'lien'>, appli: string) => {
  if (!e.relie || e.lien) return null;
  const { prenom, moi, autre, present } = e.relie;
  if (moi) return { attend: true, texte: autre === false ? `${prenom} préfère ne pas partager ${appli} pour l’instant.` : present ? `Tu as dit oui. Il manque la réponse de ${prenom}, dans ${appli}.` : `Tu as dit oui. ${prenom} n’utilise pas encore ${appli}.` };
  return { attend: false, texte: moi === false ? `Tu ne partages pas ${appli} avec ${prenom}.` : autre ? `${prenom} veut partager ${appli} avec toi.` : `Vos comptes sont reliés. Tu peux aussi partager ${appli}.` };
};
/** Vrai quand la date est passée : ce téléphone peut oublier sa copie. Le passage de la nuit suit la date de quelques minutes. */
export const effacePasse = (date: string | null) => !!date && Date.parse(date) < Date.now();
