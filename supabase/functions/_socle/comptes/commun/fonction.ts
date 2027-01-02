// La fonction « compte », déployée une seule fois. En essai, chaque appli la lance à côté de la sienne.
import postgres from 'npm:postgres@3.4.9';

import { signaler } from '../../erreurs/index.ts';
import { creerCommun, Refus } from './index.ts';

const ICI = `${Deno.env.get('SUPABASE_URL')}/functions/v1`;
const repondre = creerCommun({
  sql: postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 3, idle_timeout: 20, prepare: false }),
  applis: JSON.parse(Deno.env.get('COMPTE_APPLIS') ?? 'null') ?? { tambouille: `${ICI}/tambouille`, envies: `${ICI}/idees`, 'prochain-depart': `${ICI}/agent`, ascent: 'https://cgexgzumrugxasclhfjm.supabase.co/functions/v1/agent' },
  signaler: (e) => { console.error(e); signaler('compte', '1', e); },
});

const porte = async (req: Request) => {
  if (req.method !== 'POST') return Response.json({ erreur: 'Introuvable' }, { status: 404 });
  try { return Response.json(await repondre(await req.json().catch(() => null))); } catch (e) {
    if (e instanceof Refus) return Response.json({ erreur: e.message }, { status: e.status });
    console.error(e);
    signaler('compte', '1', e);
    return Response.json({ erreur: 'Le serveur ne répond pas.' }, { status: 500 });
  }
};
const port = Deno.env.get('COMPTE_PORT');
if (port) Deno.serve({ port: Number(port) }, porte); else Deno.serve(porte);
