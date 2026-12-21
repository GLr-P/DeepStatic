import * as C from './content'
import { next } from './rng'

// The whole game state: stations, stock, Cores, raids, operators. Endless (no prestige). Pure: no DOM, no Three.js.

export interface Game {
  time: number
  money: number
  earned: number
  depth: number
  levels: Record<C.StationId, number>
  paused: Record<C.StationId, boolean>
  stock: Record<C.Res, number>
  sell: Record<C.Res, boolean>
  cores: string[]
  relics: string[]
  pendingPicks: number
  offer: string[] | null
  rerollsUsed: number
  shards: number
  decodes: number
  armory: Record<C.ArmoryId, number>
  /** Next raid tier to fight. */
  raidTier: number
  /** Operators found in raids and the station each one works at. */
  operators: string[]
  assign: Record<string, C.StationId | null>
  skills: Record<string, number>
  rng: number
  /** Smoothed per-second flows for the interface (not saved). */
  flow: Record<C.Res | 'money', number>
  /** How much of each converter's capacity was used last tick, 0..1 (not saved). */
  use: { smelter: number; workshop: number }
}

const zeroRes = (): Record<C.Res, number> => ({ ore: 0, wood: 0, bars: 0, parts: 0 })

export function newGame(seed = Date.now()): Game {
  const levels = {} as Record<C.StationId, number>
  const paused = {} as Record<C.StationId, boolean>
  for (const s of C.STATIONS) {
    levels[s.id] = 1
    paused[s.id] = false
  }
  return {
    time: 0, money: 0, earned: 0, depth: 0, levels, paused,
    stock: zeroRes(), sell: { ore: false, wood: false, bars: false, parts: false },
    cores: [], relics: [], pendingPicks: 0, offer: null, rerollsUsed: 0, shards: 0, decodes: 0,
    armory: { guns: 0, feed: 0, turrets: 0, plating: 0 }, raidTier: 1, operators: [], assign: {}, skills: {}, rng: seed >>> 0,
    flow: { ore: 0, wood: 0, bars: 0, parts: 0, money: 0 }, use: { smelter: 0, workshop: 0 },
  }
}

const SAVED: (keyof Game)[] = ['time', 'money', 'earned', 'depth', 'levels', 'paused', 'stock', 'sell', 'cores', 'relics', 'pendingPicks', 'offer', 'rerollsUsed', 'shards', 'decodes', 'armory', 'raidTier', 'operators', 'assign', 'skills', 'rng']
export const serializeGame = (g: Game) => Object.fromEntries(SAVED.map((k) => [k, g[k]]))

export function loadGame(raw: unknown): Game | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const g = newGame(1)
  const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  g.time = num(r.time); g.money = num(r.money); g.earned = num(r.earned); g.depth = Math.max(0, num(r.depth))
  g.pendingPicks = Math.max(0, Math.floor(num(r.pendingPicks))); g.rerollsUsed = num(r.rerollsUsed); g.shards = num(r.shards); g.decodes = num(r.decodes)
  g.raidTier = Math.max(1, Math.floor(num(r.raidTier, 1))); g.rng = num(r.rng, 7) >>> 0
  const rec = <K extends string, V>(src: unknown, keys: readonly K[], dst: Record<K, V>, ok: (v: unknown) => v is V) => {
    if (src && typeof src === 'object') for (const k of keys) { const v = (src as Record<string, unknown>)[k]; if (ok(v)) dst[k] = v }
  }
  const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
  const isBool = (v: unknown): v is boolean => typeof v === 'boolean'
  rec(r.levels, C.STATION_IDS, g.levels, isNum)
  rec(r.paused, C.STATION_IDS, g.paused, isBool)
  rec(r.stock, C.RES_LIST, g.stock, isNum)
  rec(r.sell, C.RES_LIST, g.sell, isBool)
  rec(r.armory, C.ARMORY_IDS, g.armory, isNum)
  if (Array.isArray(r.cores)) g.cores = r.cores.filter((c): c is string => typeof c === 'string' && !!C.coreDef(c))
  if (Array.isArray(r.relics)) g.relics = r.relics.filter((c): c is string => typeof c === 'string' && !!C.relicDef(c))
  if (Array.isArray(r.offer) && r.offer.every((c) => typeof c === 'string' && C.coreDef(c))) g.offer = r.offer as string[]
  if (Array.isArray(r.operators)) g.operators = r.operators.filter((o): o is string => typeof o === 'string' && !!C.operatorDef(o))
  if (r.skills && typeof r.skills === 'object') for (const sk of C.SKILLS) g.skills[sk.id] = Math.min(sk.max, Math.floor(num((r.skills as Record<string, unknown>)[sk.id])))
  const a = r.assign && typeof r.assign === 'object' ? (r.assign as Record<string, unknown>) : {}
  for (const op of g.operators) g.assign[op] = typeof a[op] === 'string' && C.STATION_IDS.includes(a[op] as C.StationId) ? (a[op] as C.StationId) : null
  return g
}

