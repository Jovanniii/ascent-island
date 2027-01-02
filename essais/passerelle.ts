import postgres from 'npm:postgres@3.4.9';

// Ce que fait la passerelle de Supabase : /rest/v1 vers PostgREST, et le compte qui va avec un jeton.
const b64 = (v: Uint8Array) => btoa(String.fromCharCode(...v)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(Deno.env.get('JWT_SECRET')!), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
export async function jeton(contenu: object) {
  const t = [{ alg: 'HS256', typ: 'JWT' }, { ...contenu, exp: 4102444800 }].map((x) => b64(new TextEncoder().encode(JSON.stringify(x)))).join('.');
  return `${t}.${b64(new Uint8Array(await crypto.subtle.sign('HMAC', cle, new TextEncoder().encode(t))))}`;
}
const sql = import.meta.main ? postgres(Deno.env.get('SUPABASE_DB_URL')!) : null!;
if (import.meta.main) Deno.serve({ port: 9000 }, async (req) => {
  const u = new URL(req.url);
  if (u.pathname === '/cle') return new Response(await jeton({ role: 'service_role' }));
  // Les comptes, en miniature : ce que font les portes d'administration et de connexion de Supabase Auth.
  const gens = (x?: { id: string; email: string | null; raw_user_meta_data?: object | null }) => (x ? Response.json({ id: x.id, aud: 'authenticated', role: 'authenticated', email: x.email ?? '', user_metadata: x.raw_user_meta_data ?? {} }) : Response.json({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, { status: 400 }));
  if (u.pathname === '/auth/v1/user') {
    const t = req.headers.get('authorization')?.slice(7) ?? '', c = t.split('.').length === 3 ? JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) : {};
    return c.sub && t === await jeton({ role: c.role, sub: c.sub }) ? gens((await sql`select id, email, raw_user_meta_data from auth.users where id = ${c.sub}`)[0] as never) : Response.json({ msg: 'invalid' }, { status: 403 });
  }
  const ouvrir = async (x?: { id: string; email: string | null; raw_user_meta_data?: object | null }) => { if (!x) return gens(); const t = await jeton({ role: 'authenticated', sub: x.id }); return Response.json({ access_token: t, token_type: 'bearer', expires_in: 3600, refresh_token: x.id, user: await gens(x).json() }); };
  if (u.pathname.startsWith('/auth/v1/')) {
    const ENTETES = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const avec = (r: Response) => { for (const [k, v] of Object.entries(ENTETES)) r.headers.set(k, v); return r; };
    if (req.method === 'OPTIONS') return new Response(null, { headers: ENTETES });
    const p = u.pathname.slice(9), c = ['POST', 'PUT'].includes(req.method) ? await req.json().catch(() => ({})) : {}, id = p.split('/')[2];
    if (p.startsWith('admin/') && req.headers.get('authorization') !== `Bearer ${await jeton({ role: 'service_role' })}`) return Response.json({ msg: 'interdit' }, { status: 403 });
    if (p === 'admin/users') return gens((await sql`insert into auth.users (email, mot, raw_user_meta_data) values (${c.email}, ${c.password ?? null}, ${sql.json(c.user_metadata)}) returning id, email`)[0] as never);
    if (p === 'admin/generate_link') { const [x] = await sql`select id, email from auth.users where email = ${c.email}`; return Response.json({ ...(await gens(x as never).json()), hashed_token: `secours-${x.id}`, action_link: '', email_otp: '', redirect_to: '', verification_type: 'magiclink' }); }
    if (id) return gens((req.method === 'PUT' ? await sql`update auth.users set email = coalesce(${c.email ?? null}, email), mot = coalesce(${c.password ?? null}, mot) where id = ${id} returning id, email` : await sql`select id, email from auth.users where id = ${id}`)[0] as never);
    if (p === 'token') return avec(await ouvrir((u.searchParams.get('grant_type') === 'password' ? await sql`select id, email from auth.users where email = ${c.email} and mot = ${c.password}` : await sql`select id, email from auth.users where id::text = ${c.refresh_token}`)[0] as never));
    if (p === 'verify') return avec(await ouvrir((await sql`select id, email from auth.users where 'secours-' || id = ${c.token_hash}`)[0] as never));
    return avec(new Response(null, { status: 204 }));
  }
  // La fonction répond à la même adresse que l'appli connaît.
  if (u.pathname.startsWith('/functions/v1/agent/')) {
    const r = await fetch(`http://localhost:8000${u.pathname.replace('/functions/v1', '')}`, { method: req.method, headers: req.headers, body: req.body ? await req.arrayBuffer() : undefined });
    return new Response(r.status === 204 ? null : await r.arrayBuffer(), { status: r.status, headers: r.headers });
  }
  const h = new Headers(req.headers);
  h.delete('host');
  const r = await fetch(`http://localhost:3000${u.pathname.replace('/rest/v1', '')}${u.search}`, { method: req.method, headers: h, body: req.body ? await req.arrayBuffer() : undefined });
  return new Response([204, 304].includes(r.status) ? null : await r.arrayBuffer(), { status: r.status, headers: r.headers });
});
