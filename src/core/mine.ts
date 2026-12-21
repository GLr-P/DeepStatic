// The whole game state. Pure: no DOM, no drawing.
// Drill -> ore (one vein at a time). Forge: ore -> bars, one metal at a time. A runner carries gold bars to the jeweler:
// bar + gem -> ring, one per click. The weaponsmith makes tools and weapons to order, to sell or to keep. Customers buy.
// Upgrades are few and capped: the game grows sideways (more to make and do), not by ever bigger numbers.

export interface Gem { id: number; x: number; y: number; kind: number; age: number }
export type Place = 'drill' | Building
export type UpgradeId = 'motor' | 'bit' | 'scanner' | 'sensor' | 'heat' | 'moulds' | 'rack' | 'cut' | 'hands' | 'counter' | 'anvil' | 'temper' | 'stand'
/** Bought with cash. Price = base x growth^level. */
export interface Upgrade { id: UpgradeId; at: Place; name: string; base: number; growth: number; max: number }
export const UPGRADES: Upgrade[] = [
  { id: 'motor', at: 'drill', name: 'Bigger motor', base: 50, growth: 1.6, max: 5 },
  { id: 'bit', at: 'drill', name: 'Harder bit', base: 40, growth: 1.6, max: 5 },
  { id: 'scanner', at: 'drill', name: 'Gem scanner', base: 100, growth: 1.8, max: 4 },
  { id: 'sensor', at: 'drill', name: 'Static sensor', base: 120, growth: 1.8, max: 4 },
  { id: 'heat', at: 'forge', name: 'Hotter furnace', base: 60, growth: 1.6, max: 5 },
  { id: 'moulds', at: 'forge', name: 'Tighter moulds', base: 100, growth: 2, max: 4 },
  { id: 'rack', at: 'forge', name: 'Bigger rack', base: 40, growth: 1.7, max: 3 },
  { id: 'cut', at: 'jeweler', name: 'Finer cut', base: 75, growth: 1.55, max: 5 },
  { id: 'hands', at: 'jeweler', name: 'Quicker hands', base: 60, growth: 1.6, max: 5 },
  { id: 'counter', at: 'jeweler', name: 'Longer counter', base: 50, growth: 1.7, max: 3 },
  { id: 'anvil', at: 'armory', name: 'Faster assembly', base: 150, growth: 1.6, max: 5 },
  { id: 'temper', at: 'armory', name: 'Better temper', base: 200, growth: 1.7, max: 5 },
  { id: 'stand', at: 'armory', name: 'Wider rack', base: 120, growth: 1.8, max: 3 },
]
export type Building = 'forge' | 'jeweler' | 'armory'
export type Shop = 'jeweler' | 'armory'
export const BUILDINGS: Building[] = ['forge', 'jeweler', 'armory']

