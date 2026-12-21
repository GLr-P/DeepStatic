import './style.css'
import * as C from './core/content'
import * as G from './core/game'
import * as R from './core/raid'
import { fmt, money } from './format'
import { Hud } from './ui'
import { World } from './scene'

const SAVE_KEY = 'deepstatic.save.v6'
interface Save { v: 6; game: object; savedAt: number }

function load(): { game: G.Game; savedAt: number | null } {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as Save | null
    if (raw?.v === 6) {
      const game = G.loadGame(raw.game)
      if (game) return { game, savedAt: Number(raw.savedAt) || null }
    }
  } catch { /* fresh start */ }
  return { game: G.newGame(), savedAt: null }
}

const loaded = load()
const g = loaded.game
let s = G.computeStats(g)
let mode: G.BuyMode = 1
let raid: R.Raid | null = null
let raidStats: C.Stats | null = null
let raidEndT = 0

const save = () => {
  const data: Save = { v: 6, game: G.serializeGame(g), savedAt: Date.now() }
  localStorage.setItem(SAVE_KEY, JSON.stringify(data))
}
const refresh = () => { s = G.computeStats(g) }

const canvas = document.getElementById('view') as HTMLCanvasElement
const world = new World(canvas)

function openPick() {
  const offer = G.currentOffer(g, s)
  if (offer?.length) hud.showPick(g, s, offer)
}

function finishRaid() {
  if (!raid || !raidStats) return
  const r = raid
  const rw = G.raidReward(g, raidStats, r.tier, r.won)
  if (r.won) G.applyRaidReward(g, r.tier, rw)
  raid = null
  raidStats = null
  hud.raidHud(null)
  refresh()
  hud.showResult(r.tier, r.won, rw)
  save()
}

function startRaid(watch: boolean) {
  if (raid) return
  refresh()
  raidStats = s
  raid = R.newRaid(g.raidTier, s, (Date.now() ^ (g.raidTier * 7919)) >>> 0)
  if (!watch) { R.resolve(raid, s); finishRaid(); return }
  raidEndT = 0
  hud.close()
  world.setMode('raid')
  hud.raidHud(raid)
}

const STATION_CYCLE: (C.StationId | null)[] = [null, ...C.STATION_IDS]

const hud = new Hud({
  buy: (id) => {
    const before = g.levels[id]
    const n = G.buyBulk(g, id, mode)
    if (n > 0) {
      refresh()
      world.pulse(id, before === 0 || n >= 10)
      const p = world.screenOf(id)
      hud.float(before === 0 ? 'Built!' : `Lv ${g.levels[id]}`, p.x, p.y, C.TAGS[C.stationDef(id).tag].css, before === 0)
      hud.update(g, s, mode)
    }
  },
  skill: (id) => { if (G.buySkill(g, id)) { refresh(); hud.update(g, s, mode); hud.toast(C.skillDef(id)!.name, `Level ${G.skillLevel(g, id)}`, '#38e8ff'); save() } },
  mode: (m) => { mode = m; hud.update(g, s, mode) },
  toggleSell: (r) => { g.sell[r] = !g.sell[r]; hud.update(g, s, mode) },
  togglePause: (id) => { g.paused[id] = !g.paused[id]; hud.update(g, s, mode) },
  cycleOperator: (op) => {
    const at = g.assign[op] ?? null
    G.assignOperator(g, op, STATION_CYCLE[(STATION_CYCLE.indexOf(at) + 1) % STATION_CYCLE.length])
    refresh()
    hud.update(g, s, mode)
    save()
  },
  openPick,
  choose: (i) => {
    if (!G.choose(g, i)) return
    refresh()
    hud.hidePick()
    const c = C.coreDef(g.cores[g.cores.length - 1])!
    hud.toast(c.name, C.TAGS[c.tags[0]].name + ' Core added', C.TAGS[c.tags[0]].css)
    world.pulse('drill', true)
    if (g.pendingPicks > 0) openPick()
    hud.update(g, s, mode)
    save()
  },
  reroll: () => { if (G.reroll(g, s)) openPick() },
  closePick: () => hud.hidePick(),
  armory: (id) => { if (G.buyArmory(g, id)) { refresh(); hud.update(g, s, mode) } },
  decode: () => { if (G.decode(g)) { hud.update(g, s, mode); openPick() } },
  raid: startRaid,
  skip: () => {
    if (!raid || !raidStats) return
    R.resolve(raid, raidStats)
    finishRaid()
  },
  closeResult: () => { hud.hideResult(); world.setMode('base') },
  sheet: (_open, station) => {
    world.focus(station)
    requestAnimationFrame(resize)
  },
})

