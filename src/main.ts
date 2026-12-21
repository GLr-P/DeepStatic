import './style.css'
import * as M from './core/mine'
import * as G from './core/game'
import { fmt, fmtTime } from './format'
import { icon } from './pixel'
import { World } from './scene'

// The mine clicker. The bigger base (stations, Cores, raids, skills) stays in core/ for later; only the mine is shown.

const SAVE_KEY = 'deepstatic.mine.v1'
const $ = (id: string) => document.getElementById(id)!

function load(): { m: M.Mine; savedAt: number | null } {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as { m: unknown; savedAt: number } | null
    if (raw) return { m: M.loadMine(raw.m), savedAt: Number(raw.savedAt) || null }
  } catch { /* fresh */ }
  return { m: M.newMine(), savedAt: null }
}
const loaded = load()
const m = loaded.m
const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify({ m, savedAt: Date.now() }))

// The scene still draws a base; feed it a stand-in where only the mine is running.
const canvas = $('view') as HTMLCanvasElement
const world = new World(canvas)
world.showOnly(['mine'])
world.focus('mine')
world.setZoom(0.55)
const shim = G.newGame(1)
for (const k of Object.keys(shim.levels) as (keyof typeof shim.levels)[]) shim.levels[k] = 0
const shimStats = G.computeStats(shim)
shimStats.drones = 0

// ------------------------------------------------------------------ shop
for (const el of document.querySelectorAll<HTMLImageElement>('img[data-ic]')) el.src = icon(el.dataset.ic!)
document.body.style.setProperty('--ore-ic', `url(${icon('ore')})`)
const ICON: Record<string, string> = { pick: 'mine', miner: 'ops', cart: 'ore', lift: 'base', drill: 'drill', dig: 'workshop', bore: 'smelter', core: 'core' }
const rows: Record<string, { el: HTMLButtonElement; n: HTMLElement; cost: HTMLElement; gain: HTMLElement }> = {}
for (const u of M.UPGRADES) {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = 'up'
  el.innerHTML = `<img src="${icon(ICON[u.id])}" alt=""><div class="up-main"><b>${u.name}</b><small>${u.text}</small><small class="gain"></small></div><div class="up-buy"><span class="cost"></span><em></em></div>`
  el.addEventListener('click', () => {
    if (!M.buy(m, u.id)) return
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop')
    world.pulse('mine', M.milestone(m.owned[u.id]) > M.milestone(m.owned[u.id] - 1))
    update()
  })
  $('shop').append(el)
  rows[u.id] = { el, n: el.querySelector('em')!, cost: el.querySelector('.cost')!, gain: el.querySelector('.gain')! }
}

function update() {
  $('ore').textContent = fmt(Math.floor(m.ore))
  $('rate').textContent = `${fmt(M.perSec(m))} ore/s · ${fmt(M.perTap(m))} per tap`
  const n = M.layer(m)
  $('depth').textContent = `${fmt(M.depth(m))} m`
  $('layer').textContent = `${M.layerName(n)} · ore x${fmt(M.mult(m))}`
  const lo = n === 0 ? 0 : M.layerOre(n)
  const frac = (m.total - lo) / (M.layerOre(n + 1) - lo)
  ;($('layerfill') as HTMLElement).style.transform = `scaleX(${Math.min(1, frac)})`
  $('layernext').textContent = `Next layer: ${M.layerName(n + 1)} (ore x${fmt(M.mult(m) * M.LAYER_MULT)})`
  M.UPGRADES.forEach((u, i) => {
    const r = rows[u.id]
    r.el.hidden = !M.visible(m, u.id, i)
    const c = M.cost(m, u.id)
    r.cost.textContent = fmt(c)
    r.n.textContent = m.owned[u.id] ? String(m.owned[u.id]) : ''
    const next = [25, 50, 100].find((x) => x > m.owned[u.id])
    r.gain.textContent = `+${fmt(M.gain(m, u.id))}${u.tap ? ' per tap' : ' /s'}${next ? ` · x2 at ${next}` : ''}`
    r.el.disabled = m.ore < c
  })
  $('taphint').hidden = m.taps > 25
}

