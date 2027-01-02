// Ce que le serveur d'une appli et la fonction « compte » se disent.
export type DemandeCommune =
  /** `secours` : l'empreinte d'une clé déjà créée dans l'appli, qui reste bonne. */
  | { genre: 'creer'; appli: string; prenom: string; email: string; mot_de_passe: string; secours?: string }
  | { genre: 'connecter'; appli: string; email: string; mot_de_passe: string }
  | { genre: 'secours'; appli: string; code: string }
  | { genre: 'etat' | 'inviter' | 'annuler_invitation' | 'separer' | 'effacer' | 'garder' | 'arriver'; carte: string }
  | { genre: 'mot_de_passe'; carte: string; mot_de_passe: string }
  | { genre: 'nouveau_secours' | 'voir' | 'accepter'; carte: string; code: string }
  | { genre: 'partager'; carte: string; oui: boolean };
/** `carte` : ce que l'appli garde pour reparler au nom de cette personne. */
export type Ouverture = { compte_id: string; prenom: string; carte: string };
export type EtatCommun = {
  compte_id: string; prenom: string; email: string; version: number;
  secours: string | null; secours_le: string | null; efface_le: string | null; invitation_expire_le: string | null;
  /** Les autres applis où ce compte est ouvert. */
  applis: string[];
  /** `partage` : ce que l'autre a répondu pour cette appli. `present` : l'autre a cette appli. `hote` : c'est moi qui ai invité. */
  relie: { compte_id: string; prenom: string; partage: boolean | null; present: boolean; hote: boolean } | null;
  partage: boolean | null;
};
export type ReponseCommune = Partial<Ouverture> & { code?: string; de?: string; etat?: EtatCommun };
