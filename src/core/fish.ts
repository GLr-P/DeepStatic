// Fishing in the flooded cave: cast, wait for the bite, hook it, then fight it on the line. Only happens while you play it.
// Fish are raid meals or money; the three old ones are caught once and count for good. Part of core/mine.ts.
import { hero, type Hero, type Ward } from './hero'
import { craftLevel, dropItem, type Item, type Mods, refit, stow } from './loot'
import type { Mine } from './mine'
import { canPay, payPrice, type Price } from './rooms'
import { fishLevel } from './skills'

/** What a fish does as a meal, for one raid. Shares, except the wards. */
export interface Meal { hp?: number; atk?: number; def?: number; ward?: [Ward, number]; fx?: Mods }
/** often: how likely next to the others; pull: how hard it fights; kg: smallest and biggest. */
export interface FishDef { name: string; lv: number; often: number; pull: number; kg: [number, number]; price: number; meal: Meal; old?: Mods }
/** Never renumber: saves hold the numbers. The old ones (with `old`) are there once each. */
export const FISH: FishDef[] = [
  { name: 'Mudfin', lv: 1, often: 10, pull: 0.75, kg: [0.4, 2], price: 30, meal: { hp: 0.08 } },
  { name: 'Lantern eel', lv: 1, often: 5, pull: 0.92, kg: [0.6, 3], price: 55, meal: { atk: 0.06 } },
  { name: 'Slate carp', lv: 5, often: 7, pull: 0.9, kg: [2, 9], price: 80, meal: { def: 0.12 } },
  { name: 'Rotgill', lv: 10, often: 5, pull: 0.95, kg: [1, 6], price: 130, meal: { hp: 0.06, ward: ['rot', 12] } },
  { name: 'Copper pike', lv: 16, often: 5, pull: 1.1, kg: [2, 12], price: 200, meal: { atk: 0.05, ward: ['shock', 16] } },
  { name: 'Cinder ray', lv: 23, often: 4, pull: 1.2, kg: [4, 22], price: 320, meal: { def: 0.06, ward: ['heat', 20] } },
  { name: 'Paleback', lv: 30, often: 4, pull: 1.3, kg: [3, 18], price: 480, meal: { hp: 0.08, ward: ['cold', 26] } },
  { name: 'Blind sturgeon', lv: 38, often: 3, pull: 1.45, kg: [12, 70], price: 750, meal: { hp: 0.18, def: 0.1 } },
  { name: 'Needle gar', lv: 47, often: 3, pull: 1.6, kg: [5, 30], price: 1100, meal: { atk: 0.1, fx: { crit: 0.08 } } },
  { name: 'Static koi', lv: 58, often: 2, pull: 1.75, kg: [2, 14], price: 1800, meal: { atk: 0.12, hp: 0.12, fx: { haste: 0.08 } } },
  { name: 'Old Grumble', lv: 15, often: 0, pull: 1.35, kg: [60, 60], price: 0, meal: {}, old: { hpp: 0.05 } },
  { name: 'The Moth Fish', lv: 35, often: 0, pull: 1.5, kg: [90, 90], price: 0, meal: {}, old: { crush: 0.06 } },
  { name: 'The Long One', lv: 60, often: 0, pull: 1.75, kg: [400, 400], price: 0, meal: {}, old: { crush: 0.06, sturdy: 0.05, luck: 0.15 } },
]
export const isOld = (k: number) => !!FISH[k].old
export interface Bait { name: string; text: string }
export const BAITS: Bait[] = [
  { name: 'Bare hook', text: 'Free' }, { name: 'Glowcap', text: 'Bites twice as fast' }, { name: 'Meat', text: 'Bigger fish' }, { name: 'Static ore', text: 'Rare fish, chests and the old ones' },
]
export const baitHeld = (m: Mine, k: number) => (k === 1 ? m.crops[0] : k === 2 ? m.meat : k === 3 ? m.rare : Infinity)
/** line: how much pull it takes. */
export interface Rod { name: string; line: number; cost: Price }
export const RODS: Rod[] = [
  { name: 'Stick and string', line: 1, cost: {} },
  { name: 'Ash rod', line: 1.25, cost: { cash: 1200, wood: 25 } },
  { name: 'Steel rod', line: 1.55, cost: { cash: 9000, bars: 25, wood: 30 } },
  { name: 'Static rod', line: 1.9, cost: { cash: 50000, rare: 40, cores: 3 } },
]
export interface FishState { xp: number; held: number[]; best: number[]; bait: number; rod: number; meal: number; caught: number; chests: number }
export const newFish = (): FishState => ({ xp: 0, held: FISH.map(() => 0), best: FISH.map(() => 0), bait: 0, rod: 0, meal: -1, caught: 0, chests: 0 })
export function loadFish(m: Mine, raw: unknown) {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const num = (v: unknown, top = Infinity) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(top, v) : 0)
  const each = (v: unknown) => FISH.map((_, k) => num((v as unknown[] | undefined)?.[k]))
  m.fish = {
    xp: num(r.xp), held: each(r.held).map((n, k) => (isOld(k) ? 0 : Math.floor(n))), best: each(r.best), bait: Math.floor(num(r.bait, BAITS.length - 1)), rod: Math.floor(num(r.rod, RODS.length - 1)),
    meal: typeof r.meal === 'number' && FISH[r.meal] && !isOld(r.meal) ? r.meal : -1, caught: Math.floor(num(r.caught)), chests: Math.floor(num(r.chests)),
  }
}

