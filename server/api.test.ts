import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'
import { handle, MAX } from './api'

/** D1's calls on top of Node's own SQLite. */
function d1() {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
  const prepare = (sql: string) => {
    let v: any[] = []
    const s: any = {
      bind: (...a: any[]) => { v = a; return s }, first: async () => db.prepare(sql).get(...v) ?? null, all: async () => ({ results: db.prepare(sql).all(...v) }),
      run: async () => { const r = db.prepare(sql).run(...v); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } } },
    }
    return s
  }
  return { prepare, batch: async (l: any[]) => { for (const s of l) await s.run() }, db }
}
const key = (c: string) => c.repeat(64), DAY = 86400e3
let env: any, now: number
const call = async (at: string, body?: object, token = '') => {
  const [method, path] = at.split(' ')
  const r = await handle(new Request('https://x/api/' + path, { method, body: body && JSON.stringify(body), headers: { authorization: 'Bearer ' + token, origin: 'https://glr-p.github.io' } }), env, now)
  return { status: r.status, head: r.headers, ...(await r.json() as any) }
}
const join = async (name: string) => (await call('POST signup', { name, key: key('a') })).token as string
const put = (token: string, device: string, rev: number, data = '{"m":1}', more = {}) => call('PUT save', { rev, device: device.repeat(16), data, profile: { level: 9, title: 'Reaver<b>' }, ...more }, token)
beforeEach(() => { env = { DB: d1() }; now = 1e12 })

describe('accounts', () => {
  it('sign up, log in, and keep names apart whatever the capitals', async () => {
    const r = await call('POST signup', { name: 'Kiwi', key: key('a') })
    expect([r.status, r.name, r.token.length]).toEqual([200, 'Kiwi', 64])
    expect((await call('POST signup', { name: 'kIWI', key: key('b') })).error).toBe('That name is taken')
    expect((await call('POST login', { name: 'kiwi', key: key('a') })).name).toBe('Kiwi')
    expect((await call('POST login', { name: 'kiwi', key: key('b') })).status).toBe(401)
    expect((await call('POST login', { name: 'nobody', key: key('b') })).error).toBe('Wrong name or password')
  })
  it('refuses bad names and passwords that were not stretched', async () => {
    for (const name of ['ab', 'a b c', '<b>hi</b>', 'x'.repeat(17), 5]) expect((await call('POST signup', { name, key: key('a') })).status).toBe(400)
    expect((await call('POST signup', { name: 'fine', key: 'hunter2' })).status).toBe(400)
  })
  it('keeps no password, key or token as it is', async () => {
    const token = await join('Kiwi')
    const all = JSON.stringify([env.DB.db.prepare('SELECT * FROM users').all(), env.DB.db.prepare('SELECT * FROM sessions').all()])
    expect(all).not.toContain(key('a')); expect(all).not.toContain(token)
  })
  it('a new password logs the other devices out', async () => {
    const one = await join('Kiwi'), two = (await call('POST login', { name: 'Kiwi', key: key('a') })).token
    expect((await call('POST password', { key: key('c'), next: key('b') }, one)).status).toBe(403)
    expect((await call('POST password', { key: key('a'), next: key('b') }, one)).status).toBe(200)
    expect((await call('GET save', undefined, one)).status).toBe(200)
    expect((await call('GET save', undefined, two)).status).toBe(401)
    expect((await call('POST login', { name: 'Kiwi', key: key('b') })).status).toBe(200)
  })
  it('logging out ends the session, and nothing works without one', async () => {
    const t = await join('Kiwi')
    await call('POST logout', {}, t)
    for (const at of ['GET save', 'GET friends', 'GET backups']) { expect((await call(at, undefined, t)).status).toBe(401); expect((await call(at)).status).toBe(401) }
  })
  it('deleting takes everything along, and needs the password', async () => {
    const t = await join('Kiwi'), u = await join('Mango')
    await put(t, 'a', 0); await call('POST friends/add', { name: 'Mango' }, t); await call('POST friends/add', { name: 'Kiwi' }, u); await call('POST gifts/send', { name: 'Mango' }, t)
    expect((await call('POST delete', { key: key('b') }, t)).status).toBe(403)
    expect((await call('POST delete', { key: key('a') }, t)).status).toBe(200)
    for (const q of ['saves', 'backups', 'friends', 'gifts']) expect(env.DB.db.prepare(`SELECT COUNT(*) AS n FROM ${q}`).get().n).toBe(0)
    expect((await call('GET friends', undefined, u)).friends).toEqual([])
  })
  it('slows down guessing', async () => {
    let n = 0
    env.LIMITER = { limit: async () => ({ success: ++n < 5 }) }
    expect((await call('POST login', { name: 'Kiwi', key: key('a') })).status).toBe(401)
    n = 9
    expect((await call('POST login', { name: 'Kiwi', key: key('a') })).status).toBe(429)
  })
  it('only the game\'s own pages may call it', async () => {
    expect((await call('GET health')).head.get('access-control-allow-origin')).toBe('https://glr-p.github.io')
    const r = await handle(new Request('https://x/api/health', { headers: { origin: 'https://evil.example' } }), env, now)
    expect(r.headers.get('access-control-allow-origin')).toBeNull()
  })
})

