import './style.css'
import { GEM_RGB, spriteUrl } from './art'
import * as M from './core/mine'
import { frameStep } from './core/time'
import { fmt, fmtTime } from './format'
import { PLACE, Renderer, TAG } from './render'

const SAVE_KEY = 'deepstatic.land.v1'
const $ = (id: string) => document.getElementById(id)!

function load(): { m: M.Mine; savedAt: number | null } {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as { m: unknown; savedAt: number } | null
    if (raw) return { m: M.loadMine(raw.m), savedAt: Number(raw.savedAt) || null }
  } catch { /* fresh start */ }
  return { m: M.newMine(), savedAt: null }
}
const { m, savedAt } = load()
const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ m, savedAt: Date.now() })) } catch { /* storage blocked */ } }

const canvas = $('view') as HTMLCanvasElement
let view: Renderer
try { view = new Renderer(canvas) } catch (e) {
  // Say so instead of leaving a blank page.
  const p = document.createElement('p')
  p.className = 'broken'
  p.textContent = `The game couldn't start its graphics on this device. (${e instanceof Error ? e.message : e})`
  document.body.append(p)
  throw e
}
const { s } = view.atlas
const gemUrl = GEM_RGB.map((_, i) => spriteUrl(view.atlas.canvas, s['gem' + i]))
;($('ic-ore') as HTMLImageElement).src = spriteUrl(view.atlas.canvas, s.oreicon)
;($('ic-gem') as HTMLImageElement).src = gemUrl[0]
;($('ic-money') as HTMLImageElement).src = spriteUrl(view.atlas.canvas, s.coin)

;($('ic-bar') as HTMLImageElement).src = spriteUrl(view.atlas.canvas, s.bar, 12)