// ------------------------------------------------------------------ stats

export const stratumOf = (depth: number) => Math.floor(depth / C.STRATUM_M)

export function tagCounts(cores: string[]): Record<C.Tag, number> {
  const out = { kinetic: 0, heat: 0, growth: 0, arc: 0, swarm: 0, void: 0 }
  for (const id of cores) for (const t of C.coreDef(id)?.tags ?? []) out[t]++
  return out
}

export function unlockedTags(g: Game): C.Tag[] {
  const st = stratumOf(g.depth)
  return C.TAG_LIST.filter((t) => (C.TAG_UNLOCK[t] ?? 0) <= st)
}

/** Assign an operator to a station (or null). One operator per station. */
export function assignOperator(g: Game, op: string, station: C.StationId | null) {
  if (!g.operators.includes(op)) return
  if (station) for (const k of Object.keys(g.assign)) if (g.assign[k] === station) g.assign[k] = null
  g.assign[op] = station
}

export function operatorOn(g: Game, station: C.StationId): C.OperatorDef | undefined {
  for (const op of g.operators) if (g.assign[op] === station) return C.operatorDef(op)
  return undefined
}

export function computeStats(g: Game): C.Stats {
  const s = C.baseStats()
  const counts = tagCounts(g.cores)
  const ctx: C.Ctx = { st: stratumOf(g.depth), minutes: g.time / 60, counts, levels: g.levels }
  const L = g.levels
  const lv = (id: C.StationId) => (L[id] > 0 ? 1.15 ** (L[id] - 1) : 0)
  s.oreRate *= lv('mine')
  s.drillSpeed *= lv('drill')
  s.woodRate *= lv('forestry')
  s.smeltRate *= lv('smelter')
  s.craftRate *= lv('workshop')
  s.sellMult *= 1.05 ** L.market
  for (const id of C.STATION_IDS) {
    const op = operatorOn(g, id)
    if (!op) continue
    const m = C.operatorMult(op, id)
    if (id === 'mine') s.oreRate *= m
    else if (id === 'drill') s.drillSpeed *= m
    else if (id === 'forestry') s.woodRate *= m
    else if (id === 'smelter') s.smeltRate *= m
    else if (id === 'workshop') s.craftRate *= m
    else s.sellMult *= 1 + (m - 1) / 2
  }
  for (const id of g.cores) C.coreDef(id)?.apply(s, ctx)
  for (const t of C.TAG_LIST) for (const syn of C.SYNERGY[t]) if (counts[t] >= syn.at) syn.apply(s, ctx)
  for (const id of g.relics) C.relicDef(id)?.apply(s)
  for (const a of C.ARMORY) a.apply(s, g.armory[a.id])
  for (const sk of C.SKILLS) if (g.skills[sk.id]) sk.apply(s, g.skills[sk.id])
  s.allPct += 0.04 * s.drones
  const all = 1 + s.allPct
  s.oreRate *= (1 + s.orePct) * all
  s.woodRate *= (1 + s.woodPct) * all
  s.smeltRate *= (1 + s.smeltPct) * all
  s.craftRate *= (1 + s.craftPct) * all
  s.drillSpeed *= 1 + s.drillPct
  s.sellMult *= 1 + s.sellPct
  s.dmg *= 1 + s.dmgPct
  s.orePerBar = Math.max(1.5, s.orePerBar)
  s.crit = Math.min(0.75, s.crit)
  return s
}

/** Sell price of one unit right now. */
export function price(g: Game, s: C.Stats, r: C.Res): number {
  const gr = C.grade(stratumOf(g.depth))
  const base = r === 'ore' ? s.oreValue * gr : r === 'wood' ? s.woodValue * Math.sqrt(gr) : r === 'bars' ? s.barValue * s.oreValue * gr : s.partValue * gr
  return base * s.sellMult
}

export const drillRate = (g: Game, s: C.Stats) => s.drillSpeed / C.hardness(stratumOf(g.depth))

// ------------------------------------------------------------------ simulation