describe('saves', () => {
  it('go up and come back', async () => {
    const t = await join('Kiwi')
    expect((await call('GET save', undefined, t)).save).toBeNull()
    expect((await put(t, 'a', 0)).rev).toBe(1)
    expect((await put(t, 'a', 1, '{"m":2}')).rev).toBe(2)
    expect((await call('GET save', undefined, t)).save).toMatchObject({ rev: 2, data: '{"m":2}' })
  })
  it('a device that fell behind is told, and can insist', async () => {
    const t = await join('Kiwi')
    await put(t, 'a', 0); await put(t, 'b', 1, '{"m":"b"}')
    expect((await put(t, 'a', 1)).status).toBe(409)
    expect((await call('GET save', undefined, t)).save.data).toBe('{"m":"b"}')
    expect((await put(t, 'a', 1, '{"m":"a"}', { force: true })).status).toBe(200)
    expect((await call('GET backups', undefined, t)).backups.map((b: any) => b.data)).toContain('{"m":"b"}')
  })
  it('a device whose last answer got lost just carries on', async () => {
    const t = await join('Kiwi')
    await put(t, 'a', 0); await put(t, 'a', 1)
    expect((await put(t, 'a', 1)).rev).toBe(3)
  })
  it('keeps a copy a day, and only the newest few', async () => {
    const t = await join('Kiwi')
    for (let d = 0; d < 12; d++) for (let i = 0; i < 3; i++) { await put(t, 'a', 0, `{"d":${d}}`); now += DAY / 3 + 1 }
    const { backups } = await call('GET backups', undefined, t)
    expect(backups).toHaveLength(MAX.backups)
    expect(backups[0].at - backups[1].at).toBeGreaterThanOrEqual(DAY)
  })
  it('refuses rubbish', async () => {
    const t = await join('Kiwi')
    expect((await put(t, 'a', 0, 'hello')).status).toBe(400)
    expect((await put(t, 'a', 0, '{' + 'x'.repeat(MAX.save))).status).toBe(400)
    expect((await put(t, 'zz', 0)).status).toBe(400)
  })
})

describe('friends', () => {
  it('ask, accept, see each other, part', async () => {
    const k = await join('Kiwi'), g = await join('Mango')
    expect((await call('POST friends/add', { name: 'mango' }, k))).toMatchObject({ friends: false, name: 'Mango' })
    expect((await call('POST friends/add', { name: 'mango' }, k)).status).toBe(409)
    expect((await call('GET friends', undefined, g)).asked).toEqual(['Kiwi'])
    expect((await call('GET friends', undefined, k)).waiting).toEqual(['Mango'])
    expect((await call('GET save', undefined, g)).news).toBe(1)
    expect((await call('GET friends', undefined, k)).friends).toEqual([]) // nothing shows before they accept
    expect((await call('POST friends/add', { name: 'Kiwi' }, g)).friends).toBe(true)
    await put(g, 'a', 0)
    expect((await call('GET friends', undefined, k)).friends[0]).toMatchObject({ name: 'Mango', level: 9, title: 'Reaverb', online: true, gave: false })
    now += 3600e3
    expect((await call('GET friends', undefined, k)).friends[0]).toMatchObject({ online: false, ago: 3600e3 })
    await call('POST friends/remove', { name: 'Kiwi' }, g)
    expect((await call('GET friends', undefined, k)).friends).toEqual([])
  })
  it('says why a request fails', async () => {
    const k = await join('Kiwi'), g = await join('Mango')
    expect((await call('POST friends/add', { name: 'kiwi' }, k)).error).toBe('That is you')
    expect((await call('POST friends/add', { name: 'ghost' }, k)).error).toBe('Nobody has that name')
    await call('POST friends/open', { open: false }, g)
    expect((await call('POST friends/add', { name: 'Mango' }, k)).status).toBe(403)
  })
  it('one gift a day each, collected once', async () => {
    const k = await join('Kiwi'), g = await join('Mango')
    expect((await call('POST gifts/send', { name: 'Mango' }, k)).status).toBe(404)
    await call('POST friends/add', { name: 'Mango' }, k); await call('POST friends/add', { name: 'Kiwi' }, g)
    expect((await call('POST gifts/send', { name: 'Mango' }, k)).status).toBe(200)
    expect((await call('POST gifts/send', { name: 'Mango' }, k)).status).toBe(409)
    await call('POST friends/remove', { name: 'Mango' }, k); await call('POST friends/add', { name: 'Mango' }, k); await call('POST friends/add', { name: 'Kiwi' }, g)
    expect((await call('POST gifts/send', { name: 'Mango' }, k)).status).toBe(409) // parting and making up doesn't reset it
    now += DAY
    expect((await call('POST gifts/send', { name: 'Mango' }, k)).status).toBe(200)
    expect((await call('GET friends', undefined, g)).gifts).toEqual(['Kiwi'])
    expect((await call('POST gifts/claim', {}, g)).gifts).toBe(2)
    expect((await call('POST gifts/claim', {}, g)).gifts).toBe(0)
  })
})
