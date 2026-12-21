import './style.css'
import * as C from './core/content'
import * as M from './core/meta'
import * as R from './core/run'
import { money } from './format'
import { Hud } from './ui'
import { World, oreColor } from './scene'
import { stratumName } from './core/world'

const SAVE_KEY = 'deepstatic.save.v3'
interface Save { v: 3; meta: M.Meta; run: object | null; savedAt: number }

function load(): { meta: M.Meta; run: R.Run | null; savedAt: number } {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as Save | null
    if (raw?.v === 3) return { meta: M.loadMeta(raw.meta), run: R.loadRun(raw.run), savedAt: Number(raw.savedAt) || Date.now() }
  } catch { /* fresh start */ }
  return { meta: M.newMeta(), run: null, savedAt: Date.now() }
}

const loaded = load()
const meta = loaded.meta
let run: R.Run | null = loaded.run && !loaded.run.over ? loaded.run : null
let stats: C.Stats | null = run ? R.computeStats(meta, run) : null

const save = () => {
  const data: Save = { v: 3, meta, run: run && !run.over ? R.serializeRun(run) : null, savedAt: Date.now() }
  localStorage.setItem(SAVE_KEY, JSON.stringify(data))
}

const canvas = document.getElementById('view') as HTMLCanvasElement
const world = new World(canvas)
const cssColor = (c: { r: number; g: number; b: number }) => `rgb(${Math.min(255, c.r * 120)},${Math.min(255, c.g * 120)},${Math.min(255, c.b * 120)})`

const refresh = () => {
  if (run) stats = R.computeStats(meta, run)
}

function openPick() {
  if (!run || !stats) return
  const offer = R.currentOffer(run, meta, stats)
  if (offer && offer.ids.length) hud.showPick(run, stats, offer)
}

function endRun() {
  if (!run) return
  const bp = M.blueprintsFor(meta, run)
  const best = run.depth > meta.bestDepth
  meta.blueprints += bp
  meta.totalBlueprints += bp
  meta.bestDepth = Math.max(meta.bestDepth, run.depth)
  meta.runs++
  hud.hidePick()
  hud.showOver(run, bp, best)
  save()
}

function toBase() {
  run = null
  stats = null
  hud.hideOver()
  hud.setPlaying(false)
  hud.showBase(meta)
  resize()
  save()
}

const hud = new Hud({
  buy: (id) => {
    if (run && R.buyUpgrade(run, id)) { refresh(); hud.update(run, stats!) }
  },
  ability: () => {
    if (run && stats) R.overclock(run, stats)
  },
  openPick,
  choose: (i) => {
    if (!run || !R.choose(run, i)) return
    refresh()
    hud.hidePick()
    world.particles.burst({ x: 0, y: -run.depth + 2, color: oreColor(run.cores.length), count: 80, speed: 18, life: 0.8, size: 1, trail: true })
    world.bump(0.4)
    if (run.pendingCore + run.pendingRelic > 0) openPick()
    save()
  },
  reroll: () => {
    if (run && stats && R.reroll(run, meta, stats)) openPick()
  },
  closePick: () => hud.hidePick(),
  closeOver: toBase,
  start: () => {
    run = R.newRun(meta, meta.rig)
    refresh()
    hud.hideBase()
    hud.setPlaying(true)
    resize()
    hud.update(run, stats!)
    const rig = C.rigDef(meta.rig)
    hud.toast(rig.name, 'Descent started', C.TAGS[rig.tag].css)
    save()
  },
  buyNode: (id) => {
    if (M.buyNode(meta, id)) { hud.showBase(meta); save() }
  },
  selectRig: (id) => {
    if (M.rigUnlocked(meta, id)) { meta.rig = id; hud.showBase(meta); save() }
  },
})

// Taps on the scene: an enemy, an ore vein, otherwise a hammer blow on the drill.
canvas.addEventListener('pointerdown', (e) => {
  if (!run || !stats || run.over || hud.pickOpen) return
  const rect = canvas.getBoundingClientRect()
  const x = e.clientX - rect.left
  const y = e.clientY - rect.top
  const hit = world.pick(run, x, y)
  if (hit.enemy !== undefined) R.tapEnemy(run, stats, hit.enemy)
  else if (hit.vein !== undefined) R.mineVein(run, stats, hit.vein)
  else R.tapDrill(run, stats)
  drain(x, y)
})