// ------------------------------------------------------------------ counts over the buildings
const PLACES = ['drill', 'forge', 'jeweler'] as const
const spots = PLACES.map((b) => {
  const el = $(`spot-${b}`), open = document.createElement('button')
  open.type = 'button'
  open.className = 'open'
  open.setAttribute('aria-label', `${b[0].toUpperCase()}${b.slice(1)} info and upgrades`)
  open.innerHTML = '<svg viewBox="0 0 20 20"><path d="M10 17V4M4 9.5L10 3.5L16 9.5"/></svg>'
  open.addEventListener('click', () => (shown === b ? closePanel() : openPanel(b)))
  el.firstElementChild!.append(open)
  return { b, el, open, docked: false }
})
/** Keep each count above its building; when the building is out of view its count waits in the top bar. */
function placeSpots() {
  const k = Math.min(1, Math.max(0.62, view.cam.zoom / 1.45)), bar = $('top').getBoundingClientRect()
  for (const q of spots) {
    const p = view.toScreen(TAG[q.b].x, TAG[q.b].y), top = p.y - 52 * k
    const out = p.x < 40 || p.x > innerWidth - 40 || top < 4 || p.y > innerHeight || (top < bar.bottom && p.x - 80 * k < 150)
    if (out !== q.docked) {
      q.docked = out
      q.el.classList.toggle('docked', out)
      if (out) $('top').append(q.el); else $('hud').prepend(q.el)
      q.el.style.cssText = ''
    }
    if (!out) q.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%) scale(${k.toFixed(3)})`
  }
}

// ------------------------------------------------------------------ info and upgrades
let shown: M.Place | null = null
const sec = (n: number) => `${n.toFixed(1)}s`
const STATS: Record<M.Place, () => [string, string][]> = {
  drill: () => [['Ore per second', fmt(M.perSec(m))], ['Ore per click', fmt(M.perTap(m))], ['A gem about every', sec((M.GEM_EVERY[0] + M.GEM_EVERY[1]) / 2 / M.gemSpeed(m))]],
  forge: () => [['Makes', `1 ingot from ${M.barOre(m)} ore`], ['Time per ingot', sec(M.smeltSec(m))], ['Ingots stored', `${m.bars} of ${M.maxBars(m)}`]],
  jeweler: () => [['Makes', '1 ring from 1 ingot + 1 gem'], ['Time per ring', sec(M.craftSec(m))], ['Ring price', `$${fmt(M.ringPrice(m))}`], ['Ingots here', `${m.stock} of ${M.MAX_STOCK}`], ['Rings ready', `${m.rings.length} of ${M.maxRings(m)}`]],
}
/** What an upgrade changes, read from the game itself one level on. */
const VALUE: Record<M.UpgradeId, (q: M.Mine) => string> = {
  motor: (q) => `${fmt(M.perSec(q))} ore/s`, bit: (q) => `${fmt(M.perTap(q))} per click`,
  scanner: (q) => `gem every ${sec((M.GEM_EVERY[0] + M.GEM_EVERY[1]) / 2 / M.gemSpeed(q))}`,
  heat: (q) => `${sec(M.smeltSec(q))} per ingot`, moulds: (q) => `${M.barOre(q)} ore per ingot`, rack: (q) => `holds ${M.maxBars(q)}`,
  cut: (q) => `$${fmt(M.ringPrice(q))} per ring`, hands: (q) => `${sec(M.craftSec(q))} per ring`, counter: (q) => `holds ${M.maxRings(q)} rings`,
}
let rows: { u: M.Upgrade; el: HTMLButtonElement; lvl: HTMLElement; now: HTMLElement; cost: HTMLElement }[] = []
let stats: HTMLElement[] = []
function openPanel(b: M.Place) {
  shown = b
  $('p-name').textContent = b[0].toUpperCase() + b.slice(1)
  $('p-stats').replaceChildren(...STATS[b]().flatMap(([k]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd')
    dt.textContent = k
    return [dt, dd]
  }))
  stats = [...$('p-stats').querySelectorAll('dd')]
  rows = M.UPGRADES.filter((u) => u.at === b).map((u) => {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'up'
    el.innerHTML = '<b></b><em></em><small></small><span></span>'
    el.querySelector('b')!.textContent = u.name
    el.addEventListener('click', () => {
      if (!M.buyUpgrade(m, u.id)) return
      el.classList.remove('bought'); void el.offsetWidth; el.classList.add('bought')
      const p = TAG[b]
      view.sparks(p.x, p.y + 20, [0.5, 1, 0.55], 26)
      update()
      save()
    })
    return { u, el, lvl: el.querySelector('em')!, now: el.querySelector('small')!, cost: el.querySelector('span')! }
  })
  $('p-ups').replaceChildren(...rows.map((r) => r.el))
  $('panel').hidden = false
  document.body.classList.add('paneled')
  updatePanel()
}
function closePanel() {
  shown = null
  $('panel').hidden = true
  document.body.classList.remove('paneled')
}
function updatePanel() {
  for (const q of spots) {
    q.open.hidden = q.b !== 'drill' && !m[q.b]
    q.open.classList.toggle('can', M.UPGRADES.some((u) => u.at === q.b && M.canUpgrade(m, u.id)))
    q.open.classList.toggle('on', shown === q.b)
  }
  if (!shown) return
  STATS[shown]().forEach(([, v], i) => { stats[i].textContent = v })
  $('p-cash').textContent = `$${fmt(m.money)}`
  for (const r of rows) {
    const id = r.u.id, max = M.maxed(m, id)
    r.lvl.textContent = `Lv ${m.up[id]}`
    r.now.textContent = max ? VALUE[id](m) : `${VALUE[id](m)} → ${VALUE[id]({ ...m, up: { ...m.up, [id]: m.up[id] + 1 } })}`
    r.cost.textContent = max ? 'Max' : `$${fmt(M.upgradeCost(m, id))}`
    r.el.disabled = !M.canUpgrade(m, id)
  }
}
$('p-close').addEventListener('click', closePanel)
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePanel() })

// ------------------------------------------------------------------ buildings
const INFO: Record<M.Building, { name: string; text: string }> = {
  forge: { name: 'Forge', text: 'Smelts ore into ingots' },
  jeweler: { name: 'Jeweler', text: 'Ingots + gems into rings' },
}
const cards = (['forge', 'jeweler'] as const).map((b) => {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = 'card'
  el.innerHTML = `<b>${INFO[b].name}</b><small>${INFO[b].text}</small><span><img src="${gemUrl[0]}" alt="Gems"><i></i></span>`
  el.addEventListener('click', () => build(b))
  $('cards').append(el)
  return { b, el, cost: el.querySelector('i')! }
})
function build(b: M.Building) {
  if (!M.build(m, b)) return
  view.raise(b)
  view.setBuilt(m)
  if (view.narrow) view.town(); else view.home()
  update()
  save()
}
let tipT = 0
function tip(text: string) {
  $('tip').textContent = text
  $('tip').hidden = false
  tipT = 3.5
}
function about(b: M.Building) {
  if (!m[b]) { if (!M.canBuild(m, b)) tip(`${INFO[b].name}: ${m.gems} of ${M.BUILD_COST[b]} gems`); else build(b); return }
  if (b === 'forge') { openPanel('forge'); return }
  const q = M.jewelerState(m)
  if (M.makeRing(m)) { view.sparks(PLACE.jeweler.x + 67, -18, [1, 0.8, 0.45], 16); $('tip').hidden = true; update(); save() }
  else tip(q === 'busy' ? 'Already making a ring' : q === 'full' ? 'The counter is full. Sell some rings first' : q === 'gem' ? 'Needs a gem to make a ring' : 'Needs an ingot from the forge')
}
function sell(id: number) {
  const c = m.customers.find((q) => q.id === id)
  const paid = M.sell(m, id)
  if (!c || !paid) return
  view.sparks(c.x, -24, [0.5, 1, 0.55], 22)
  const p = view.toScreen(c.x, -34)
  float(`+$${fmt(paid)}`, p.x, p.y)
  pop('moneypill')
  update()
  save()
}
function float(text: string, x: number, y: number, ore = false) {
  const el = document.createElement('div')
  el.className = ore ? 'floater ore' : 'floater'
  el.textContent = text
  el.style.left = `${x}px`; el.style.top = `${y}px`
  el.addEventListener('animationend', () => el.remove())
  $('hud').append(el)
}
function drill(x: number, y: number) {
  const got = M.tapDrill(m)
  view.bite()
  float(`+${fmt(got)}`, x + (Math.random() - 0.5) * 34, y - 16, true)
  update()
}
function pop(id: string) { const el = $(id); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop') }

function update() {
  $('ore').textContent = fmt(Math.floor(m.ore))
  $('rate').textContent = `${fmt(M.perSec(m))} ore/s`
  $('gems').textContent = fmt(m.gems)
  $('gemword').textContent = m.gems === 1 ? 'gem' : 'gems'
  $('bars').textContent = `${m.bars}/${M.maxBars(m)}`
  $('spot-forge').hidden = !m.forge
  updatePanel()
  $('money').textContent = `$${fmt(m.money)}`
  $('moneypill').hidden = !m.forge && !m.jeweler && !m.money
  for (const c of cards) {
    c.el.hidden = m[c.b]
    c.el.disabled = !M.canBuild(m, c.b)
    c.cost.textContent = `${Math.min(m.gems, M.BUILD_COST[c.b])}/${M.BUILD_COST[c.b]}`
  }
  const waiting = m.customers.filter((c) => c.state === 'wait')
  const hidden = waiting.some((c) => { const p = view.toScreen(c.x, -15); return p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight })
  const say = m.gemsFound === 0 && m.field.length ? 'Gem found. Tap it!'
    : hidden ? `${waiting.length} customer${waiting.length > 1 ? 's' : ''} waiting`
    : waiting.length && !m.sold ? 'Tap the customer to sell'
    : m.jeweler && !m.sold && !m.rings.length && M.jewelerState(m) === 'ready' ? 'Tap the jeweler to make a ring' : ''
  $('hint').hidden = !say || !$('tip').hidden
  $('hint').textContent = say
  $('hint').classList.toggle('go', hidden)
}

// ------------------------------------------------------------------ gems
/** Closest gem under the pointer. Fingers get a bigger target, and small zoom doesn't shrink it. */
function gemAt(x: number, y: number, touch: boolean) {
  const p = view.toWorld(x, y), reach = Math.max(11, (touch ? 30 : 16) / view.cam.zoom)
  return m.field.map((g) => ({ g, d: Math.hypot(g.x - p.x, g.y - p.y) })).filter((q) => q.d < reach).sort((a, b) => a.d - b.d)[0]?.g
}
function collect(id: number) {
  const g = M.collect(m, id)
  if (!g) return
  view.burst(g.x, g.y, g.kind)
  const from = view.toScreen(g.x, g.y), to = $('ic-gem').getBoundingClientRect()
  const img = document.createElement('img')
  img.src = gemUrl[g.kind]
  img.className = 'fly'
  $('hud').append(img)
  const tx = to.left + to.width / 2, ty = to.top + to.height / 2
  const at = (x: number, y: number, k: number) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${k})`
  const arrive = () => { img.remove(); pop('gempill') }
  const a = img.animate([
    { transform: at(from.x, from.y, 1), easing: 'cubic-bezier(.2,.8,.4,1)' },
    { transform: at(from.x + (from.x - tx) * 0.06, from.y - 46, 1.5), offset: 0.35, easing: 'cubic-bezier(.6,0,.9,.6)' },
    { transform: at(tx, ty, 0.7) },
  ], 750)
  a.onfinish = arrive
  a.oncancel = arrive
  update()
  save()
}

