// Loot: every piece of gear is its own item. A base (a design from the weaponsmith, or one that only the Static drop)
// has fixed stats that roll within a range, a tier, a level and one quirk. Part of core/mine.ts (re-exported there).
import { GEAR, type Gear, type Mine } from './mine'
import type { GearStat } from './mine'
import type { Attr, Slot } from './hero'
import { level, perkMods } from './skills'
import { LEGEND_BASE, LEGENDS, legendOf, setCount, SETS } from './legends'
import { HOUSES, projectOf } from './rooms'
import { type FxId, nodeOf } from './tree'

export interface Tier { name: string; mult: number; scrap: number; weight: number }
export const TIERS: Tier[] = [
  { name: 'Common', mult: 1, scrap: 1, weight: 58 },
  { name: 'Uncommon', mult: 1.15, scrap: 3, weight: 27 },
  { name: 'Rare', mult: 1.35, scrap: 8, weight: 11 },
  { name: 'Epic', mult: 1.6, scrap: 20, weight: 3.4 },
  { name: 'Legendary', mult: 2, scrap: 60, weight: 0.5 },
  { name: 'Static', mult: 2.5, scrap: 150, weight: 0.05 },
]
export const LEGENDARY = 4

/** What a quirk does. n is its size at a middling roll; it grows a little with the item's tier. Shares unless flat. */
export type QuirkId = 'crit' | 'leech' | 'thorns' | 'swift' | 'regen' | 'block' | 'dodge' | 'greed' | 'luck' | 'haste' | 'burn' | 'opener' | 'bane' | 'riposte' | 'feast' | 'execute' | 'scholar' | 'ward' | 'foreman' | 'crew'
export const QUIRK: Record<QuirkId, { name: string; n: number; text: (n: string) => string }> = {
  crit: { name: 'Keen', n: 0.05, text: (n) => `${n} critical chance` },
  leech: { name: 'Thirsty', n: 0.025, text: (n) => `Heals ${n} of the damage you deal` },
  thorns: { name: 'Barbed', n: 0.35, text: (n) => `Foes that hit you take ${n} of your defence` },
  swift: { name: 'Swift', n: 0.08, text: (n) => `Attacks ${n} faster` },
  regen: { name: 'Mending', n: 0.004, text: (n) => `Heals ${n} of your health a second` },
  block: { name: 'Braced', n: 0.05, text: (n) => `${n} chance to block` },
  dodge: { name: 'Flickering', n: 0.04, text: (n) => `${n} chance to dodge` },
  greed: { name: 'Greedy', n: 0.2, text: (n) => `Cash and gem orbs hold ${n} more` },
  luck: { name: 'Lucky', n: 0.2, text: (n) => `${n} better odds of rare gear` },
  haste: { name: 'Charged', n: 0.12, text: (n) => `Abilities charge ${n} faster` },
  burn: { name: 'Smouldering', n: 0.12, text: (n) => `Hits burn for ${n} more over 3 s` },
  opener: { name: 'Eager', n: 0.4, text: (n) => `${n} more damage to unhurt foes` },
  bane: { name: 'Giant-felling', n: 0.15, text: (n) => `${n} more damage to bosses` },
  riposte: { name: 'Patient', n: 0.12, text: (n) => `A parry heals ${n} of your health` },
  feast: { name: 'Hungry', n: 0.35, text: (n) => `Meat heals ${n} more` },
  execute: { name: 'Merciless', n: 0.35, text: (n) => `${n} more damage to foes under a third health` },
  scholar: { name: 'Studious', n: 0.15, text: (n) => `${n} more combat XP` },
  ward: { name: 'Warded', n: 0.12, text: (n) => `Every wave starts with a shield of ${n} health` },
  foreman: { name: 'Demanding', n: 0.06, text: (n) => `The building in focus runs ${n} faster` },
  crew: { name: 'Inspiring', n: 0.15, text: (n) => `Buildings out of focus run ${n} faster` },
}
export const QUIRKS = Object.keys(QUIRK) as QuirkId[]

