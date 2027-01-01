/** ABCD-EFGH : plus facile à lire et à dicter. */
export const beauCode = (code: string) => code.replace(/^(.{4})(.{4})$/, '$1-$2');
export const lireCode = (saisie: string) => saisie.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
export const emailComplet = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
/** Le même minimum que le serveur. */
export const MOT_MINIMUM = 10;
/** Le message à envoyer à l'autre personne. */
export const invitation = (appli: string, code: string) => `Rejoins-moi sur ${appli}. Installe l’appli, crée ton compte, puis ouvre « Mon compte » et entre ce code : ${beauCode(code)}. Il est valable 24 heures.`;