/** Whatever a tap at this point would do: a gem, a customer or a building. */
function target(x: number, y: number, touch: boolean): (() => void) | null {
  const p = view.toWorld(x, y), slack = (touch ? 14 : 4) / view.cam.zoom
  const c = m.customers.filter((q) => q.state === 'wait' && Math.abs(q.x - p.x) < 9 + slack && p.y > -46 - slack && p.y < 4 + slack)
    .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]
  if (c) return () => sell(c.id)
  const g = gemAt(x, y, touch)
  if (g) return () => collect(g.id)
  for (const b of ['forge', 'jeweler'] as const) { const q = PLACE[b]; if (p.x > q.x && p.x < q.x + q.w && p.y > -q.h && p.y < 0) return () => about(b) }
  if (view.onDrill(p.x, p.y, slack)) return () => drill(x, y)
  return null
}
$('hint').addEventListener('click', () => { if ($('hint').classList.contains('go')) view.town() })

// ------------------------------------------------------------------ drag, pinch, wheel
const down = new Map<number, { x: number; y: number }>()
let moved = 0
let pinched = false
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return
  canvas.setPointerCapture(e.pointerId)
  if (!down.size) { moved = 0; pinched = false }
  down.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (down.size > 1) pinched = true
})
canvas.addEventListener('pointermove', (e) => {
  const p = down.get(e.pointerId)
  if (!p) { canvas.style.cursor = target(e.clientX, e.clientY, false) ? 'pointer' : 'grab'; return }
  const dx = e.clientX - p.x, dy = e.clientY - p.y
  if (down.size === 1) {
    moved += Math.hypot(dx, dy)
    if (moved > 7) { view.pan(dx, dy); canvas.style.cursor = 'grabbing' }
  } else if (down.size === 2) {
    const o = [...down.entries()].find(([id]) => id !== e.pointerId)![1]
    const before = Math.hypot(p.x - o.x, p.y - o.y), after = Math.hypot(e.clientX - o.x, e.clientY - o.y)
    view.pan(dx / 2, dy / 2)
    view.zoomAt(after / Math.max(1, before), (e.clientX + o.x) / 2, (e.clientY + o.y) / 2, true)
  }
  p.x = e.clientX; p.y = e.clientY
})
const up = (e: PointerEvent) => {
  if (!down.delete(e.pointerId)) return
  if (e.type === 'pointerup' && !down.size && !pinched && moved <= 7) {
    target(e.clientX, e.clientY, e.pointerType !== 'mouse')?.()
  }
}
canvas.addEventListener('pointerup', up)
canvas.addEventListener('pointercancel', up)
canvas.addEventListener('wheel', (e) => {
  e.preventDefault()
  const px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY
  view.zoomAt(Math.exp(-Math.max(-240, Math.min(240, px)) * 0.0022), e.clientX, e.clientY)
}, { passive: false })
document.addEventListener('gesturestart', (e) => e.preventDefault())
$('zin').addEventListener('click', () => view.zoomAt(1.5))
$('zout').addEventListener('click', () => view.zoomAt(1 / 1.5))
$('zhome').addEventListener('click', () => { if (view.narrow && view.atDrill) view.town(); else view.home() })
window.addEventListener('resize', () => view.resize())

