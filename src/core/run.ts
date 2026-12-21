// One run ("descent"): pure simulation. No DOM and no Three.js, so tests and the balance bot can run it headless.
// Times are run seconds (run.time), so pausing (pick screen) simply stops the clock.
import * as C from './content'
import { lvl, startMoney, unlockedTags, type Meta } from './meta'
import { next } from './rng'
import { RIG_CENTER_Y, SEG, STRATUM_M, TURRET_SLOTS, stratumOf, veinAt } from './world'

export interface Enemy { id: number; type: C.EnemyId; x: number; y: number; hp: number; max: number; flash: number; boss: boolean; wob: number }

export type Ev =
  | { t: 'shot'; x1: number; y1: number; x2: number; y2: number; drone: boolean }
  | { t: 'arc'; pts: number[] }
  | { t: 'hit'; x: number; y: number; dmg: number; crit: boolean }
  | { t: 'kill'; x: number; y: number; type: C.EnemyId; money: number; popped: boolean }
  | { t: 'stratum'; st: number }
  | { t: 'boss'; st: number }
  | { t: 'bossDown'; money: number }
  | { t: 'vein'; seg: number; x: number; y: number; money: number; auto: boolean }
  | { t: 'tap'; money: number; crit: boolean; auto: boolean }
  | { t: 'shock'; r: number }
  | { t: 'rift'; pts: number[] }
  | { t: 'lightning'; pts: number[] }
  | { t: 'oc' }
  | { t: 'revive' }
  | { t: 'over' }

export interface Offer { kind: 'core' | 'relic'; ids: string[] }

export interface Run {
  v: 2
  rng: number
  rig: string
  time: number
  money: number
  earned: number
  depth: number
  hull: number
  hullMax: number
  levels: Record<C.UpgradeId, number>
  cores: string[]
  relics: string[]
  pendingCore: number
  pendingRelic: number
  offer: Offer | null
  rerollsUsed: number
  ocUntil: number
  ocReady: number
  bossStratum: number
  bossesBeaten: number
  kills: number
  mined: number[]
  revivesUsed: number
  combo: number
  lastTap: number
  /** Seconds spent in the current stratum: the Static gathers the longer you stay. */
  stratumTime: number
  over: boolean
  // Live only (rebuilt after loading).
  enemies: Enemy[]
  nextId: number
  spawnT: number
  turretT: number[]
  droneT: number[]
  riftT: number
  lightT: number
  autoTapT: number
  veinT: number
  sealT: number
  hurtT: number
  ev: Ev[]
}

const SAVED: (keyof Run)[] = ['v', 'rng', 'rig', 'time', 'money', 'earned', 'depth', 'hull', 'hullMax', 'levels', 'cores', 'relics', 'pendingCore', 'pendingRelic', 'offer', 'rerollsUsed', 'ocUntil', 'ocReady', 'bossStratum', 'bossesBeaten', 'kills', 'mined', 'revivesUsed', 'combo', 'lastTap', 'stratumTime', 'over']

function live(): Pick<Run, 'enemies' | 'nextId' | 'spawnT' | 'turretT' | 'droneT' | 'riftT' | 'lightT' | 'autoTapT' | 'veinT' | 'sealT' | 'hurtT' | 'ev'> {
  return { enemies: [], nextId: 1, spawnT: 2, turretT: [], droneT: [], riftT: 0, lightT: 0, autoTapT: 0, veinT: 0, sealT: 0, hurtT: 0, ev: [] }
}

export function newRun(meta: Meta, rigId: string, seed = (Math.random() * 2 ** 32) >>> 0): Run {
  const rig = C.rigDef(rigId)
  const r: Run = {
    v: 2, rng: seed, rig: rig.id, time: 0, money: startMoney(meta), earned: 0, depth: 0, hull: 0, hullMax: 0,
    levels: { drill: 0, value: 0, power: 0, rate: 0, hull: 0, tap: 0, cool: 0 },
    cores: [...rig.start], relics: [], pendingCore: 0, pendingRelic: 0, offer: null, rerollsUsed: 0,
    ocUntil: 0, ocReady: 0, bossStratum: 0, bossesBeaten: 0, kills: 0, mined: [], revivesUsed: 0, combo: 0, lastTap: -9, stratumTime: 0, over: false,
    ...live(),
  }
  const s = computeStats(meta, r)
  r.hull = r.hullMax = s.hullMax
  return r
}

