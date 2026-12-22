// Accounts, cloud saves and friends, on a Cloudflare Worker with a D1 database (schema.sql).
// A name and a password, nothing else. The password never gets here: the game stretches it into a key first
// (src/account.ts), and only a salted hash of that key is kept.

interface Stmt { bind(...v: unknown[]): Stmt; first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<{ meta: { changes: number; last_row_id: number } }> }
export interface Env { DB: { prepare(sql: string): Stmt; batch(s: Stmt[]): Promise<unknown> }; LIMITER?: { limit(o: { key: string }): Promise<{ success: boolean }> } }
interface User { id: number; name: string; salt: string; hash: string; open: number }

const DAY = 86400e3
/** A friend counts as playing this long after their last save. */
export const ONLINE = 3 * 60e3
export const MAX = { save: 400_000, friends: 100, backups: 6, sessions: 20 }
const ORIGINS = /^(https:\/\/glr-p\.github\.io|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/

class Fail extends Error { constructor(public status: number, message: string, public more: object = {}) { super(message) } }
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((n) => n.toString(16).padStart(2, '0')).join('')
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)))
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
const same = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0 }

const isName = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{3,16}$/.test(v)
const isKey = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)
/** What friends see: a few numbers and the hero's title. */
const NUMS = ['level', 'power', 'depth', 'bosses', 'earned', 'rings', 'time'] as const
function cleanProfile(v: unknown) {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, out: Record<string, number | string> = {}
  for (const k of NUMS) { const n = r[k]; out[k] = typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.min(1e300, Math.floor(n)) : 0 }
  out.title = typeof r.title === 'string' ? r.title.replace(/[^A-Za-z ]/g, '').slice(0, 24) : ''
  return JSON.stringify(out)
}


export async function handle(req: Request, env: Env, now = Date.now()): Promise<Response> {
  const origin = req.headers.get('origin') ?? ''
  const head: Record<string, string> = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'Origin' }
  if (ORIGINS.test(origin)) Object.assign(head, { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT', 'access-control-max-age': '86400' })
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head })
  try {
    return new Response(JSON.stringify(await route(req, env, now)), { headers: head })
  } catch (e) {
    if (!(e instanceof Fail)) console.error(e)
    const f = e instanceof Fail ? e : new Fail(500, 'Something went wrong on the server')
    return new Response(JSON.stringify({ error: f.message, ...f.more }), { status: f.status, headers: head })
  }
}

