// Qui entre dans l'appli, et ce qu'il a le droit d'y faire : téléphones, agents IA, clé de secours.
import { AsyncLocalStorage } from 'node:async_hooks';
import type postgres from 'npm:postgres@3.4.9';

import type { Action, Droits, Etat, Geste } from './types.ts';

export type * from './types.ts';

export type T = postgres.TransactionSql;
/** La clé qui vient d'être présentée. Sans `cle_id`, c'est une personne connectée par son compte Supabase. */
export type Porteur = { personne_id: string; cle_id: string | null; nom: string; droits: Droits; /** Cette clé sert pour la première fois. */ premiere: boolean };
/** Une erreur dont le texte peut être montré. */
export class Refus extends Error {}

const NIVEAUX: Droits[] = ['pause', 'lire', 'ajouter', 'tout'];
const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const AGENTS_MAX = 5, PAR_MINUTE = 60;

const empreinte = async (cle: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cle)));
const auHasard = (octets: number) => [...crypto.getRandomValues(new Uint8Array(octets))].map((x) => x.toString(16).padStart(2, '0')).join('');
const lettres = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => LETTRES[x % 32]).join('');
const unNom = (v: unknown) => { const n = typeof v === 'string' ? v.trim() : ''; if (!n || n.length > 40) throw new Refus('Donne un nom de 40 lettres au plus.'); return n; };
const unId = (v: unknown) => { if (typeof v !== 'string' || !UUID.test(v)) throw new Refus('Demande illisible.'); return v; };
const unDroit = (v: unknown) => { if (!NIVEAUX.includes(v as Droits)) throw new Refus('Demande illisible.'); return v as Droits; };

/** Le niveau qu'un outil demande, d'après ses annotations MCP. Sans précision, c'est le plus haut. */
export const niveau = (a?: { readOnlyHint?: boolean; destructiveHint?: boolean }): Droits => (a?.readOnlyHint ? 'lire' : a?.destructiveHint === false ? 'ajouter' : 'tout');

/** Quelqu'un que Supabase Auth a déjà reconnu. Son compte remplace les téléphones, les codes et la clé de secours. */
export const parCompte = (personne_id: string): Porteur => ({ personne_id, cle_id: null, nom: 'Compte', droits: 'tout', premiere: false });
const DU_COMPTE = ['ajouter_agent', 'droits', 'retirer', 'annuler'];

/**
 * `version` change quand les outils de l'agent changent : l'appli signale alors les agents restés à l'ancienne.
 * `noms` : les tables qui disent ce qu'un geste a touché, la plus parlante d'abord. Sans elle, toutes.
 */
