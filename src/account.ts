// The account: a name and a password, the save kept on the server (server/api.ts), and the windows that go with it.
// The game always plays from the save on this device. It is sent up every PUSH_SEC, when the page is hidden and after raids.
// One device plays at a time: whoever opens the game last wins, and the others are told.
import * as M from './core/mine'
import { fmt, fmtTime } from './format'

const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
const API = LOCAL ? 'http://127.0.0.1:8787/api/' : 'https://deepstatic.nanotechservices.workers.dev/api/'
export const SAVE_KEY = 'deepstatic.land.v1'
const ACC_KEY = 'deepstatic.account', GUEST_KEY = 'deepstatic.guest', DEVICE_KEY = 'deepstatic.device'
export const PUSH_SEC = 30
/** This much play the server hasn't seen is worth asking about before it is dropped. */
const WORTH = 60

interface Acc { name: string; token: string; rev: number }
/** `unsynced`: seconds played since the server last had this save. */
export interface Stored { m: unknown; savedAt: number; unsynced?: number }
interface Cloud { rev: number; device: string; at: number; data: string }
interface Hooks { snapshot(): Stored; profile(): object; stop(): void; go(): void; tip(t: string): void }

const read = <T>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') as T | null } catch { return null } }
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked */ } }
let acc = read<Acc>(ACC_KEY)
const device = read<string>(DEVICE_KEY) ?? [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join('')
write(DEVICE_KEY, device)
let hooks: Hooks | null = null
/** What the pages show: requests and gifts waiting, and how the last save went. */
export const sync = { unsynced: read<Stored>(SAVE_KEY)?.unsynced ?? 0, news: 0, at: 0, ok: true }
export const who = () => (acc?.token ? acc.name : null)
let changed = () => {}
export const onAccount = (f: () => void) => { changed = f }
const keepAcc = (a: Acc | null) => { acc = a; write(ACC_KEY, a); changed() }

// ------------------------------------------------------------------ the server
export interface Answer { status: number; ok: boolean; error: string; [k: string]: any }
export async function api(method: string, path: string, body?: object, o: { keepalive?: boolean; timeout?: number } = {}): Promise<Answer> {
  try {
    const r = await fetch(API + path, { method, body: body && JSON.stringify(body), keepalive: o.keepalive, signal: o.keepalive ? undefined : AbortSignal.timeout(o.timeout ?? 12000), headers: { 'content-type': 'application/json', ...(acc?.token ? { authorization: `Bearer ${acc.token}` } : {}) } })
    const data = await r.json() as object
    return { error: '', ...data, status: r.status, ok: r.ok }
  } catch { return { status: 0, ok: false, error: 'No connection. Try again in a moment' } }
}
/** The password never leaves the device: this slow hash of it does. The server only keeps a hash of that. */
async function keyOf(name: string, password: string) {
  const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits'])
  return [...new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('deepstatic:' + name.toLowerCase()), iterations: 310_000 }, k, 256))].map((n) => n.toString(16).padStart(2, '0')).join('')
}

// ------------------------------------------------------------------ windows
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
/** A window over everything. `html` goes under the title. */
export function sheet(title: string, html: string, cls = '') {
  const el = document.createElement('div')
  el.className = `overlay modal ${cls}`
  el.innerHTML = `<div class="sheet"><h2>${esc(title)}</h2>${html}</div>`
  document.getElementById('hud')!.append(el)
  return { el, close: () => el.remove(), $: <T extends HTMLElement = HTMLElement>(q: string) => el.querySelector<T>(q)! }
}
/** Ask something; gives the number of the button pressed. */
export function ask(title: string, html: string, buttons: string[]): Promise<number> {
  return new Promise((done) => {
    const w = sheet(title, `<div class="say">${html}</div><div class="btns">${buttons.map((b, i) => `<button type="button" class="${i ? 'up sell plain' : 'primary'}" data-n="${i}">${b}</button>`).join('')}</div>`)
    w.el.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-n]'); if (b) { w.close(); done(+b.dataset.n!) } })
  })
}
const field = (id: string, label: string, auto: string, type = 'password') => `<label>${label}<input id="${id}" name="${id}" type="${type}" autocomplete="${auto}" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="${type === 'text' ? 16 : 100}" required></label>`
const when = (at: number) => { const s = Math.max(0, Date.now() - at) / 1000; return s < 60 ? 'just now' : `${fmtTime(s).split(' ')[0]} ago` }
/** Two saves, side by side. True to keep the one on this device. */
async function choose(here: Stored, there: Stored, thereAt: number): Promise<boolean> {
  const card = (name: string, s: Stored, at: number) => { const m = M.loadMine(s.m); return `<b>${name}</b><small>Total level ${M.totalLevel(m)}</small><small>$${fmt(m.money)}</small><small>${fmtTime(m.st.time)} played</small><small>Last played ${when(at)}</small>` }
  const n = await ask('Two saves', '<p>This device and your account have different saves. Which one do you want to keep?</p>', [card('This device', here, here.savedAt), card('Your account', there, thereAt)])
  return n === 0
}

