// Partagé entre le serveur et l'appli. Le même fichier existe dans expo/comptes.
export type ActionCompte =
  /** Protège ce téléphone par un compte, sans rien perdre de ce qu'il contient. */
  | { genre: 'proteger'; email: string; mot_de_passe: string }
  | { genre: 'mot_de_passe'; mot_de_passe: string }
  | { genre: 'inviter' }
  | { genre: 'annuler_invitation' }
  /** Dit de qui vient un code, sans rien changer. */
  | { genre: 'voir'; code: string }
  | { genre: 'accepter'; code: string }
  | { genre: 'separer' }
  /** Demande l'effacement du compte, sept jours plus tard. */
  | { genre: 'effacer' }
  /** Change d'avis : le compte reste. */
  | { genre: 'garder' };
export type Entree =
  | { genre: 'creer'; prenom: string; email: string; mot_de_passe: string; nom?: string }
  | { genre: 'connecter'; email: string; mot_de_passe: string; nom?: string }
  /** Comptes Supabase seulement : les téléphones passent par la porte `ouvrir`. */
  | { genre: 'secours'; code: string; nom?: string };
export type EtatCompte = {
  /** Vide tant que ce téléphone n'est protégé par aucun compte. */
  email: string | null;
  /** La personne avec qui l'on partage cette appli. */
  lien: { prenom: string } | null;
  invitation_expire_le: string | null;
  /** Le jour où tout s'efface, si la personne l'a demandé. */
  efface_le: string | null;
};
/** `code` : montré une seule fois. `de` : le prénom de la personne qui invite. */
export type ReponseCompte = { code?: string; de?: string; etat: EtatCompte };