export function creerAcces({ sql, schema, role, version, noms = null }: { sql: postgres.Sql; schema: string; role: string; version: string; noms?: string[] | null }) {
  const geste = new AsyncLocalStorage<string>();
  const cles = sql(`${schema}.cles`), codes = sql(`${schema}.codes`), gestes = sql(`${schema}.gestes`), traces = sql(`${schema}.traces`);

  /** Une transaction avec le rôle de l'appli. Pendant un geste d'agent, chaque ligne changée est tracée. */
  const base = <R>(f: (t: T) => Promise<R>) => sql.begin(async (t) => {
    await t`set local role ${t(role)}`;
    const g = geste.getStore();
    if (g) await t`select set_config('socle.geste', ${g}, true)`;
    return await f(t);
  }) as Promise<R>;

  async function quiEst(cle: string, usage: 'appli' | 'agent'): Promise<Porteur | null> {
    if (!/^[0-9a-f]{48}$/.test(cle)) return null;
    const e = await empreinte(cle);
    return base(async (t) => {
      const [q] = await t<(Porteur & { vieille: boolean })[]>`select personne_id, id as cle_id, nom, droits, utilisee_le is null as premiere, (utilisee_le is null or utilisee_le < now() - interval '1 minute') as vieille from ${cles} where empreinte = ${e} and usage = ${usage}`;
      if (!q) return null;
      if (q.vieille) {
        await t`update ${cles} set utilisee_le = now() where id = ${q.cle_id}`;
        await t`delete from ${gestes} where personne_id = ${q.personne_id} and cree_le < now() - interval '30 days'`;
      }
      const { vieille: _, ...porteur } = q;
      return porteur;
    });
  }

  async function nouvelleCle(t: T, personne: string, usage: 'appli' | 'agent', nom: string, droits: Droits = 'tout') {
    const cle = auHasard(24);
    await t`insert into ${cles} (personne_id, usage, empreinte, nom, droits) values (${personne}, ${usage}, ${await empreinte(cle)}, ${nom}, ${droits})`;
    return cle;
  }

  /** Un code pour relier un téléphone. Valable 15 minutes, une seule fois. */
  async function nouveauCode(t: T, personne: string) {
    const code = lettres(8);
    await t`delete from ${codes} where personne_id = ${personne} or expire_le < now()`;
    await t`insert into ${codes} (empreinte, personne_id, expire_le) values (${await empreinte(code)}, ${personne}, now() + interval '15 minutes')`;
    return code;
  }

  /** À qui appartient ce code (ou cette clé de secours) ? Un code ne sert qu'une fois ; la clé de secours reste valable. */
  async function lireCode(t: T, saisie: string): Promise<string | null> {
    const code = saisie.toUpperCase().replace(/[^A-Z0-9]/g, ''), e = await empreinte(code);
    const [x] = code.length === 8 ? await t`delete from ${codes} where empreinte = ${e} and expire_le > now() returning personne_id`
      : code.length === 24 ? await t`update ${cles} set utilisee_le = now() where empreinte = ${e} and usage = 'secours' returning personne_id` : [];
    return x?.personne_id ?? null;
  }

  const etat = (q: Porteur) => base(async (t): Promise<Etat> => {
    const l = await t`select id, usage, nom, droits, cree_le, utilisee_le as vu_le, version_vue from ${cles} where personne_id = ${q.personne_id} order by cree_le`;
    const g = await t`
      select g.id, g.auteur, g.titre, g.cree_le, g.etat, g.annule_le is not null as annule, count(x.id)::int as nombre, exists (select 1 from ${traces} tr where tr.geste_id = g.id) as trace,
        (array_agg(x.nom order by array_position(${noms}::text[], x.tab), x.id) filter (where x.nom is not null))[1:3] as quoi
      from ${gestes} g left join lateral (
        select tr.tab, min(tr.id) as id,
          max(coalesce(coalesce(tr.apres, tr.avant) ->> 'titre', coalesce(tr.apres, tr.avant) ->> 'nom', coalesce(tr.apres, tr.avant) ->> 'texte')) as nom
        from ${traces} tr where tr.geste_id = g.id and (${noms}::text[] is null or tr.tab = any (${noms}::text[])) group by tr.tab, tr.cle) x on true
      where g.personne_id = ${q.personne_id} and not g.lecture group by g.id order by g.cree_le desc limit 20`;
    const de = (u: string) => l.filter((x) => x.usage === u);
    return {
      agents: de('agent').map(({ id, nom, droits, cree_le, vu_le, version_vue }) => ({ id, nom, droits, cree_le, vu_le, ancien: !!version_vue && version_vue !== version })),
      telephones: de('appli').map(({ id, nom, cree_le, vu_le }) => ({ id, nom, cree_le, vu_le, ici: id === q.cle_id })),
      secours_le: de('secours')[0]?.cree_le ?? null,
      gestes: g.map(({ trace, ...x }) => ({ ...x, quoi: x.quoi ?? [], annulable: trace && !x.annule && x.etat !== 'encours' })) as unknown as Geste[],
    };
  });

  /** Une demande de l'écran « Accès », toujours faite depuis un téléphone relié. `valeur` : le secret à montrer une seule fois. */
  async function agir(q: Porteur, a: Action): Promise<{ valeur?: string }> {
    if (!q.cle_id && !DU_COMPTE.includes(a?.genre)) throw new Refus('Demande illisible.');
    try {
      return await base(async (t) => {
        switch (a?.genre) {
          case 'ajouter_agent': {
            const nom = unNom(a.nom), droits = unDroit(a.droits);
            await t`select pg_advisory_xact_lock(hashtext(${q.personne_id}))`;
            await t`delete from ${cles} where personne_id = ${q.personne_id} and usage = 'agent' and lower(nom) = lower(${nom})`;
            const [{ n }] = await t`select count(*)::int as n from ${cles} where personne_id = ${q.personne_id} and usage = 'agent'`;
            if (n >= AGENTS_MAX) throw new Refus('Cinq agents au maximum. Retires-en un d’abord.');
            return { valeur: await nouvelleCle(t, q.personne_id, 'agent', nom, droits) };
          }
          case 'droits': await t`update ${cles} set droits = ${unDroit(a.droits)} where id = ${unId(a.id)} and personne_id = ${q.personne_id} and usage = 'agent'`; return {};
          case 'retirer':
            if (unId(a.id) === q.cle_id) throw new Refus('C’est le téléphone que tu utilises.');
            await t`delete from ${cles} where id = ${a.id} and personne_id = ${q.personne_id} and usage in ('agent', 'appli')`; return {};
          case 'retirer_autres_telephones': await t`delete from ${cles} where personne_id = ${q.personne_id} and usage = 'appli' and id <> ${q.cle_id}`; return {};
          case 'nommer': await t`update ${cles} set nom = ${unNom(a.nom)} where id = ${q.cle_id}`; return {};
          case 'code': return { valeur: await nouveauCode(t, q.personne_id) };
          case 'secours': {
            const code = lettres(24);
            await t`delete from ${cles} where personne_id = ${q.personne_id} and usage = 'secours'`;
            await t`insert into ${cles} (personne_id, usage, empreinte, nom) values (${q.personne_id}, 'secours', ${await empreinte(code)}, 'Secours')`;
            return { valeur: code.match(/.{4}/g)!.join('-') };
          }
          case 'annuler': await t`select ${sql(`${schema}.annuler`)}(${unId(a.id)}::uuid, ${q.personne_id}::uuid)`; return {};
          default: throw new Refus('Demande illisible.');
        }
      });
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      if (code === 'SO001') throw new Refus('Il n’y a plus rien à annuler ici.');
      if (code === 'SO002' || code.startsWith('23')) throw new Refus('Ça a changé depuis : corrige-le à la main.');
      throw e;
    }
  }

  /** À appeler sur le serveur MCP avant d'enregistrer ses outils : droits, limite de débit et journal pour chacun. */
  // deno-lint-ignore no-explicit-any
  function brancher(s: { registerTool: any }, q: Porteur) {
    const poser = s.registerTool.bind(s), non = (text: string) => ({ content: [{ type: 'text', text }], isError: true });
    // deno-lint-ignore no-explicit-any
    s.registerTool = (nom: string, c: any, f: (...a: unknown[]) => unknown) => poser(nom, c, async (...a: unknown[]) => {
      const demande = niveau(c.annotations);
      if (q.droits === 'pause') return non('La personne t’a mis en pause dans l’appli. Dis-le-lui, et n’insiste pas.');
      if (NIVEAUX.indexOf(q.droits) < NIVEAUX.indexOf(demande)) return non(q.droits === 'lire' ? 'Tu as seulement le droit de lire. La personne peut le changer dans l’appli.' : 'Tu peux lire et ajouter, pas modifier ni supprimer. La personne peut le changer dans l’appli.');
      const id = await base(async (t) => {
        const [{ n }] = await t`select count(*)::int as n from ${gestes} where cle_id = ${q.cle_id} and cree_le > now() - interval '1 minute'`;
        if (n >= PAR_MINUTE) return null;
        const [g] = await t`insert into ${gestes} (personne_id, cle_id, auteur, titre, lecture) values (${q.personne_id}, ${q.cle_id}, ${q.nom}, ${c.title ?? nom}, ${demande === 'lire'}) returning id`;
        return g.id as string;
      });
      if (!id) return non('Trop de demandes d’un coup. Attends une minute.');
      let ok = false;
      try {
        const r = await geste.run(id, async () => await f(...a)) as { isError?: boolean };
        ok = !r?.isError;
        return r;
      } finally { await base((t) => t`update ${gestes} set etat = ${ok ? 'ok' : 'refus'} where id = ${id}`); }
    });
  }

  /** À appeler avec la demande reçue d'un agent : retient la version des outils qu'il vient de lire. */
  async function noterLecture(q: Porteur, req: Request) {
    if (req.method !== 'POST') return;
    const corps = await req.clone().json().catch(() => null), l = Array.isArray(corps) ? corps : [corps];
    if (l.some((m) => m?.method === 'tools/list')) await base((t) => t`update ${cles} set version_vue = ${version} where id = ${q.cle_id} and version_vue is distinct from ${version}`);
  }

  /** L'identifiant du geste en cours, à mettre dans l'en-tête `x-geste` des demandes faites à l'API REST de Supabase. */
  const gesteEnCours = () => geste.getStore();

  return { base, gesteEnCours, quiEst, nouvelleCle, nouveauCode, lireCode, etat, agir, brancher, noterLecture };
}
