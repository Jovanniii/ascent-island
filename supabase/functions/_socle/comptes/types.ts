// Partagé entre le serveur et l'appli. Le même fichier existe dans expo/comptes.
export type ActionCompte =
  /** Crée le compte unique depuis ce téléphone, sans rien perdre de ce qu'il contient. */
  | { genre: 'proteger'; email: string; mot_de_passe: string }
  /** Rattache ce que contient ce téléphone à un compte déjà créé dans une autre appli. */
  | { genre: 'rattacher'; email: string; mot_de_passe: string }
  | { genre: 'mot_de_passe'; mot_de_passe: string }
  | { genre: 'inviter' }
  | { genre: 'annuler_invitation' }
  /** Dit de qui vient un code, sans rien changer. */
  | { genre: 'voir'; code: string }
  | { genre: 'accepter'; code: string }
  /** Partager cette appli avec la personne reliée, ou arrêter. Il faut le oui des deux. */
  | { genre: 'partager'; oui: boolean }
  /** Se séparer dans toutes les applis. */
  | { genre: 'separer' }
  /** Demande l'effacement, sept jours plus tard : de cette appli seule, ou du compte entier avec `tout`. */
  | { genre: 'effacer'; tout?: boolean }
  /** Change d'avis : tout reste. */
  | { genre: 'garder' };
export type Entree =
  | { genre: 'creer'; prenom: string; email: string; mot_de_passe: string; nom?: string }
  | { genre: 'connecter'; email: string; mot_de_passe: string; nom?: string }
  | { genre: 'secours'; code: string; nom?: string };
export type EtatCompte = {
  /** Vide tant que ce téléphone n'est rattaché à aucun compte. */
  email: string | null;
  /** La personne avec qui l'on partage cette appli. */
  lien: { prenom: string } | null;
  /** La personne reliée à mon compte, même si cette appli n'est pas partagée. `moi` et `autre` : les réponses pour cette appli, vides tant que la question attend. `present` : l'autre a cette appli. */
  relie: { prenom: string; moi: boolean | null; autre: boolean | null; present: boolean } | null;
  /** Les autres applis où ce compte est ouvert. */
  applis: string[];
  invitation_expire_le: string | null;
  /** Le jour où tout s'efface, si la personne l'a demandé. */
  efface_le: string | null;
  /** Vrai si c'est le compte entier qui s'efface, et pas seulement cette appli. */
  efface_tout: boolean;
};
/** `code` : montré une seule fois. `de` : le prénom de la personne qui invite. `jeton` : avec des comptes Supabase, de quoi rouvrir la session avec `verifyOtp`. */
export type ReponseCompte = { code?: string; de?: string; jeton?: string; etat: EtatCompte };
