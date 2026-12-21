import * as C from './content'
import * as M from './meta'
import { next } from './rng'

// One cycle of the base: stations, stock, Cores, raids progress. Pure: no DOM, no Three.js.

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
  /** Next raid tier to fight this cycle. */
  raidTier: number
  rng: number
  /** Smoothed per-second flows for the interface (not saved). */
  flow: Record<C.Res | 'money', number>
  /** How much of each converter's capacity was used last tick, 0..1 (not saved). */
  use: { smelter: number; workshop: number }
}

const zeroRes = (): Record<C.Res, number> => ({ ore: 0, wood: 0, bars: 0, parts: 0 })

export function newGame(meta: M.Meta, seed = Date.now()): Game {
  const levels = {} as Record<C.StationId, number>
  const paused = {} as Record<C.StationId, boolean>
  for (const s of C.STATIONS) {
    levels[s.id] = s.start > 0 ? Math.max(s.start, M.prefabLevel(meta)) : 0
    paused[s.id] = false
  }
  return {
    time: 0, money: M.startMoney(meta), earned: 0, depth: 0, levels, paused,
    stock: zeroRes(), sell: { ore: true, wood: true, bars: true, parts: true },
    cores: [], relics: [], pendingPicks: 0, offer: null, rerollsUsed: 0, shards: 0, decodes: 0,
    armory: { guns: 0, feed: 0, turrets: 0, plating: 0 }, raidTier: 1, rng: seed >>> 0,
    flow: { ore: 0, wood: 0, bars: 0, parts: 0, money: 0 }, use: { smelter: 0, workshop: 0 },
  }
}

const SAVED: (keyof Game)[] = ['time', 'money', 'earned', 'depth', 'levels', 'paused', 'stock', 'sell', 'cores', 'relics', 'pendingPicks', 'offer', 'rerollsUsed', 'shards', 'decodes', 'armory', 'raidTier', 'rng']
export const serializeGame = (g: Game) => Object.fromEntries(SAVED.map((k) => [k, g[k]]))

export function loadGame(raw: unknown, meta: M.Meta): Game | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const g = newGame(meta, 1)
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
  return g
}

// ------------------------------------------------------------------ stats

export const stratumOf = (depth: number) => Math.floor(depth / C.STRATUM_M)

export function tagCounts(cores: string[]): Record<C.Tag, number> {
  const out = { kinetic: 0, heat: 0, growth: 0, arc: 0, swarm: 0, void: 0 }
  for (const id of cores) for (const t of C.coreDef(id)?.tags ?? []) out[t]++
  return out
}

