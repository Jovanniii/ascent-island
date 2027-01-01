// Les comptes de Supabase Auth, tenus par le serveur : aucun e-mail n'est envoyé, l'adresse sert seulement à se reconnecter.
type Reponse<D> = Promise<{ data: D; error: { message: string; code?: string } | null }>;
type Compte = { user: { id: string; email?: string } | null };
/** Ce qu'il faut du client Supabase ouvert avec la clé `service_role`. */
export type Admin = { auth: { admin: {
  createUser(a: { email: string; password: string; email_confirm: true; user_metadata: { prenom: string } }): Reponse<Compte>;
  updateUserById(id: string, a: { email?: string; password: string; email_confirm?: true }): Reponse<Compte>;
  getUserById(id: string): Reponse<Compte>;
  generateLink(a: { type: 'magiclink'; email: string }): Reponse<{ properties: { hashed_token: string } | null }>;
} } };

/** `prise` : cette adresse a-t-elle déjà un compte ? Changer un mot de passe ferme les sessions : l'appli se reconnecte juste après. */
export function portes(db: Admin, Refus: new (m: string) => Error, prise: (email: string) => Promise<boolean>) {
  const libre = async (email: string) => { if (await prise(email)) throw new Refus('Cette adresse a déjà un compte. Connecte-toi.'); };
  const verifier = <D>({ data, error }: { data: D; error: { message: string; code?: string } | null }): D => {
    if (error?.code === 'email_exists') throw new Refus('Cette adresse a déjà un compte. Connecte-toi.');
    if (error?.code === 'weak_password') throw new Refus('Ce mot de passe est trop facile à deviner. Choisis-en un autre.');
    if (error) throw new Error(error.message);
    return data;
  };
  return {
    // L'appli lit le prénom dans `raw_user_meta_data` quand le compte naît.
    creer: async (prenom: string, email: string, password: string) => { await libre(email); verifier(await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { prenom } })); },
    /** Un compte anonyme devient un vrai compte, avec le même identifiant. */
    proteger: async (personne: string, email: string, password: string) => { await libre(email); verifier(await db.auth.admin.updateUserById(personne, { email, password, email_confirm: true })); },
    changer: async (personne: string, password: string) => { verifier(await db.auth.admin.updateUserById(personne, { password })); },
    email: async (personne: string) => verifier(await db.auth.admin.getUserById(personne)).user?.email || null,
    jeton: async (email: string) => verifier(await db.auth.admin.generateLink({ type: 'magiclink', email })).properties!.hashed_token,
  };
}