export function serializeRun(r: Run): object {
  const o: Record<string, unknown> = {}
  for (const k of SAVED) o[k] = r[k]
  // A Seal is rebuilt on load, so remember only that one is active.
  return o
}

export function loadRun(raw: unknown): Run | null {
  if (!raw || typeof raw !== 'object' || (raw as Run).v !== 2) return null
  const o = raw as Run
  const r = { ...o, ...live() } as Run
  if (!Array.isArray(r.cores) || !Array.isArray(r.relics) || !Array.isArray(r.mined) || typeof r.levels !== 'object') return null
  r.cores = r.cores.filter((id) => C.coreDef(id))
  r.relics = r.relics.filter((id) => C.relicDef(id))
  for (const u of C.UPGRADES) r.levels[u.id] = Math.max(0, Math.floor(Number(r.levels[u.id]) || 0))
  if (r.bossStratum > 0) spawnSeal(r)
  return r
}

// ---------------------------------------------------------------- stats

export function tagCounts(cores: string[]): Record<C.Tag, number> {
  const out = { heat: 0, arc: 0, kinetic: 0, growth: 0, swarm: 0, void: 0 }
  for (const id of cores) for (const t of C.coreDef(id)?.tags ?? []) out[t]++
  return out
}

export function computeStats(meta: Meta, r: Run): C.Stats {
  const s = C.baseStats()
  for (const n of C.META) {
    const l = lvl(meta, n.id)
    if (l && n.apply) n.apply(s, l)
  }
  C.rigDef(r.rig).apply(s)
  for (const u of C.UPGRADES) u.apply(s, r.levels[u.id])
  for (const id of r.cores) C.coreDef(id)?.apply(s)
  const counts = tagCounts(r.cores)
  for (const t of C.TAG_LIST) for (const syn of C.SYNERGY[t]) if (counts[t] >= syn.at) syn.apply(s)
  for (const id of r.relics) C.relicDef(id)?.apply(s)
  s.drillSpeed *= 1 + s.drillPct
  s.turretRate *= 1 + s.ratePct
  s.tapMeters *= 1 + s.tapPct
  s.tapDmg *= 1 + s.tapPct
  s.hullMax *= Math.max(0.2, 1 + s.hullPct)
  s.droneDmg *= 1 + s.dronePct
  s.moneyMult *= 1 + s.moneyPct
  s.hullRegen = Math.max(0, s.hullRegen)
  s.critChance = Math.min(0.6, s.critChance)
  s.slow = Math.min(0.75, s.slow)
  s.arcChance = Math.min(1, s.arcChance)
  s.turretCount = Math.min(TURRET_SLOTS.length, Math.floor(s.turretCount))
  s.droneCount = Math.min(16, Math.floor(s.droneCount))
  // Keep the same hull fraction lost when max hull changes.
  if (r.hullMax > 0 && s.hullMax !== r.hullMax) r.hull = Math.max(1, Math.min(s.hullMax, r.hull + (s.hullMax - r.hullMax)))
  r.hullMax = s.hullMax
  return s
}

// ---------------------------------------------------------------- economy

export const isOverclocked = (r: Run) => r.time < r.ocUntil
export const valuePerMeter = (s: C.Stats, depth: number) => s.oreValue * s.moneyMult * 1.12 ** stratumOf(depth)
/** Deeper rock is harder: the drill slows unless you keep upgrading. */
export const hardness = (depth: number) => 1.15 ** stratumOf(depth)
export const growthMult = (r: Run, s: C.Stats) => Math.min(25, (1 + s.growthRate) ** (r.time / 30))
export const incomeMult = (r: Run, s: C.Stats) => growthMult(r, s) * (1 + r.combo)
export const metersPerSec = (r: Run, s: C.Stats) => (r.bossStratum ? 0 : (s.drillSpeed * (isOverclocked(r) ? s.ocMult : 1)) / hardness(r.depth))
export const incomePerSec = (r: Run, s: C.Stats) => metersPerSec(r, s) * valuePerMeter(s, r.depth) * incomeMult(r, s)
/** Income per second with the drill running normally (used for vein and offline payouts). */
export const baseIncome = (r: Run, s: C.Stats) => (s.drillSpeed / hardness(r.depth)) * valuePerMeter(s, r.depth) * incomeMult(r, s)
/** Spawn-rate multiplier from staying in one stratum (1x on arrival, 3x after 90s). */
export const pressure = (r: Run) => 1 + r.stratumTime / 45
export const nextSealDepth = (r: Run) => (r.bossesBeaten + 1) * C.BOSS_EVERY * STRATUM_M

