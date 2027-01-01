// Ce que fait la passerelle de Supabase : /rest/v1 vers PostgREST, et le compte qui va avec un jeton.
const b64 = (v: Uint8Array) => btoa(String.fromCharCode(...v)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(Deno.env.get('JWT_SECRET')!), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
export async function jeton(contenu: object) {
  const t = [{ alg: 'HS256', typ: 'JWT' }, { ...contenu, exp: 4102444800 }].map((x) => b64(new TextEncoder().encode(JSON.stringify(x)))).join('.');
  return `${t}.${b64(new Uint8Array(await crypto.subtle.sign('HMAC', cle, new TextEncoder().encode(t))))}`;
}
if (import.meta.main) Deno.serve({ port: 9000 }, async (req) => {
  const u = new URL(req.url);
  if (u.pathname === '/cle') return new Response(await jeton({ role: 'service_role' }));
  if (u.pathname === '/auth/v1/user') {
    const t = req.headers.get('authorization')?.slice(7) ?? '', c = t.split('.').length === 3 ? JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) : {};
    return c.sub && t === await jeton({ role: c.role, sub: c.sub }) ? Response.json({ id: c.sub, aud: 'authenticated' }) : Response.json({ msg: 'invalid' }, { status: 403 });
  }
  const h = new Headers(req.headers);
  h.delete('host');
  const r = await fetch(`http://localhost:3000${u.pathname.replace('/rest/v1', '')}${u.search}`, { method: req.method, headers: h, body: req.body ? await req.arrayBuffer() : undefined });
  return new Response([204, 304].includes(r.status) ? null : await r.arrayBuffer(), { status: r.status, headers: r.headers });
});
