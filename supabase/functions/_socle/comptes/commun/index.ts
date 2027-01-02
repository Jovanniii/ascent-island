// Le compte unique, commun à toutes les applis. Seuls les serveurs des applis lui parlent, et personne n'y lit de données d'appli.
import type postgres from 'npm:postgres@3.4.9';

import type { DemandeCommune, EtatCommun, Ouverture, ReponseCommune } from './types.ts';

export type * from './types.ts';

type T = postgres.TransactionSql;
/** Une erreur dont le texte peut être montré. 401 : la carte n'est plus bonne. */
export class Refus extends Error { constructor(message: string, readonly status = 403) { super(message); } }

const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', TOURS = 600_000;
const octets = (s: string) => new TextEncoder().encode(s);
const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', octets(s)));
const hex = (o: Uint8Array) => [...o].map((x) => x.toString(16).padStart(2, '0')).join('');
const deHex = (s: string) => Uint8Array.from(s.match(/../g)!, (x) => parseInt(x, 16));
const hasard = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const pareil = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.reduce((d, x, k) => d | (x ^ b[k]), 0) === 0;
async function hacher(mot: string, sel: Uint8Array) {
  const cle = await crypto.subtle.importKey('raw', octets(mot.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sel as BufferSource, iterations: TOURS }, cle, 256));
}
const neuf = async (mot: string) => { const sel = hasard(16); return [sel, await hacher(mot, sel)] as const; };
const unEmail = (v: unknown) => { const e = typeof v === 'string' ? v.trim().toLowerCase() : ''; if (e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Refus('Cette adresse e-mail n’est pas complète.'); return e; };
const unMot = (v: unknown) => { if (typeof v !== 'string' || v.length < 10 || v.length > 200) throw new Refus('Choisis un mot de passe de 10 caractères au moins.'); return v; };
const unPrenom = (v: unknown) => { const p = typeof v === 'string' ? v.trim() : ''; if (!p || p.length > 40) throw new Refus('Donne ton prénom.'); return p; };
const unCode = (v: unknown, n: number, non: string) => { const c = typeof v === 'string' ? v.toUpperCase().replace(/[^A-Z0-9]/g, '') : ''; if (c.length !== n) throw new Refus(non); return c; };

/**
 * `applis` : l'adresse du serveur de chaque appli. Lui dire « rapproche » le fait relire ce qui a changé ici : rien d'autre ne passe, donc rien à cacher.
 * `signaler` : une appli n'a pas répondu. Elle se remettra d'accord à sa prochaine ouverture.
 */
export function creerCommun({ sql, applis, signaler = () => {} }: { sql: postgres.Sql; applis: Record<string, string>; signaler?: (e: unknown) => void }) {
  const base = <R>(f: (t: T) => Promise<R>) => sql.begin(async (t) => { await t`set local role commun_appli`; return await f(t); }) as Promise<R>;
  const uneAppli = (v: unknown) => { if (typeof v !== 'string' || !Object.hasOwn(applis, v)) throw new Refus('Demande illisible.'); return v; };

  /** Compte cet essai, même s'il échoue ensuite, et refuse au-delà de la limite. */
  async function freiner(quoi: string, maximum: number, minutes: number) {
    const e = await sha(quoi);
    const n = await base(async (t) => {
      await t`select pg_advisory_xact_lock(hashtext(${`commun ${quoi}`}))`;
      await t`delete from commun.essais where le < now() - interval '1 day'`;
      const [x] = await t`select count(*)::int as n from commun.essais where quoi = ${e} and le > now() - make_interval(mins => ${minutes})`;
      if (x.n < maximum) await t`insert into commun.essais (quoi) values (${e})`;
      return x.n as number;
    });
    if (n >= maximum) throw new Refus('Trop d’essais. Réessaie un peu plus tard.');
  }

  async function ouvrir(t: T, c: { id: string; prenom: string }, appli: string): Promise<Ouverture> {
    const carte = hex(hasard(32));
    await t`insert into commun.presences (compte_id, appli) values (${c.id}, ${appli}) on conflict do nothing`;
    await t`insert into commun.cartes (empreinte, compte_id, appli) values (${await sha(carte)}, ${c.id}, ${appli})`;
    await t`delete from commun.cartes where compte_id = ${c.id} and appli = ${appli} and id not in (select id from commun.cartes where compte_id = ${c.id} and appli = ${appli} order by id desc limit 5)`;
    return { compte_id: c.id, prenom: c.prenom, carte };
  }

  async function entrer(a: DemandeCommune & { genre: 'creer' | 'connecter' | 'secours' }): Promise<Ouverture> {
    const appli = uneAppli(a.appli);
    if (a.genre === 'creer') {
      const prenom = unPrenom(a.prenom), email = unEmail(a.email), mot = unMot(a.mot_de_passe), secours = typeof a.secours === 'string' && /^[0-9a-f]{64}$/.test(a.secours) ? deHex(a.secours) : null;
      await freiner('creer', 30, 24 * 60);
      const [sel, e] = await neuf(mot);
      return base(async (t) => {
        const [c] = await t`insert into commun.comptes (prenom, email, sel, empreinte) values (${prenom}, ${email}, ${sel}, ${e}) on conflict (email) do nothing returning id, prenom`;
        if (!c) throw new Refus('Cette adresse a déjà un compte. Choisis « J’ai déjà un compte ».');
        if (secours) await t`update commun.comptes set secours = ${secours}, secours_le = now() where id = ${c.id} and not exists (select 1 from commun.comptes where secours = ${secours})`;
        return ouvrir(t, c as never, appli);
      });
    }
    if (a.genre === 'secours') {
      await freiner('secours', 60, 60);
      const e = await sha(unCode(a.code, 24, 'Cette clé de secours n’est plus bonne.'));
      return base(async (t) => {
        const [c] = await t`select id, prenom from commun.comptes where secours = ${e}`;
        if (!c) throw new Refus('Cette clé de secours n’est plus bonne.');
        return ouvrir(t, c as never, appli);
      });
    }
    const email = unEmail(a.email), mot = typeof a.mot_de_passe === 'string' ? a.mot_de_passe.slice(0, 200) : '';
    await freiner(`connecter ${email}`, 10, 15);
    await freiner('connecter', 300, 60);
    const [c] = await base((t) => t`select id, prenom, sel, empreinte from commun.comptes where email = ${email}`);
    // Le même temps de calcul, que l'adresse existe ou non.
    const juste = pareil(await hacher(mot, c?.sel ?? new Uint8Array(16)), c?.empreinte ?? new Uint8Array(32));
    if (!c || !juste) throw new Refus('E-mail ou mot de passe incorrect.');
    const oubli = await sha(`connecter ${email}`);
    return base(async (t) => { await t`delete from commun.essais where quoi = ${oubli}`; return ouvrir(t, c as never, appli); });
  }

  const quiEst = async (carte: unknown) => {
    const e = typeof carte === 'string' && /^[0-9a-f]{64}$/.test(carte) ? await sha(carte) : null;
    const [q] = e ? await base((t) => t`select compte_id as id, appli from commun.cartes where empreinte = ${e}`) : [];
    if (!q) throw new Refus('Ce compte n’est plus ouvert ici. Connecte-toi de nouveau.', 401);
    return q as unknown as { id: string; appli: string };
  };

  const iso = (d: unknown) => (d ? (d as Date).toISOString() : null);
  const etat = (q: { id: string; appli: string }) => base(async (t): Promise<EtatCommun> => {
    const [c] = await t`
      select c.*, p.partage, i.expire_le, e.le as efface_le, o.prenom as autre, op.partage as autre_partage, op.compte_id is not null as present,
        array(select x.appli from commun.presences x where x.compte_id = c.id and x.appli <> ${q.appli} order by x.appli) as applis
      from commun.comptes c join commun.presences p on p.compte_id = c.id and p.appli = ${q.appli}
        left join commun.invitations i on i.compte_id = c.id and i.expire_le > now() left join commun.effacements e on e.compte_id = c.id
        left join commun.comptes o on o.id = c.lien left join commun.presences op on op.compte_id = o.id and op.appli = ${q.appli}
      where c.id = ${q.id}`;
    return {
      compte_id: c.id, prenom: c.prenom, email: c.email, version: Number(c.version), secours: c.secours ? hex(c.secours) : null, secours_le: iso(c.secours_le), efface_le: iso(c.efface_le), invitation_expire_le: iso(c.expire_le), applis: c.applis,
      relie: c.lien ? { compte_id: c.lien, prenom: c.autre, partage: c.autre_partage, present: c.present, hote: c.hote } : null, partage: c.partage,
    };
  });

  /** Fait relire ce compte par une appli. Vrai si l'effacement y est prévu. */
  async function rapprocher(appli: string, compte_id: string): Promise<boolean> {
    for (let essai = 0; ; essai++) {
      try {
        const r = await fetch(`${applis[appli]}/rapprocher`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ compte_id }), signal: AbortSignal.timeout(20_000) });
        const v = await r.json();
        if (!r.ok) throw new Error(`${appli} : ${r.status}`);
        // Les données ont déjà été effacées là-bas : ce compte n'y est plus.
        if (v.absent) await base((t) => t`delete from commun.presences where compte_id = ${compte_id} and appli = ${appli} and cree_le < now() - interval '1 minute'`);
        return !!v.absent || !!v.efface;
      } catch (e) { if (essai) throw e; }
    }
  }
  /** Les autres applis de ces personnes. Une seule des deux suffit par appli : elle y relie ou sépare les deux. */
  async function prevenir(comptes: string[], ici: string) {
    const l = await base((t) => t`select distinct on (appli) appli, compte_id from commun.presences where compte_id = any (${comptes}::uuid[]) and appli <> ${ici} order by appli, compte_id`);
    await Promise.all(l.map((x) => rapprocher(x.appli, x.compte_id).catch(signaler)));
  }

  const deQui = async (t: T, moi: string, code: string) => {
    const [i] = await t`select i.compte_id as id, i.appli, c.prenom, c.lien from commun.invitations i join commun.comptes c on c.id = i.compte_id where i.empreinte = ${await sha(code)} and i.expire_le > now() for update of i`;
    if (!i) throw new Refus('Ce code n’est plus bon. Demandes-en un autre.');
    if (i.id === moi) throw new Refus('C’est ton propre code. Envoie-le à l’autre personne.');
    return i as unknown as { id: string; appli: string; prenom: string; lien: string | null };
  };
  const seul = (t: T) => t`select pg_advisory_xact_lock(hashtext('commun liaison'))`;
  const lien = async (t: T, moi: string) => (await t`select lien from commun.comptes where id = ${moi}`)[0].lien as string | null;
  const monter = (t: T, ...c: (string | null)[]) => t`update commun.comptes set version = version + 1 where id = any (${c.filter((x) => x)}::uuid[])`;

  async function agir(q: { id: string; appli: string }, a: DemandeCommune): Promise<{ code?: string; de?: string }> {
    const { id, appli } = q;
    switch (a.genre) {
      case 'etat': return {};
      case 'mot_de_passe': {
        const [sel, e] = await neuf(unMot(a.mot_de_passe));
        await base((t) => t`update commun.comptes set sel = ${sel}, empreinte = ${e} where id = ${id}`);
        return {};
      }
      case 'nouveau_secours': {
        const e = await sha(unCode(a.code, 24, 'Demande illisible.'));
        await base(async (t) => { await t`update commun.comptes set secours = ${e}, secours_le = now() where id = ${id}`; await monter(t, id); });
        await prevenir([id], appli);
        return {};
      }
      // Les données de cette appli viennent de naître : la question du partage se repose.
      case 'arriver': await base(async (t) => { await t`update commun.presences set partage = null where compte_id = ${id} and appli = ${appli}`; await monter(t, id, await lien(t, id)); }); return {};
      case 'inviter': {
        const code = [...hasard(8)].map((x) => LETTRES[x % 32]).join(''), e = await sha(code);
        await base(async (t) => {
          if (await lien(t, id)) throw new Refus('Tu es déjà relié à quelqu’un.');
          await t`insert into commun.invitations (compte_id, appli, empreinte, expire_le) values (${id}, ${appli}, ${e}, now() + interval '24 hours') on conflict (compte_id) do update set appli = excluded.appli, empreinte = excluded.empreinte, expire_le = excluded.expire_le`;
        });
        return { code };
      }
      case 'annuler_invitation': await base((t) => t`delete from commun.invitations where compte_id = ${id}`); return {};
      case 'voir': case 'accepter': {
        const code = unCode(a.code, 8, 'Un code a 8 caractères.');
        await freiner(`code ${id}`, 10, 15);
        if (a.genre === 'voir') return { de: (await base((t) => deQui(t, id, code))).prenom };
        const hote = await base(async (t) => {
          await seul(t);
          const h = await deQui(t, id, code);
          if (h.lien || await lien(t, id)) throw new Refus('L’un de vous deux est déjà relié à quelqu’un.');
          await t`update commun.comptes set lien = case id when ${h.id}::uuid then ${id}::uuid else ${h.id}::uuid end, hote = (id = ${h.id}::uuid), version = version + 1 where id in (${h.id}, ${id})`;
          // Inviter ou accepter depuis une appli, c'est dire oui pour elle. Les autres poseront la question.
          await t`update commun.presences set partage = case when (compte_id = ${h.id}::uuid and appli = ${h.appli}) or (compte_id = ${id}::uuid and appli = ${appli}) then true end where compte_id in (${h.id}, ${id})`;
          await t`delete from commun.invitations where compte_id in (${h.id}, ${id})`;
          return h;
        });
        await prevenir([id, hote.id], appli);
        return { de: hote.prenom };
      }
      case 'separer': {
        const autre = await base(async (t) => {
          await seul(t);
          const x = await lien(t, id);
          if (!x) throw new Refus('Tu n’es relié à personne.');
          await t`update commun.comptes set lien = null, hote = false, version = version + 1 where id in (${id}, ${x})`;
          await t`update commun.presences set partage = null where compte_id in (${id}, ${x})`;
          return x;
        });
        await prevenir([id, autre], appli);
        return {};
      }
      case 'partager': {
        await base(async (t) => {
          await seul(t);
          const x = await lien(t, id);
          if (!x) throw new Refus('Tu n’es relié à personne.');
          await t`update commun.presences set partage = ${a.oui === true} where compte_id = ${id} and appli = ${appli}`;
          await monter(t, id, x);
        });
        return {};
      }
      // Tout le compte part, ou rien : si une appli ne répond pas, la demande est reprise.
      case 'effacer': case 'garder': {
        const poser = (oui: boolean) => base(async (t) => { await (oui ? t`insert into commun.effacements (compte_id) values (${id}) on conflict do nothing` : t`delete from commun.effacements where compte_id = ${id}`); await monter(t, id); });
        const oui = a.genre === 'effacer', [avant] = await base((t) => t`select 1 from commun.effacements where compte_id = ${id}`);
        await poser(oui);
        const l = await base((t) => t`select appli from commun.presences where compte_id = ${id} and appli <> ${appli}`);
        const r = await Promise.allSettled(l.map((x) => rapprocher(x.appli, id)));
        if (r.every((x) => x.status === 'fulfilled' && (oui ? x.value : true))) return {};
        r.forEach((x) => { if (x.status === 'rejected') signaler(x.reason); });
        if (!!avant !== oui) await poser(!!avant);
        await prevenir([id], appli);
        throw new Refus('Une de tes applis ne répond pas. Rien n’a changé, réessaie dans un moment.');
      }
      default: throw new Refus('Demande illisible.');
    }
  }

  /** Une demande du serveur d'une appli. */
  return async function repondre(a: DemandeCommune): Promise<ReponseCommune> {
    if (a?.genre === 'creer' || a?.genre === 'connecter' || a?.genre === 'secours') return entrer(a);
    const q = await quiEst((a as { carte?: unknown } | null)?.carte), r = await agir(q, a);
    return { ...r, etat: await etat(q) };
  };
}