/** The four metals. Rarer ones dig and smelt slower. cash and gems open the vein, in this order. */
export interface Metal { name: string; rate: number; smelt: number; lot: number; cash: number; gems: number }
export const METALS: Metal[] = [
  { name: 'Gold', rate: 1, smelt: 1, lot: 1, cash: 0, gems: 0 },
  { name: 'Iron', rate: 0.8, smelt: 1.2, lot: 2, cash: 150, gems: 0 },
  { name: 'Viridium', rate: 0.5, smelt: 1.5, lot: 4, cash: 600, gems: 10 },
  { name: 'Umbrite', rate: 0.3, smelt: 2, lot: 8, cash: 1500, gems: 20 },
]
/** What the weaponsmith makes. bars follows METALS; rare is static ore. */
export interface Gear { name: string; kind: 'Tool' | 'Weapon'; bars: number[]; gems: number; rare: number; price: number }
export const GEAR: Gear[] = [
  { name: 'Drift pick', kind: 'Tool', bars: [0, 2, 0, 0], gems: 0, rare: 0, price: 60 },
  { name: 'Split blade', kind: 'Weapon', bars: [0, 3, 0, 0], gems: 1, rare: 0, price: 110 },
  { name: 'Glow hook', kind: 'Tool', bars: [0, 1, 2, 0], gems: 0, rare: 0, price: 150 },
  { name: 'Halo', kind: 'Weapon', bars: [2, 0, 2, 0], gems: 1, rare: 0, price: 210 },
  { name: 'Void lance', kind: 'Weapon', bars: [0, 1, 0, 3], gems: 2, rare: 0, price: 380 },
  { name: 'Static maul', kind: 'Tool', bars: [0, 0, 1, 2], gems: 0, rare: 3, price: 420 },
]
/** An order being made. t counts from the moment the robot leaves. */
export interface Job { gear: number; keep: boolean; t: number }
/** leg: 'load' waits at the forge, 'go' carries a bar over, 'back' walks home. */
export interface Runner { x: number; leg: 'load' | 'go' | 'back' }
export interface Customer { id: number; x: number; look: number; shop: Shop; item: number; state: 'in' | 'wait' | 'out'; t: number }
/** Lifetime counts for the stats page. */
export const COUNTS = ['time', 'taps', 'dug', 'smelted', 'rings', 'gear', 'gearSold', 'earned'] as const
export type Count = (typeof COUNTS)[number]
export interface Mine {
  st: Record<Count, number>
  /** Buildings that have shown up, so they can be built. */
  seen: Record<Building, boolean>
  /** Ore held, by metal; the vein being dug, and how many veins are open. */
  ore: number[]; vein: number; veins: number
  gems: number; gemsFound: number; field: Gem[]; nextGem: number; nextId: number
  /** Static ore, the rare one: how much is held, and how much was ever dug up. */
  rare: number; rareFound: number
  money: number; sold: number; forge: boolean; jeweler: boolean; armory: boolean
  /** Bars waiting at the forge, by metal, and gold bars at the jeweler. */
  bars: number[]; stock: number
  /** The metal to smelt next, and the one in the furnace now. */
  melt: number; hot: number
  /** Finished rings, by gem colour. */
  rings: number[]
  /** Seconds worked on the current bar / ring, or -1 when idle. */
  smelt: number; craft: number
  /** The jeweler makes rings by itself: bought, and switched on. */
  auto: boolean; autoOn: boolean
  /** The weaponsmith: the order in work, things on the rack for sale, and how many of each you kept. */
  job: Job | null; goods: number[]; own: number[]
  runner: Runner; customers: Customer[]; next: Record<Shop, number>
  /** Upgrade levels bought. */
  up: Record<UpgradeId, number>
}
export type Event = { type: 'seen'; building: Building } | { type: 'gem'; gem: Gem } | { type: 'static' } | { type: 'bar' } | { type: 'drop' } | { type: 'ring'; kind: number } | { type: 'gear'; gear: number; keep: boolean } | { type: 'sale'; x: number; paid: number }

export const ORE_PER_SEC = 1
/** Ore for each click on the drill. */
export const ORE_PER_TAP = 1
/** Chance that a dug ore comes with a piece of static ore. */
export const STATIC_CHANCE = 0.01
export const STATIC_PRICE = 20
/** Ore sells in lots of this size, for each metal's `lot` price. */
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

/** Gems, and ingots of any metal. The forge is the only source of ingots, so it can't cost any. */
export const BUILD_COST: Record<Building, { gems: number; bars: number }> = { forge: { gems: 5, bars: 0 }, jeweler: { gems: 5, bars: 5 }, armory: { gems: 5, bars: 5 } }
/** What makes each building show up. */
export const SHOWS_AT = { dug: 20, smelted: 5, gems: 5, money: 500 }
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
/** The robot's trip for an order's ingots, then the making itself (seconds). */
export const FETCH_SEC = 9
export const GEAR_SEC = 12
export const MAX_GOODS = 3
/** Spots along the street (world x). */
export const SPOT = { forge: 214, jeweler: 246, queue: { jeweler: [322, 341, 360], armory: [518, 537, 556] }, edge: 690 }
/** Seconds a customer looks at the ring before buying it. */
export const BROWSE_SEC = 1
const WALK = { runner: 24, customer: 34 }

