// Ce que le serveur et l'appli se disent. Le même fichier dans serveur/acces et expo/acces : un essai le vérifie.
export type Droits = 'pause' | 'lire' | 'ajouter' | 'tout';
export type Agent = { id: string; nom: string; droits: Droits; cree_le: string; vu_le: string | null; /** Ses outils ont changé depuis sa dernière lecture. */ ancien: boolean };
export type Telephone = { id: string; nom: string; cree_le: string; vu_le: string | null; ici: boolean };
export type Geste = { id: string; auteur: string; titre: string; quoi: string[]; nombre: number; cree_le: string; etat: 'encours' | 'ok' | 'refus'; annule: boolean; annulable: boolean };
export type Etat = { agents: Agent[]; telephones: Telephone[]; secours_le: string | null; gestes: Geste[] };
/** Ce que l'écran « Accès » peut demander. */
export type Action =
  | { genre: 'ajouter_agent'; nom: string; droits: Droits } | { genre: 'droits'; id: string; droits: Droits } | { genre: 'retirer'; id: string }
  | { genre: 'retirer_autres_telephones' } | { genre: 'code' } | { genre: 'secours' } | { genre: 'annuler'; id: string } | { genre: 'nommer'; nom: string };
