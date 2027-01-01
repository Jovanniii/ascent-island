// Un compte propre à l'appli (e-mail et mot de passe, sans envoi d'e-mail), et la liaison de deux personnes par un code.
import type postgres from 'npm:postgres@3.4.9';

import type { ActionCompte, Entree, EtatCompte, ReponseCompte } from './types.ts';

export type * from './types.ts';

type T = postgres.TransactionSql;
/** Une appli dont les comptes sont ceux de Supabase Auth. `portes` de supabase.ts fait les cinq premières. */
export type Supabase = {
  creer: (prenom: string, email: string, mot: string) => Promise<unknown>;
  proteger: (personne: string, email: string, mot: string) => Promise<unknown>;
  changer: (personne: string, mot: string) => Promise<unknown>;
  email: (personne: string) => Promise<string | null>;
  /** De quoi ouvrir ce compte une fois, avec `verifyOtp`. */
  jeton: (email: string) => Promise<string>;
  /** Celui de la brique « acces » : à qui est cette clé de secours ? */
  lireCode: (t: T, code: string) => Promise<string | null>;
};
type Telephones = { nouvelleCle: (t: T, personne: string, usage: 'appli', nom: string) => Promise<string>; naitre: (t: T, prenom: string) => Promise<string>; supabase?: undefined };
type Base = <R>(f: (t: T) => Promise<R>) => Promise<R>;

const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TOURS = 600_000, INVITATION = '24 hours';
const octets = (s: string) => new TextEncoder().encode(s);
const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', octets(s)));
const lettres = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => LETTRES[x % 32]).join('');
const pareil = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.reduce((d, x, k) => d | (x ^ b[k]), 0) === 0;
async function hacher(mot: string, sel: Uint8Array) {
  const cle = await crypto.subtle.importKey('raw', octets(mot.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sel as BufferSource, iterations: TOURS }, cle, 256));
}

/**
 * `Refus` : l'erreur de la brique « acces », dont le texte se montre.
 * `nouvelleCle` : celle de la brique « acces ». `naitre` : crée une personne seule, avec ce qu'il lui faut pour commencer.
 * `supabase` remplace les deux quand l'appli a des comptes Supabase : la table `comptes` n'existe alors pas, et l'appli ouvre sa session elle-même.
 * `autre` : la personne reliée à celle-ci, s'il y en a une.
 */