/** Play out simulation events: effects, floating numbers, toasts. */
function drain(tapX?: number, tapY?: number) {
  if (!run) return
  for (const e of run.ev) {
    world.fx(e, run.depth)
    switch (e.t) {
      case 'vein': {
        const sp = world.toScreen(e.x, e.y, 1.8)
        hud.float(`+${money(e.money)}`, sp.x, sp.y, e.auto ? '#7fe9ff' : '#fff', !e.auto)
        break
      }
      case 'tap':
        if (!e.auto) {
          const sp = world.toScreen(0, -run.depth + 2.4, 1)
          hud.float(`+${money(e.money)}${e.crit ? '!' : ''}`, (tapX ?? sp.x) + (Math.random() - 0.5) * 30, (tapY ?? sp.y) - 24, e.crit ? '#fff4b0' : '#ffe680', e.crit)
        }
        break
      case 'hit': {
        const sp = world.toScreen(e.x, e.y, 1.2)
        hud.float(`${e.crit ? 'CRIT ' : ''}${money(e.dmg).slice(1)}`, sp.x, sp.y - 16, e.crit ? '#ffe680' : '#fff', e.crit)
        break
      }
      case 'kill':
        if (e.type === 'seal' || e.type === 'brute') {
          const sp = world.toScreen(e.x, e.y, 1)
          hud.float(`+${money(e.money)}`, sp.x, sp.y, '#ff8a8a', true)
        }
        break
      case 'stratum':
        hud.toast(stratumName(e.st), e.st % C.BOSS_EVERY === C.BOSS_EVERY - 1 ? 'Core ready. A Seal waits below' : 'Core ready: tap Choose Core', cssColor(oreColor(e.st)))
        break
      case 'boss':
        hud.toast('SEAL', 'The shaft is blocked. Destroy it.', '#ff4060')
        break
      case 'bossDown':
        hud.toast('Seal destroyed', 'Relic ready', '#ffd23a')
        break
      case 'oc':
        hud.toast('OVERCLOCK', 'Drill and guns surge', '#ff8a2a')
        break
      case 'revive':
        hud.toast('Lazarus Plate', 'Rig rebuilt', '#5cff7a')
        break
      case 'over':
        setTimeout(endRun, 1200)
        break
    }
  }
  run.ev.length = 0
}

function resize() {
  const p = hud.panelInsets()
  world.resize(window.innerWidth, window.innerHeight, run ? p.right : 0, run ? p.bottom : 0)
}
window.addEventListener('resize', resize)

let last = performance.now()
let uiTimer = 0
let saveTimer = 0
function frame(t: number) {
  const dt = Math.min(0.1, (t - last) / 1000)
  last = t
  if (run && stats && !run.over && !hud.pickOpen) {
    R.tick(run, stats, dt)
    drain()
  }
  world.update(dt, run, stats)
  uiTimer -= dt
  if (uiTimer <= 0 && run && stats) { hud.update(run, stats); uiTimer = 0.1 }
  saveTimer -= dt
  if (saveTimer <= 0) { save(); saveTimer = 5 }
  requestAnimationFrame(frame)
}

// Offline: the rig holds position and refines ore while the game is closed.
function catchUp(since: number) {
  if (!run || !stats || run.over) return
  const r = R.offline(run, stats, (Date.now() - since) / 1000)
  if (r.seconds > 60 && r.money > 0) hud.away(r.seconds, r.money, save)
}
let hiddenAt = 0
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); save() } else if (hiddenAt) catchUp(hiddenAt)
})
window.addEventListener('pagehide', save)

if (run) {
  hud.setPlaying(true)
  hud.update(run, stats!)
  catchUp(loaded.savedAt)
} else {
  hud.setPlaying(false)
  hud.showBase(meta)
}
resize()
requestAnimationFrame(frame)

// Test hook for automated checks.
;(window as unknown as { deepStatic: unknown }).deepStatic = { get run() { return run }, get stats() { return stats }, meta, world, R }