export function tick(g: Game, s: C.Stats, dt: number) {
  if (dt <= 0) return
  g.time += dt
  const before = stratumOf(g.depth)
  let left = dt
  while (left > 0) {
    const st = stratumOf(g.depth)
    const v = s.drillSpeed / C.hardness(st)
    if (v <= 0) break
    const toNext = ((st + 1) * C.STRATUM_M - g.depth) / v
    const step = Math.min(left, toNext + 1e-9)
    g.depth += v * step
    left -= step
  }
  const after = stratumOf(g.depth)
  if (after > before) g.pendingPicks += after - before

  const got = zeroRes()
  got.ore = s.oreRate * dt
  got.wood = s.woodRate * dt
  g.stock.ore += got.ore
  g.stock.wood += got.wood
  const smeltCap = g.paused.smelter ? 0 : s.smeltRate * dt
  const bars = Math.min(smeltCap, g.stock.ore / s.orePerBar)
  g.stock.ore -= bars * s.orePerBar
  g.stock.bars += bars
  got.bars = bars
  g.use.smelter = smeltCap > 0 ? bars / smeltCap : 0
  const craftCap = g.paused.workshop ? 0 : s.craftRate * dt
  const parts = Math.min(craftCap, g.stock.bars / 2, g.stock.wood / 3)
  g.stock.bars -= parts * 2
  g.stock.wood -= parts * 3
  g.stock.parts += parts
  got.parts = parts
  g.use.workshop = craftCap > 0 ? parts / craftCap : 0
  let cash = 0
  for (const r of C.RES_LIST) {
    if (!g.sell[r] || g.stock[r] <= 0) continue
    cash += g.stock[r] * price(g, s, r)
    g.stock[r] = 0
  }
  g.money += cash
  g.earned += cash
  const k = Math.min(1, dt / 3)
  for (const r of C.RES_LIST) g.flow[r] += (got[r] / dt - g.flow[r]) * k
  g.flow.money += (cash / dt - g.flow.money) * k
}

/** Progress while the game was closed, at the offline rate. */
export function offline(g: Game, seconds: number) {
  const s0 = computeStats(g)
  const t = Math.min(Math.max(0, seconds), s0.offlineCap)
  const money0 = g.money
  const depth0 = g.depth
  const steps = Math.min(4000, Math.max(1, Math.ceil(t / 5)))
  const dt = (t / steps) * s0.offlineMult
  for (let i = 0; i < steps; i++) tick(g, i % 50 === 0 ? computeStats(g) : s0, dt)
  return { seconds: t, money: g.money - money0, depth: g.depth - depth0 }
}

// ------------------------------------------------------------------ buying

export const stationCost = (g: Game, id: C.StationId) => C.stationCost(id, g.levels[id])
const have = (g: Game, k: C.Pay) => (k === 'money' ? g.money : g.stock[k])
export const canAfford = (g: Game, c: C.Cost) => (Object.entries(c) as [C.Pay, number][]).every(([k, v]) => have(g, k) >= v)
export function pay(g: Game, c: C.Cost) {
  for (const [k, v] of Object.entries(c) as [C.Pay, number][]) { if (k === 'money') g.money -= v; else g.stock[k] -= v }
}
const addCost = (a: C.Cost, b: C.Cost) => { for (const [k, v] of Object.entries(b) as [C.Pay, number][]) a[k] = (a[k] ?? 0) + v }

export function buyStation(g: Game, id: C.StationId): boolean {
  const cost = stationCost(g, id)
  if (!canAfford(g, cost)) return false
  pay(g, cost)
  g.levels[id]++
  return true
}

export const skillLevel = (g: Game, id: string) => g.skills[id] ?? 0
export function skillState(g: Game, id: string): 'max' | 'locked' | 'open' {
  const d = C.skillDef(id)!
  if (skillLevel(g, id) >= d.max) return 'max'
  if (d.req && skillLevel(g, d.req[0]) < d.req[1]) return 'locked'
  return 'open'
}
export function buySkill(g: Game, id: string): boolean {
  if (skillState(g, id) !== 'open') return false
  const cost = C.skillCost(id, skillLevel(g, id))
  if (!canAfford(g, cost)) return false
  pay(g, cost)
  g.skills[id] = skillLevel(g, id) + 1
  return true
}

export type BuyMode = 1 | 10 | 'max'

/** How many levels a buy button buys and what it costs (for 'max': as many as affordable, at least 1). */
export function bulk(g: Game, id: C.StationId, mode: BuyMode): { n: number; cost: C.Cost } {
  let level = g.levels[id]
  const cost: C.Cost = {}
  let n = 0
  const want = mode === 'max' ? 200 : mode
  while (n < want) {
    const c = C.stationCost(id, level)
    if (mode === 'max' && n > 0) { const t = { ...cost }; addCost(t, c); if (!canAfford(g, t)) break }
    addCost(cost, c)
    n++
    level++
  }
  return { n, cost }
}