function resize() {
  const p = hud.sheetInset()
  world.resize(window.innerWidth, window.innerHeight, p.right, p.bottom)
}
window.addEventListener('resize', resize)

// Touch and mouse: drag to pan, pinch or wheel to zoom, tap a building to open it.
const ptrs = new Map<number, { x: number; y: number }>()
let moved = 0
let pinch = 0
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId)
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (ptrs.size === 1) moved = 0
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y) }
})
canvas.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId)
  if (!p) return
  const dx = e.clientX - p.x
  const dy = e.clientY - p.y
  p.x = e.clientX
  p.y = e.clientY
  if (ptrs.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 8) world.pan(dx, dy) }
  else if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()]
    const d = Math.hypot(a.x - b.x, a.y - b.y)
    if (pinch > 0) world.zoom(pinch / d)
    pinch = d
    moved = 99
  }
})
const up = (e: PointerEvent) => {
  if (ptrs.size === 1 && moved <= 8 && !raid) {
    const id = world.pick(e.clientX, e.clientY)
    if (id) hud.open('base', id)
    else if (hud.isOpen) hud.close()
  }
  ptrs.delete(e.pointerId)
}
canvas.addEventListener('pointerup', up)
canvas.addEventListener('pointercancel', (e) => ptrs.delete(e.pointerId))
canvas.addEventListener('wheel', (e) => { e.preventDefault(); world.zoom(e.deltaY > 0 ? 1.1 : 0.9) }, { passive: false })

let last = performance.now()
let uiT = 0
let statT = 0
let saveT = 5
let incomeT = 0
let lastSt = G.stratumOf(g.depth)
let lastPending = g.pendingPicks
function frame(t: number) {
  const dt = Math.min(0.25, (t - last) / 1000)
  last = t
  G.tick(g, s, dt)
  statT -= dt
  if (statT <= 0) { refresh(); statT = 1 }
  const st = G.stratumOf(g.depth)
  if (st > lastSt) {
    lastSt = st
    hud.toast(C.stratumName(st), `${fmt(st * C.STRATUM_M)} m · ore worth x${fmt(C.grade(st))}`, '#ffd23a')
    const p = world.screenOf('drill')
    hud.float(`${fmt(st * C.STRATUM_M)} m`, p.x, p.y, '#ffd23a', true)
  }
  if (g.pendingPicks > lastPending && !hud.pickOpen && !raid) setTimeout(openPick, 900)
  lastPending = g.pendingPicks
  if (raid && raidStats) {
    if (!raid.over) {
      R.step(raid, raidStats, dt)
      for (const e of raid.ev) world.raidFx(e)
      raid.ev.length = 0
    } else if ((raidEndT += dt) > 1.4) finishRaid()
    if (raid) hud.raidHud(raid)
  }
  world.update(dt, g, s, raid)
  if (!raid) hud.labels(g, (id) => world.screenOf(id))
  // Cash pops over the market
  incomeT -= dt
  if (incomeT <= 0 && !raid && g.flow.money > 0 && g.levels.market > 0) {
    incomeT = 2.5
    const p = world.screenOf('market')
    if (p.on) hud.float(`+${money(g.flow.money * 2.5)}`, p.x, p.y + 30, '#ffd23a')
  }
  uiT -= dt
  if (uiT <= 0) { hud.update(g, s, mode); uiT = 0.2 }
  saveT -= dt
  if (saveT <= 0) { save(); saveT = 5 }
  requestAnimationFrame(frame)
}

// Offline: the base keeps running while the game is closed (at the offline rate, capped).
function catchUp(since: number) {
  const secs = (Date.now() - since) / 1000
  if (secs < 30) return
  const r = G.offline(g, secs)
  refresh()
  lastSt = G.stratumOf(g.depth)
  if (r.money > 0 || r.depth > 0) hud.away(r.seconds, r.money, r.depth, () => { save(); if (g.pendingPicks) openPick() })
}
let hiddenAt = 0
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); save() } else if (hiddenAt) catchUp(hiddenAt)
})
window.addEventListener('pagehide', save)

if (loaded.savedAt) catchUp(loaded.savedAt)
else hud.toast('Deep Static', 'Tap a building to upgrade it with materials', '#38e8ff')
resize()
hud.update(g, s, mode)
requestAnimationFrame(frame)
setTimeout(resize, 50)

// Test hook for automated checks.
;(window as unknown as { deepStatic: unknown }).deepStatic = {
  get g() { return g }, get s() { return s }, get raid() { return raid }, world, hud, G, R, money, refresh,
}
