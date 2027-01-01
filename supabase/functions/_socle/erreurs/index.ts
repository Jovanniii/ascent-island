// Une panne du serveur d'une appli rejoint celles des téléphones, dans la fonction « veille » du même projet.
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

/** À appeler à côté du console.error d'une réponse 500. Ne fait jamais attendre ni échouer la réponse. */
export function signaler(appli: string, version: string, e: unknown) {
  const projet = Deno.env.get('SUPABASE_URL');
  if (!projet) return;
  const x = e instanceof Error ? e : new Error(String(e));
  const envoi = fetch(`${projet}/functions/v1/veille/erreur`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(5000),
    body: JSON.stringify({ appli, version, plateforme: 'serveur', erreurs: [{ message: `${x.name}: ${x.message}`.slice(0, 500), pile: (x.stack ?? '').slice(0, 4000), ecran: '' }] }),
  }).then((r) => r.body?.cancel()).catch(() => {});
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(envoi);
}