/** Bases the Static drop. Their numbers follow DROP_BASE so designs can be added to GEAR without moving them. */
export const DROP_BASE = 100
export interface Base { name: string; kind: string; stat: GearStat }
export const DROPS: Base[] = [
  { name: 'Hum cleaver', kind: 'Weapon', stat: { slot: 'weapon', style: 'melee', atk: 8, attr: { might: 3 } } },
  { name: 'Signal bow', kind: 'Weapon', stat: { slot: 'weapon', style: 'ranged', atk: 8, attr: { precision: 3 } } },
  { name: 'Dead antenna', kind: 'Weapon', stat: { slot: 'weapon', style: 'magic', atk: 8, attr: { arcana: 3 } } },
  { name: 'Spare cell', kind: 'Tool', stat: { slot: 'accessory', atk: 3, attr: { tech: 3 } } },
  { name: 'Screen mask', kind: 'Head', stat: { slot: 'helmet', def: 4, attr: { arcana: 2 } } },
  { name: 'Cable mail', kind: 'Body', stat: { slot: 'chest', def: 8, hp: 6, attr: { guard: 2 } } },
  { name: 'Wire greaves', kind: 'Legs', stat: { slot: 'legs', def: 5, attr: { tech: 2 } } },
  { name: 'Noise veil', kind: 'Back', stat: { slot: 'cape', def: 2, hp: 10, attr: { vigour: 2 } } },
  { name: 'Tread boots', kind: 'Feet', stat: { slot: 'boots', def: 3, hp: 5, attr: { might: 2 } } },
  { name: 'Grip coils', kind: 'Hands', stat: { slot: 'gloves', atk: 2, def: 2, attr: { guard: 2 } } },
  { name: 'Feedback loop', kind: 'Ring', stat: { slot: 'ring', atk: 3, attr: { arcana: 2 } } },
  { name: 'Broken dial', kind: 'Charm', stat: { slot: 'trinket', atk: 1, hp: 6, attr: { precision: 2 } } },
]
export const baseOf = (b: number): Base | Gear | undefined => (b >= LEGEND_BASE ? LEGENDS[b - LEGEND_BASE] : b >= DROP_BASE ? DROPS[b - DROP_BASE] : GEAR[b])
/** Sprite of a base's icon. */
export const iconOf = (b: number) => (b >= LEGEND_BASE ? 'legend' + (b - LEGEND_BASE) : b >= DROP_BASE ? 'drop' + (b - DROP_BASE) : 'gear' + b)

/** roll: 0 to 1 for attack, defence, health and paths together with the quirk, in that order. lv: the item's level. */
export interface Item { id: number; base: number; tier: number; lv: number; roll: number[]; quirk: QuirkId; plus: number; keep: boolean }
export const ROLLS = 5
/** The worst and best roll of a stat, as a share of the base's number. */
export const ROLL_RANGE: [number, number] = [0.8, 1.2]
export const LEVEL_GAIN = 0.12
export const PLUS_GAIN = 0.07
export const MAX_PLUS = 10
export const BAG = 60

const span = (q: number) => ROLL_RANGE[0] + (ROLL_RANGE[1] - ROLL_RANGE[0]) * q
/** Everything about an item that multiplies its stats, before the rolls. */
const power = (i: Item) => TIERS[i.tier].mult * (1 + LEVEL_GAIN * (i.lv - 1)) * (1 + PLUS_GAIN * i.plus)
export interface Stats { atk: number; def: number; hp: number; attr: Partial<Record<Attr, number>> }
export function statsOf(i: Item): Stats {
  const s = baseOf(i.base)!.stat, k = power(i), n = (v: number | undefined, r: number) => (v ? Math.max(1, Math.round(v * k * span(i.roll[r]))) : 0)
  // paths grow slower than the rest, so skills stay their main source
  const a = Math.sqrt(k) * span(i.roll[3])
  return { atk: n(s.atk, 0), def: n(s.def, 1), hp: n(s.hp, 2), attr: Object.fromEntries(Object.entries(s.attr ?? {}).map(([p, v]) => [p, Math.max(1, Math.round((v as number) * a))])) }
}
export const quirkSize = (i: Item) => QUIRK[i.quirk].n * span(i.roll[4]) * (1 + 0.15 * i.tier)
export const slotOf = (i: Item): Slot => baseOf(i.base)!.stat.slot
/** One number to compare two pieces for the same slot. */
export function worth(i: Item): number {
  const s = statsOf(i)
  return Math.round(s.atk * 1.5 + s.def + s.hp / 5 + Object.values(s.attr).reduce((a, n) => a + n, 0))
}