// ------------------------------------------------------------------ keeping the save in step
function take(s: Cloud) {
  const d = JSON.parse(s.data) as Stored
  write(SAVE_KEY, { m: d.m, savedAt: d.savedAt })
  sync.unsynced = 0
  keepAcc({ ...acc!, rev: s.rev })
}
/** Replace what is being played and start again from it. */
function reloadWith(s: Cloud) { stopped = true; hooks?.stop(); take(s); location.reload() }
let force = false
/** Before the game starts: fetch the newest save. Gives up after a few seconds and plays from this device. */
export async function pull() {
  if (!acc?.token) return
  const r = await api('GET', 'save', undefined, { timeout: 5000 })
  if (r.status === 401) { keepAcc({ ...acc, token: '' }); return }
  sync.ok = r.ok
  if (!r.ok) return
  sync.news = r.news
  const s = r.save as Cloud | null, here = read<Stored>(SAVE_KEY)
  if (!s) return
  if (!here) { take(s); return }
  if (s.rev === acc.rev || s.device === device) { keepAcc({ ...acc, rev: s.rev }); return }
  if (sync.unsynced > WORTH && await choose(here, JSON.parse(s.data) as Stored, s.at)) { force = true; return }
  take(s)
}
let busy = false, stopped = false, gateOpen = false
/** Send the save up. `leaving`: the page is going away. `back`: it just came back. */
export async function push(o: { leaving?: boolean; back?: boolean; force?: boolean; gate?: boolean } = {}): Promise<boolean> {
  if (!acc?.token || !hooks || stopped || (gateOpen && !o.gate) || (busy && !o.leaving)) return false
  busy = true
  const sent = sync.unsynced, { m, savedAt } = hooks.snapshot(), body = { rev: acc.rev, device, data: JSON.stringify({ m, savedAt }), profile: hooks.profile(), force: o.force || force }
  // browsers only let small requests outlive the page
  const r = await api('PUT', 'save', body, { keepalive: o.leaving && JSON.stringify(body).length < 60_000 })
  busy = false
  sync.ok = r.ok
  if (r.ok) { force = false; sync.unsynced = Math.max(0, sync.unsynced - sent); sync.at = Date.now(); sync.news = r.news; if (acc) keepAcc({ ...acc, rev: r.rev }) }
  else if (r.status === 409) await behind(!!o.back)
  else if (r.status === 401) { keepAcc({ ...acc, token: '' }); gate(false, 'Your password was changed or you were logged out. Log in again.') }
  return r.ok
}
/** Another device has played since. */
async function behind(back: boolean) {
  stopped = true
  hooks!.stop()
  const latest = async () => { const r = await api('GET', 'save'); if (!r.save) hooks!.tip(r.error || 'Try again'); return r.save as Cloud | null }
  if (sync.unsynced > WORTH) {
    const s = await latest()
    if (s && await choose(hooks!.snapshot(), JSON.parse(s.data) as Stored, s.at)) { stopped = false; hooks!.go(); await push({ force: true }); return }
    if (s) { reloadWith(s); return }
  } else if (back) { const s = await latest(); if (s) { reloadWith(s); return } }
  for (;;) {
    await ask('Playing somewhere else', '<p>Your town is open on another device. Everything is saved.</p>', ['Play here'])
    const s = await latest()
    if (s) { reloadWith(s); return }
  }
}

/** The game is up: keep saving, and ask for an account the first time. */
export function start(h: Hooks) {
  hooks = h
  // two tabs of the same game would overwrite each other
  if ('BroadcastChannel' in window) {
    const c = new BroadcastChannel('deepstatic')
    c.postMessage('here')
    c.onmessage = () => { if (stopped) return; stopped = true; h.stop(); void ask('Open in another tab', '<p>The game goes on in the other tab.</p>', ['Play here']).then(() => location.reload()) }
  }
  setInterval(() => { if (!document.hidden) void push() }, PUSH_SEC * 1000)
  document.addEventListener('visibilitychange', () => { void push(document.hidden ? { leaving: true } : { back: true }) })
  window.addEventListener('pagehide', () => { void push({ leaving: true }) })
  window.addEventListener('online', () => { void push() })
  if (acc?.token) void push({ back: true })
  else if (acc) gate(false, 'Log in again to go on.')
  else if (!read(GUEST_KEY)) gate(true)
}

