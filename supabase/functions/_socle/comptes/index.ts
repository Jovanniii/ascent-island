// Le compte unique vu d'une appli : créer, retrouver, rattacher, relier deux personnes, effacer. Le compte lui-même est tenu par la fonction « compte » (dossier commun).
import type postgres from 'npm:postgres@3.4.9';

import type { DemandeCommune, EtatCommun, Ouverture, ReponseCommune } from './commun/types.ts';
import type { ActionCompte, Entree, EtatCompte, ReponseCompte } from './types.ts';

export type * from './types.ts';

type T = postgres.TransactionSql;
/** Une appli dont les sessions sont celles de Supabase Auth. Voir `portes` de supabase.ts. */
export type Supabase = {
  naitre: (compte: string, prenom: string) => Promise<string>;
  ouvrir: (personne: string) => Promise<string>;
  ancien: (email: string, mot: string) => Promise<string | null>;
};
type Telephones = { nouvelleCle: (t: T, personne: string, usage: 'appli', nom: string) => Promise<string>; naitre: (t: T, prenom: string) => Promise<string>; supabase?: undefined };
type Base = <R>(f: (t: T) => Promise<R>) => Promise<R>;
/** Le compte a répondu non. 401 : il ne connaît plus cette appli. */
class Non extends Error { constructor(message: string, readonly status: number) { super(message); } }

const hex = (o: Uint8Array) => [...o].map((x) => x.toString(16).padStart(2, '0')).join('');
const deHex = (s: string) => Uint8Array.from(s.match(/../g)!, (x) => parseInt(x, 16));
const ILLISIBLE = 'Demande illisible.';

/**
 * `appli` : son nom dans la fonction « compte ». `adresse` : celle de cette fonction.
 * `Refus`, `lireCode` et `nouvelleCle` : ceux de la brique « acces ».
 * `naitre` : crée une personne seule, avec ce qu'il lui faut pour commencer. `supabase` le remplace, avec `nouvelleCle`, quand l'appli a des sessions Supabase.
 * `autre` : la personne avec qui celle-ci partage déjà l'appli. `prenom` : le sien ici.
 */