export function buyBulk(g: Game, id: C.StationId, mode: BuyMode): number {
  const { n, cost } = bulk(g, id, mode)
  if (!canAfford(g, cost)) return 0
  for (let i = 0; i < n; i++) buyStation(g, id)
  return n
}

export const armoryMaxed = (g: Game, id: C.ArmoryId) => {
  const d = C.ARMORY.find((a) => a.id === id)!
  return d.max !== undefined && g.armory[id] >= d.max
}

export function buyArmory(g: Game, id: C.ArmoryId): boolean {
  const cost = C.armoryCost(id, g.armory[id])
  if (armoryMaxed(g, id) || g.stock.parts < cost) return false
  g.stock.parts -= cost
  g.armory[id]++
  return true
}

// ------------------------------------------------------------------ Core picks

function corePool(g: Game): C.CoreDef[] {
  const tags = unlockedTags(g)
  return C.CORES.filter((c) => {
    if (!c.tags.every((t) => tags.includes(t))) return false
    const owned = g.cores.includes(c.id)
    if (c.needs) return !owned && c.needs.every((n) => g.cores.includes(n))
    const copies = g.cores.filter((x) => x === c.id).length
    return copies < (c.rarity === 'common' ? 3 : c.rarity === 'rare' ? 2 : 1)
  })
}

function rollOffer(g: Game, s: C.Stats): string[] {
  const pool = corePool(g)
  const out: string[] = []
  while (out.length < s.choices && out.length < pool.length) {
    const left = pool.filter((c) => !out.includes(c.id))
    const total = left.reduce((a, c) => a + C.RARITY[c.rarity].weight, 0)
    let roll = next(g) * total
    for (const c of left) {
      if ((roll -= C.RARITY[c.rarity].weight) <= 0) { out.push(c.id); break }
    }
  }
  return out
}

export function currentOffer(g: Game, s: C.Stats): string[] | null {
  if (g.pendingPicks <= 0) return null
  if (!g.offer) g.offer = rollOffer(g, s)
  return g.offer
}

export function choose(g: Game, i: number): boolean {
  const id = g.offer?.[i]
  if (!id || g.pendingPicks <= 0) return false
  g.cores.push(id)
  g.pendingPicks--
  g.offer = null
  return true
}

/** Rerolls refill: one more every 5 strata on top of the base. */
export const rerollsLeft = (g: Game, s: C.Stats) => s.rerolls + Math.floor(stratumOf(g.depth) / 5) - g.rerollsUsed

export function reroll(g: Game, s: C.Stats): boolean {
  if (rerollsLeft(g, s) <= 0 || g.pendingPicks <= 0) return false
  g.rerollsUsed++
  g.offer = rollOffer(g, s)
  return true
}

/** Spend shards on an extra Core pick. */
export const decodeCost = (g: Game) => C.SHARDS_PER_PICK + 2 * g.decodes

export function decode(g: Game): boolean {
  if (g.shards < decodeCost(g)) return false
  g.shards -= decodeCost(g)
  g.decodes++
  g.pendingPicks++
  return true
}

// ------------------------------------------------------------------ raid rewards

export interface RaidReward { money: number; shards: number; relic?: string; operators: string[]; first: boolean }

export function raidReward(g: Game, s: C.Stats, tier: number, won: boolean): RaidReward {
  const out: RaidReward = { money: 0, shards: 0, operators: [], first: false }
  if (!won) return out
  out.first = tier >= g.raidTier
  out.money = 40 * 1.3 ** tier * s.raidReward * (out.first ? 1 : 0.25)
  out.shards = out.first ? Math.round((tier % C.SEAL_EVERY === 0 ? 2 : 1) * s.shardMult) : 0
  if (out.first && tier % C.SEAL_EVERY === 0) {
    const free = C.RELICS.filter((r) => !g.relics.includes(r.id))
    if (free.length) out.relic = free[Math.floor(next(g) * free.length)].id
  }
  if (out.first) for (const op of C.OPERATORS) if (op.unlockTier <= tier && !g.operators.includes(op.id)) out.operators.push(op.id)
  return out
}

export function applyRaidReward(g: Game, tier: number, r: RaidReward) {
  g.money += r.money
  g.earned += r.money
  g.shards += r.shards
  if (r.relic) g.relics.push(r.relic)
  if (r.first) g.raidTier = tier + 1
  for (const op of r.operators) if (!g.operators.includes(op)) { g.operators.push(op); g.assign[op] = null }
}