// ------------------------------------------------------------------ signing up and logging in
export function gate(fresh: boolean, note = '') {
  if (gateOpen) return
  gateOpen = true
  const w = sheet('Deep Static', `<p class="why"></p><form>${field('username', 'Name', 'username', 'text')}${field('password', 'Password', 'new-password')}<button type="button" class="link eye">Show password</button><small class="lost">Write it down. There is no email, so a lost password can\'t be reset.</small><p class="bad" role="alert" hidden></p><button type="submit" class="primary"></button></form><div class="btns"><button type="button" class="up sell plain swap"></button></div><button type="button" class="link guest">Play without an account</button>`, 'gate')
  const name = w.$<HTMLInputElement>('#username'), pass = w.$<HTMLInputElement>('#password'), go = w.$<HTMLButtonElement>('form .primary'), bad = w.$('.bad')
  const say = (t: string) => { bad.textContent = t; bad.hidden = !t }
  const mode = (f: boolean) => {
    fresh = f
    w.$('.why').innerHTML = note ? esc(note) : fresh ? 'Make an account and your town is safe, on any device.' : 'Welcome back.'
    go.textContent = fresh ? 'Make account' : 'Log in'
    w.$('.swap').textContent = fresh ? 'I have an account' : 'Make a new account'
    pass.autocomplete = fresh ? 'new-password' : 'current-password'
    w.$('.lost').hidden = !fresh
    say('')
  }
  mode(fresh)
  if (acc) name.value = acc.name
  const close = () => { gateOpen = false; w.close() }
  w.$('.swap').addEventListener('click', () => { note = ''; mode(!fresh) })
  w.$('.eye').addEventListener('click', () => { const on = pass.type === 'password'; pass.type = on ? 'text' : 'password'; w.$('.eye').textContent = on ? 'Hide password' : 'Show password' })
  w.$('.guest').addEventListener('click', () => { write(GUEST_KEY, true); if (acc) keepAcc(null); close(); hooks?.tip('You can still make an account in Settings') })
  w.$('form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const n = name.value.trim()
    if (!/^[A-Za-z0-9_-]{3,16}$/.test(n)) return say('Names are 3 to 16 letters, numbers, - or _')
    if (fresh && pass.value.length < 8) return say('Use at least 8 characters for the password')
    if (fresh && pass.value.toLowerCase() === n.toLowerCase()) return say('The password can\'t be your name')
    say('')
    go.disabled = true; go.textContent = 'One moment'
    const r = await api('POST', fresh ? 'signup' : 'login', { name: n, key: await keyOf(n, pass.value) })
    if (r.ok) await enter(r.name, r.token, fresh)
    go.disabled = false; go.textContent = fresh ? 'Make account' : 'Log in'
    if (!r.ok) return say(r.error)
    close()
  })
}
async function enter(name: string, token: string, fresh: boolean) {
  const again = acc?.name === name ? acc : null, h = hooks!
  keepAcc({ name, token, rev: again?.rev ?? 0 })
  write(GUEST_KEY, null)
  const r = fresh ? null : await api('GET', 'save'), s = r?.save as Cloud | null | undefined
  if (r && !r.ok) { keepAcc({ name, token: '', rev: again?.rev ?? 0 }); h.tip(r.error); return }
  if (s && !(again && (s.rev === again.rev || s.device === device))) {
    const here = h.snapshot()
    if (!(M.loadMine(here.m).st.time > 120 && await choose(here, JSON.parse(s.data) as Stored, s.at))) { reloadWith(s); return }
    force = true
  }
  if (await push({ gate: true })) h.tip(fresh ? `Hello ${name}. Your town is saved to your account now` : `Welcome back, ${name}`)
}
/** Forget the account on this device. The save goes up first. */
export async function logOut() {
  if (!await push() && await ask('Not saved yet', '<p>There is no connection, so your last minutes would be lost.</p>', ['Stay', 'Log out anyway']) === 0) return
  await api('POST', 'logout', {})
  leave()
}
function leave() { stopped = true; hooks!.stop(); write(SAVE_KEY, null); keepAcc(null); location.reload() }
/** Play another save from now on: an older copy, a code, or a new town. */
export async function replaceSave(s: Stored) {
  stopped = true
  hooks!.stop()
  if (acc?.token) {
    const r = await api('PUT', 'save', { rev: acc.rev, device, data: JSON.stringify({ m: s.m, savedAt: s.savedAt }), profile: hooks!.profile(), force: true })
    if (!r.ok) { stopped = false; hooks!.go(); hooks!.tip(r.error); return }
    keepAcc({ ...acc, rev: r.rev })
  }
  write(SAVE_KEY, { m: s.m, savedAt: s.savedAt })
  location.reload()
}
/** A small form in a window; `act` gives what is wrong, or nothing when done. */
function form(title: string, html: string, button: string, act: (v: (id: string) => string) => Promise<string>) {
  const w = sheet(title, `<form>${html}<p class="bad" role="alert" hidden></p><button type="submit" class="primary">${button}</button></form><div class="btns"><button type="button" class="up sell plain">Cancel</button></div>`), go = w.$<HTMLButtonElement>('.primary')
  w.$('.plain').addEventListener('click', w.close)
  w.$('form').addEventListener('submit', async (e) => {
    e.preventDefault()
    go.disabled = true
    const bad = await act((id) => w.$<HTMLInputElement>('#' + id).value)
    go.disabled = false
    if (!bad) return w.close()
    w.$('.bad').textContent = bad; w.$('.bad').hidden = false
  })
}
export const changePassword = () => form('New password', field('oldpass', 'Password now', 'current-password') + field('newpass', 'New password', 'new-password'), 'Change it', async (v) => {
  if (v('newpass').length < 8) return 'Use at least 8 characters'
  const r = await api('POST', 'password', { key: await keyOf(acc!.name, v('oldpass')), next: await keyOf(acc!.name, v('newpass')) })
  if (r.ok) hooks!.tip('Password changed. Other devices have to log in again')
  return r.error
})
export const deleteAccount = () => form('Delete account', `<p>This deletes ${esc(acc!.name)}, its saves and its friends for good. The town on this device stays.</p>` + field('oldpass', 'Password', 'current-password'), 'Delete it', async (v) => {
  const r = await api('POST', 'delete', { key: await keyOf(acc!.name, v('oldpass')) })
  if (r.ok) { write(GUEST_KEY, true); keepAcc(null); hooks!.tip('Your account is gone') }
  return r.error
})
export async function olderSaves() {
  const r = await api('GET', 'backups')
  if (!r.ok) return hooks!.tip(r.error)
  const list = r.backups as { at: number; data: string }[]
  if (!list.length) return hooks!.tip('No older saves yet. One is kept every day')
  const n = await ask('Older saves', '<p>Go back to one of these. The save you have now is kept here too.</p>', ['Cancel', ...list.map((b) => { const m = M.loadMine((JSON.parse(b.data) as Stored).m); return `<b>${new Date(b.at).toLocaleDateString('en', { month: 'short', day: 'numeric' })}, ${when(b.at)}</b><small>Total level ${M.totalLevel(m)}, $${fmt(m.money)}</small>` })])
  if (n) await replaceSave({ m: (JSON.parse(list[n - 1].data) as Stored).m, savedAt: Date.now() })
}
export async function copyCode() {
  const { m, savedAt } = hooks!.snapshot(), bytes = new TextEncoder().encode(JSON.stringify({ m, savedAt }))
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b)
  try { await navigator.clipboard.writeText(btoa(bin)); hooks!.tip('Save code copied. Paste it somewhere safe') } catch { hooks!.tip('This browser won\'t let the game copy') }
}
export const loadCode = () => form('Load a save code', '<p>This replaces the town you have now.</p><label>Save code<textarea id="code" rows="4" spellcheck="false" required></textarea></label>', 'Load it', async (v) => {
  try {
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(v('code').trim()), (c) => c.charCodeAt(0)))) as Stored
    if (!d.m || typeof d.m !== 'object') throw 0
    await replaceSave({ m: M.loadMine(d.m), savedAt: Date.now() })
    return ''
  } catch { return 'That is not a save code' }
})
export async function startOver() {
  if (await ask('Start over?', `<p>Your town, hero and gear go back to nothing.${who() ? ' A copy is kept under Older saves.' : ' This can\'t be undone.'}</p>`, ['Keep my town', 'Start over']) === 1) await replaceSave({ m: M.newMine(), savedAt: Date.now() })
}