function gain(r: Run, amount: number) {
  r.money += amount
  r.earned += amount
}

/** Dig up to `meters`; stops at the next Seal. Returns money earned. */
function dig(r: Run, s: C.Stats, meters: number): number {
  if (r.bossStratum) return 0
  const limit = nextSealDepth(r)
  meters = Math.max(0, Math.min(meters, limit - r.depth))
  const before = stratumOf(r.depth)
  const got = meters * valuePerMeter(s, r.depth + meters / 2) * incomeMult(r, s)
  r.depth += meters
  gain(r, got)
  const after = stratumOf(r.depth)
  for (let st = before + 1; st <= after; st++) {
    r.stratumTime = 0
    r.pendingCore++
    r.ev.push({ t: 'stratum', st })
  }
  if (r.depth >= limit - 1e-6) {
    r.depth = limit
    r.bossStratum = stratumOf(limit)
    spawnSeal(r)
    r.ev.push({ t: 'boss', st: r.bossStratum })
  }
  return got
}

// ---------------------------------------------------------------- enemies

function spawnSeal(r: Run) {
  if (r.enemies.some((e) => e.boss)) return
  const d = C.ENEMIES.seal
  const hp = d.hp * C.hpScale(r.bossStratum) * (1 + 0.25 * r.bossesBeaten)
  r.enemies.push({ id: r.nextId++, type: 'seal', x: 0, y: -r.depth - 2.8, hp, max: hp, flash: 0, boss: true, wob: 0 })
}

function spawn(r: Run, type: C.EnemyId) {
  const d = C.ENEMIES[type]
  const st = stratumOf(r.depth)
  const tip = -r.depth
  const below = !r.bossStratum && next(r) < 0.55
  const x = below ? (next(r) - 0.5) * 3 : (next(r) < 0.5 ? -1 : 1) * 2.3
  const y = below ? tip - 1.5 - next(r) * 5 : tip + 1 + next(r) * 10
  const hp = d.hp * C.hpScale(st) * (1 + r.stratumTime / 150)
  r.enemies.push({ id: r.nextId++, type, x, y, hp, max: hp, flash: 0, boss: false, wob: next(r) * 6 })
}

function pickType(r: Run): C.EnemyId {
  const st = stratumOf(r.depth)
  const pool = Object.values(C.ENEMIES).filter((e) => e.weight > 0 && e.from <= st)
  let roll = next(r) * pool.reduce((a, e) => a + e.weight, 0)
  for (const e of pool) if ((roll -= e.weight) <= 0) return e.id
  return 'mote'
}

const rigY = (r: Run) => -r.depth + RIG_CENTER_Y

function hurt(r: Run, s: C.Stats, amount: number) {
  r.hull -= amount * (1 - s.armor) * s.dmgTaken
  r.hurtT = 0.25
}

function damage(r: Run, s: C.Stats, e: Enemy, amount: number, source: 'gun' | 'drone' | 'tap' | 'other') {
  if (e.hp <= 0) return
  e.hp -= amount * (e.boss ? s.bossDmg : 1)
  e.flash = 0.12
  if (e.hp <= 0) kill(r, s, e, source, false)
}

function kill(r: Run, s: C.Stats, e: Enemy, source: string, popped: boolean) {
  e.hp = 0
  const d = C.ENEMIES[e.type]
  const money = popped ? 0 : d.reward * C.rewardScale(stratumOf(r.depth)) * s.moneyMult * s.killMult * growthMult(r, s)
  gain(r, money)
  if (!popped) r.kills++
  r.ev.push({ t: 'kill', x: e.x, y: e.y, type: e.type, money, popped })
  if (e.boss) {
    r.bossStratum = 0
    r.bossesBeaten++
    r.pendingRelic++
    r.ev.push({ t: 'bossDown', money })
  }
  if (source === 'drone' && s.droneExplode) {
    for (const o of near(r, e.x, e.y, 2.2, 6)) damage(r, s, o, s.droneDmg * s.power * s.dmgMult * 2, 'other')
  }
}

