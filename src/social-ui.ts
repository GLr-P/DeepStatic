// The Friends and Settings pages.
import * as A from './account'
import * as M from './core/mine'
import { fmt, fmtTime } from './format'
import { prefs, PREFS, setPref, type Pref } from './prefs'

/** Gems in one gift. */
export const GIFT = 3
interface Friend { name: string; ago: number; online: boolean; gave: boolean; level: number; power: number; depth: number; bosses: number; earned: number; time: number; title: string; me?: boolean }
interface List { open: boolean; asked: string[]; waiting: string[]; gifts: string[]; friends: Friend[] }
/** What friends see of this town. */
export const profileOf = (m: M.Mine) => { const h = m.yard ? M.hero(m) : null; return { level: M.totalLevel(m), power: h?.power ?? 0, title: h ? M.title(h.attr) : '', depth: m.raid.depth, bosses: m.raid.clears, earned: m.st.earned, rings: m.sold, time: m.st.time } }
const SORTS: ['level' | 'power' | 'depth' | 'earned', string, (f: Friend) => string][] = [['level', 'Level', (f) => fmt(f.level)], ['power', 'Power', (f) => (f.power ? fmt(f.power) : '-')], ['depth', 'Descent', (f) => (f.depth ? `Floor ${f.depth}` : '-')], ['earned', 'Earned', (f) => `$${fmt(f.earned)}`]]
const { esc } = A

