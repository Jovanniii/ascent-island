// Une appli dont les sessions sont celles de Supabase Auth. Le mot de passe et l'adresse vivent dans le compte unique : ici, une adresse qui n'existe pas suffit.
type Reponse<D> = Promise<{ data: D; error: { message: string; code?: string } | null }>;
type Compte = { user: { id: string; email?: string } | null };
/** Ce qu'il faut du client Supabase ouvert avec la clé `service_role`. */
export type Admin = { auth: { admin: {
  createUser(a: { email: string; email_confirm: true; user_metadata: { prenom: string } }): Reponse<Compte>;
  updateUserById(id: string, a: { email: string; email_confirm: true }): Reponse<Compte>;
  getUserById(id: string): Reponse<Compte>;
  generateLink(a: { type: 'magiclink'; email: string }): Reponse<{ properties: { hashed_token: string } | null; user: { id: string } | null }>;
} } };
/** Le client ouvert avec la clé publique, sans session gardée : il essaie un ancien mot de passe. */
export type Public = { auth: { signInWithPassword(a: { email: string; password: string }): Reponse<Compte> } };

const adresse = (id: string) => `${id}@compte.invalid`;
const verifier = <D>({ data, error }: { data: D; error: { message: string } | null }): D => { if (error) throw new Error(error.message); return data; };

export function portes(db: Admin, essayer: () => Public) {
  return {
    /** Une personne de plus dans cette appli. Deux demandes en même temps donnent la même. */
    naitre: async (compte: string, prenom: string) => {
      const { data, error } = await db.auth.admin.createUser({ email: adresse(compte), email_confirm: true, user_metadata: { prenom } });
      if (error?.code === 'email_exists') return verifier(await db.auth.admin.generateLink({ type: 'magiclink', email: adresse(compte) })).user!.id;
      return verifier({ data, error }).user!.id;
    },
    /** De quoi ouvrir la session de cette personne une fois. Une session anonyme reçoit d'abord une adresse. */
    ouvrir: async (personne: string) => {
      let email = verifier(await db.auth.admin.getUserById(personne)).user?.email;
      if (!email) { email = adresse(personne); verifier(await db.auth.admin.updateUserById(personne, { email, email_confirm: true })); }
      return verifier(await db.auth.admin.generateLink({ type: 'magiclink', email })).properties!.hashed_token;
    },
    /** La personne d'un compte d'avant le compte unique, si c'est son mot de passe. */
    ancien: async (email: string, password: string) => {
      const { data, error } = await essayer().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      return error ? null : data.user?.id ?? null;
    },
  };
}
