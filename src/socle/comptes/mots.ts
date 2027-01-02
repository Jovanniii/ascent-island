/** ABCD-EFGH : plus facile à lire et à dicter. */
export const beauCode = (code: string) => code.replace(/^(.{4})(.{4})$/, '$1-$2');
export const lireCode = (saisie: string) => saisie.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
export const emailComplet = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
/** Le même minimum que le serveur. */
export const MOT_MINIMUM = 10;
/** Le message à envoyer à l'autre personne. */
export const invitation = (appli: string, code: string) => `Rejoins-moi sur ${appli}. Installe l’appli, crée ton compte, puis ouvre « Mon compte » et entre ce code : ${beauCode(code)}. Il est valable 24 heures.`;
/** Le mot à écrire pour effacer son compte : impossible par un geste malheureux. */
export const MOT_EFFACER = 'EFFACER';
export const estLeMot = (saisie: string) => saisie.trim().toUpperCase() === MOT_EFFACER;
/** « vendredi 8 janvier » */
export const leJour = (date: string) => new Date(date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
/** Ce que l'écran dit avant d'effacer. `garde` : ce que garde la personne reliée. */
export const avantEffacer = (lien: { prenom: string } | null, garde: string) => `Tu auras sept jours pour changer d’avis. Ensuite, rien ne pourra revenir.${lien ? ` ${lien.prenom} gardera ${garde}.` : ''} Les copies de sécurité disparaissent à leur tour dans les 60 jours.`;
export const prevu = (date: string) => `Ton compte sera effacé le ${leJour(date)}.`;
/** Vrai quand la date est passée : ce téléphone peut oublier sa copie. Le passage de la nuit suit la date de quelques minutes. */
export const effacePasse = (date: string | null) => !!date && Date.parse(date) < Date.now();
