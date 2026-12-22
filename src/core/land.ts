// The land left of the drill. Forester: trees -> wood. Farm: plots -> crops. Slaughterer: crops feed beasts -> meat, hide, bone.
// Everything runs by itself, slowly; clicking a tree, a ripe plot or a hungry beast helps along. Part of core/mine.ts.
import type { Event, Mine } from './mine'
import { mod } from './loot'
import { fx, gain, level, pace, roll, seek } from './skills'

/** cut is how far through the trunk is, 0 to 1. */
export interface Tree { grow: number; cut: number }
export interface Plot { k: number; t: number }
/** fed counts to 1, then it is ready; eat is seconds until the next bite; to is where it is wandering. */
export interface Beast { id: number; x: number; to: number; fed: number; eat: number }
export interface Land {
  wood: number; trees: Tree[]; cutter: { x: number; at: number }
  /** The forge burns wood to smelt faster: switched on, and whether the ingot in work got some. */
  fuelOn: boolean; fueled: boolean
  /** Crops held by kind, the kind to plant next, and whether the stand sells. */
  crops: number[]; sow: number; cropSell: boolean; plots: Plot[]; farmer: { x: number; at: number; t: number }
  /** carve is seconds worked on a beast, or -1. */
  meat: number; hide: number; bone: number; meatSell: boolean; pen: Beast[]; nextBeast: number; carve: number
}

export const TREE_X = [-238, -266, -294]
export const PLOT_X = [-336, -358, -380, -402]
export const PEN = { l: -694, r: -630 }
export const HOME = { cutter: -200, farmer: -420 }
/** Wood comes at about what the forge's fuel and the wooden goods use. */
export const WOOD_PER_TREE = 1
export const GROW_SEC = 36
export const CHOP_SEC = 8
/** Clicks to fell a grown tree by hand. */
export const TAPS_PER_TREE = 4
/** A fuelled ingot takes this share of the usual time, for one wood. */
export const FUEL = 0.6
/** sec to ripen, price for one, feed is how much of a meal it makes. */
export const CROPS = [
  { name: 'Glowcap', sec: 15, get: 2, price: 4, feed: 1, lv: 1 },
  { name: 'Lantern root', sec: 35, get: 3, price: 8, feed: 2, lv: 10 },
  { name: 'Void melon', sec: 80, get: 4, price: 18, feed: 4, lv: 25 },
]
/** The stand sells crops in baskets, and leaves some of each kind for the beasts. */
export const BASKET = 5
export const KEEP_CROPS = 10
export const REAP_SEC = 1.5
/** Feed that makes a beast ready, seconds between bites, and between new arrivals. */
export const FEED = 6
export const BITE_SEC = 4
export const BEAST_SEC = 12
export const CARVE_SEC = 8
export const MEAT_PRICE = 24
/** What one beast gives. */
export const CUT = { meat: 3, hide: 2, bone: 2 }

export const newLand = (): Land => ({
  wood: 0, trees: TREE_X.map(() => ({ grow: 1, cut: 0 })), cutter: { x: HOME.cutter, at: -1 }, fuelOn: false, fueled: false,
  crops: CROPS.map(() => 0), sow: 0, cropSell: true, plots: PLOT_X.map(() => ({ k: 0, t: 0 })), farmer: { x: HOME.farmer, at: -1, t: 0 },
  meat: 0, hide: 0, bone: 0, meatSell: true, pen: [], nextBeast: 1, carve: -1,
})
export const growSec = (m: Mine) => GROW_SEC * 0.87 ** m.up.roots / pace(m, 'forester')
export const chopSec = (m: Mine) => CHOP_SEC * 0.87 ** m.up.saw / pace(m, 'forester')
/** Room for wood: grows with the shed and with Forestry, so the big builds can be paid for. */
export const maxWood = (m: Mine) => Math.floor((30 + 15 * m.up.shed + 3 * (level(m, 'forester') - 1)) * (1 + mod(m, 'store')))
export const ripeSec = (m: Mine, k: number) => CROPS[k].sec * 0.87 ** m.up.soil / pace(m, 'farm')
export const cropGet = (m: Mine, k: number) => CROPS[k].get + m.up.seed
export const maxCrops = (m: Mine) => Math.floor((25 + 15 * m.up.silo) * (1 + mod(m, 'store')))
export const maxPen = (m: Mine) => 2 + m.up.pen
export const carveSec = (m: Mine) => CARVE_SEC * 0.87 ** m.up.blade / pace(m, 'butcher')
export const maxMeat = (m: Mine) => Math.floor((12 + 6 * m.up.cold) * (1 + mod(m, 'store')))
/** Room for hide, and for bone. */
export const maxHide = (m: Mine) => Math.floor((20 + 10 * m.up.cold) * (1 + mod(m, 'store')))
/** Farming level opens each crop. */
export const cropOpen = (m: Mine, k: number) => level(m, 'farm') >= CROPS[k].lv
export const cropPrice = (m: Mine, k: number) => Math.round(CROPS[k].price * (1 + fx(m, 'farm', 'price') + mod(m, 'price')))
export const meatPrice = (m: Mine) => Math.round(MEAT_PRICE * (1 + fx(m, 'butcher', 'price') + mod(m, 'price')))
export const ripe = (m: Mine, i: number) => m.plots[i].t >= ripeSec(m, m.plots[i].k)