async function route(req: Request, env: Env, now: number): Promise<object> {
  const { DB } = env, path = new URL(req.url).pathname.replace(/^\/api\//, ''), at = `${req.method} ${path}`
  const limit = async (key: string) => { if (env.LIMITER && !(await env.LIMITER.limit({ key })).success) throw new Fail(429, 'Too many tries. Wait a minute') }
  const body = async (): Promise<Record<string, unknown>> => {
    const t = await req.text()
    if (t.length > MAX.save * 1.5) throw new Fail(413, 'Too big')
    try { const v: unknown = JSON.parse(t); if (v && typeof v === 'object') return v as Record<string, unknown> } catch { /* below */ }
    throw new Fail(400, 'Bad request')
  }
  const session = async (user: number) => {
    const token = random()
    await DB.batch([
      DB.prepare('INSERT INTO sessions (hash, user, at) VALUES (?, ?, ?)').bind(await sha(token), user, now),
      DB.prepare('DELETE FROM sessions WHERE user = ?1 AND hash NOT IN (SELECT hash FROM sessions WHERE user = ?1 ORDER BY at DESC LIMIT ?2)').bind(user, MAX.sessions),
    ])
    return token
  }
  const ip = req.headers.get('cf-connecting-ip') ?? 'local'

  if (at === 'GET health') { await DB.prepare('SELECT 1 FROM users LIMIT 1').first(); return { ok: true } }
  if (at === 'POST signup') {
    await limit(`ip:${ip}`)
    const { name, key } = await body()
    if (!isName(name)) throw new Fail(400, 'Names are 3 to 16 letters, numbers, - or _')
    if (!isKey(key)) throw new Fail(400, 'Bad request')
    const salt = random()
    const r = await DB.prepare('INSERT OR IGNORE INTO users (name, low, salt, hash, created, seen) VALUES (?, ?, ?, ?, ?, ?)').bind(name, name.toLowerCase(), salt, await sha(salt + key), now, now).run()
    if (!r.meta.changes) throw new Fail(409, 'That name is taken')
    return { name, token: await session(r.meta.last_row_id) }
  }
  if (at === 'POST login') {
    const { name, key } = await body()
    await limit(`ip:${ip}`)
    if (!isName(name) || !isKey(key)) throw new Fail(401, 'Wrong name or password')
    await limit(`name:${name.toLowerCase()}`)
    const u = await DB.prepare('SELECT * FROM users WHERE low = ?').bind(name.toLowerCase()).first<User>()
    if (!u || !same(u.hash, await sha(u.salt + key))) throw new Fail(401, 'Wrong name or password')
    return { name: u.name, token: await session(u.id) }
  }

  // ---------------------------------------------------------------- signed in from here on
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, ''), hash = token ? await sha(token) : ''
  const me = token ? await DB.prepare('SELECT users.* FROM sessions JOIN users ON users.id = sessions.user WHERE sessions.hash = ?').bind(hash).first<User>() : null
  if (!me) throw new Fail(401, 'Log in again')
  const check = async (key: unknown) => { await limit(`user:${me.id}`); if (!isKey(key) || !same(me.hash, await sha(me.salt + key))) throw new Fail(403, 'Wrong password') }
  const news = async () => (await DB.prepare('SELECT (SELECT COUNT(*) FROM friends WHERE b = ?1 AND ok = 0) + (SELECT COUNT(*) FROM gifts WHERE b = ?1 AND got = 0 AND day > ?2) AS n').bind(me.id, Math.floor(now / DAY) - 7).first<{ n: number }>())!.n

  if (at === 'POST logout') { await DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(hash).run(); return {} }
  if (at === 'POST password') {
    const { key, next } = await body()
    await check(key)
    if (!isKey(next)) throw new Fail(400, 'Bad request')
    const salt = random()
    await DB.batch([ // every other device has to log in again
      DB.prepare('UPDATE users SET salt = ?, hash = ? WHERE id = ?').bind(salt, await sha(salt + next), me.id),
      DB.prepare('DELETE FROM sessions WHERE user = ? AND hash != ?').bind(me.id, hash),
    ])
    return {}
  }
  if (at === 'POST delete') {
    await check((await body()).key)
    await DB.batch([...['sessions', 'saves', 'backups'].map((t) => DB.prepare(`DELETE FROM ${t} WHERE user = ?`).bind(me.id)), ...['friends', 'gifts'].map((t) => DB.prepare(`DELETE FROM ${t} WHERE a = ?1 OR b = ?1`).bind(me.id)), DB.prepare('DELETE FROM users WHERE id = ?').bind(me.id)])
    return {}
  }

  // ---------------------------------------------------------------- the save
  if (at === 'GET save') {
    const s = await DB.prepare('SELECT rev, device, at, data FROM saves WHERE user = ?').bind(me.id).first<object>()
    return { save: s, news: await news() }
  }
  if (at === 'PUT save') {
    const { rev, device, data, profile, force } = await body()
    if (typeof data !== 'string' || data.length > MAX.save || !data.startsWith('{') || typeof device !== 'string' || !/^[0-9a-f]{8,64}$/.test(device)) throw new Fail(400, 'Bad save')
    const old = await DB.prepare('SELECT rev, device, at FROM saves WHERE user = ?').bind(me.id).first<{ rev: number; device: string; at: number }>()
    // another device has saved since this one last did: the game asks what to do
    if (old && !force && old.device !== device && old.rev !== rev) throw new Fail(409, 'Played on another device', { at: old.at })
    const last = old && (await DB.prepare('SELECT MAX(at) AS at FROM backups WHERE user = ?').bind(me.id).first<{ at: number | null }>())!.at
    const next = (old?.rev ?? 0) + 1
    if (old && (force || old.at - (last ?? 0) >= DAY)) await DB.batch([ // an older copy, one a day and before anything is overwritten on purpose
      DB.prepare('INSERT OR REPLACE INTO backups (user, at, data) SELECT user, at, data FROM saves WHERE user = ?').bind(me.id),
      DB.prepare('DELETE FROM backups WHERE user = ?1 AND at NOT IN (SELECT at FROM backups WHERE user = ?1 ORDER BY at DESC LIMIT ?2)').bind(me.id, MAX.backups),
    ])
    const r = await DB.prepare('INSERT INTO saves (user, rev, device, at, data) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (user) DO UPDATE SET rev = ?2, device = ?3, at = ?4, data = ?5 WHERE rev = ?6').bind(me.id, next, device, now, data, old?.rev ?? 0).run()
    if (!r.meta.changes) throw new Fail(503, 'Busy, try again')
    await DB.prepare('UPDATE users SET seen = ?, profile = ? WHERE id = ?').bind(now, cleanProfile(profile), me.id).run()
    return { rev: next, news: await news() }
  }
  if (at === 'GET backups') return { backups: (await DB.prepare('SELECT at, data FROM backups WHERE user = ? ORDER BY at DESC').bind(me.id).all<object>()).results }

  // ---------------------------------------------------------------- friends
  const today = Math.floor(now / DAY)
  if (at === 'GET friends') {
    const [mine, asked, waiting, gifts, sent] = await Promise.all([
      DB.prepare('SELECT name, seen, profile FROM users WHERE id IN (SELECT b FROM friends WHERE a = ?1 AND ok = 1 UNION SELECT a FROM friends WHERE b = ?1 AND ok = 1)').bind(me.id).all<{ name: string; seen: number; profile: string }>(),
      DB.prepare('SELECT name FROM users WHERE id IN (SELECT a FROM friends WHERE b = ? AND ok = 0)').bind(me.id).all<{ name: string }>(),
      DB.prepare('SELECT name FROM users WHERE id IN (SELECT b FROM friends WHERE a = ? AND ok = 0)').bind(me.id).all<{ name: string }>(),
      DB.prepare('SELECT DISTINCT users.name FROM gifts JOIN users ON users.id = gifts.a WHERE gifts.b = ? AND got = 0 AND day > ?').bind(me.id, today - 7).all<{ name: string }>(),
      DB.prepare('SELECT users.name FROM gifts JOIN users ON users.id = gifts.b WHERE gifts.a = ? AND day = ?').bind(me.id, today).all<{ name: string }>(),
    ])
    const names = (r: { results: { name: string }[] }) => r.results.map((q) => q.name), given = new Set(names(sent))
    return {
      open: !!me.open, asked: names(asked), waiting: names(waiting), gifts: names(gifts),
      friends: mine.results.map((f) => ({ name: f.name, ago: Math.max(0, now - f.seen), online: now - f.seen < ONLINE, gave: given.has(f.name), ...JSON.parse(f.profile) as object })),
    }
  }
  if (at === 'POST friends/open') { await DB.prepare('UPDATE users SET open = ? WHERE id = ?').bind((await body()).open ? 1 : 0, me.id).run(); return {} }
  if (at === 'POST gifts/claim') {
    const r = await DB.prepare('UPDATE gifts SET got = 1 WHERE b = ? AND got = 0 AND day > ?').bind(me.id, today - 7).run()
    await DB.prepare('DELETE FROM gifts WHERE b = ? AND day <= ?').bind(me.id, today - 7).run()
    return { gifts: r.meta.changes }
  }
  if (['POST friends/add', 'POST friends/remove', 'POST gifts/send'].includes(at)) {
    const { name } = await body()
    const them = isName(name) ? await DB.prepare('SELECT * FROM users WHERE low = ?').bind(name.toLowerCase()).first<User>() : null
    const link = them && await DB.prepare('SELECT a, ok FROM friends WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)').bind(me.id, them.id).first<{ a: number; ok: number }>()
    if (path === 'friends/remove') {
      if (them) await DB.batch([DB.prepare('DELETE FROM friends WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)').bind(me.id, them.id), DB.prepare('DELETE FROM gifts WHERE got = 0 AND ((a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)) AND day < ?3').bind(me.id, them.id, today)])
      return {}
    }
    if (path === 'gifts/send') {
      if (!them || !link?.ok) throw new Fail(404, 'You are not friends')
      const r = await DB.prepare('INSERT OR IGNORE INTO gifts (a, b, day) VALUES (?, ?, ?)').bind(me.id, them.id, today).run()
      if (!r.meta.changes) throw new Fail(409, 'You already sent them gems today')
      return {}
    }
    await limit(`user:${me.id}`)
    if (!them) throw new Fail(404, 'Nobody has that name')
    if (them.id === me.id) throw new Fail(400, 'That is you')
    if (link?.ok) throw new Fail(409, 'You are already friends')
    if (link && link.a !== me.id) { // they asked first
      await DB.prepare('UPDATE friends SET ok = 1 WHERE a = ? AND b = ?').bind(them.id, me.id).run()
      return { friends: true, name: them.name }
    }
    if (link) throw new Fail(409, 'You already asked them')
    if (!them.open) throw new Fail(403, 'They are not taking friend requests')
    const n = (id: number) => DB.prepare('SELECT COUNT(*) AS n FROM friends WHERE a = ?1 OR b = ?1').bind(id).first<{ n: number }>()
    if ((await n(me.id))!.n >= MAX.friends) throw new Fail(409, 'Your friends list is full')
    if ((await n(them.id))!.n >= MAX.friends) throw new Fail(409, 'Their friends list is full')
    await DB.prepare('INSERT OR IGNORE INTO friends (a, b) VALUES (?, ?)').bind(me.id, them.id).run()
    return { friends: false, name: them.name }
  }
  throw new Fail(404, 'Not found')
}