function near(r: Run, x: number, y: number, radius: number, max = 99, skip?: Set<number>): Enemy[] {
  return r.enemies
    .filter((e) => e.hp > 0 && !skip?.has(e.id) && Math.hypot(e.x - x, e.y - y) <= radius)
    .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
    .slice(0, max)
}

function nearest(r: Run, x: number, y: number, radius: number): Enemy | null {
  let best: Enemy | null = null
  let bd = radius
  for (const e of r.enemies) {
    if (e.hp <= 0) continue
    const d = Math.hypot(e.x - x, e.y - y)
    if (d <= bd) { bd = d; best = e }
  }
  return best
}

function fireTurret(r: Run, s: C.Stats, i: number, target: Enemy) {
  const [ox, oy] = TURRET_SLOTS[i]
  const x1 = ox
  const y1 = -r.depth + oy
  const dmg = s.turretDmg * s.power * s.dmgMult * (isOverclocked(r) ? s.ocDmg : 1)
  r.ev.push({ t: 'shot', x1, y1, x2: target.x, y2: target.y, drone: false })
  damage(r, s, target, dmg, 'gun')
  if (s.arcChance > 0 && next(r) < s.arcChance) {
    const hit = new Set([target.id])
    const pts = [target.x, target.y]
    let from = target
    for (let k = 0; k < s.arcChains; k++) {
      const n = near(r, from.x, from.y, 5, 1, hit)[0]
      if (!n) break
      hit.add(n.id)
      pts.push(n.x, n.y)
      damage(r, s, n, dmg * s.arcDmg * (s.arcBurn ? 1.5 : 1), 'gun')
      from = n
    }
    if (pts.length > 2) r.ev.push({ t: 'arc', pts })
  }
}

// ---------------------------------------------------------------- veins

export function veinOpen(r: Run, seg: number): boolean {
  const v = veinAt(seg)
  return !!v && !r.mined.includes(seg) && v.y > -r.depth + 0.8 && v.y < -r.depth + 30
}

export function mineVein(r: Run, s: C.Stats, seg: number, auto = false): number {
  if (!veinOpen(r, seg)) return 0
  const v = veinAt(seg)!
  r.mined.push(seg)
  if (r.mined.length > 300) r.mined.splice(0, 100)
  // Worth 10 metres of ore at this depth.
  const money = 10 * valuePerMeter(s, r.depth) * incomeMult(r, s) * s.veinMult
  gain(r, money)
  r.ev.push({ t: 'vein', seg, x: v.x, y: v.y, money, auto })
  return money
}

function autoVein(r: Run, s: C.Stats) {
  const tipSeg = Math.floor(r.depth / SEG)
  for (let seg = tipSeg; seg > tipSeg - 18 && seg > 0; seg--) {
    if (veinOpen(r, seg)) { mineVein(r, s, seg, true); return }
  }
}

// ---------------------------------------------------------------- player actions

function roll(r: Run, s: C.Stats) {
  const crit = next(r) < s.critChance
  return { crit, mult: crit ? s.critMult : 1 }
}

function addCombo(r: Run, s: C.Stats) {
  r.lastTap = r.time
  if (s.comboPerTap > 0) r.combo = Math.min(s.comboCap, r.combo + s.comboPerTap)
}