// ------------------------------------------------------------------ making and finding
/** Pick a tier; luck tilts the odds toward the better ones (1 = twice as likely to beat common, and so on up). */
export function rollTier(rnd: () => number, luck = 0, top = TIERS.length - 1): number {
  const w = TIERS.map((t, k) => (k > top ? 0 : t.weight * (1 + luck) ** Math.min(k, 3)))
  let q = rnd() * w.reduce((a, n) => a + n, 0)
  for (let k = 0; k < w.length; k++) if ((q -= w[k]) < 0) return k
  return 0
}
export function newItem(m: Mine, base: number, tier: number, lv: number, rnd: () => number): Item {
  return { id: m.nextItem++, base, tier, lv: Math.max(1, Math.floor(lv)), roll: Array.from({ length: ROLLS }, () => rnd()), quirk: QUIRKS[Math.floor(rnd() * QUIRKS.length)], plus: 0, keep: false }
}
/** What the weaponsmith makes gets better with Weaponcraft: its level, and the odds of a better tier (epic at most). */
export const craftLevel = (m: Mine) => 1 + Math.floor(level(m, 'armory') / 12)
export const craftItem = (m: Mine, g: number, rnd: () => number) => newItem(m, g, rollTier(rnd, level(m, 'armory') / 60 + mod(m, 'smith'), 3), craftLevel(m), rnd)
export const dropItem = (m: Mine, lv: number, luck: number, rnd: () => number) => newItem(m, DROP_BASE + Math.floor(rnd() * DROPS.length), rollTier(rnd, luck), lv, rnd)

export const find = (m: Mine, id: number) => m.bag.find((i) => i.id === id)
export const isWorn = (m: Mine, i: Item) => m.worn[slotOf(i)] === i.id
/** Put an item in the bag. When it is full, the item is broken down on the spot; returns the scrap that gave (0 = kept). */
export function stow(m: Mine, i: Item): number {
  if (m.bag.length < BAG) { m.bag.push(i); return 0 }
  const n = scrapFor(i)
  m.scrap += n
  return n
}

// ------------------------------------------------------------------ the workbench: upgrade, reroll, salvage
export const scrapFor = (i: Item) => Math.round(TIERS[i.tier].scrap * (1 + 0.25 * (i.lv - 1)) * (1 + 0.3 * i.plus))
/** What breaking it down gives, skill tree included. */
export const scrapOf = (m: Mine, i: Item) => Math.round(scrapFor(i) * (1 + mod(m, 'scrap')))
export function salvage(m: Mine, id: number): number {
  const i = find(m, id)
  if (!i || i.keep || isWorn(m, i)) return 0
  m.bag.splice(m.bag.indexOf(i), 1)
  const n = scrapOf(m, i)
  m.scrap += n
  return n
}
/** Break down everything up to a tier that isn't worn, kept or upgraded. */
export const spare = (m: Mine, tier: number) => m.bag.filter((i) => i.tier <= tier && !i.keep && !i.plus && !isWorn(m, i))
export const salvageAll = (m: Mine, tier: number) => spare(m, tier).reduce((n, i) => n + salvage(m, i.id), 0)

