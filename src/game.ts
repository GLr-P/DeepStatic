// Pure game rules: numbers, upgrades, saving. No drawing here, so it can be unit tested and later run headless
// by the balance simulator.

export type UpgradeId = 'drill' | 'value' | 'tap' | 'cooling'

export interface Upgrade {
  id: UpgradeId
  name: string
  color: string
  base: number
  growth: number
  max?: number
  /** Text for the effect at a level, e.g. "2.4 m/s". */
  effect: (lvl: number) => string
}

export interface State {
  v: 1
  money: number
  earned: number
  depth: number
  levels: Record<UpgradeId, number>
  overclockUntil: number
  overclockReadyAt: number
  savedAt: number
}

export const STRATUM_M = 100
export const OVERCLOCK_MS = 10_000
export const OVERCLOCK_MULT = 3
export const OFFLINE_CAP_S = 8 * 3600

const STRATA = ['Topsoil', 'Slag Bed', 'Rebar Layer', 'Old Foundations', 'Gray Shale', 'Static Seam', 'Ash Vault', 'Hollow Grid']
export const stratumOf = (depth: number) => Math.floor(depth / STRATUM_M)
export const stratumName = (i: number) => STRATA[i % STRATA.length] + (i >= STRATA.length ? ' ' + roman(Math.floor(i / STRATA.length) + 1) : '')

function roman(n: number): string {
  const map: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
  let out = ''
  for (const [v, s] of map) while (n >= v) { out += s; n -= v }
  return out
}

export const drillSpeed = (s: State) => 1.2 ** s.levels.drill
export const valuePerMeter = (s: State, depth = s.depth) => 1.3 ** s.levels.value * 1.15 ** stratumOf(depth)
export const tapMeters = (s: State) => 0.6 * 1.3 ** s.levels.tap
export const overclockCooldownMs = (s: State) => 60_000 * 0.85 ** s.levels.cooling
export const isOverclocked = (s: State, now: number) => now < s.overclockUntil
export const metersPerSec = (s: State, now: number) => drillSpeed(s) * (isOverclocked(s, now) ? OVERCLOCK_MULT : 1)
export const income = (s: State, now: number) => metersPerSec(s, now) * valuePerMeter(s)

export const UPGRADES: Upgrade[] = [
  { id: 'drill', name: 'Drill Motor', color: '#38e8ff', base: 10, growth: 1.16, effect: (l) => `${(1.2 ** l).toFixed(1)} m/s` },
  { id: 'value', name: 'Refinery', color: '#ffd23a', base: 25, growth: 1.18, effect: (l) => `x${(1.3 ** l).toFixed(1)} value` },
  { id: 'tap', name: 'Impact Bit', color: '#ff4fd8', base: 15, growth: 1.15, effect: (l) => `${(0.6 * 1.3 ** l).toFixed(1)} m/tap` },
  { id: 'cooling', name: 'Coolant', color: '#ff8a2a', base: 200, growth: 1.7, max: 10, effect: (l) => `${Math.round(60 * 0.85 ** l)}s cooldown` },
]
export const upgrade = (id: UpgradeId) => UPGRADES.find((u) => u.id === id)!

export const cost = (id: UpgradeId, lvl: number) => {
  const u = upgrade(id)
  return Math.ceil(u.base * u.growth ** lvl)
}
export const maxed = (s: State, id: UpgradeId) => upgrade(id).max !== undefined && s.levels[id] >= upgrade(id).max!

export function newState(now = Date.now()): State {
  return { v: 1, money: 0, earned: 0, depth: 0, levels: { drill: 0, value: 0, tap: 0, cooling: 0 }, overclockUntil: 0, overclockReadyAt: 0, savedAt: now }
}

export function buy(s: State, id: UpgradeId): boolean {
  if (maxed(s, id)) return false
  const c = cost(id, s.levels[id])
  if (s.money < c) return false
  s.money -= c
  s.levels[id]++
  return true
}

function gain(s: State, amount: number) {
  s.money += amount
  s.earned += amount
}

/** Drill `meters` deeper and pay for the rock. Returns money gained. */
export function dig(s: State, meters: number): number {
  const got = meters * valuePerMeter(s, s.depth + meters / 2)
  s.depth += meters
  gain(s, got)
  return got
}

export interface TickResult { stratumUp: boolean }

export function tick(s: State, dt: number, now: number): TickResult {
  const before = stratumOf(s.depth)
  dig(s, metersPerSec(s, now) * dt)
  return { stratumUp: stratumOf(s.depth) > before }
}

export function tap(s: State): { meters: number; money: number } {
  const meters = tapMeters(s)
  return { meters, money: dig(s, meters) }
}

/** Tapping a glowing ore vein pays 15 seconds of normal income. */
export function mineVein(s: State, now: number): number {
  const got = Math.max(5, income(s, now) * 15)
  gain(s, got)
  return got
}

export function overclock(s: State, now: number): boolean {
  if (now < s.overclockReadyAt) return false
  s.overclockUntil = now + OVERCLOCK_MS
  s.overclockReadyAt = now + OVERCLOCK_MS + overclockCooldownMs(s)
  return true
}

/** Progress made while the game was closed (no taps or overclock), capped at 8 hours. */
export function offline(s: State, now: number): { seconds: number; money: number; meters: number } {
  const seconds = Math.min(OFFLINE_CAP_S, Math.max(0, (now - s.savedAt) / 1000))
  const startMoney = s.money
  const startDepth = s.depth
  const steps = Math.max(1, Math.ceil(seconds / 60))
  for (let i = 0; i < steps; i++) dig(s, drillSpeed(s) * (seconds / steps))
  s.savedAt = now
  return { seconds, money: s.money - startMoney, meters: s.depth - startDepth }
}

export const SAVE_KEY = 'deepstatic.save.v1'

export function serialize(s: State, now = Date.now()): string {
  s.savedAt = now
  return JSON.stringify(s)
}

export function deserialize(text: string | null): State | null {
  if (!text) return null
  try {
    const raw = JSON.parse(text) as Partial<State>
    if (raw.v !== 1) return null
    const s = newState(0)
    const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : d)
    s.money = num(raw.money, 0)
    s.earned = num(raw.earned, 0)
    s.depth = num(raw.depth, 0)
    s.overclockUntil = num(raw.overclockUntil, 0)
    s.overclockReadyAt = num(raw.overclockReadyAt, 0)
    s.savedAt = num(raw.savedAt, Date.now())
    for (const u of UPGRADES) s.levels[u.id] = Math.floor(num(raw.levels?.[u.id], 0))
    return s
  } catch {
    return null
  }
}