export const newMine = (): Mine => ({
  st: { time: 0, taps: 0, dug: 0, smelted: 0, rings: 0, gear: 0, gearSold: 0, earned: 0 },
  seen: { forge: false, jeweler: false, armory: false },
  ore: [0, 0, 0, 0], vein: 0, veins: 1, gems: 0, gemsFound: 0, field: [], nextGem: FIRST_GEM, nextId: 1,
  rare: 0, rareFound: 0, money: 0, sold: 0, forge: false, jeweler: false, armory: false, bars: [0, 0, 0, 0], melt: 0, hot: 0, stock: 0, rings: [], smelt: -1, craft: -1,
  auto: false, autoOn: false,
  runner: { x: SPOT.forge, leg: 'load' }, customers: [], next: { jeweler: 3, armory: 3 },
  job: null, goods: [], own: GEAR.map(() => 0),
  up: { motor: 0, bit: 0, scanner: 0, sensor: 0, heat: 0, moulds: 0, rack: 0, cut: 0, hands: 0, counter: 0, anvil: 0, temper: 0, stand: 0 },
})
export const perSec = (m: Mine) => (ORE_PER_SEC + m.up.motor) * METALS[m.vein].rate
export const perTap = (m: Mine) => ORE_PER_TAP + m.up.bit
/** Gems turn up this many times faster. */
export const gemSpeed = (m: Mine) => 1 + 0.15 * m.up.scanner
export const staticChance = (m: Mine) => STATIC_CHANCE + 0.005 * m.up.sensor
export const barOre = (m: Mine) => BAR_ORE - m.up.moulds
/** Seconds for one bar: of the metal in the furnace, or the one chosen next. */
export const smeltSec = (m: Mine) => SMELT_SEC * METALS[m.smelt < 0 ? m.melt : m.hot].smelt * 0.87 ** m.up.heat
export const maxBars = (m: Mine) => MAX_BARS + 2 * m.up.rack
export const craftSec = (m: Mine) => CRAFT_SEC * 0.87 ** m.up.hands
export const ringPrice = (m: Mine) => RING_PRICE + 5 * m.up.cut
export const maxRings = (m: Mine) => MAX_RINGS + 2 * m.up.counter
export const gearSec = (m: Mine) => GEAR_SEC * 0.87 ** m.up.anvil
export const gearPrice = (m: Mine, g: number) => Math.round(GEAR[g].price * (1 + 0.1 * m.up.temper))
export const maxGoods = (m: Mine) => MAX_GOODS + m.up.stand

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
  // one number each before there were four metals
  const each = (v: unknown, top = Infinity) => METALS.map((_, i) => Math.min(top, num(Array.isArray(v) ? v[i] : i ? 0 : v)))
  m.ore = each(r.ore)
  m.veins = Math.min(METALS.length, Math.max(1, Math.floor(num(r.veins, 1))))
  m.vein = Math.min(m.veins - 1, Math.floor(num(r.vein)))
  m.melt = Math.min(m.veins - 1, Math.floor(num(r.melt)))
  m.hot = Math.min(m.veins - 1, Math.floor(num(r.hot)))
  m.gems = Math.floor(num(r.gems))
  for (const k of COUNTS) m.st[k] = num((r.st as Record<string, unknown> | undefined)?.[k])
  m.gemsFound = Math.floor(num(r.gemsFound))
  m.nextGem = Math.min(GEM_EVERY[1], num(r.nextGem, FIRST_GEM))
  m.rare = Math.floor(num(r.rare))
  m.rareFound = Math.floor(num(r.rareFound))
  m.money = num(r.money)
  m.sold = Math.floor(num(r.sold))
  m.forge = r.forge === true
  m.jeweler = r.jeweler === true
  m.armory = r.armory === true
  for (const b of BUILDINGS) m.seen[b] = m[b] || (r.seen as Record<string, unknown> | undefined)?.[b] === true
  m.auto = r.auto === true
  m.autoOn = m.auto && r.autoOn === true
  const up = (r.up ?? {}) as Record<string, unknown>
  for (const u of UPGRADES) {
    const had = Math.min(50, Math.floor(num(up[u.id])))
    m.up[u.id] = Math.min(u.max, had)
    // levels above the cap, from before there were caps, are paid back
    for (let l = u.max; l < had; l++) m.money += Math.round(u.base * u.growth ** l)
  }
  m.goods = (Array.isArray(r.goods) ? r.goods.slice(0, maxGoods(m)) : []).map((k) => Math.floor(num(k)) % GEAR.length)
  m.own = GEAR.map((_, i) => Math.floor(num(Array.isArray(r.own) ? r.own[i] : 0)))
  const job = r.job as Job | null | undefined
  if (m.armory && job && GEAR[job.gear]) m.job = { gear: job.gear, keep: job.keep === true, t: num(job.t) }
  m.bars = each(r.bars, maxBars(m)).map(Math.floor)
  if (!r.st) { m.st.dug = m.ore.reduce((a, n) => a + n, 0); m.st.smelted = m.bars.reduce((a, n) => a + n, 0) + m.sold } // saves from before the counts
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
  m.st.dug += ore
  m.ore[m.vein] += ore; m.rare += n; m.rareFound += n
  return n
}
export function tick(m: Mine, dt: number, rnd: () => number = Math.random, solid: Solid = () => true): Event[] {
  const ev: Event[] = []
  m.st.time += dt
  if (dig(m, perSec(m) * dt, rnd)) ev.push({ type: 'static' })
  work(m, dt, rnd, ev)
  reveal(m, ev)
  for (const g of m.field) g.age += dt
  if (m.field.length < MAX_FIELD && (m.nextGem -= dt * gemSpeed(m)) <= 0) {
    m.nextGem = GEM_EVERY[0] + rnd() * (GEM_EVERY[1] - GEM_EVERY[0])
    const gem = placeGem(m, rnd, solid)
    if (gem) { m.field.push(gem); ev.push({ type: 'gem', gem }) }
  }
  return ev
}