// ---------------------------------------------------------------- meals
/** The meal picked, if one is left. */
export const mealOf = (m: Mine): Meal | null => (m.fish.meal >= 0 && m.fish.held[m.fish.meal] > 0 ? FISH[m.fish.meal].meal : null)
/** The hero as they would go into a raid: with the picked meal eaten. */
export function readied(m: Mine): Hero {
  const h = hero(m), e = mealOf(m)
  if (!e) return h
  const atk = Math.round(h.atk * (1 + (e.atk ?? 0))), def = Math.round(h.def * (1 + (e.def ?? 0))), hp = Math.round(h.hp * (1 + (e.hp ?? 0)))
  return { ...h, atk, def, hp, power: Math.round(atk * 1.5 + def + hp / 5), wards: e.ward ? { ...h.wards, [e.ward[0]]: h.wards[e.ward[0]] + e.ward[1] } : h.wards }
}
/** Eat it: one fish gone, and what it adds besides the numbers. */
export function eatMeal(m: Mine): Mods {
  const e = mealOf(m)
  if (!e) return {}
  m.fish.held[m.fish.meal]--
  return e.fx ?? {}
}
export function sellFish(m: Mine, k: number): number {
  const paid = m.fish.held[k] * FISH[k].price
  m.fish.held[k] = 0
  m.money += paid; m.st.earned += paid
  return paid
}
export const canRod = (m: Mine) => !!RODS[m.fish.rod + 1] && canPay(m, RODS[m.fish.rod + 1].cost)
export function buyRod(m: Mine): boolean {
  if (!canRod(m)) return false
  payPrice(m, RODS[++m.fish.rod].cost)
  return true
}

// ---------------------------------------------------------------- one cast
export const HOOK_SEC = 0.7
/** Hooked this fast, the fish starts closer. */
export const QUICK_SEC = 0.3
/** Between these the line is tight enough to reel fast. */
export const TIGHT: [number, number] = [0.6, 0.88]
const CHEST = [0.05, 0.05, 0.05, 0.16]
const OLD_CHANCE = 0.14
/** kind -1 is a chest. dist: 0 is at the jetty, 1 is gone. */
export interface Cast { phase: 'wait' | 'bite' | 'fight' | 'landed' | 'lost'; t: number; until: number; nibble: number; bait: number; kind: number; kg: number; dist: number; tension: number; hold: boolean; surge: number; next: number; tire: number; why: string; prize: Prize | null }
export interface Prize { kind: number; kg: number; best: boolean; first: boolean; xp: number; item?: Item; gems: number }
export type CastEvent = 'nibble' | 'bite' | 'surge' | 'landed' | 'lost'