export function tapDrill(r: Run, s: C.Stats, auto = false) {
  if (r.over) return
  const { crit, mult } = roll(r, s)
  // A tap digs a quarter second of drilling; Impact Bit and Kinetic picks raise its pay and damage, not its depth.
  let money = dig(r, s, (0.25 * s.drillSpeed) / hardness(r.depth))
  const bonus = 0.6 * s.tapMeters * mult * valuePerMeter(s, r.depth) * incomeMult(r, s)
  gain(r, bonus)
  money += bonus
  if (!auto) addCombo(r, s)
  r.ev.push({ t: 'tap', money, crit, auto })
  if (s.shockRadius > 0) {
    for (const e of near(r, 0, rigY(r), s.shockRadius)) damage(r, s, e, s.tapDmg * s.power * s.dmgMult * mult * 0.7, 'tap')
    r.ev.push({ t: 'shock', r: s.shockRadius })
  }
  if (r.bossStratum) {
    const seal = r.enemies.find((e) => e.boss)
    if (seal) damage(r, s, seal, s.tapDmg * s.power * s.dmgMult * mult, 'tap')
  }
  if (s.railTaps && !auto) {
    for (let i = 0; i < s.turretCount; i++) {
      const [ox, oy] = TURRET_SLOTS[i]
      const t = nearest(r, ox, -r.depth + oy, s.turretRange)
      if (t) fireTurret(r, s, i, t)
    }
  }
}

export function tapEnemy(r: Run, s: C.Stats, id: number): boolean {
  const e = r.enemies.find((x) => x.id === id && x.hp > 0)
  if (!e || r.over) return false
  const { crit, mult } = roll(r, s)
  const dmg = s.tapDmg * s.power * s.dmgMult * mult * 1.5
  r.ev.push({ t: 'hit', x: e.x, y: e.y, dmg, crit })
  addCombo(r, s)
  damage(r, s, e, dmg, 'tap')
  return true
}

export function overclock(r: Run, s: C.Stats): boolean {
  if (r.over || r.time < r.ocReady) return false
  r.ocUntil = r.time + s.ocDur
  r.ocReady = r.time + s.ocDur + s.ocCd
  r.ev.push({ t: 'oc' })
  return true
}

export const upgradeMaxed = (r: Run, id: C.UpgradeId) => {
  const m = C.upgradeDef(id).max
  return m !== undefined && r.levels[id] >= m
}

export function buyUpgrade(r: Run, id: C.UpgradeId): boolean {
  if (upgradeMaxed(r, id)) return false
  const c = C.upgradeCost(id, r.levels[id])
  if (r.money < c) return false
  r.money -= c
  r.levels[id]++
  return true
}

// ---------------------------------------------------------------- picks

function weightedPick<T>(r: Run, items: T[], weight: (t: T) => number): T | null {
  const total = items.reduce((a, t) => a + weight(t), 0)
  if (total <= 0) return null
  let x = next(r) * total
  for (const t of items) if ((x -= weight(t)) <= 0) return t
  return items[items.length - 1]
}

export function corePool(r: Run, meta: Meta): C.CoreDef[] {
  const tags = new Set(unlockedTags(meta))
  const owned = new Set(r.cores)
  return C.CORES.filter((c) => {
    if (!c.tags.every((t) => tags.has(t))) return false
    if (c.needs) return owned.has(c.needs[0]) && owned.has(c.needs[1]) && !owned.has(c.id)
    return c.stack || !owned.has(c.id)
  })
}

function rollOffer(r: Run, meta: Meta, s: C.Stats, kind: 'core' | 'relic'): Offer {
  const ids: string[] = []
  if (kind === 'relic') {
    const pool = C.RELICS.filter((x) => !r.relics.includes(x.id))
    for (let i = 0; i < Math.min(3, pool.length); i++) {
      const p = weightedPick(r, pool.filter((x) => !ids.includes(x.id)), () => 1)
      if (p) ids.push(p.id)
    }
    return { kind, ids }
  }
  const pool = corePool(r, meta)
  const counts = tagCounts(r.cores)
  const w = (c: C.CoreDef) => {
    let x = C.RARITY[c.rarity].weight
    if (c.rarity === 'rare') x *= 1 + 0.3 * s.luck
    if (c.rarity === 'epic') x *= 1 + 0.6 * s.luck
    if (c.tags.some((t) => counts[t] > 0)) x *= 1.7
    return x
  }
  for (let i = 0; i < s.picks; i++) {
    const p = weightedPick(r, pool.filter((c) => !ids.includes(c.id)), w)
    if (p) ids.push(p.id)
  }
  return { kind, ids }
}