export function loadLand(m: Mine, r: Record<string, unknown>) {
  const num = (v: unknown, top: number, d = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(top, v) : d)
  const list = (v: unknown) => (Array.isArray(v) ? v : []) as Record<string, unknown>[]
  m.wood = Math.floor(num(r.wood, maxWood(m)))
  m.trees = m.trees.map((t, i) => { const q = list(r.trees)[i]; return q ? { grow: num(q.grow, 1), cut: num(q.cut, 0.99) } : t })
  m.fuelOn = r.fuelOn === true
  m.fueled = r.fueled === true
  m.crops = m.crops.map((_, k) => Math.floor(num((r.crops as unknown[] | undefined)?.[k], maxCrops(m))))
  m.sow = Math.floor(num(r.sow, CROPS.length - 1))
  m.cropSell = r.cropSell !== false
  m.plots = m.plots.map((p, i) => { const q = list(r.plots)[i]; return q ? { k: Math.floor(num(q.k, CROPS.length - 1)), t: num(q.t, 1e4) } : p })
  m.meat = Math.floor(num(r.meat, maxMeat(m)))
  m.hide = Math.floor(num(r.hide, maxHide(m)))
  m.bone = Math.floor(num(r.bone, maxHide(m)))
  m.meatSell = r.meatSell !== false
  m.pen = list(r.pen).slice(0, maxPen(m)).map((q) => ({ id: m.nextId++, x: PEN.l + 20, to: PEN.l + 20, fed: num(q.fed, 1), eat: 1 }))
  m.nextBeast = num(r.nextBeast, BEAST_SEC, 1)
  m.carve = num(r.carve, CARVE_SEC, -1)
}

/** Move toward a target; true once there. */
function walk(o: { x: number }, to: number, step: number) {
  const d = to - o.x
  o.x = Math.abs(d) <= step ? to : o.x + Math.sign(d) * step
  return o.x === to
}
/** The nearest of the spots that pass, or -1. */
const nearest = (x: number, at: number[], ok: (i: number) => boolean) => at.reduce((b, q, i) => (ok(i) && (b < 0 || Math.abs(q - x) < Math.abs(at[b] - x)) ? i : b), -1)