export function computeStats(meta: M.Meta, g: Game): C.Stats {
  const s = C.baseStats()
  const counts = tagCounts(g.cores)
  const ctx: C.Ctx = { st: stratumOf(g.depth), minutes: g.time / 60, counts, levels: g.levels }
  // Blueprint tree
  s.allPct += 0.2 * M.lvl(meta, 'output')
  s.sellPct += 0.15 * M.lvl(meta, 'prices')
  s.drillPct += 0.2 * M.lvl(meta, 'drill')
  s.rerolls += M.lvl(meta, 'spares')
  s.choices += M.lvl(meta, 'survey')
  s.offlineMult += 0.25 * M.lvl(meta, 'night')
  s.offlineCap += 4 * 3600 * M.lvl(meta, 'night')
  // Station levels
  const L = g.levels
  const lv = (id: C.StationId) => (L[id] > 0 ? 1.15 ** (L[id] - 1) : 0)
  s.oreRate *= lv('mine')
  s.drillSpeed *= L.drill > 0 ? 1.15 ** (L.drill - 1) : 0
  s.woodRate *= lv('forestry')
  s.smeltRate *= lv('smelter')
  s.craftRate *= lv('workshop')
  s.sellMult *= 1.1 ** L.market
  // Operators
  for (const id of C.STATION_IDS) {
    const op = M.operatorOn(meta, id)
    if (!op) continue
    const m = C.operatorMult(op, id)
    if (id === 'mine') s.oreRate *= m
    else if (id === 'drill') s.drillSpeed *= m
    else if (id === 'forestry') s.woodRate *= m
    else if (id === 'smelter') s.smeltRate *= m
    else if (id === 'workshop') s.craftRate *= m
    else s.sellMult *= 1 + (m - 1) / 2
  }
  // Cores, synergies, relics, armory
  for (const id of g.cores) C.coreDef(id)?.apply(s, ctx)
  for (const t of C.TAG_LIST) for (const syn of C.SYNERGY[t]) if (counts[t] >= syn.at) syn.apply(s, ctx)
  for (const id of g.relics) C.relicDef(id)?.apply(s)
  for (const a of C.ARMORY) a.apply(s, g.armory[a.id])
  s.allPct += 0.04 * s.drones
  // Apply the stacking percentages once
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
  // The drill slows per stratum; step across boundaries so hardness applies per layer.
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
  // Smelter: ore → bars
  const smeltCap = g.paused.smelter ? 0 : s.smeltRate * dt
  const bars = Math.min(smeltCap, g.stock.ore / s.orePerBar)
  g.stock.ore -= bars * s.orePerBar
  g.stock.bars += bars
  got.bars = bars
  g.use.smelter = smeltCap > 0 ? bars / smeltCap : 0
  // Workshop: 2 bars + 3 wood → part
  const craftCap = g.paused.workshop ? 0 : s.craftRate * dt
  const parts = Math.min(craftCap, g.stock.bars / 2, g.stock.wood / 3)
  g.stock.bars -= parts * 2
  g.stock.wood -= parts * 3
  g.stock.parts += parts
  got.parts = parts
  g.use.workshop = craftCap > 0 ? parts / craftCap : 0
  // Market: sell what is set to sell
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
export function offline(g: Game, meta: M.Meta, seconds: number) {
  const s0 = computeStats(meta, g)
  const t = Math.min(Math.max(0, seconds), s0.offlineCap)
  const money0 = g.money
  const depth0 = g.depth
  const steps = Math.min(4000, Math.max(1, Math.ceil(t / 5)))
  const dt = (t / steps) * s0.offlineMult
  for (let i = 0; i < steps; i++) tick(g, i % 50 === 0 ? computeStats(meta, g) : s0, dt)
  return { seconds: t, money: g.money - money0, depth: g.depth - depth0 }
}

// ------------------------------------------------------------------ buying

export function stationCost(g: Game, id: C.StationId) {
  return C.stationCost(id, g.levels[id])
}

export function buyStation(g: Game, meta: M.Meta, id: C.StationId): boolean {
  const cost = stationCost(g, id)
  if (g.money < cost) return false
  g.money -= cost
  g.levels[id] = g.levels[id] === 0 ? Math.max(1, M.prefabLevel(meta)) : g.levels[id] + 1
  return true
}

export type BuyMode = 1 | 10 | 'max'

/** How many levels a buy button buys and what it costs (for 'max': as many as affordable, at least 1). */
export function bulk(g: Game, meta: M.Meta, id: C.StationId, mode: BuyMode): { n: number; cost: number } {
  let level = g.levels[id]
  let cost = 0
  let n = 0
  const want = mode === 'max' ? 1000 : mode
  while (n < want) {
    const c = C.stationCost(id, level)
    if (mode === 'max' && n > 0 && cost + c > g.money) break
    cost += c
    n++
    level = level === 0 ? Math.max(1, M.prefabLevel(meta)) : level + 1
  }
  return { n, cost }
}

export function buyBulk(g: Game, meta: M.Meta, id: C.StationId, mode: BuyMode): number {
  const { n, cost } = bulk(g, meta, id, mode)
  if (g.money < cost) return 0
  for (let i = 0; i < n; i++) buyStation(g, meta, id)
  return n
}

export const armoryMaxed =(g: Game, id: C.ArmoryId) => {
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

function corePool(g: Game, meta: M.Meta): C.CoreDef[] {
  const tags = M.unlockedTags(meta)
  return C.CORES.filter((c) => {
    if (!c.tags.every((t) => tags.includes(t))) return false
    const owned = g.cores.includes(c.id)
    if (c.needs) return !owned && c.needs.every((n) => g.cores.includes(n))
    const copies = g.cores.filter((x) => x === c.id).length
    if (copies >= (c.rarity === 'common' ? 3 : c.rarity === 'rare' ? 2 : 1)) return false
    return true
  })
}

function rollOffer(g: Game, meta: M.Meta, s: C.Stats): string[] {
  const pool = corePool(g, meta)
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

export function currentOffer(g: Game, meta: M.Meta, s: C.Stats): string[] | null {
  if (g.pendingPicks <= 0) return null
  if (!g.offer) g.offer = rollOffer(g, meta, s)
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

export function reroll(g: Game, meta: M.Meta, s: C.Stats): boolean {
  if (g.rerollsUsed >= s.rerolls || g.pendingPicks <= 0) return false
  g.rerollsUsed++
  g.offer = rollOffer(g, meta, s)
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

// ------------------------------------------------------------------ raid rewards and Collapse

export interface RaidReward { money: number; shards: number; relic?: string; operators: string[]; first: boolean }

export function raidReward(g: Game, meta: M.Meta, s: C.Stats, tier: number, won: boolean): RaidReward {
  const out: RaidReward = { money: 0, shards: 0, operators: [], first: false }
  if (!won) return out
  out.first = tier >= g.raidTier
  const income = Math.max(g.flow.money, 1)
  out.money = income * 30 * s.raidReward * (out.first ? 1 : 0.25)
  out.shards = out.first ? Math.round((tier % C.SEAL_EVERY === 0 ? 2 : 1) * s.shardMult) : 0
  if (out.first && tier % C.SEAL_EVERY === 0) {
    const free = C.RELICS.filter((r) => !g.relics.includes(r.id))
    if (free.length) out.relic = free[Math.floor(next(g) * free.length)].id
  }
  if (tier > meta.raidBest) for (const op of C.OPERATORS) if (op.unlockTier <= tier && !meta.operators.includes(op.id)) out.operators.push(op.id)
  return out
}

export function applyRaidReward(g: Game, meta: M.Meta, tier: number, r: RaidReward) {
  g.money += r.money
  g.earned += r.money
  g.shards += r.shards
  if (r.relic) g.relics.push(r.relic)
  if (r.first) g.raidTier = tier + 1
  meta.raidBest = Math.max(meta.raidBest, tier)
  for (const op of r.operators) if (!meta.operators.includes(op)) { meta.operators.push(op); meta.assign[op] = null }
}

export const canCollapse = (g: Game) => g.depth >= C.COLLAPSE_DEPTH

export function blueprintsFor(meta: M.Meta, g: Game): number {
  const st = stratumOf(g.depth)
  if (st < C.COLLAPSE_DEPTH / C.STRATUM_M) return 0
  return Math.floor(((st * st) / 5 + (g.raidTier - 1) * 0.5) * (1 + 0.25 * M.lvl(meta, 'archive')))
}

export function collapse(meta: M.Meta, g: Game): { bp: number; game: Game } {
  const bp = blueprintsFor(meta, g)
  meta.blueprints += bp
  meta.totalBlueprints += bp
  meta.collapses++
  meta.bestDepth = Math.max(meta.bestDepth, g.depth)
  return { bp, game: newGame(meta) }
}
