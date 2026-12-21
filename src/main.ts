import './style.css'
import { GEM_RGB, spriteUrl } from './art'
import * as M from './core/mine'
import { frameStep } from './core/time'
import { fmt, fmtTime } from './format'
import { Renderer } from './render'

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

function update() {
  $('ore').textContent = fmt(Math.floor(m.ore))
  $('rate').textContent = `${fmt(M.perSec(m))} ore/s`
  $('gems').textContent = fmt(m.gems)
  $('gemword').textContent = m.gems === 1 ? 'gem' : 'gems'
  $('hint').hidden = m.gemsFound > 0 || !m.field.length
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
  const arrive = () => {
    img.remove()
    const pill = $('gempill')
    pill.classList.remove('pop'); void pill.offsetWidth; pill.classList.add('pop')
  }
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
  if (!p) { canvas.style.cursor = gemAt(e.clientX, e.clientY, false) ? 'pointer' : 'grab'; return }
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
    const g = gemAt(e.clientX, e.clientY, e.pointerType !== 'mouse')
    if (g) collect(g.id)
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
$('zhome').addEventListener('click', () => view.home())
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
    const g = M.tick(m, real)
    if (g) view.reveal(g.x, g.y, g.kind)
  }
  const dt = frameStep(t, last)
  last = t
  view.draw(dt, m.field, m.ore % 1)
  uiT -= dt
  if (uiT <= 0) { update(); uiT = 0.1 }
  saveT -= dt
  if (saveT <= 0) { save(); saveT = 5 }
}
$('away-ok').addEventListener('click', () => { $('away').hidden = true })
document.addEventListener('visibilitychange', () => { if (document.hidden) save() })
window.addEventListener('pagehide', save)

view.resize()
update()
requestAnimationFrame(frame)

;(window as unknown as { deepStatic: unknown }).deepStatic = { m, M, view, collect, update }