function hack(m: Mine, i: number, k: number, ev: Event[]) {
  const t = m.trees[i]
  if ((t.cut += k) < 1 - 1e-9) return
  t.cut = t.grow = 0
  const n = Math.min(WOOD_PER_TREE, maxWood(m) - m.wood)
  const extra = roll(fx(m, 'forester', 'double')) ? Math.min(WOOD_PER_TREE, maxWood(m) - m.wood - n) : 0
  m.wood += n + extra; m.st.wood += n + extra
  gain(m, 'forester', n * 5, ev)
  seek(m, 'forester', 1, Math.random, ev)
  ev.push({ type: 'wood', x: TREE_X[i], n })
}
/** A click on a tree. */
export function tapTree(m: Mine, i: number): Event[] | null {
  if (!m.forester || m.trees[i].grow < 1 || m.wood >= maxWood(m)) return null
  const ev: Event[] = []
  hack(m, i, 1 / TAPS_PER_TREE, ev)
  return ev
}
/** Bring in a ripe plot and plant the chosen crop. */
export function reap(m: Mine, i: number): Event[] | null {
  const p = m.plots[i]
  if (!m.farm || !ripe(m, i) || m.crops[p.k] >= maxCrops(m)) return null
  const k = p.k, n = Math.min(cropGet(m, k) * (roll(fx(m, 'farm', 'double')) ? 2 : 1), maxCrops(m) - m.crops[k])
  m.crops[k] += n; m.st.crops += n
  m.plots[i] = { k: m.sow, t: 0 }
  const ev: Event[] = [{ type: 'crop', x: PLOT_X[i], k, n }]
  gain(m, 'farm', (n * CROPS[k].sec) / (CROPS[k].get * 2), ev)
  seek(m, 'farm', 1, Math.random, ev)
  return ev
}
/** Give a beast a bite of the plainest crop there is. */
export function feed(m: Mine, b: Beast): boolean {
  const k = m.crops.findIndex((n) => n > 0)
  if (b.fed >= 1 || k < 0) return false
  m.crops[k]--
  b.fed = Math.min(1, b.fed + CROPS[k].feed / FEED + 1e-9)
  b.eat = BITE_SEC
  return true
}
/** Baskets the stand can sell now, by kind. */
export const baskets = (m: Mine) => (!m.cropSell ? [] : m.crops.flatMap((n, k) => Array<number>(Math.max(0, Math.floor((n - (m.butcher ? KEEP_CROPS : 0)) / BASKET))).fill(k)))

export function workLand(m: Mine, dt: number, rnd: () => number, ev: Event[]) {
  if (m.forester) {
    for (const t of m.trees) t.grow = Math.min(1, t.grow + dt / growSec(m))
    const c = m.cutter
    if (c.at < 0 || m.trees[c.at].grow < 1) c.at = nearest(c.x, TREE_X, (i) => m.trees[i].grow >= 1)
    if (m.wood >= maxWood(m)) c.at = -1
    if (c.at < 0) walk(c, HOME.cutter, 20 * dt)
    else if (walk(c, TREE_X[c.at] + 13, 20 * dt)) hack(m, c.at, dt / chopSec(m), ev)
  }
  if (m.farm) {
    for (const p of m.plots) p.t += dt
    const f = m.farmer, can = (i: number) => ripe(m, i) && m.crops[m.plots[i].k] < maxCrops(m)
    if (f.at < 0 || !can(f.at)) { f.at = nearest(f.x, PLOT_X, can); f.t = 0 }
    if (f.at < 0) walk(f, HOME.farmer, 22 * dt)
    else if (walk(f, PLOT_X[f.at] - 9, 22 * dt) && (f.t += dt * pace(m, 'farm')) >= REAP_SEC) { ev.push(...(reap(m, f.at) ?? [])); f.at = -1 }
  }
  if (m.butcher) {
    const sp = pace(m, 'butcher')
    if (m.pen.length < maxPen(m) && (m.nextBeast -= dt * sp) <= 0) {
      m.nextBeast = BEAST_SEC
      m.pen.push({ id: m.nextId++, x: PEN.r, to: PEN.r - 20, fed: 0, eat: 2 })
    }
    const next = m.carve < 0 && m.meat < maxMeat(m) ? m.pen.find((b) => b.fed >= 1) : undefined
    for (const b of m.pen) {
      if (b === next) continue
      if (walk(b, b.to, 7 * dt) && rnd() < dt * 0.4) b.to = PEN.l + 6 + rnd() * (PEN.r - PEN.l - 6)
      if (b.fed < 1 && (b.eat -= dt * sp) <= 0) feed(m, b)
    }
    if (next && walk(next, PEN.l, 14 * dt)) { m.pen.splice(m.pen.indexOf(next), 1); m.carve = 0 }
    if (m.carve >= 0 && (m.carve += dt) >= carveSec(m)) {
      m.carve = -1
      const n = Math.min(CUT.meat * (roll(fx(m, 'butcher', 'double'), rnd) ? 2 : 1), maxMeat(m) - m.meat)
      m.meat += n; m.st.meat += n; m.st.beasts++
      gain(m, 'butcher', 15, ev)
      seek(m, 'butcher', 1, rnd, ev)
      m.hide = Math.min(maxHide(m), m.hide + CUT.hide)
      m.bone = Math.min(maxHide(m), m.bone + CUT.bone)
      ev.push({ type: 'meat', n })
    }
  }
}