/** Buildings show up one after another, and stay once they have. */
function reveal(m: Mine, ev: Event[]) {
  const at = SHOWS_AT
  const due: Record<Building, boolean> = {
    forge: m.st.dug >= at.dug,
    jeweler: m.forge && m.st.smelted >= at.smelted && m.gemsFound >= at.gems,
    armory: m.jeweler && m.money >= at.money,
  }
  for (const b of BUILDINGS) if (due[b] && !m.seen[b]) { m.seen[b] = true; ev.push({ type: 'seen', building: b }) }
}
export const allBars = (m: Mine) => m.bars.reduce((a, n) => a + n, 0)
export const offered = (m: Mine, b: Building) => !m[b] && m.seen[b]
export const canBuild = (m: Mine, b: Building) => offered(m, b) && m.gems >= BUILD_COST[b].gems && allBars(m) >= BUILD_COST[b].bars
export function build(m: Mine, b: Building): boolean {
  if (!canBuild(m, b)) return false
  m.gems -= BUILD_COST[b].gems
  // plainest metal first
  let due = BUILD_COST[b].bars
  m.bars = m.bars.map((n) => { const k = Math.min(n, due); due -= k; return n - k })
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
    const k = m.melt
    if (m.smelt < 0 && m.bars[k] < maxBars(m) && m.ore[k] >= barOre(m)) { m.ore[k] -= barOre(m); m.hot = k; m.smelt = 0 }
    if (m.smelt >= 0 && (m.smelt += dt) >= smeltSec(m)) { m.smelt = -1; m.bars[m.hot]++; m.st.smelted++; ev.push({ type: 'bar' }) }
  }
  if (m.forge && m.jeweler) {
    const r = m.runner
    if (r.leg === 'load') { if (m.bars[0] > 0 && m.stock < MAX_STOCK) { m.bars[0]--; r.leg = 'go' } }
    else if (r.leg === 'go') { if (walk(r, SPOT.jeweler, WALK.runner * dt)) { m.stock++; r.leg = 'back'; ev.push({ type: 'drop' }) } }
    else if (walk(r, SPOT.forge, WALK.runner * dt)) r.leg = 'load'
  }
  if (m.job && (m.job.t += dt) >= FETCH_SEC + gearSec(m)) {
    const { gear, keep } = m.job
    m.job = null
    m.st.gear++
    if (keep) m.own[gear]++; else m.goods.push(gear)
    ev.push({ type: 'gear', gear, keep })
  }
  if (m.armory) serve(m, 'armory', dt, rnd, ev)
  if (m.jeweler) {
    jewel(m, dt, rnd, ev)
    serve(m, 'jeweler', dt, rnd, ev)
  }
  for (const o of m.customers) if (o.state === 'out') walk(o, SPOT.edge, WALK.customer * dt)
  m.customers = m.customers.filter((c) => c.state !== 'out' || c.x < SPOT.edge)
}

function jewel(m: Mine, dt: number, rnd: () => number, ev: Event[]) {
  if (m.craft >= 0 && (m.craft += dt) >= craftSec(m)) {
    m.craft = -1
    const kind = Math.floor(rnd() * GEM_KINDS)
    m.rings.push(kind)
    m.st.rings++
    ev.push({ type: 'ring', kind })
  }
  if (m.autoOn) makeRing(m)
}

