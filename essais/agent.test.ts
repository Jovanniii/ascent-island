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
  egal((await acces({ genre: 'secours' })).status, 403)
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
