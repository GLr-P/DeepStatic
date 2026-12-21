// The whole game state. Pure: no DOM, no drawing.
// Drill -> ore. Forge: ore -> bars. A runner carries bars to the jeweler. Jeweler: bar + gem -> ring, one per click. Customers buy rings.

export interface Gem { id: number; x: number; y: number; kind: number; age: number }
export type Place = 'drill' | Building
export type UpgradeId = 'motor' | 'bit' | 'scanner' | 'sensor' | 'heat' | 'moulds' | 'rack' | 'cut' | 'hands' | 'counter'
/** Bought with cash. Price = base x growth^level. */
export interface Upgrade { id: UpgradeId; at: Place; name: string; base: number; growth: number; max: number }
export const UPGRADES: Upgrade[] = [
  { id: 'motor', at: 'drill', name: 'Bigger motor', base: 50, growth: 1.6, max: 50 },
  { id: 'bit', at: 'drill', name: 'Harder bit', base: 40, growth: 1.6, max: 50 },
  { id: 'scanner', at: 'drill', name: 'Gem scanner', base: 100, growth: 1.8, max: 10 },
  { id: 'sensor', at: 'drill', name: 'Static sensor', base: 120, growth: 1.8, max: 10 },
  { id: 'heat', at: 'forge', name: 'Hotter furnace', base: 60, growth: 1.6, max: 12 },
  { id: 'moulds', at: 'forge', name: 'Tighter moulds', base: 100, growth: 2, max: 5 },
  { id: 'rack', at: 'forge', name: 'Bigger rack', base: 40, growth: 1.7, max: 10 },
  { id: 'cut', at: 'jeweler', name: 'Finer cut', base: 75, growth: 1.55, max: 50 },
  { id: 'hands', at: 'jeweler', name: 'Quicker hands', base: 60, growth: 1.6, max: 12 },
  { id: 'counter', at: 'jeweler', name: 'Longer counter', base: 50, growth: 1.7, max: 10 },
]
export type Building = 'forge' | 'jeweler'
/** leg: 'load' waits at the forge, 'go' carries a bar over, 'back' walks home. */
export interface Runner { x: number; leg: 'load' | 'go' | 'back' }
export interface Customer { id: number; x: number; look: number; ring: number; state: 'in' | 'wait' | 'out'; t: number }
export interface Mine {
  ore: number; gems: number; gemsFound: number; field: Gem[]; nextGem: number; nextId: number
  /** Static ore, the rare one: how much is held, and how much was ever dug up. */
  rare: number; rareFound: number
  money: number; sold: number; forge: boolean; jeweler: boolean
  /** Bars waiting at the forge and at the jeweler. */
  bars: number; stock: number
  /** Finished rings, by gem colour. */
  rings: number[]
  /** Seconds worked on the current bar / ring, or -1 when idle. */
  smelt: number; craft: number
  /** The jeweler makes rings by itself: bought, and switched on. */
  auto: boolean; autoOn: boolean
  runner: Runner; customers: Customer[]; nextCustomer: number
  /** Upgrade levels bought. */
  up: Record<UpgradeId, number>
}
export type Event = { type: 'gem'; gem: Gem } | { type: 'static' } | { type: 'bar' } | { type: 'drop' } | { type: 'ring'; kind: number } | { type: 'sale'; x: number; paid: number }

export const ORE_PER_SEC = 1
/** Ore for each click on the drill. */
export const ORE_PER_TAP = 1
/** Chance that a dug ore comes with a piece of static ore. */
export const STATIC_CHANCE = 0.01
export const STATIC_PRICE = 20
/** Ore sells in lots of this size, for a dollar each. */
export const ORE_LOT = 10
/** Ingots' worth of ore that selling leaves for the forge. */
export const KEEP_BARS = 5
/** Seconds between gems (random in this range). The first one comes quickly so new players see it. */
export const GEM_EVERY: [number, number] = [8, 18]
export const FIRST_GEM = 6
/** Gems wait until clicked; the drill stops finding more once this many are waiting. */
export const MAX_FIELD = 12
export const GEM_KINDS = 4
export const OFFLINE_CAP = 8 * 3600
/** Where gems can appear, in world pixels (y is depth): the whole underground, but the very first one is beside the drill. */
export const GEM_AREA = { x: 960, top: 34, bottom: 850 }
export const FIRST_AREA = { x: 92, top: 34, bottom: 150 }
/** Tells whether a spot is solid rock; the renderer knows where the caves are. */
export type Solid = (x: number, y: number) => boolean