/** One shop's line of customers. */
function serve(m: Mine, shop: Shop, dt: number, rnd: () => number, ev: Event[]) {
  const items = shop === 'jeweler' ? m.rings : m.goods, spots = SPOT.queue[shop]
  // One customer per finished thing, so nobody waits for something that isn't there.
  const line = m.customers.filter((c) => c.shop === shop && c.state !== 'out')
  if (line.length < Math.min(items.length, spots.length)) {
    m.next[shop] -= dt
    if (m.next[shop] <= 0) {
      m.next[shop] = CUSTOMER_EVERY[0] + rnd() * (CUSTOMER_EVERY[1] - CUSTOMER_EVERY[0])
      const c: Customer = { id: m.nextId++, x: SPOT.edge, look: Math.floor(rnd() * LOOKS), shop, item: items[line.length], state: 'in', t: 0 }
      m.customers.push(c)
      line.push(c)
    }
  }
  line.forEach((c, i) => { c.state = walk(c, spots[i], WALK.customer * dt) ? 'wait' : 'in' })
  // The first in line buys and leaves, then the rest step up.
  const c = line[0]
  if (c?.state === 'wait' && (c.t += dt) >= BROWSE_SEC) { const paid = sell(m, c); if (paid) ev.push({ type: 'sale', x: c.x, paid }) }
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
  m.st.taps++
  return { ore, rare: dig(m, ore, rnd) }
}

/** Dig another vein, opening it first if it is the next closed one. */
export const canOpen = (m: Mine, k: number) => k === m.veins && m.money >= METALS[k].cash && m.gems >= METALS[k].gems
export function digVein(m: Mine, k: number): boolean {
  if (canOpen(m, k)) { m.money -= METALS[k].cash; m.gems -= METALS[k].gems; m.veins++ }
  if (k >= m.veins) return false
  m.vein = k
  return true
}
export function smeltNext(m: Mine, k: number): boolean {
  if (k >= m.veins) return false
  m.melt = k
  return true
}

/** Why an order can't start, or 'ok'. */
export function gearState(m: Mine, g: number, keep: boolean): 'ok' | 'busy' | 'full' | 'need' {
  const q = GEAR[g]
  if (m.job) return 'busy'
  if (!keep && m.goods.length >= maxGoods(m)) return 'full'
  return q.bars.every((n, i) => m.bars[i] >= n) && m.gems >= q.gems && m.rare >= q.rare ? 'ok' : 'need'
}
/** Order one tool or weapon, to sell or to keep. */
export function makeGear(m: Mine, g: number, keep: boolean): boolean {
  if (!m.armory || gearState(m, g, keep) !== 'ok') return false
  GEAR[g].bars.forEach((n, i) => { m.bars[i] -= n })
  m.gems -= GEAR[g].gems; m.rare -= GEAR[g].rare
  m.job = { gear: g, keep, t: 0 }
  return true
}

function earn(m: Mine, paid: number) { m.money += paid; m.st.earned += paid }

/** Ore that can be sold: whole lots, after leaving some for the forge. */
export const keptOre = (m: Mine) => (m.forge ? KEEP_BARS * barOre(m) : 0)
export const extraOre = (m: Mine) => m.ore.map((n) => Math.max(0, Math.floor((n - keptOre(m)) / ORE_LOT) * ORE_LOT))
export const extraPay = (m: Mine) => extraOre(m).reduce((sum, n, i) => sum + (n / ORE_LOT) * METALS[i].lot, 0)
export function sellOre(m: Mine): number {
  const paid = extraPay(m)
  extraOre(m).forEach((n, i) => { m.ore[i] -= n })
  earn(m, paid)
  return paid
}
export function sellStatic(m: Mine): number {
  const paid = m.rare * STATIC_PRICE
  m.rare = 0; earn(m, paid)
  return paid
}

/** Sell to the customer at the counter. Returns the price paid, or 0. */
function sell(m: Mine, c: Customer): number {
  const ring = c.shop === 'jeweler', items = ring ? m.rings : m.goods, i = items.indexOf(c.item)
  if (i < 0) return 0
  items.splice(i, 1)
  c.state = 'out'
  const paid = ring ? ringPrice(m) : gearPrice(m, c.item)
  earn(m, paid)
  if (ring) m.sold++; else m.st.gearSold++
  return paid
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