/** The current offer, rolling a new one if a pick is waiting. */
export function currentOffer(r: Run, meta: Meta, s: C.Stats): Offer | null {
  if (r.offer) return r.offer
  // Every relic owned: later Seals give a Core pick instead.
  if (r.pendingRelic > 0 && r.relics.length >= C.RELICS.length) { r.pendingCore += r.pendingRelic; r.pendingRelic = 0 }
  if (r.pendingRelic > 0) r.offer = rollOffer(r, meta, s, 'relic')
  else if (r.pendingCore > 0) r.offer = rollOffer(r, meta, s, 'core')
  return r.offer
}

export function choose(r: Run, index: number): boolean {
  const o = r.offer
  if (!o || !o.ids[index]) return false
  if (o.kind === 'relic') { r.relics.push(o.ids[index]); r.pendingRelic-- } else { r.cores.push(o.ids[index]); r.pendingCore-- }
  r.offer = null
  return true
}

export function reroll(r: Run, meta: Meta, s: C.Stats): boolean {
  if (!r.offer || r.rerollsUsed >= s.rerolls) return false
  r.rerollsUsed++
  r.offer = rollOffer(r, meta, s, r.offer.kind)
  return true
}

// ---------------------------------------------------------------- the clock

export function tick(r: Run, s: C.Stats, dt: number) {
  if (r.over) return
  r.time += dt
  if (!r.bossStratum) r.stratumTime += dt
  const st = stratumOf(r.depth)
  const oc = isOverclocked(r)
  if (s.autoOverclock && r.time >= r.ocReady) overclock(r, s)

  dig(r, s, metersPerSec(r, s) * dt)
  const tip = -r.depth
  const cy = rigY(r)

  // Combo fades when you stop tapping.
  if (r.time - r.lastTap > 1.2) r.combo = Math.max(0, r.combo - dt * 0.4)

  // Spawning.
  r.spawnT -= dt
  if (r.spawnT <= 0) {
    r.spawnT += (Math.max(0.4, 3.0 * 0.93 ** st) * (0.7 + 0.6 * next(r))) / pressure(r)
    const group = 1 + Math.floor(st / 6)
    for (let g = 0; g < group && r.enemies.length < 70; g++) spawn(r, pickType(r))
  }
  if (r.bossStratum) {
    r.sealT -= dt
    if (r.sealT <= 0) {
      r.sealT = 2.4
      const seal = r.enemies.find((e) => e.boss)
      if (seal && r.enemies.length < 70) {
        const hp = C.ENEMIES.mote.hp * C.hpScale(st)
        r.enemies.push({ id: r.nextId++, type: 'mote', x: (next(r) - 0.5) * 3, y: seal.y + 1, hp, max: hp, flash: 0, boss: false, wob: next(r) * 6 })
      }
    }
  }

  // Enemies move and attack.
  for (const e of r.enemies) {
    if (e.hp <= 0) continue
    e.flash = Math.max(0, e.flash - dt)
    if (e.boss) continue
    const d = C.ENEMIES[e.type]
    const dx = 0 - e.x
    const dy = cy - e.y
    const dist = Math.hypot(dx, dy)
    const reach = 1.1 + d.size * 0.5
    if (dist > reach) {
      const step = Math.min(d.speed * (1 - s.slow) * dt, dist - reach)
      e.x += (dx / dist) * step + Math.sin(r.time * 5 + e.wob) * 0.6 * dt
      e.y += (dy / dist) * step
    } else if (d.burst) {
      hurt(r, s, d.burst * C.dmgScale(st))
      kill(r, s, e, 'other', true)
    } else {
      hurt(r, s, d.dps * C.dmgScale(st) * dt)
    }
    if (e.y > tip + 26) e.hp = 0 // left far behind
  }

  // Turrets.
  while (r.turretT.length < s.turretCount) r.turretT.push(0)
  for (let i = 0; i < s.turretCount; i++) {
    r.turretT[i] -= dt
    if (r.turretT[i] > 0) continue
    const [ox, oy] = TURRET_SLOTS[i]
    const t = nearest(r, ox, tip + oy, s.turretRange)
    if (t) {
      r.turretT[i] = 1 / s.turretRate
      fireTurret(r, s, i, t)
    }
  }

  // Burn aura and vines.
  if (s.burnRadius > 0 && s.burnDps > 0) {
    const rad = s.burnRadius * (oc ? 1.4 : 1)
    const dps = s.burnDps * s.power * s.dmgMult * (oc ? s.ocBurnMult : 1)
    for (const e of near(r, 0, cy, rad)) damage(r, s, e, dps * dt, 'other')
  }
  if (s.vineDps > 0) {
    for (const e of near(r, 0, cy, 9)) damage(r, s, e, s.vineDps * s.power * s.dmgMult * dt, 'other')
  }

  // Drones.
  while (r.droneT.length < s.droneCount) r.droneT.push(next(r))
  for (let i = 0; i < s.droneCount; i++) {
    r.droneT[i] -= dt
    if (r.droneT[i] > 0) continue
    const p = dronePos(r, i, s.droneCount)
    const t = nearest(r, p.x, p.y, 7)
    if (t) {
      r.droneT[i] = 1 / s.droneRate
      r.ev.push({ t: 'shot', x1: p.x, y1: p.y, x2: t.x, y2: t.y, drone: true })
      damage(r, s, t, s.droneDmg * s.power * s.dmgMult * (oc ? s.ocDmg : 1), 'drone')
    }
  }

  // Automatic vein mining (Conduit, Harvesters).
  const veinRate = s.veinAuto + (s.droneMine ? 0.12 * s.droneCount : 0)
  if (veinRate > 0) {
    r.veinT += veinRate * dt
    while (r.veinT >= 1) { r.veinT -= 1; autoVein(r, s) }
  }

  // Lightning (Arc 4) and rifts (Void).
  if (s.lightningEvery) {
    r.lightT += dt
    if (r.lightT >= s.lightningEvery) {
      r.lightT = 0
      const pts: number[] = []
      for (const e of near(r, 0, cy, 14, 3)) { pts.push(e.x, e.y); damage(r, s, e, s.turretDmg * s.power * s.dmgMult * 5, 'gun') }
      if (pts.length) r.ev.push({ t: 'lightning', pts })
    }
  }
  if (s.riftEvery) {
    r.riftT += dt
    if (r.riftT >= s.riftEvery) {
      r.riftT = 0
      const pts: number[] = []
      for (const e of near(r, 0, cy, 12, s.riftCount).filter((e) => !e.boss)) { pts.push(e.x, e.y); kill(r, s, e, 'other', false) }
      if (pts.length) r.ev.push({ t: 'rift', pts })
    }
  }

  // The drill grinds a Seal.
  if (r.bossStratum) {
    const seal = r.enemies.find((e) => e.boss)
    if (seal) damage(r, s, seal, 6 * (oc ? s.ocMult : 1) * (1 + 2 * s.drillPct) * s.power * s.dmgMult * dt, 'other')
  }

  // Auto-hammer (Kinetic 4).
  if (s.autoTaps > 0) {
    r.autoTapT += s.autoTaps * dt
    while (r.autoTapT >= 1) { r.autoTapT -= 1; tapDrill(r, s, true) }
  }

  r.enemies = r.enemies.filter((e) => e.hp > 0)
  r.hurtT = Math.max(0, r.hurtT - dt)
  r.hull = Math.min(s.hullMax, r.hull + s.hullRegen * dt)
  if (r.hull <= 0) {
    if (r.revivesUsed < s.revives) {
      r.revivesUsed++
      r.hull = s.hullMax / 2
      for (const e of r.enemies) if (!e.boss) e.hp = 0
      r.enemies = r.enemies.filter((e) => e.hp > 0)
      r.ev.push({ t: 'revive' })
    } else {
      r.hull = 0
      r.over = true
      r.ev.push({ t: 'over' })
    }
  }
}

export function dronePos(r: Run, i: number, n: number) {
  const a = r.time * 1.7 + (i * Math.PI * 2) / Math.max(1, n)
  return { x: Math.cos(a) * 1.9, y: rigY(r) + 0.5 + Math.sin(a) * 2.6 }
}

/** Money earned while the game was closed: half of normal drill income, capped at 8 hours. */
export function offline(r: Run, s: C.Stats, seconds: number): { seconds: number; money: number } {
  const sec = Math.min(8 * 3600, Math.max(0, seconds))
  const money = r.over || r.bossStratum ? 0 : (s.drillSpeed / hardness(r.depth)) * valuePerMeter(s, r.depth) * 0.5 * s.offlineMult * sec
  gain(r, money)
  return { seconds: sec, money }
}
