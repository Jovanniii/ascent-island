// Lancé par essais/lancer.sh, contre une base jetable.
import { deepStrictEqual as egal, ok } from 'node:assert'
import postgres from 'npm:postgres@3.4.9'

import { jeton } from './passerelle.ts'

const url = Deno.env.get('SUPABASE_DB_URL')!
if (!/@(localhost|127\.0\.0\.1):/.test(url)) throw new Error('Base locale seulement')
const sql = postgres(url, { onnotice: () => {} })
const F = 'http://localhost:8000/agent'
const UN = '00000000-0000-4000-8000-000000000001'
const un = await jeton({ role: 'authenticated', sub: UN })
const deux = await jeton({ role: 'authenticated', sub: UN.replace(/1$/, '2') })
const DOT = 'a'.repeat(48)

const acces = async (action?: unknown, t = un) => {
  const r = await fetch(`${F}/acces`, { method: 'POST', headers: { authorization: `Bearer ${t}` }, body: JSON.stringify({ action }) })
  return { status: r.status, ...(await r.json()) }
}
const outil = async (cle: string, name: string, args: unknown = {}) => {
  const r = await fetch(`${F}/${cle}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  })
  const t = await r.text()
  if (!r.ok) return r.status
  const m = JSON.parse(t.startsWith('{') ? t : t.split('\n').find((l) => l.startsWith('data: '))!.slice(6))
  return m.result?.isError ? 'refus' : 'ok'
}
const appli = async (chemin: string, o: RequestInit = {}, t = un) => {
  const r = await fetch(`http://localhost:9000/rest/v1/${chemin}`, { ...o, headers: { authorization: `Bearer ${t}`, 'content-type': 'application/json', prefer: 'return=representation' } })
  const corps = await r.text()
  return corps ? JSON.parse(corps) : null
}
const rpc = (f: string, t = un) => appli(`rpc/${f}`, { method: 'POST', body: '{}' }, t)
const essai = (name: string, fn: () => Promise<void>) => Deno.test({ name, fn, sanitizeOps: false, sanitizeResources: false })

essai('avant : Dot garde son adresse, ses droits et son historique', async () => {
  egal(await outil(DOT, 'lire_ile'), 'ok')
  egal(await outil('d'.repeat(48), 'lire_ile'), 404)
  const { etat } = await acces()
  egal(etat.agents.map((a: { nom: string; droits: string }) => [a.nom, a.droits]), [['Dot', 'tout']])
  egal((await appli('agent_actions?select=agent,result')), [{ agent: 'Dot', result: 'ok' }])
  egal([(await acces(undefined, 'faux')).status, (await acces(undefined, un + 'x')).status], [401, 401])
})

essai('chaque outil dépose son action, avec son auteur et sa cible', async () => {
  for (const [nom, args] of [
    ['cocher_habitude', { habitude_id: 'h' }], ['ajouter_tache', { nom: 'Pain' }], ['finir_tache', { tache_id: 't' }],
    ['franchir_etape', { objectif_id: 'g' }], ['ecrire_histoire', { evenement_id: 'e', texte: 'Lou arrive.' }],
  ] as const) egal(await outil(DOT, nom, args), 'ok', nom)
  egal(await outil(DOT, 'finir_tache', { tache_id: 'inconnue' }), 'refus')
  const l = await appli('agent_actions?applied_at=is.null&select=id,agent,label,payload&order=created_at')
  egal(l.map((a: { label: string }) => a.label), ['Lire', 'Pain', 'Poste', 'Marathon', 'Lou arrive.'])
  ok(l.every((a: { agent: string }) => a.agent === 'Dot'))
  // L'appli marque, annule une seule fois, et ne peut pas réécrire l'auteur.
  const chemin = `agent_actions?id=eq.${l[0].id}`
  const marquer = (corps: unknown, filtre = '', t = un) => appli(chemin + filtre + '&select=id', { method: 'PATCH', body: JSON.stringify(corps) }, t)
  egal((await marquer({ applied_at: new Date().toISOString(), result: 'ok' })).length, 1)
  egal((await marquer({ result: 'annulée' }, '&result=eq.ok', deux)).length, 0)
  egal((await marquer({ result: 'annulée' }, '&result=eq.ok')).length, 1)
  egal((await marquer({ result: 'annulée' }, '&result=eq.ok')).length, 0)
  ok((await marquer({ agent: 'Autre' })).code)
})

essai('droits : lire, pause, et chacun chez soi', async () => {
  const r = await acces({ genre: 'ajouter_agent', nom: 'Claude', droits: 'lire' })
  const id = r.etat.agents.find((a: { nom: string }) => a.nom === 'Claude').id
  egal([await outil(r.valeur, 'lire_ile'), await outil(r.valeur, 'ajouter_tache', { nom: 'Non' })], ['ok', 'refus'])
  egal((await sql`select count(*)::int as n from public.agent_actions where agent = 'Claude'`)[0]!.n, 0)
  await acces({ genre: 'droits', id, droits: 'pause' }, deux)
  egal(await outil(r.valeur, 'lire_ile'), 'ok')
  await acces({ genre: 'droits', id, droits: 'pause' })
  egal(await outil(r.valeur, 'lire_ile'), 'refus')
  await acces({ genre: 'retirer', id })
  egal(await outil(r.valeur, 'lire_ile'), 404)
  egal((await acces(undefined, deux)).etat.agents, [])
  ok((await appli('cles')).code)
})

essai('une appli pas à jour passe encore par les anciennes portes', async () => {
  ok((await rpc('agent_key_status'))[0].last_used_at)
  const cle = await rpc('create_agent_key')
  egal([await outil(DOT, 'lire_ile'), await outil(cle, 'lire_ile')], [404, 'ok'])
  egal((await rpc('agent_key_status')).length, 1)
  await rpc('revoke_agent_key')
  egal([await outil(cle, 'lire_ile'), (await rpc('agent_key_status')).length], [404, 0])
})

type X = any // eslint-disable-line
const demander = async (porte: string, corps: unknown, t = ''): Promise<X> => {
  const r = await fetch(`${F}/${porte}`, { method: 'POST', headers: { authorization: `Bearer ${t}` }, body: JSON.stringify(corps) })
  return { status: r.status, ...(await r.json()) }
}
const compte = (t: string, action?: unknown) => demander('compte', { action }, t)
const ouvrir = (porte: string, corps: unknown): Promise<X> => fetch(`http://localhost:9000/auth/v1/${porte}`, { method: 'POST', body: JSON.stringify(corps) }).then((r) => r.json())
const MOT = 'un long secret'

essai('comptes : en créer un, et rouvrir le sien avec la clé de secours', async () => {
  ok((await demander('entrer', { genre: 'creer', prenom: 'Zoé', email: 'zoe@essai.fr', mot_de_passe: MOT })).jeton)
  egal((await demander('entrer', { genre: 'creer', prenom: 'Zoé', email: 'zoe@essai.fr', mot_de_passe: MOT })).status, 403)
  const zoe = (await ouvrir('verify', { token_hash: (await demander('entrer', { genre: 'connecter', email: 'zoe@essai.fr', mot_de_passe: MOT })).jeton })).access_token
  egal((await compte(zoe)).prenom, 'Zoé')
  const secours = (await acces({ genre: 'secours' }, zoe)).valeur
  const rouvert = (await ouvrir('verify', { token_hash: (await demander('entrer', { genre: 'secours', code: secours })).jeton })).access_token
  egal((await compte(rouvert)).etat.email, 'zoe@essai.fr')
  egal([(await compte('')).status, (await demander('visite', {})).status], [401, 401])
})

essai('visite : fermée par défaut, jamais sans accord, et rien de privé ne sort', async () => {
  const zoe = (await ouvrir('verify', { token_hash: (await demander('entrer', { genre: 'connecter', email: 'zoe@essai.fr', mot_de_passe: MOT })).jeton })).access_token
  egal((await compte(un, { genre: 'inviter' })).erreur, 'Donne d’abord ton prénom.')
  egal((await compte(un, { genre: 'prenom', prenom: ' Un ' })).prenom, 'Un')
  // Son compte d'avant rejoint le compte unique, avec son île.
  egal((await compte(un, { genre: 'proteger', email: 'un@essai.fr', mot_de_passe: MOT })).etat.email, 'un@essai.fr')
  await compte(un, { genre: 'visite', ouverte: true })
  const { code } = await compte(un, { genre: 'inviter' })
  egal((await compte(zoe, { genre: 'voir', code })).de, 'Un')
  const lie = await compte(zoe, { genre: 'accepter', code })
  egal([lie.etat.lien, lie.visite], [{ prenom: 'Un' }, { ouverte: false, possible: false }])
  egal([(await demander('visite', {}, zoe)).status, (await demander('visite', {}, un)).status], [403, 403])

  egal((await compte(un, { genre: 'visite', ouverte: true })).visite, { ouverte: true, possible: false })
  const v = await demander('visite', {}, zoe)
  egal([v.prenom, v.ile.habits[0].name, v.ile.goals[0].name, v.ile.tasks[0].name, v.ile.chronicle], ['Un', 'Lire', 'Marathon', 'Une tâche', []])
  ok(!JSON.stringify(v).includes('Poste'))
  egal((await demander('visite', {}, un)).status, 403, 'ouvrir son île ne donne pas le droit de visiter l’autre')
  egal((await demander('visite', {}, deux)).status, 403)
  egal((await appli('islands?select=user_id', {}, zoe)), [], 'la base elle-même ne montre pas l’île de l’autre')
  ok((await appli('personnes', {}, zoe)).code)

  // L'agent de chacun ne voit que son île.
  const agent = (await acces({ genre: 'ajouter_agent', nom: 'Claude', droits: 'tout' }, zoe)).valeur
  egal(await outil(agent, 'lire_ile'), 'refus')

  await compte(un, { genre: 'visite', ouverte: false })
  egal((await demander('visite', {}, zoe)).status, 403)
  await compte(un, { genre: 'visite', ouverte: true })
  const fin = await compte(zoe, { genre: 'separer' })
  egal([fin.etat.lien, (await compte(un)).etat.lien, (await compte(un)).visite.ouverte, (await demander('visite', {}, zoe)).status], [null, null, false, 403])
  egal((await sql`select count(*)::int as n from public.islands`)[0]!.n, 1)

  // Effacer son compte : sept jours pour changer d'avis, puis l'île en ligne et les agents partent. Celle de l'autre reste, fermée.
  const passer = async () => {
    await sql`update prive.effacements set le = now()`
    return (await sql`select prive.effacer_echus() as n`)[0]!.n
  }
  await compte(zoe, { genre: 'accepter', code: (await compte(un, { genre: 'inviter' })).code })
  await compte(un, { genre: 'visite', ouverte: true })
  await sql`insert into public.islands (user_id, data, schema_version, time_zone, revision) select u.id, i.data, i.schema_version, i.time_zone, 1 from auth.users u, public.islands i where u.raw_user_meta_data->>'prenom' = 'Zoé' limit 1`
  const avant = await sql`select user_id, data, revision from public.islands where user_id <> (select id from auth.users where raw_user_meta_data->>'prenom' = 'Zoé')`
  ok(Date.parse((await compte(zoe, { genre: 'effacer' })).etat.efface_le) > Date.now() + 7 * 86_400_000)
  await compte(zoe, { genre: 'garder' })
  egal([await passer(), (await compte(zoe)).etat.efface_le], [0, null])
  await compte(zoe, { genre: 'effacer' })
  egal([await passer(), (await compte(zoe)).status, await outil(agent, 'lire_ile')], [1, 401, 404])
  egal([(await compte(un)).etat.lien, (await compte(un)).visite.ouverte], [null, false])
  egal([...await sql`select user_id, data, revision from public.islands`], [...avant])
})
