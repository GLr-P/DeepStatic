// The mine clicker: tap for ore, buy upgrades with ore, dig deeper for richer layers. Pure: no DOM, no Three.js.

export interface UpgradeDef { id: string; name: string; text: string; base: number; tap: number; rate: number }
// Cost grows x1.15 per one owned. Owning 25 / 50 / 100 of one doubles its output each time.
export const UPGRADES: UpgradeDef[] = [
  { id: 'pick', name: 'Pickaxe', text: '+1 ore per tap', base: 15, tap: 1, rate: 0 },
  { id: 'miner', name: 'Miner', text: 'Digs 0.5 ore/s', base: 25, tap: 0, rate: 0.5 },
  { id: 'cart', name: 'Mine Cart', text: 'Hauls 4 ore/s', base: 300, tap: 0, rate: 4 },
  { id: 'lift', name: 'Ore Lift', text: 'Lifts 25 ore/s', base: 4000, tap: 0, rate: 25 },
  { id: 'drill', name: 'Drill Rig', text: 'Drills 160 ore/s', base: 55000, tap: 0, rate: 160 },
  { id: 'dig', name: 'Excavator', text: 'Digs 1,100 ore/s', base: 800000, tap: 0, rate: 1100 },
  { id: 'bore', name: 'Deep Bore', text: 'Bores 8,000 ore/s', base: 12e6, tap: 0, rate: 8000 },
  { id: 'core', name: 'Core Tap', text: 'Taps 60,000 ore/s', base: 2e8, tap: 0, rate: 60000 },
]
export const GROWTH = 1.15
export const LAYER_M = 100
/** Total ore mined to reach the bottom of layer n (n = 1, 2, ...). */
export const layerOre = (n: number) => 800 * 7 ** (n - 1)
/** Each layer reached makes all ore worth x1.5. */
export const LAYER_MULT = 1.5
export const LAYERS = ['Topsoil', 'Rebar Layer', 'Old Metro', 'Concrete Sea', 'Static Seam', 'Ferro Deep', 'The Choir', 'Black Glass', 'Core Static', 'Null Mantle']
export const layerName = (n: number) => LAYERS[n] ?? `Abyss ${n - LAYERS.length + 1}`

export interface Mine { ore: number; total: number; taps: number; owned: Record<string, number>; time: number }

export const newMine = (): Mine => ({ ore: 0, total: 0, taps: 0, owned: Object.fromEntries(UPGRADES.map((u) => [u.id, 0])), time: 0 })

export function loadMine(raw: unknown): Mine {
  const m = newMine()
  if (!raw || typeof raw !== 'object') return m
  const r = raw as Record<string, unknown>
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
  m.ore = num(r.ore); m.total = num(r.total); m.taps = num(r.taps); m.time = num(r.time)
  const o = (r.owned ?? {}) as Record<string, unknown>
  for (const u of UPGRADES) m.owned[u.id] = Math.floor(num(o[u.id]))
  return m
}

/** Layers fully dug through. */
export function layer(m: Mine): number {
  let n = 0
  while (m.total >= layerOre(n + 1)) n++
  return n
}
/** Depth in metres: 100 m per layer, filled in as ore is mined. */
export function depth(m: Mine): number {
  const n = layer(m)
  const lo = n === 0 ? 0 : layerOre(n)
  return (n + Math.min(1, (m.total - lo) / (layerOre(n + 1) - lo))) * LAYER_M
}

export const milestone = (owned: number) => 2 ** ((owned >= 25 ? 1 : 0) + (owned >= 50 ? 1 : 0) + (owned >= 100 ? 1 : 0))
export const mult = (m: Mine) => LAYER_MULT ** layer(m)

export function perTap(m: Mine): number {
  const u = UPGRADES[0]
  return (1 + u.tap * m.owned.pick * milestone(m.owned.pick)) * mult(m)
}
export function perSec(m: Mine): number {
  let r = 0
  for (const u of UPGRADES) r += u.rate * m.owned[u.id] * milestone(m.owned[u.id])
  return r * mult(m)
}
/** What one more of this upgrade adds (per tap or per second). */
export function gain(m: Mine, id: string): number {
  const u = UPGRADES.find((x) => x.id === id)!
  const n = m.owned[id]
  const step = (milestone(n + 1) * (n + 1) - milestone(n) * n) * mult(m)
  return (u.tap || u.rate) * step
}

export const cost = (m: Mine, id: string) => Math.ceil(UPGRADES.find((u) => u.id === id)!.base * GROWTH ** m.owned[id])

export function buy(m: Mine, id: string): boolean {
  const c = cost(m, id)
  if (m.ore < c) return false
  m.ore -= c
  m.owned[id]++
  return true
}

function add(m: Mine, n: number) {
  m.ore += n
  m.total += n
}

export function tap(m: Mine): number {
  const n = perTap(m)
  m.taps++
  add(m, n)
  return n
}

export function tick(m: Mine, dt: number) {
  m.time += dt
  add(m, perSec(m) * dt)
}

/** An upgrade is shown once you've owned it or had a quarter of its price. */
export const visible = (m: Mine, id: string, i: number) => i < 2 || m.owned[id] > 0 || m.total >= UPGRADES[i].base * 0.25

/** Offline: half speed, up to 8 hours. */
export function offline(m: Mine, seconds: number) {
  const t = Math.min(Math.max(0, seconds), 8 * 3600)
  const before = m.total
  const steps = 200
  for (let i = 0; i < steps; i++) tick(m, (t / steps) * 0.5)
  return { seconds: t, ore: m.total - before }
}