// ------------------------------------------------------------------ tapping
let tapsRecent = 0
canvas.addEventListener('pointerdown', (e) => {
  const got = M.tap(m)
  tapsRecent++
  world.pulse('mine', false)
  world.bump(0.05)
  float(`+${fmt(got)}`, e.clientX + (Math.random() - 0.5) * 30, e.clientY - 10)
  update()
})

function float(text: string, x: number, y: number, big = false) {
  const el = document.createElement('div')
  el.className = big ? 'floater big' : 'floater'
  el.textContent = text
  el.style.left = `${x}px`
  el.style.top = `${y}px`
  el.style.color = '#ffd23a'
  const f = $('floaters')
  f.append(el)
  if (f.childElementCount > 40) f.firstElementChild?.remove()
  el.addEventListener('animationend', () => el.remove())
}

let toastT = 0
function toast(title: string, sub: string) {
  const t = $('toast')
  t.innerHTML = '<b></b><small></small>'
  ;(t.firstElementChild as HTMLElement).textContent = title
  ;(t.lastElementChild as HTMLElement).textContent = sub
  t.style.setProperty('--c', '#ffd23a')
  t.classList.add('show')
  clearTimeout(toastT)
  toastT = window.setTimeout(() => t.classList.remove('show'), 2600)
}

function resize() {
  const shop = $('shop').getBoundingClientRect()
  const side = window.innerWidth >= 900
  world.resize(window.innerWidth, window.innerHeight, side ? shop.width + 20 : 0, side ? 0 : window.innerHeight - shop.top)
}
window.addEventListener('resize', resize)

// ------------------------------------------------------------------ loop
let last = performance.now()
let uiT = 0
let saveT = 5
let lastLayer = M.layer(m)
function frame(t: number) {
  const dt = Math.min(0.25, (t - last) / 1000)
  last = t
  M.tick(m, dt)
  const n = M.layer(m)
  if (n > lastLayer) {
    lastLayer = n
    toast(`${M.layerName(n)} reached`, `${fmt(n * M.LAYER_M)} m · all ore x${fmt(M.mult(m))}`)
    world.pulse('mine', true)
    world.bump(0.6)
    const p = world.screenOf('mine')
    float(`${fmt(n * M.LAYER_M)} m`, p.x, p.y, true)
  }
  // The stand-in base: the mine grows with upgrades and its glow follows how hard it's working.
  shim.levels.mine = 1 + Object.values(m.owned).reduce((a, b) => a + b, 0)
  shim.flow.ore = M.perSec(m) + tapsRecent * M.perTap(m)
  tapsRecent *= 0.9
  world.update(dt, shim, shimStats, null)
  uiT -= dt
  if (uiT <= 0) { update(); uiT = 0.1 }
  saveT -= dt
  if (saveT <= 0) { save(); saveT = 5 }
  requestAnimationFrame(frame)
}

function catchUp(since: number) {
  const secs = (Date.now() - since) / 1000
  if (secs < 30 || M.perSec(m) <= 0) return
  const r = M.offline(m, secs)
  lastLayer = M.layer(m)
  $('away-text').innerHTML = `Your miners worked for <b>${fmtTime(r.seconds)}</b> and dug <b>${fmt(r.ore)} ore</b>.`
  $('away').hidden = false
  $('away-ok').onclick = () => { $('away').hidden = true; save() }
}
let hiddenAt = 0
document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); save() } else if (hiddenAt) catchUp(hiddenAt) })
window.addEventListener('pagehide', save)

if (loaded.savedAt) catchUp(loaded.savedAt)
update()
resize()
setTimeout(resize, 50)
requestAnimationFrame(frame)

;(window as unknown as { deepStatic: unknown }).deepStatic = { m, M, world, update }