/** Chance that the next upgrade works: certain up to +4, then harder; Weaponcraft helps. */
const ODDS = [1, 1, 1, 1, 0.85, 0.7, 0.55, 0.45, 0.35, 0.25]
export const plusOdds = (m: Mine, i: Item) => (i.plus >= MAX_PLUS ? 0 : Math.min(1, ODDS[i.plus] + 0.003 * level(m, 'armory')))
export const plusCost = (i: Item) => ({ scrap: Math.round((2 + i.plus * 2) * (1 + 0.5 * i.tier)), bars: 1 + Math.floor(i.plus / 3), cash: Math.round(50 * 1.6 ** i.plus * (1 + 0.3 * i.tier)) })
const barsHeld = (m: Mine) => m.bars.reduce((a, n) => a + n, 0)
export function canPlus(m: Mine, i: Item): boolean {
  const c = plusCost(i)
  return m.armory && i.plus < MAX_PLUS && m.scrap >= c.scrap && barsHeld(m) >= c.bars && m.money >= c.cash
}
/** Try to upgrade. A failed try uses the materials; the item itself is never harmed. */
export function plusUp(m: Mine, id: number, rnd: () => number = Math.random): 'up' | 'fail' | null {
  const i = find(m, id)
  if (!i || !canPlus(m, i)) return null
  const c = plusCost(i), ok = rnd() < plusOdds(m, i)
  m.scrap -= c.scrap; m.money -= c.cash
  takeBars(m, c.bars)
  if (ok) i.plus++
  return ok ? 'up' : 'fail'
}
/** Take ingots, always from the fullest rack. */
export function takeBars(m: Mine, n: number) { for (; n > 0; n--) m.bars[m.bars.indexOf(Math.max(...m.bars))]-- }
export const rerollCost = (i: Item) => ({ scrap: 4 + 4 * i.tier, rare: 1 + i.tier })
export const canReroll = (m: Mine, i: Item) => m.armory && m.scrap >= rerollCost(i).scrap && m.rare >= rerollCost(i).rare
/** Swap the quirk for a different one, with a fresh size. */
export function reroll(m: Mine, id: number, rnd: () => number = Math.random): boolean {
  const i = find(m, id)
  if (!i || !canReroll(m, i)) return false
  const c = rerollCost(i), pool = QUIRKS.filter((q) => q !== i.quirk)
  m.scrap -= c.scrap; m.rare -= c.rare
  i.quirk = pool[Math.floor(rnd() * pool.length)]
  i.roll[4] = rnd()
  refit(m)
  return true
}

// ------------------------------------------------------------------ what worn quirks and the skill tree add up to
export type Mods = Partial<Record<FxId, number>>
const totals = new WeakMap<Mine, Mods>()
/** Call after anything that changes what is worn or its quirks, or the skill tree. */
export const refit = (m: Mine) => { totals.delete(m) }
export function mods(m: Mine): Mods {
  let t = totals.get(m)
  if (!t) {
    t = {}
    const sum = t, on = m.bag.filter((i) => isWorn(m, i))
    const add = (fx: Mods) => { for (const [f, n] of Object.entries(fx) as [FxId, number][]) sum[f] = (sum[f] ?? 0) + n }
    for (const i of on) { add({ [i.quirk]: quirkSize(i) }); const l = legendOf(i.base); if (l) add({ [l.id]: 1 }) }
    for (const s of SETS) { const n = setCount(s, on); if (n > 1) add(s.two); if (n > 2) add(s.three) }
    for (const id of m.tree) add(nodeOf(id)!.fx)
    for (const id of m.done) add(projectOf(id)!.fx)
    for (const h of HOUSES.slice(0, m.houses)) add(h.fx)
    for (const q of perkMods(m)) add(q)
    totals.set(m, t)
  }
  return t
}
export const mod = (m: Mine, q: FxId) => mods(m)[q] ?? 0

// ------------------------------------------------------------------ saves
export function loadBag(m: Mine, r: Record<string, unknown>) {
  const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d)
  m.bag = []; m.nextItem = 1; m.scrap = Math.floor(num(r.scrap))
  if (Array.isArray(r.bag)) {
    for (const q of r.bag.slice(0, BAG + 40) as Partial<Item>[]) {
      if (!q || !baseOf(num(q.base, -1)) || !QUIRK[q.quirk as QuirkId] || !num(q.id)) continue
      m.bag.push({
        id: num(q.id), base: q.base!, tier: Math.min(TIERS.length - 1, Math.floor(num(q.tier))), lv: Math.max(1, Math.floor(num(q.lv, 1))), quirk: q.quirk!,
        roll: Array.from({ length: ROLLS }, (_, k) => Math.min(1, num(q.roll?.[k], 0.5))), plus: Math.min(MAX_PLUS, Math.floor(num(q.plus))), keep: q.keep === true,
      })
    }
    m.nextItem = Math.max(num(r.nextItem, 1), 1 + m.bag.reduce((a, i) => Math.max(a, i.id), 0))
    return
  }
  // from before items: each piece owned becomes a plain one, and what was worn stays worn (old saves held the design's number)
  const old = (r.worn ?? {}) as Record<string, unknown>, worn: Record<string, number> = {}
  m.own.forEach((n, g) => {
    if (!n) return
    const i = newItem(m, g, 0, 1, () => 0.5)
    i.quirk = QUIRKS[g % QUIRKS.length]
    m.bag.push(i)
    if (old[slotOf(i)] === g) worn[slotOf(i)] = i.id
  })
  r.worn = worn
}