export const BUILD_COST: Record<Building, number> = { forge: 10, jeweler: 10 }
/** Gems for a jeweler that works by itself. */
export const AUTO_COST = 50
export const BAR_ORE = 10
export const SMELT_SEC = 8
export const CRAFT_SEC = 6
export const RING_PRICE = 25
export const MAX_BARS = 5
export const MAX_STOCK = 3
export const MAX_RINGS = 6
export const CUSTOMER_EVERY: [number, number] = [4, 9]
export const LOOKS = 5
/** Spots along the street (world x). */
export const SPOT = { forge: 214, jeweler: 246, queue: [322, 341, 360], edge: 640 }
/** Seconds a customer looks at the ring before buying it. */
export const BROWSE_SEC = 1
const WALK = { runner: 24, customer: 30 }

export const newMine = (): Mine => ({
  ore: 0, gems: 0, gemsFound: 0, field: [], nextGem: FIRST_GEM, nextId: 1,
  rare: 0, rareFound: 0, money: 0, sold: 0, forge: false, jeweler: false, bars: 0, stock: 0, rings: [], smelt: -1, craft: -1,
  auto: false, autoOn: false,
  runner: { x: SPOT.forge, leg: 'load' }, customers: [], nextCustomer: 3,
  up: { motor: 0, bit: 0, scanner: 0, sensor: 0, heat: 0, moulds: 0, rack: 0, cut: 0, hands: 0, counter: 0 },
})
export const perSec = (m: Mine) => ORE_PER_SEC + m.up.motor
export const perTap = (m: Mine) => ORE_PER_TAP + m.up.bit
/** Gems turn up this many times faster. */
export const gemSpeed = (m: Mine) => 1 + 0.15 * m.up.scanner
export const staticChance = (m: Mine) => STATIC_CHANCE + 0.005 * m.up.sensor
export const barOre = (m: Mine) => BAR_ORE - m.up.moulds
export const smeltSec = (m: Mine) => SMELT_SEC * 0.87 ** m.up.heat
export const maxBars = (m: Mine) => MAX_BARS + 2 * m.up.rack
export const craftSec = (m: Mine) => CRAFT_SEC * 0.87 ** m.up.hands
export const ringPrice = (m: Mine) => RING_PRICE + 10 * m.up.cut
export const maxRings = (m: Mine) => MAX_RINGS + 2 * m.up.counter

const upgrade = (id: UpgradeId) => UPGRADES.find((u) => u.id === id)!
export const maxed = (m: Mine, id: UpgradeId) => m.up[id] >= upgrade(id).max
export const upgradeCost = (m: Mine, id: UpgradeId) => Math.round(upgrade(id).base * upgrade(id).growth ** m.up[id])
export function canUpgrade(m: Mine, id: UpgradeId): boolean {
  const at = upgrade(id).at
  return (at === 'drill' || m[at]) && !maxed(m, id) && m.money >= upgradeCost(m, id)
}
export function buyUpgrade(m: Mine, id: UpgradeId): boolean {
  if (!canUpgrade(m, id)) return false
  m.money -= upgradeCost(m, id)
  m.up[id]++
  return true
}

