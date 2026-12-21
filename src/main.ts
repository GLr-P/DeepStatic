import './style.css'
import * as G from './game'
import { money } from './format'
import { Hud } from './ui'
import { NEON, oreColor, World } from './scene'

const now = () => Date.now()
const state = G.deserialize(localStorage.getItem(G.SAVE_KEY)) ?? G.newState()
const canvas = document.getElementById('view') as HTMLCanvasElement
const world = new World(canvas)
const css = (c: { r: number; g: number; b: number }) => `rgb(${Math.min(255, c.r * 120)},${Math.min(255, c.g * 120)},${Math.min(255, c.b * 120)})`

const save = () => localStorage.setItem(G.SAVE_KEY, G.serialize(state, now()))

const hud = new Hud(
  (id) => {
    if (G.buy(state, id)) {
      const tip = world.drillTip(state.depth)
      world.particles.burst({ x: tip.x, y: tip.y + 2.5, color: NEON.white, count: 24, speed: 8, life: 0.5 })
      hud.update(state, now())
      save()
    }
  },
  () => {
    if (!G.overclock(state, now())) return
    const tip = world.drillTip(state.depth)
    world.particles.burst({ x: tip.x, y: tip.y + 1.5, color: NEON.orange, count: 70, speed: 26, life: 0.8, size: 1, trail: true })
    world.particles.burst({ x: tip.x, y: tip.y + 1.5, color: NEON.yellow, count: 30, speed: 12, life: 0.5, size: 1 })
    world.bump(1)
    hud.toast('OVERCLOCK', `Drill x${G.OVERCLOCK_MULT}`, '#ff8a2a')
  },
)

// Taps on the scene: an ore vein if one is close, otherwise a hammer blow on the drill.
canvas.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect()
  const x = e.clientX - r.left
  const y = e.clientY - r.top
  const vein = world.veinAt(x, y, 46)
  if (vein) {
    world.mined.add(vein.seg)
    const got = G.mineVein(state, now())
    const c = oreColor(vein.stratum)
    world.particles.burst({ x: vein.x, y: vein.y, z: vein.z, color: c, count: 40, speed: 16, life: 0.7, size: 1, trail: true })
    world.particles.burst({ x: vein.x, y: vein.y, z: vein.z, color: NEON.white, count: 20, speed: 6, life: 0.3 })
    world.bump(0.35)
    hud.float(`+${money(got)}`, x, y, css(c), true)
    return
  }
  const res = G.tap(state)
  const tip = world.drillTip(state.depth)
  world.particles.burst({ x: tip.x, y: tip.y + 0.4, color: NEON.yellow, count: 16, speed: 11, life: 0.45, size: 1, gravity: 12 })
  const at = world.toScreen(tip.x, tip.y + 2, 1)
  hud.float(`+${money(res.money)}`, at.x + (Math.random() - 0.5) * 60, at.y - 20, '#ffe680')
  world.bump(0.12)
})

function resize() {
  const p = hud.panelInsets()
  world.resize(window.innerWidth, window.innerHeight, p.right, p.bottom)
}
window.addEventListener('resize', resize)
resize()

let last = performance.now()
let uiTimer = 0
let saveTimer = 0
function frame(t: number) {
  const dt = Math.min(0.1, (t - last) / 1000)
  last = t
  const n = now()
  const res = G.tick(state, dt, n)
  if (res.stratumUp) {
    const st = G.stratumOf(state.depth)
    const tip = world.drillTip(state.depth)
    const c = oreColor(st)
    world.particles.burst({ x: tip.x, y: tip.y, color: c, count: 60, speed: 20, life: 0.9, size: 1, trail: true })
    world.bump(0.6)
    hud.toast(G.stratumName(st), `Ore value x${(1.15 ** st).toFixed(2)}`, css(c))
  }
  world.update(dt, state.depth, G.isOverclocked(state, n))
  uiTimer -= dt
  if (uiTimer <= 0) { hud.update(state, n); uiTimer = 0.1 }
  saveTimer -= dt
  if (saveTimer <= 0) { save(); saveTimer = 5 }
  requestAnimationFrame(frame)
}

// Offline progress on start and when coming back to the tab.
function catchUp() {
  const r = G.offline(state, now())
  if (r.seconds > 60) hud.away(r, save)
}
catchUp()
document.addEventListener('visibilitychange', () => {
  if (document.hidden) save()
  else catchUp()
})
window.addEventListener('pagehide', save)
hud.update(state, now())
requestAnimationFrame(frame)

// Test hook: lets automated checks read state without poking internals.
;(window as unknown as { deepStatic: unknown }).deepStatic = { state, world }