// ------------------------------------------------------------------ loop
let last = performance.now()
let clock = savedAt ?? Date.now()
let uiT = 0
let saveT = 5
function frame(t: number) {
  requestAnimationFrame(frame) // first, so one bad frame can't stop the game
  const now = Date.now()
  const real = Math.max(0, (now - clock) / 1000) // true time passed, also while the tab slept
  clock = now
  if (real > 2) {
    const r = M.offline(m, real)
    if (real > 120) {
      $('away-text').innerHTML = `The drill ran for <b>${fmtTime(r.seconds)}</b> and dug <b>${fmt(r.ore)} ore</b>.`
      $('away').hidden = false
    }
  } else {
    for (const e of M.tick(m, real, Math.random, view.solid)) {
      if (e.type === 'gem') view.reveal(e.gem.x, e.gem.y, e.gem.kind)
      else if (e.type === 'ring') view.sparks(PLACE.jeweler.x + 54, -20, GEM_RGB[e.kind].map((v) => v / 255), 20)
      else if (e.type === 'drop') view.sparks(M.SPOT.jeweler, -8, [1, 0.7, 0.3], 8)
    }
  }
  const dt = frameStep(t, last)
  last = t
  view.draw(dt, m)
  placeSpots()
  if (tipT > 0 && (tipT -= dt) <= 0) $('tip').hidden = true
  uiT -= dt
  if (uiT <= 0) { update(); uiT = 0.1 }
  saveT -= dt
  if (saveT <= 0) { save(); saveT = 5 }
}
$('away-ok').addEventListener('click', () => { $('away').hidden = true })
document.addEventListener('visibilitychange', () => { if (document.hidden) save() })
window.addEventListener('pagehide', save)

view.setBuilt(m)
view.resize()
update()
requestAnimationFrame(frame)

;(window as unknown as { deepStatic: unknown }).deepStatic = { m, M, view, collect, build, sell, openPanel, update }