export function loadMine(raw: unknown): Mine {
  const m = newMine()
  if (!raw || typeof raw !== 'object') return m
  const r = raw as Record<string, unknown>
  const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d)
  m.ore = num(r.ore)
  m.gems = Math.floor(num(r.gems))
  m.gemsFound = Math.floor(num(r.gemsFound))
  m.nextGem = Math.min(GEM_EVERY[1], num(r.nextGem, FIRST_GEM))
  m.rare = Math.floor(num(r.rare))
  m.rareFound = Math.floor(num(r.rareFound))
  m.money = num(r.money)
  m.sold = Math.floor(num(r.sold))
  m.forge = r.forge === true
  m.jeweler = r.jeweler === true
  m.auto = r.auto === true
  m.autoOn = m.auto && r.autoOn === true
  const up = (r.up ?? {}) as Record<string, unknown>
  for (const u of UPGRADES) m.up[u.id] = Math.min(u.max, Math.floor(num(up[u.id])))
  m.bars = Math.min(maxBars(m), Math.floor(num(r.bars)))
  // a bar in the runner's hands arrives while the game is closed
  const carried = (r.runner as Runner | undefined)?.leg === 'go' ? 1 : 0
  m.stock = Math.min(MAX_STOCK, Math.floor(num(r.stock)) + carried)
  m.rings = (Array.isArray(r.rings) ? r.rings.slice(0, maxRings(m)) : []).map((k) => Math.floor(num(k)) % GEM_KINDS)
  m.smelt = num(r.smelt, -1)
  m.craft = num(r.craft, -1)
  for (const g of Array.isArray(r.field) ? r.field.slice(0, MAX_FIELD) : []) {
    if (g && Number.isFinite(g.x) && Number.isFinite(g.y)) {
      m.field.push({ id: m.nextId++, x: g.x, y: g.y, kind: Math.floor(num(g.kind)) % GEM_KINDS, age: 9 })
    }
  }
  return m
}

function placeGem(m: Mine, rnd: () => number, solid: Solid): Gem | null {
  const area = m.gemsFound || m.field.length ? GEM_AREA : FIRST_AREA
  for (let i = 0; i < 60; i++) {
    const x = Math.round((rnd() * 2 - 1) * area.x), y = Math.round(area.top + rnd() * (area.bottom - area.top))
    if (solid(x, y) && m.field.every((g) => Math.hypot(g.x - x, g.y - y) > 60)) return { id: m.nextId++, x, y, kind: Math.floor(rnd() * GEM_KINDS), age: 0 }
  }
  return null
}

/** Advance the game. Returns what happened, for effects. */
/** Add ore, and now and then static ore with it. Returns how many pieces of static ore came up. */
function dig(m: Mine, ore: number, rnd: () => number): number {
  const due = ore * staticChance(m), n = Math.floor(due) + (rnd() < due % 1 ? 1 : 0)
  m.ore += ore; m.rare += n; m.rareFound += n
  return n
}
export function tick(m: Mine, dt: number, rnd: () => number = Math.random, solid: Solid = () => true): Event[] {
  const ev: Event[] = []
  if (dig(m, perSec(m) * dt, rnd)) ev.push({ type: 'static' })
  work(m, dt, rnd, ev)
  for (const g of m.field) g.age += dt
  if (m.field.length < MAX_FIELD && (m.nextGem -= dt * gemSpeed(m)) <= 0) {
    m.nextGem = GEM_EVERY[0] + rnd() * (GEM_EVERY[1] - GEM_EVERY[0])
    const gem = placeGem(m, rnd, solid)
    if (gem) { m.field.push(gem); ev.push({ type: 'gem', gem }) }
  }
  return ev
}

export const canBuild = (m: Mine, b: Building) => !m[b] && m.gems >= BUILD_COST[b]
export function build(m: Mine, b: Building): boolean {
  if (!canBuild(m, b)) return false
  m.gems -= BUILD_COST[b]
  m[b] = true
  return true
}

/** Move toward a target; true once there. */
function walk(o: { x: number }, to: number, step: number) {
  const d = to - o.x
  o.x = Math.abs(d) <= step ? to : o.x + Math.sign(d) * step
  return o.x === to
}