export function creerComptes({ sql, base, schema, donnees = schema, appli, adresse, Refus, autre, lireCode, ...portes }: {
  sql: postgres.Sql; base: Base; schema: string; donnees?: string; appli: string; adresse: string; Refus: new (m: string) => Error;
  autre: (t: T, personne: string) => Promise<{ id: string; prenom: string } | null>; lireCode: (t: T, code: string) => Promise<string | null>;
} & (Telephones | { supabase: Supabase })) {
  const communs = sql(`${schema}.communs`), effacements = sql(`${schema}.effacements`), cles = sql(`${schema}.cles`), personnes = sql(`${donnees}.personnes`);

  async function demander(a: DemandeCommune): Promise<ReponseCommune> {
    const r = await fetch(adresse, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(a), signal: AbortSignal.timeout(45_000) });
    const v = await r.json().catch(() => null);
    if (r.ok && v) return v;
    if (r.status === 401 || r.status === 403) throw new Non(v?.erreur ?? ILLISIBLE, r.status);
    throw new Error(`Compte : ${r.status} ${v?.erreur ?? ''}`);
  }
  /** Ce que le compte refuse se montre tel quel. */
  const dire = async <R>(f: () => Promise<R>): Promise<R> => { try { return await f(); } catch (e) { if (e instanceof Non) throw new Refus(e.message); throw e; } };
  const locale = async (personne: string) => (await base((t) => t`select compte_id, carte from ${communs} where personne_id = ${personne}`))[0] as { compte_id: string; carte: string } | undefined;
  const personneDe = async (t: T, compte: string) => (await t`select personne_id from ${communs} where compte_id = ${compte}`)[0]?.personne_id as string | undefined;
  /** Une seule liaison ou séparation à la fois : deux gestes croisés ne laissent jamais une situation à moitié faite. */
  const seul = (t: T) => t`select pg_advisory_xact_lock(hashtext(${`${schema} liaison`}))`;

  /** Met cette appli d'accord avec le compte : clé de secours, effacement, partage. Sans effet si elle a déjà vu plus récent. */
  const accorder = (personne: string, e: EtatCommun) => base(async (t) => {
    await seul(t);
    const [moi] = await t`update ${communs} set version = ${e.version} where personne_id = ${personne} and version <= ${e.version} returning lie_a`;
    if (!moi) return;
    if (e.secours) {
      const s = deHex(e.secours);
      const [deja] = await t`select empreinte from ${cles} where personne_id = ${personne} and usage = 'secours'`;
      if (!deja || hex(deja.empreinte) !== e.secours) {
        await t`delete from ${cles} where personne_id = ${personne} and usage = 'secours'`;
        await t`insert into ${cles} (personne_id, usage, empreinte, nom, cree_le) values (${personne}, 'secours', ${s}, 'Secours', ${e.secours_le})`;
      }
    }
    if (e.efface_le) await t`insert into ${effacements} (personne_id, tout) values (${personne}, true) on conflict (personne_id) do update set tout = true`;
    else await t`delete from ${effacements} where personne_id = ${personne} and tout`;

    const voulu = e.relie && e.partage && e.relie.partage ? await personneDe(t, e.relie.compte_id) ?? null : null, actuel = await autre(t, personne);
    if (actuel && actuel.id === voulu) { await t`update ${communs} set lie_a = case personne_id when ${personne}::uuid then ${voulu}::uuid else ${personne}::uuid end where personne_id in (${personne}, ${voulu})`; return; }
    // Une liaison d'avant le compte unique ne se défait pas toute seule.
    if (actuel && moi.lie_a !== actuel.id) return;
    if (actuel) await t`select ${sql(`${schema}.separer`)}(${personne}::uuid)`;
    await t`update ${communs} set lie_a = null where personne_id = ${personne} or lie_a = ${personne}`;
    if (!voulu || await autre(t, voulu)) return;
    const [hote, invite] = e.relie!.hote ? [personne, voulu] : [voulu, personne];
    await t`select ${sql(`${schema}.relier`)}(${hote}::uuid, ${invite}::uuid)`;
    await t`update ${communs} set lie_a = case personne_id when ${personne}::uuid then ${voulu}::uuid else ${personne}::uuid end where personne_id in (${personne}, ${voulu})`;
  });

  /** Le compte vu d'ici, après mise d'accord. Vide s'il n'y en a pas, ou s'il ne connaît plus cette appli. */
  async function lire(personne: string): Promise<EtatCommun | null> {
    const l = await locale(personne);
    if (!l) return null;
    try {
      const { etat } = await demander({ genre: 'etat', carte: l.carte });
      await accorder(personne, etat!);
      return etat!;
    } catch (e) { if (e instanceof Non && e.status === 401) return null; throw e; }
  }

  const etat = async (personne: string): Promise<EtatCompte> => {
    const e = await lire(personne);
    return base(async (t) => {
      const l = await autre(t, personne), [x] = await t`select le, tout from ${effacements} where personne_id = ${personne}`;
      return {
        email: e?.email ?? null, lien: l && { prenom: l.prenom }, relie: e?.relie ? { prenom: e.relie.prenom, moi: e.partage, autre: e.relie.partage, present: e.relie.present } : null,
        applis: e?.applis ?? [], invitation_expire_le: e?.invitation_expire_le ?? null, efface_le: x ? (x.le as Date).toISOString() : null, efface_tout: !!x?.tout,
      };
    });
  };

  /** Ce compte et cette personne ne font plus qu'un dans cette appli. */
  const attacher = async (personne: string, o: Ouverture) => {
    const ok = await base(async (t) => {
      await seul(t);
      const qui = await personneDe(t, o.compte_id);
      // La nouvelle carte remplace l'ancienne, même pour qui reste à sa place.
      if (qui && qui !== personne) { await t`update ${communs} set carte = ${o.carte} where personne_id = ${qui}`; return false; }
      await t`insert into ${communs} (personne_id, compte_id, carte) values (${personne}, ${o.compte_id}, ${o.carte}) on conflict (personne_id) do update set carte = excluded.carte, version = 0`;
      // Une personne d'avant les prénoms prend celui de son compte.
      await t`update ${personnes} set prenom = ${o.prenom} where id = ${personne} and prenom = ''`;
      return true;
    });
    if (!ok) throw new Refus('Ton compte a déjà ses propres données dans cette appli, et rien ne se mélange tout seul. Pour les retrouver ici, réinstalle l’appli, puis choisis « J’ai déjà un compte ».');
  };
  const estLibre = async (personne: string) => !(await locale(personne));
  const nomDe = (a: { nom?: unknown }) => (typeof a.nom === 'string' && a.nom.trim().slice(0, 40)) || 'Téléphone';
  const ouvrirIci = (personne: string, nom: string) => (portes.supabase ? portes.supabase.ouvrir(personne) : base((t) => portes.nouvelleCle(t, personne, 'appli', nom)));

  /** Créer son compte, ou retrouver le sien, même créé dans une autre appli. Rend la clé de ce téléphone ou, avec Supabase, de quoi ouvrir la session avec `verifyOtp`. */
  const entrer = (a: Entree): Promise<string> => dire(async () => {
    if (!a || !['creer', 'connecter', 'secours'].includes(a.genre)) throw new Refus(ILLISIBLE);
    const { nom: _, ...demande } = a;
    let o: Ouverture;
    try { o = await demander({ ...demande, appli } as DemandeCommune) as Ouverture; } catch (e) {
      if (!(e instanceof Non)) throw e;
      // Une personne d'avant le compte unique entre encore comme avant, tant qu'elle ne s'y est pas rattachée.
      const ici = a.genre === 'secours' ? await base((t) => lireCode(t, String(a.code ?? '').replace(/[^a-z0-9]/gi, '').length === 24 ? a.code : '')) : a.genre === 'connecter' ? await portes.supabase?.ancien(String(a.email ?? ''), String(a.mot_de_passe ?? '')) : null;
      if (ici && await estLibre(ici)) return ouvrirIci(ici, nomDe(a));
      throw e;
    }
    let personne = await base((t) => personneDe(t, o.compte_id)), neuf = false;
    if (personne) await base((t) => t`update ${communs} set carte = ${o.carte} where personne_id = ${personne!}`);
    else if (portes.supabase) {
      // Le même e-mail et le même mot de passe qu'avant : ce sont ses données, pas une page blanche.
      const avant = a.genre === 'connecter' ? await portes.supabase.ancien(a.email, a.mot_de_passe) : null;
      neuf = !(avant && await estLibre(avant));
      personne = neuf ? await portes.supabase.naitre(o.compte_id, o.prenom) : avant!;
      await attacher(personne, o);
    } else {
      const { naitre } = portes;
      personne = await base(async (t) => {
        await seul(t);
        const deja = await personneDe(t, o.compte_id);
        const p = deja ?? await naitre(t, o.prenom);
        await t`insert into ${communs} (personne_id, compte_id, carte) values (${p}, ${o.compte_id}, ${o.carte}) on conflict (personne_id) do update set carte = excluded.carte`;
        neuf = !deja;
        return p;
      });
    }
    if (neuf) await demander({ genre: 'arriver', carte: o.carte });
    await lire(personne);
    return ouvrirIci(personne, nomDe(a));
  });

  /** Une demande de l'écran « Compte », faite par la personne elle-même. À ne jamais ouvrir à un agent. */
  const agir = (personne: string, a: ActionCompte): Promise<Omit<ReponseCompte, 'etat'>> => dire(async () => {
    const l = await locale(personne);
    if (a?.genre === 'proteger' || a?.genre === 'rattacher') {
      const [{ prenom }] = await base((t) => t`select prenom from ${personnes} where id = ${personne}`);
      if (l && a.genre === 'proteger' && await lire(personne)) throw new Refus('Ce téléphone a déjà un compte.');
      if (a.genre === 'proteger' && !prenom) throw new Refus('Donne d’abord ton prénom.');
      const [s] = await base((t) => t`select empreinte from ${cles} where personne_id = ${personne} and usage = 'secours'`);
      const o = await demander(a.genre === 'proteger' ? { genre: 'creer', appli, prenom, email: a.email, mot_de_passe: a.mot_de_passe, ...(s && { secours: hex(s.empreinte) }) } : { genre: 'connecter', appli, email: a.email, mot_de_passe: a.mot_de_passe }) as Ouverture;
      if (l && l.compte_id !== o.compte_id) throw new Refus('Ce téléphone est déjà rattaché à un autre compte.');
      await attacher(personne, o);
      if (!l) await demander({ genre: 'arriver', carte: o.carte });
      return portes.supabase ? { jeton: await portes.supabase.ouvrir(personne) } : {};
    }
    // Cette appli seule : le compte et les autres applis ne bougent pas.
    if (a?.genre === 'effacer' && (!a.tout || !l)) { await base((t) => t`insert into ${effacements} (personne_id) values (${personne}) on conflict do nothing`); return {}; }
    if (a?.genre === 'garder') {
      const [x] = await base((t) => t`select tout from ${effacements} where personne_id = ${personne}`);
      if (!x?.tout || !l) { await base((t) => t`delete from ${effacements} where personne_id = ${personne}`); return {}; }
    }
    if (!['mot_de_passe', 'inviter', 'annuler_invitation', 'voir', 'accepter', 'partager', 'separer', 'effacer', 'garder'].includes(a?.genre)) throw new Refus(ILLISIBLE);
    // Une liaison d'avant le compte unique se défait ici, sans lui.
    if (a.genre === 'separer' && !(await lire(personne))?.relie) {
      await base(async (t) => { await seul(t); if (!(await autre(t, personne))) throw new Refus('Tu n’es relié à personne.'); await t`select ${sql(`${schema}.separer`)}(${personne}::uuid)`; });
      return {};
    }
    if (!l) throw new Refus('Crée d’abord ton compte.');
    if (['inviter', 'accepter'].includes(a.genre) && !(await lire(personne))?.relie && await base((t) => autre(t, personne))) throw new Refus('Tu es déjà relié à quelqu’un dans cette appli. Séparez-vous d’abord.');
    const r = await demander({ ...a, carte: l.carte } as DemandeCommune);
    await accorder(personne, r.etat!);
    return { ...(r.code && { code: r.code }), ...(r.de && { de: r.de }) };
  });

  /** À appeler quand la brique « acces » vient de créer une clé de secours : elle vaut alors pour toutes les applis. */
  const secours = (personne: string, code: string) => dire(async () => {
    const l = await locale(personne);
    if (!l) return;
    const r = await demander({ genre: 'nouveau_secours', carte: l.carte, code });
    await accorder(personne, r.etat!);
  });

  /** La porte « rapprocher », ouverte à tous : la fonction « compte » dit qu'il y a du nouveau, et l'appli va relire elle-même. */
  async function rapprocher(compte: unknown): Promise<{ absent?: true; efface?: boolean }> {
    if (typeof compte !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(compte)) throw new Refus(ILLISIBLE);
    const personne = await base((t) => personneDe(t, compte));
    if (!personne) return { absent: true };
    await lire(personne);
    return { efface: !!(await base((t) => t`select 1 from ${effacements} where personne_id = ${personne} and tout`)).length };
  }

  return { entrer, agir, etat, secours, rapprocher };
}