export function creerComptes({ sql, base, schema, donnees = schema, Refus, autre, ...portes }: {
  sql: postgres.Sql; base: Base; schema: string; donnees?: string; Refus: new (m: string) => Error;
  autre: (t: T, personne: string) => Promise<{ prenom: string } | null>;
} & (Telephones | { supabase: Supabase })) {
  const comptes = sql(`${schema}.comptes`), invitations = sql(`${schema}.invitations`), essais = sql(`${schema}.essais`), effacements = sql(`${schema}.effacements`), personnes = sql(`${donnees}.personnes`);

  const unEmail = (v: unknown) => { const e = typeof v === 'string' ? v.trim().toLowerCase() : ''; if (e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Refus('Cette adresse e-mail n’est pas complète.'); return e; };
  const unMot = (v: unknown) => { if (typeof v !== 'string' || v.length < 10 || v.length > 200) throw new Refus('Choisis un mot de passe de 10 caractères au moins.'); return v; };
  const unPrenom = (v: unknown) => { const p = typeof v === 'string' ? v.trim() : ''; if (!p || p.length > 40) throw new Refus('Donne ton prénom.'); return p; };
  const unTelephone = (v: unknown) => (typeof v === 'string' && v.trim().slice(0, 40)) || 'Téléphone';
  const unCode = (v: unknown) => { const c = typeof v === 'string' ? v.toUpperCase().replace(/[^A-Z0-9]/g, '') : ''; if (c.length !== 8) throw new Refus('Un code a 8 caractères.'); return c; };

  /** Compte cet essai, même s'il échoue ensuite, et refuse au-delà de la limite. */
  async function freiner(quoi: string, maximum: number, minutes: number) {
    const e = await sha(quoi);
    const n = await base(async (t) => {
      await t`select pg_advisory_xact_lock(hashtext(${`${schema} ${quoi}`}))`;
      await t`delete from ${essais} where le < now() - interval '1 day'`;
      const [x] = await t`select count(*)::int as n from ${essais} where quoi = ${e} and le > now() - make_interval(mins => ${minutes})`;
      if (x.n < maximum) await t`insert into ${essais} (quoi) values (${e})`;
      return x.n as number;
    });
    if (n >= maximum) throw new Refus('Trop d’essais. Réessaie un peu plus tard.');
  }

  /** Les erreurs prévues par l'appli (SO003) se montrent ; une adresse déjà prise aussi. */
  async function dire<R>(f: () => Promise<R>): Promise<R> {
    try { return await f(); } catch (e) {
      const { code, message, constraint_name } = e as { code?: string; message: string; constraint_name?: string };
      if (code === 'SO003') throw new Refus(message);
      if (code === '23505' && constraint_name === 'comptes_email_key') throw new Refus('Cette adresse a déjà un compte. Connecte-toi.');
      if (code === '23505' && constraint_name === 'comptes_pkey') throw new Refus('Ce téléphone a déjà un compte.');
      throw e;
    }
  }

  const poser = async (t: T, personne: string, email: string, sel: Uint8Array, empreinte: Uint8Array) => { await t`insert into ${comptes} (personne_id, email, sel, empreinte) values (${personne}, ${email}, ${sel}, ${empreinte})`; };
  const neuf = async (mot: string) => { const sel = crypto.getRandomValues(new Uint8Array(16)); return [sel, await hacher(mot, sel)] as const; };

  /** Sans être relié : créer son compte, ou retrouver le sien. Rend la clé de ce téléphone. Avec Supabase : rien, ou de quoi ouvrir la session avec la clé de secours. */
  const entrer = (a: Entree): Promise<string> => dire(async () => {
    if (a?.genre === 'creer') {
      const prenom = unPrenom(a.prenom), email = unEmail(a.email), mot = unMot(a.mot_de_passe);
      await freiner('creer', 30, 24 * 60);
      if (portes.supabase) { await portes.supabase.creer(prenom, email, mot); return ''; }
      const { naitre, nouvelleCle } = portes;
      const [sel, e] = await neuf(mot);
      return base(async (t) => { const p = await naitre(t, prenom); await poser(t, p, email, sel, e); return nouvelleCle(t, p, 'appli', unTelephone(a.nom)); });
    }
    if (a?.genre === 'secours' && portes.supabase) {
      const { lireCode, email, jeton } = portes.supabase, code = typeof a.code === 'string' ? a.code : '';
      await freiner('secours', 60, 60);
      const personne = code.replace(/[^a-z0-9]/gi, '').length === 24 ? await base((t) => lireCode(t, code)) : null, adresse = personne && await email(personne);
      if (!adresse) throw new Refus('Cette clé de secours n’est plus bonne.');
      return jeton(adresse);
    }
    if (a?.genre !== 'connecter' || portes.supabase) throw new Refus('Demande illisible.');
    const email = unEmail(a.email), mot = typeof a.mot_de_passe === 'string' ? a.mot_de_passe.slice(0, 200) : '';
    await freiner(`connecter ${email}`, 10, 15);
    await freiner('connecter', 300, 60);
    const [c] = await base((t) => t`select personne_id, sel, empreinte from ${comptes} where email = ${email}`);
    // Le même temps de calcul, que l'adresse existe ou non.
    const juste = pareil(await hacher(mot, c?.sel ?? new Uint8Array(16)), c?.empreinte ?? new Uint8Array(32));
    if (!c || !juste) throw new Refus('E-mail ou mot de passe incorrect.');
    const { nouvelleCle } = portes, oubli = await sha(`connecter ${email}`);
    return base(async (t) => { await t`delete from ${essais} where quoi = ${oubli}`; return nouvelleCle(t, c.personne_id, 'appli', unTelephone(a.nom)); });
  });

  const etat = (personne: string) => base(async (t): Promise<EtatCompte> => {
    const email = portes.supabase ? await portes.supabase.email(personne) : (await t`select email from ${comptes} where personne_id = ${personne}`)[0]?.email ?? null;
    const [i] = await t`select expire_le from ${invitations} where personne_id = ${personne} and expire_le > now()`;
    const [e] = await t`select le from ${effacements} where personne_id = ${personne}`;
    return { email, lien: await autre(t, personne), invitation_expire_le: i ? (i.expire_le as Date).toISOString() : null, efface_le: e ? (e.le as Date).toISOString() : null };
  });

  const deQui = async (t: T, moi: string, code: string) => {
    const [i] = await t`select i.personne_id, p.prenom from ${invitations} i join ${personnes} p on p.id = i.personne_id where i.empreinte = ${await sha(code)} and i.expire_le > now() for update of i`;
    if (!i) throw new Refus('Ce code n’est plus bon. Demandes-en un autre.');
    if (i.personne_id === moi) throw new Refus('C’est ton propre code. Envoie-le à l’autre personne.');
    return i as unknown as { personne_id: string; prenom: string };
  };
  /** Une seule liaison ou séparation à la fois : deux gestes croisés ne laissent jamais une situation à moitié faite. */
  const seul = (t: T) => t`select pg_advisory_xact_lock(hashtext(${`${schema} liaison`}))`;

  /** Une demande de l'écran « Compte », faite par la personne elle-même. À ne jamais ouvrir à un agent. */
  const agir = (personne: string, a: ActionCompte): Promise<Omit<ReponseCompte, 'etat'>> => dire(async () => {
    switch (a?.genre) {
      case 'proteger': {
        const email = unEmail(a.email), mot = unMot(a.mot_de_passe);
        if (portes.supabase) {
          if (await portes.supabase.email(personne)) throw new Refus('Ce téléphone a déjà un compte.');
          await portes.supabase.proteger(personne, email, mot);
          return {};
        }
        const [sel, e] = await neuf(mot);
        await base((t) => poser(t, personne, email, sel, e));
        return {};
      }
      case 'mot_de_passe': {
        const mot = unMot(a.mot_de_passe);
        if (portes.supabase) {
          if (!(await portes.supabase.email(personne))) throw new Refus('Crée d’abord ton compte.');
          await portes.supabase.changer(personne, mot);
          return {};
        }
        const [sel, e] = await neuf(mot);
        const r = await base((t) => t`update ${comptes} set sel = ${sel}, empreinte = ${e}, modifie_le = now() where personne_id = ${personne} returning 1`);
        if (!r.length) throw new Refus('Crée d’abord ton compte.');
        return {};
      }
      case 'inviter': {
        const code = lettres(8), e = await sha(code);
        await base(async (t) => {
          if (await autre(t, personne)) throw new Refus('Tu es déjà relié à quelqu’un.');
          await t`insert into ${invitations} (personne_id, empreinte, expire_le) values (${personne}, ${e}, now() + ${INVITATION}::interval) on conflict (personne_id) do update set empreinte = excluded.empreinte, expire_le = excluded.expire_le`;
        });
        return { code };
      }
      case 'annuler_invitation': await base((t) => t`delete from ${invitations} where personne_id = ${personne}`); return {};
      case 'voir': {
        const code = unCode(a.code);
        await freiner(`code ${personne}`, 10, 15);
        return { de: (await base((t) => deQui(t, personne, code))).prenom };
      }
      case 'accepter': {
        const code = unCode(a.code);
        await freiner(`code ${personne}`, 10, 15);
        return base(async (t) => {
          await seul(t);
          const { personne_id: hote, prenom } = await deQui(t, personne, code);
          if (await autre(t, personne) || await autre(t, hote)) throw new Refus('L’un de vous deux est déjà relié à quelqu’un.');
          await t`select ${sql(`${schema}.relier`)}(${hote}::uuid, ${personne}::uuid)`;
          await t`delete from ${invitations} where personne_id in (${hote}, ${personne})`;
          return { de: prenom };
        });
      }
      case 'separer':
        await base(async (t) => {
          await seul(t);
          if (!(await autre(t, personne))) throw new Refus('Tu n’es relié à personne.');
          await t`select ${sql(`${schema}.separer`)}(${personne}::uuid)`;
        });
        return {};
      // Rien ne bouge avant la date : la base efface seule, et « garder » annule tout jusque-là.
      case 'effacer': await base((t) => t`insert into ${effacements} (personne_id) values (${personne}) on conflict do nothing`); return {};
      case 'garder': await base((t) => t`delete from ${effacements} where personne_id = ${personne}`); return {};
      default: throw new Refus('Demande illisible.');
    }
  });

  return { entrer, agir, etat };
}