function work(m: Mine, dt: number, rnd: () => number, ev: Event[]) {
  if (m.forge) {
    if (m.smelt < 0 && m.bars < maxBars(m) && m.ore >= barOre(m)) { m.ore -= barOre(m); m.smelt = 0 }
    if (m.smelt >= 0 && (m.smelt += dt) >= smeltSec(m)) { m.smelt = -1; m.bars++; ev.push({ type: 'bar' }) }
  }
  if (m.forge && m.jeweler) {
    const r = m.runner
    if (r.leg === 'load') { if (m.bars > 0 && m.stock < MAX_STOCK) { m.bars--; r.leg = 'go' } }
    else if (r.leg === 'go') { if (walk(r, SPOT.jeweler, WALK.runner * dt)) { m.stock++; r.leg = 'back'; ev.push({ type: 'drop' }) } }
    else if (walk(r, SPOT.forge, WALK.runner * dt)) r.leg = 'load'
  }
  if (!m.jeweler) return
  if (m.craft >= 0 && (m.craft += dt) >= craftSec(m)) {
    m.craft = -1
    const kind = Math.floor(rnd() * GEM_KINDS)
    m.rings.push(kind)
    ev.push({ type: 'ring', kind })
  }
  if (m.autoOn) makeRing(m)
  // One customer per finished ring, so nobody waits for something that isn't there.
  const line = m.customers.filter((c) => c.state !== 'out')
  if (line.length < Math.min(m.rings.length, SPOT.queue.length)) {
    m.nextCustomer -= dt
    if (m.nextCustomer <= 0) {
      m.nextCustomer = CUSTOMER_EVERY[0] + rnd() * (CUSTOMER_EVERY[1] - CUSTOMER_EVERY[0])
      const c: Customer = { id: m.nextId++, x: SPOT.edge, look: Math.floor(rnd() * LOOKS), ring: m.rings[line.length], state: 'in', t: 0 }
      m.customers.push(c)
      line.push(c)
    }
  }
  line.forEach((c, i) => { c.state = walk(c, SPOT.queue[i], WALK.customer * dt) ? 'wait' : 'in' })
  // The first in line buys and leaves, then the rest step up.
  const c = line[0]
  if (c?.state === 'wait' && (c.t += dt) >= BROWSE_SEC) { const paid = sell(m, c); if (paid) ev.push({ type: 'sale', x: c.x, paid }) }
  for (const o of m.customers) if (o.state === 'out') walk(o, SPOT.edge, WALK.customer * dt)
  m.customers = m.customers.filter((c) => c.state !== 'out' || c.x < SPOT.edge)
}

/** What the jeweler is waiting for; 'ready' means a click starts a ring. */
export function jewelerState(m: Mine): 'busy' | 'full' | 'bar' | 'gem' | 'ready' {
  if (m.craft >= 0) return 'busy'
  if (m.rings.length >= maxRings(m)) return 'full'
  if (m.stock < 1) return 'bar'
  return m.gems < 1 ? 'gem' : 'ready'
}
/** Start one ring, using a bar and a gem. */
export function makeRing(m: Mine): boolean {
  if (!m.jeweler || jewelerState(m) !== 'ready') return false
  m.stock--; m.gems--; m.craft = 0
  return true
}

export function buyAuto(m: Mine): boolean {
  if (m.auto || !m.jeweler || m.gems < AUTO_COST) return false
  m.gems -= AUTO_COST
  m.auto = m.autoOn = true
  return true
}

export function tapDrill(m: Mine, rnd: () => number = Math.random) {
  const ore = perTap(m)
  return { ore, rare: dig(m, ore, rnd) }
}

/** Ore that can be sold: whole lots, after leaving some for the forge. */
export const keptOre = (m: Mine) => (m.forge ? KEEP_BARS * barOre(m) : 0)
export const extraOre = (m: Mine) => Math.max(0, Math.floor((m.ore - keptOre(m)) / ORE_LOT) * ORE_LOT)
export function sellOre(m: Mine): number {
  const n = extraOre(m), paid = n / ORE_LOT
  m.ore -= n; m.money += paid
  return paid
}
export function sellStatic(m: Mine): number {
  const paid = m.rare * STATIC_PRICE
  m.rare = 0; m.money += paid
  return paid
}

/** Sell a ring to the customer at the counter. Returns the price paid, or 0. */
function sell(m: Mine, c: Customer): number {
  const i = m.rings.indexOf(c.ring)
  if (i < 0) return 0
  m.rings.splice(i, 1)
  c.state = 'out'
  m.money += ringPrice(m)
  m.sold++
  return ringPrice(m)
}

export function collect(m: Mine, id: number): Gem | null {
  const i = m.field.findIndex((g) => g.id === id)
  if (i < 0) return null
  m.gems++
  m.gemsFound++
  return m.field.splice(i, 1)[0]
}

/** Time away: the drill keeps working for up to 8 hours, and the shops finish and sell what they had going. */
export function offline(m: Mine, seconds: number) {
  const s = Math.min(Math.max(0, seconds), OFFLINE_CAP)
  const ore = perSec(m) * s
  const before = m.money
  const rare = dig(m, ore, Math.random)
  if (m.forge) for (let t = 0; t < Math.min(s, 180); t += 0.25) work(m, 0.25, Math.random, [])
  return { seconds: s, ore, rare, money: m.money - before }
}