export function socialPages(d: { m: M.Mine; tip: (t: string) => void; changed: () => void }) {
  const box = document.getElementById('p-friends')!, set = document.getElementById('p-settings')!
  let list: List | null = null, sort = 0, wide = '', bad = '', open: 'friends' | 'settings' | null = null, timer = 0
  // ---------------------------------------------------------------- friends
  function draw() {
    if (open !== 'friends') return
    if (!A.who()) { box.innerHTML = '<p class="how">Friends need an account, so they can find you by name.</p><button type="button" class="primary" data-do="gate">Make an account</button>'; return }
    const typed = box.querySelector('input')?.value ?? '', typing = document.activeElement === box.querySelector('input')
    const l = list, [key, , show] = SORTS[sort]
    const me: Friend = { ...profileOf(d.m), name: A.who()!, ago: 0, online: true, gave: true, me: true }
    const all = l ? [...l.friends, me].sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name)) : []
    const row = (f: Friend, i: number) => `<button type="button" class="hrow frow ${f.me ? 'me-row' : ''}" data-wide="${esc(f.name)}" aria-expanded="${wide === f.name}"><i class="rank">${i + 1}</i><b>${esc(f.name)}</b><small class="${f.online ? 'on' : ''}">${f.me ? 'You' : f.online ? 'Playing now' : `Played ${f.ago < 60e3 ? 'just now' : fmtTime(f.ago / 1000).split(' ')[0] + ' ago'}`}${f.title ? `, ${esc(f.title)}` : ''}</small><span>${show(f)}</span></button>${wide === f.name && !f.me
      ? `<div class="fmore"><dl><dt>Total level</dt><dd>${fmt(f.level)}</dd><dt>Hero's power</dt><dd>${f.power ? fmt(f.power) : 'No hero yet'}</dd><dt>Bosses beaten</dt><dd>${fmt(f.bosses)}</dd><dt>Deepest floor</dt><dd>${f.depth || 'None yet'}</dd><dt>Money earned</dt><dd>$${fmt(f.earned)}</dd><dt>Time played</dt><dd>${fmtTime(f.time)}</dd></dl><div class="two"><button type="button" class="up" data-do="gift" data-name="${esc(f.name)}" ${f.gave ? 'disabled' : ''}><b>${f.gave ? 'Sent today' : `Send ${GIFT} gems`}</b></button><button type="button" class="up sell" data-do="part" data-name="${esc(f.name)}"><b>Remove</b></button></div></div>` : ''}`
    box.innerHTML = `${l?.gifts.length ? `<button type="button" class="up gifts" data-do="claim"><b>${l.gifts.length > 2 ? `${l.gifts.length} friends` : l.gifts.map(esc).join(' and ')} sent you gems</b><small>Free, once a day from each friend</small><span>Collect</span></button>` : ''}
      ${(l?.asked ?? []).map((n) => `<div class="asks"><p><b>${esc(n)}</b> wants to be friends</p><button type="button" class="up" data-do="add" data-name="${esc(n)}"><b>Accept</b></button><button type="button" class="up sell" data-do="no" data-name="${esc(n)}"><b>No</b></button></div>`).join('')}
      <form class="addf"><input aria-label="Friend's name" placeholder="Friend's name" maxlength="16" autocapitalize="none" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="send"><button type="submit" class="up"><b>Add</b></button></form><p class="bad" ${bad ? '' : 'hidden'}>${esc(bad)}</p>
      ${(l?.waiting ?? []).map((n) => `<div class="asks wait"><p>Waiting for <b>${esc(n)}</b></p><button type="button" class="up sell" data-do="no" data-name="${esc(n)}"><b>Cancel</b></button></div>`).join('')}
      ${!l ? '<p class="how">Looking for your friends...</p>' : !l.friends.length ? `<p class="how">No friends yet. Tell them your name: <b>${esc(A.who())}</b></p>` : `<nav class="tabs">${SORTS.map((s, i) => `<button type="button" data-sort="${i}" aria-pressed="${i === sort}">${s[1]}</button>`).join('')}</nav>${all.map(row).join('')}`}`
    const inp = box.querySelector('input')
    if (inp) { inp.value = typed; if (typing) inp.focus() }
  }
  async function load() {
    if (!A.who()) { draw(); return }
    const r = await A.api('GET', 'friends')
    if (r.ok) { list = r as unknown as List; A.sync.news = list.asked.length + list.gifts.length; if (bad.startsWith('No connection')) bad = '' } else bad = r.error
    draw(); d.changed()
  }
  async function act(path: string, body: object, done: (r: A.Answer) => void) {
    const r = await A.api('POST', path, body)
    bad = r.error
    if (r.ok) done(r)
    await load()
  }
  box.addEventListener('submit', (e) => {
    e.preventDefault()
    const inp = box.querySelector('input')!, name = inp.value.trim()
    if (!name) return
    void act('friends/add', { name }, (r) => { inp.value = ''; d.tip(r.friends ? `You and ${r.name} are friends now` : `Asked ${r.name}`) })
  })
  box.addEventListener('click', async (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button'), name = b?.dataset.name ?? ''
    if (!b || b.disabled || b.type === 'submit') return
    if (b.dataset.sort) { sort = +b.dataset.sort; draw(); return }
    if (b.dataset.wide) { wide = wide === b.dataset.wide ? '' : b.dataset.wide; draw(); return }
    b.disabled = true
    const what = b.dataset.do
    if (what === 'gate') { b.disabled = false; A.gate(true) }
    else if (what === 'add') await act('friends/add', { name }, () => d.tip(`You and ${name} are friends now`))
    else if (what === 'no') await act('friends/remove', { name }, () => {})
    else if (what === 'gift') await act('gifts/send', { name }, () => d.tip(`${GIFT} gems are on their way to ${name}`))
    else if (what === 'claim') await act('gifts/claim', {}, (r) => { d.m.gems += GIFT * r.gifts; d.tip(`+${GIFT * r.gifts} gems from your friends`); d.changed(); void A.push() })
    else if (what === 'part') { if (await A.ask(`Remove ${name}?`, '<p>You won\'t see each other\'s towns anymore.</p>', ['Keep', 'Remove']) === 1) await act('friends/remove', { name }, () => { wide = '' }); else b.disabled = false }
  })
  // ---------------------------------------------------------------- settings
  const btn = (id: string, name: string, note = '', off = '') => `<button type="button" class="up sell ${off}" data-do="${id}"><b>${name}</b>${note ? `<small>${note}</small>` : ''}</button>`
  const saved = () => (!A.sync.ok ? 'No connection. Saved on this device for now' : A.sync.at ? `Saved ${Date.now() - A.sync.at < 5000 ? 'just now' : fmtTime((Date.now() - A.sync.at) / 1000) + ' ago'}` : 'Saving')
  function drawSet() {
    if (open !== 'settings') return
    const me = A.who(), full = document.fullscreenEnabled
    set.innerHTML = `<h3>Account</h3>${me ? `<div class="mecard"><b>${esc(me)}</b><small class="saved"></small></div><div class="two">${btn('save', 'Save now')}${btn('older', 'Older saves')}${btn('pass', 'New password')}${btn('out', 'Log out')}</div>` : '<p class="how">This town is only saved in this browser.</p><button type="button" class="primary" data-do="gate">Make an account</button>'}
      ${me ? `<button type="button" class="up sell" role="switch" data-do="open" aria-checked="${list?.open ?? true}"><b>Friend requests</b><small>Let people ask by your name</small><span class="switch"></span></button>` : ''}
      ${PREFS.map(([head, l]) => `<h3>${head}</h3>${l.map(([k, name, note]) => `<button type="button" class="up sell" role="switch" data-pref="${k}" aria-checked="${prefs[k]}"><b>${name}</b><small>${note}</small><span class="switch"></span></button>`).join('')}`).join('')}
      ${full ? btn('full', document.fullscreenElement ? 'Leave full screen' : 'Full screen') : ''}
      <h3>Your save</h3><div class="two">${btn('copy', 'Copy save code')}${btn('code', 'Load save code')}</div>${btn('over', 'Start over', 'Begin again with an empty town', 'risky')}${me ? btn('delete', 'Delete account', 'Its saves and friends too', 'risky') : ''}`
    tick()
  }
  const tick = () => { const el = set.querySelector('.saved'); if (el) { el.textContent = saved(); el.classList.toggle('short', !A.sync.ok) } }
  set.addEventListener('click', async (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button')
    if (!b || b.disabled) return
    if (b.dataset.pref) { const k = b.dataset.pref as Pref; setPref(k, !prefs[k]); b.setAttribute('aria-checked', String(prefs[k])); d.changed(); return }
    const what = b.dataset.do
    b.disabled = true
    if (what === 'gate') A.gate(true)
    else if (what === 'save') d.tip(await A.push() ? 'Saved to your account' : 'Couldn\'t reach the server. Saved on this device')
    else if (what === 'older') await A.olderSaves()
    else if (what === 'pass') A.changePassword()
    else if (what === 'out') await A.logOut()
    else if (what === 'open') { const v = b.getAttribute('aria-checked') !== 'true', r = await A.api('POST', 'friends/open', { open: v }); if (r.ok) { if (list) list.open = v; b.setAttribute('aria-checked', String(v)) } else d.tip(r.error) }
    else if (what === 'full') { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen().catch(() => {}); drawSet() }
    else if (what === 'copy') await A.copyCode()
    else if (what === 'code') A.loadCode()
    else if (what === 'over') await A.startOver()
    else if (what === 'delete') A.deleteAccount()
    b.disabled = false
    tick()
  })
  A.onAccount(() => { if (!A.who()) list = null; if (!A.who() !== !set.querySelector('.mecard')) drawSet(); if (open === 'friends' && !!A.who() !== !!box.querySelector('form')) void load() })
  return {
    show(page: string) {
      open = page === 'friends' || page === 'settings' ? page : null
      box.hidden = open !== 'friends'; set.hidden = open !== 'settings'
      clearInterval(timer)
      if (!open) return
      bad = ''; wide = ''
      if (open === 'friends') draw(); else drawSet()
      if (open === 'friends' || !list) void load().then(() => { if (open === 'settings') drawSet() })
      timer = window.setInterval(() => { if (open === 'settings') tick(); else if (!document.hidden && Date.now() % 30000 < 1000) void load() }, 1000)
    },
  }
}