function pickFish(m: Mine, bait: number, rnd: () => number): number {
  const lv = fishLevel(m), old = FISH.findIndex((f, k) => f.old && f.lv <= lv && !m.fish.best[k])
  if (bait === 3 && old >= 0 && rnd() < OLD_CHANCE) return old
  if (m.fish.caught > 2 && rnd() < CHEST[bait]) return -1
  const w = FISH.map((f) => (f.old || f.lv > lv ? 0 : bait === 3 ? 1 : f.often))
  let r = rnd() * w.reduce((a, n) => a + n, 0), k = 0
  while (k < w.length - 1 && (r -= w[k]) >= 0) k++
  return w[k] ? k : 0
}
/** Throw the line out. The bait is used up, whatever comes of it. */
export function castLine(m: Mine, rnd: () => number = Math.random): Cast | null {
  if (!m.dug.pool) return null
  if (baitHeld(m, m.fish.bait) < 1) m.fish.bait = 0
  const bait = m.fish.bait
  if (bait === 1) m.crops[0]--; else if (bait === 2) m.meat--; else if (bait === 3) m.rare--
  const kind = pickFish(m, bait, rnd), [a, b] = kind < 0 ? [5, 20] : FISH[kind].kg, big = bait === 2 ? Math.max(rnd(), rnd()) : rnd() ** 1.6
  const until = (2.5 + rnd() * 4) * (bait === 1 ? 0.5 : 1)
  return { phase: 'wait', t: 0, until, nibble: until * (0.35 + rnd() * 0.35), bait, kind, kg: a + (b - a) * big, dist: 0.6, tension: 0.3, hold: false, surge: 0, next: 1.4 + rnd(), tire: 1, why: '', prize: null }
}
const lose = (c: Cast, why: string): CastEvent => { c.phase = 'lost'; c.why = why; c.hold = false; return 'lost' }
/** The button goes down: strike, or start reeling. */
export function pull(c: Cast): CastEvent | null {
  if (c.phase === 'wait') return lose(c, 'Too early. Wait until the float goes under.')
  if (c.phase === 'bite') { c.phase = 'fight'; if (c.t < QUICK_SEC) c.dist = 0.45; c.t = 0 }
  if (c.phase === 'fight') c.hold = true
  return null
}
/** How hard it fights: bigger ones more, and all of them tire. */
const might = (c: Cast) => {
  if (c.kind < 0) return 0.35
  const f = FISH[c.kind], size = f.kg[1] > f.kg[0] ? (c.kg - f.kg[0]) / (f.kg[1] - f.kg[0]) : 1
  return f.pull * (0.85 + 0.35 * size) * c.tire
}
export function stepCast(m: Mine, c: Cast, dt: number, rnd: () => number = Math.random): CastEvent[] {
  const ev: CastEvent[] = []
  if (c.phase === 'landed' || c.phase === 'lost') return ev
  const was = c.t
  c.t += dt
  if (c.phase === 'wait') {
    if (was < c.nibble && c.t >= c.nibble) ev.push('nibble')
    if (c.t >= c.until) { c.phase = 'bite'; c.t = 0; ev.push('bite') }
    return ev
  }
  if (c.phase === 'bite') { if (c.t > HOOK_SEC) ev.push(lose(c, 'Too slow. It took the bait and left.')); return ev }
  const line = RODS[m.fish.rod].line, pullK = might(c), run = c.surge > 0, tight = c.tension >= TIGHT[0] && c.tension <= TIGHT[1]
  if (run) c.surge -= dt
  else if (c.kind >= 0 && (c.next -= dt) <= 0) { c.surge = 0.6 + rnd() * 0.8; c.next = 1.15 + rnd() * 1.9; ev.push('surge') }
  c.tire = Math.max(0.55, c.tire - dt * 0.018)
  if (c.hold) {
    c.tension += (dt * (0.42 + pullK * (run ? 1.25 : 0.1))) / line
    c.dist -= dt * 0.08 * (tight ? 1.8 : 1) * (run ? 0.2 : 1)
  } else {
    c.tension = Math.max(0, c.tension - dt * (run ? 0.45 : 0.85))
    c.dist += dt * (run ? 0.14 * pullK : 0.04)
  }
  if (c.tension >= 1) ev.push(lose(c, 'The line snapped. Let go when it runs.'))
  else if (c.dist >= 1) ev.push(lose(c, 'It got too far away. Keep the line tight.'))
  else if (c.dist <= 0) { c.phase = 'landed'; c.hold = false; c.prize = land(m, c, rnd); ev.push('landed') }
  return ev
}
function land(m: Mine, c: Cast, rnd: () => number): Prize {
  const f = m.fish, k = c.kind
  if (k < 0) {
    const gems = 3 + Math.floor(rnd() * 6), item = dropItem(m, craftLevel(m), 1.6, rnd, -1, 1), xp = 60
    f.chests++; f.xp += xp; m.gems += gems
    stow(m, item)
    return { kind: k, kg: 0, best: false, first: false, xp, item, gems }
  }
  const first = !f.best[k], best = c.kg > f.best[k], xp = Math.round((40 + FISH[k].lv * 9) * (isOld(k) ? 6 : first ? 2 : 1))
  f.caught++; f.xp += xp
  if (best) f.best[k] = c.kg
  if (isOld(k)) refit(m); else f.held[k]++
  return { kind: k, kg: c.kg, best, first, xp, gems: 0 }
}
