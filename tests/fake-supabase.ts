// A small stand-in for Supabase: the parts of PostgREST and GoTrue this app uses, over in-process Postgres.
// Queries run under the caller's real database role, so row security is exercised for real.
import { createServer, type IncomingMessage } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { Db } from './db';

export const ANON = 'anon-key';
export const SERVICE = 'service-key';
interface Account { id: string; email: string; password: string; confirmed: boolean; meta: Record<string, unknown> }

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (id: string) => `${b64({ alg: 'none' })}.${b64({ sub: id, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
const ident = (s: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error(`bad identifier ${s}`);
  return `"${s}"`;
};

export async function startSupabase(db: Db, options: { port?: number; confirmEmail?: boolean; google?: boolean } = {}) {
  const accounts = new Map<string, Account>();
  const mail: { to: string; type: string; link: string }[] = [];
  const user = (a: Account) => ({
    id: a.id, aud: 'authenticated', role: 'authenticated', email: a.email, user_metadata: a.meta, app_metadata: {},
    email_confirmed_at: a.confirmed ? new Date().toISOString() : null, identities: [{ id: a.id }], created_at: new Date().toISOString(),
  });
  const session = (a: Account) => ({ access_token: token(a.id), refresh_token: a.id, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: user(a) });
  const subject = (bearer: string) => {
    try { return JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url').toString()).sub as string; } catch { return ''; }
  };
  const find = (id: string) => [...accounts.values()].find(a => a.id === id);

  async function auth(path: string, url: URL, req: IncomingMessage, body: any, bearer: string): Promise<[number, unknown, Record<string, string>?]> {
    const fail = (status: number, code: string, msg: string): [number, unknown] => [status, { code: status, error_code: code, msg }];
    const redirect = url.searchParams.get('redirect_to') ?? '';
    const send = (a: Account, type: string) => mail.push({ to: a.email, type, link: `http://${req.headers.host}/auth/v1/verify?type=${type}&id=${a.id}&redirect_to=${encodeURIComponent(redirect)}` });
    if (path === 'signup') {
      const old = accounts.get(body.email);
      if (old) return options.confirmEmail ? [200, { ...user(old), id: randomUUID(), identities: [] }] : fail(422, 'user_already_exists', 'User already registered');
      const a: Account = { id: randomUUID(), email: body.email, password: body.password, confirmed: !options.confirmEmail, meta: body.data ?? {} };
      accounts.set(a.email, a);
      await db.query('insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values ($1,$2,$3,$4)', [a.id, a.email, JSON.stringify(a.meta), a.confirmed ? new Date().toISOString() : null]);
      if (a.confirmed) return [200, session(a)];
      send(a, 'signup');
      return [200, user(a)];
    }
    if (path === 'settings') return [200, { external: { email: true, google: !!options.google } }];
    if (path === 'authorize') {
      // Google's page is skipped: everyone is Gita, who has a confirmed address and one full name.
      const email = 'gita@x.test';
      if (!accounts.has(email)) {
        const a: Account = { id: randomUUID(), email, password: randomUUID(), confirmed: true, meta: { full_name: 'Gita Rao Test' } };
        accounts.set(email, a);
        await db.query('insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values ($1,$2,$3,now())', [a.id, a.email, JSON.stringify(a.meta)]);
      }
      const s = session(accounts.get(email)!);
      return [303, null, { location: `${redirect}#${new URLSearchParams({ access_token: s.access_token, refresh_token: s.refresh_token, expires_in: '3600', expires_at: String(s.expires_at), token_type: 'bearer' })}` }];
    }
    if (path === 'token') {
      const a = url.searchParams.get('grant_type') === 'password' ? accounts.get(body.email) : find(body.refresh_token);
      if (!a || (body.password && a.password !== body.password)) return fail(400, 'invalid_credentials', 'Invalid login credentials');
      return a.confirmed ? [200, session(a)] : fail(400, 'email_not_confirmed', 'Email not confirmed');
    }
    if (path === 'verify') {
      const a = find(url.searchParams.get('id')!)!;
      a.confirmed = true;
      await db.query('update auth.users set email_confirmed_at = now() where id = $1', [a.id]);
      const s = session(a);
      const hash = new URLSearchParams({ access_token: s.access_token, refresh_token: s.refresh_token, expires_in: '3600', expires_at: String(s.expires_at), token_type: 'bearer', type: url.searchParams.get('type')! });
      return [303, null, { location: `${redirect}#${hash}` }];
    }
    if (path === 'recover' || path === 'resend') {
      const a = accounts.get(body.email);
      if (a) send(a, path === 'recover' ? 'recovery' : 'signup');
      return [200, {}];
    }
    if (path === 'logout') return [204, null];
    if (path === 'user') {
      const a = find(subject(bearer));
      if (!a) return fail(403, 'bad_jwt', 'invalid JWT');
      if (req.method === 'PUT' && body.password) a.password = body.password;
      return [200, user(a)];
    }
    return fail(404, 'not_found', path);
  }

  async function rest(path: string, url: URL, req: IncomingMessage, body: any, bearer: string): Promise<[number, unknown]> {
    const role = bearer === SERVICE ? 'service_role' : bearer === ANON ? 'anon' : 'authenticated';
    const q = url.searchParams;
    const args: unknown[] = [];
    const arg = (v: unknown) => `$${args.push(v !== null && typeof v === 'object' ? JSON.stringify(v) : v)}`;
    const wantsOne = (req.headers.accept ?? '').includes('vnd.pgrst.object');
    let sql: string;
    let isVoid = false;

    if (path.startsWith('rpc/')) {
      const fn = path.slice(4);
      const info = (await db.query<any>(`select p.proretset, t.typtype, t.typname from pg_proc p join pg_type t on t.oid = p.prorettype where proname = $1`, [fn])).rows[0];
      if (!info) return [404, { code: 'PGRST202', message: `no function ${fn}` }];
      const call = `public.${ident(fn)}(${Object.entries(body ?? {}).map(([k, v]) => `${ident(k)} => ${arg(v)}`).join(', ')})`;
      isVoid = info.typname === 'void';
      sql = info.proretset ? `select coalesce(json_agg(f), '[]') r from ${call} f`
        : info.typtype === 'c' ? `select row_to_json(f) r from ${call} f` : `select to_json(${call}) r`;
    } else {
      const table = `public.${ident(path)}`;
      const columns = q.get('select') ?? '*';
      const picked = columns === '*' ? '*' : columns.split(',').map(ident).join(', ');
      const filters = [...q].filter(([k]) => !['select', 'order', 'limit', 'columns', 'on_conflict'].includes(k)).map(([k, v]) => {
        const [, op, value] = v.match(/^(eq|in)\.([^]*)$/) ?? (() => { throw new Error(`unsupported filter ${v}`); })();
        const cell = `${ident(k)}::text`;
        return op === 'eq' ? `${cell} = ${arg(value)}` : `${cell} in (${value.slice(1, -1).split(',').map(x => arg(x.replace(/^"|"$/g, ''))).join(', ')})`;
      });
      const where = filters.length ? ` where ${filters.join(' and ')}` : '';
      const returning = (req.headers.prefer ?? '').toString().includes('return=representation');
      if (req.method === 'GET') {
        const order = q.get('order')?.split(',').map(o => { const [c, d] = o.split('.'); return `${ident(c)} ${d === 'desc' ? 'desc' : 'asc'}`; }).join(', ');
        sql = `select coalesce(json_agg(t), '[]') r from (select ${picked} from ${table}${where}${order ? ` order by ${order}` : ''}${q.get('limit') ? ` limit ${Number(q.get('limit'))}` : ''}) t`;
      } else {
        const entries = Object.entries(body ?? {});
        const list: Record<string, unknown>[] = Array.isArray(body) ? body : [];
        const names = Object.keys(list[0] ?? {});
        const upsert = q.get('on_conflict') ? ` on conflict (${q.get('on_conflict')!.split(',').map(ident).join(', ')}) do update set ${names.map(n => `${ident(n)} = excluded.${ident(n)}`).join(', ')}` : '';
        const change = list.length ? `insert into ${table} (${names.map(ident).join(', ')}) values ${list.map(row => `(${names.map(n => arg(row[n])).join(', ')})`).join(', ')}${upsert}`
          : req.method === 'POST' ? `insert into ${table} (${entries.map(([k]) => ident(k)).join(', ')}) values (${entries.map(([, v]) => arg(v)).join(', ')})`
          : req.method === 'PATCH' ? `update ${table} set ${entries.map(([k, v]) => `${ident(k)} = ${arg(v)}`).join(', ')}${where}` : `delete from ${table}${where}`;
        isVoid = !returning;
        // Without RETURNING no read permission is needed, exactly as in PostgREST's return=minimal.
        sql = returning ? `with t as (${change} returning ${picked}) select coalesce(json_agg(t), '[]') r from t` : change;
      }
    }
    try {
      const rows = await db.transaction(async tx => {
        await tx.query(`select set_config('request.uid', $1, true)`, [role === 'authenticated' ? subject(bearer) : '']);
        await tx.exec(`set local role ${role}`);
        return (await tx.query<{ r: any }>(sql, args)).rows;
      });
      if (isVoid) return [204, null];
      const r = rows[0]?.r ?? null;
      if (!wantsOne) return [200, r];
      return Array.isArray(r) ? (r.length === 1 ? [200, r[0]] : [406, { code: 'PGRST116', message: 'not one row', details: `The result contains ${r.length} rows` }]) : [200, r];
    } catch (e: any) {
      return [e.code === '42501' ? 403 : e.code === '23505' ? 409 : 400, { code: e.code, message: e.message }];
    }
  }

  const server = createServer(async (req, res) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method === 'OPTIONS') return res.writeHead(204, { ...cors, 'access-control-allow-headers': String(req.headers['access-control-request-headers'] ?? '*') }).end();
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const url = new URL(req.url!, 'http://x');
    const bearer = String(req.headers.authorization ?? '').replace(/^Bearer /, '');
    try {
      const body = raw ? JSON.parse(raw) : undefined;
      const [status, out, headers] = url.pathname.startsWith('/auth/v1/') ? await auth(url.pathname.slice(9), url, req, body, bearer)
        : url.pathname.startsWith('/rest/v1/') ? await rest(url.pathname.slice(9), url, req, body, bearer) : [404, { message: 'not found' }];
      res.writeHead(status, { ...cors, 'content-type': 'application/json', ...headers }).end(status === 204 || status === 303 ? undefined : JSON.stringify(out));
    } catch (e: any) {
      console.error('fake supabase:', e.message);
      res.writeHead(500, cors).end(JSON.stringify({ message: e.message }));
    }
  });
  await new Promise<void>(resolve => server.listen(options.port ?? 0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  return { url: `http://127.0.0.1:${address.port}`, mail, close: () => { server.closeAllConnections(); server.close(); } };
}
