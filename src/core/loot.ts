// Loot: every piece of gear is its own item. A base (a design from the weaponsmith, or one that only the Static drop)
// has fixed stats that roll within a range, a tier, a level and one quirk. Part of core/mine.ts (re-exported there).
import { GEAR, type Gear, type Mine } from './mine'
import type { GearStat } from './mine'
import { type Attr, combatLevel, type Slot, type Ward, WARDS } from './hero'
import { level, perkMods } from './skills'
import { LEGEND_BASE, LEGENDS, legendOf, setCount, SETS } from './legends'
import { HOUSES, projectOf } from './rooms'
import { type FxId, nodeOf } from './tree'

export interface Tier { name: string; mult: number; scrap: number; weight: number }
export const TIERS: Tier[] = [
  { name: 'Common', mult: 1, scrap: 1, weight: 58 },
  { name: 'Uncommon', mult: 1.2, scrap: 3, weight: 27 },
  { name: 'Rare', mult: 1.5, scrap: 8, weight: 8 },
  { name: 'Epic', mult: 1.9, scrap: 20, weight: 1.5 },
  { name: 'Legendary', mult: 2.4, scrap: 60, weight: 0.15 },
  { name: 'Static', mult: 3, scrap: 150, weight: 0.015 },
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
/** zone: only drops there (and its set belongs to it); without one it turns up anywhere. power: what it does besides its numbers. */
export interface Base { name: string; kind: string; stat: GearStat; zone?: number; power?: Mods }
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
  // the Crack: what miners left behind
  { name: "Cracked lamp", kind: 'Charm', zone: 4, stat: { slot: 'trinket', atk: 1, hp: 5, attr: { tech: 1 } }, power: { ready: 0.15 } },
  { name: "Miner's trousers", kind: 'Legs', zone: 4, stat: { slot: 'legs', def: 3, hp: 5 } },
  { name: "Dented helmet", kind: 'Head', zone: 4, stat: { slot: 'helmet', def: 3, hp: 4 } },
  { name: "Crowbar", kind: 'Weapon', zone: 4, stat: { slot: 'weapon', style: 'melee', atk: 5, attr: { might: 1 } }, power: { combo: 0.03 } },
  // the Hollow: moss and gills, against the rot below it
  { name: "Murmur's hook", kind: 'Weapon', zone: 0, stat: { slot: 'weapon', style: 'melee', atk: 8, attr: { might: 2 } }, power: { soul: 0.015 } },
  { name: "Gill mask", kind: 'Head', zone: 0, stat: { slot: 'helmet', def: 4, hp: 4, ward: { rot: 14 } } },
  { name: "Moss wraps", kind: 'Hands', zone: 0, stat: { slot: 'gloves', atk: 1, def: 2, ward: { rot: 10 } } },
  { name: "Fungus cloak", kind: 'Back', zone: 0, stat: { slot: 'cape', def: 3, hp: 8, ward: { rot: 12 } }, power: { regen: 0.004 } },
  // the Spore Beds: rubbery roots, against the live water of the Relay
  { name: "Spore launcher", kind: 'Weapon', zone: 5, stat: { slot: 'weapon', style: 'ranged', atk: 9, attr: { precision: 3 } }, power: { burn: 0.2 } },
  { name: "Root boots", kind: 'Feet', zone: 5, stat: { slot: 'boots', def: 4, hp: 4, ward: { shock: 14 } } },
  { name: "Sap-skin coat", kind: 'Body', zone: 5, stat: { slot: 'chest', def: 8, hp: 10, ward: { shock: 18 } }, power: { sturdy: 0.05 } },
  { name: "Seed pod", kind: 'Charm', zone: 5, stat: { slot: 'trinket', atk: 2, hp: 8, ward: { shock: 10 } } },
  // the Drowned Relay: soaked through, against the furnaces
  { name: "Tuning fork", kind: 'Weapon', zone: 1, stat: { slot: 'weapon', style: 'magic', atk: 10, attr: { arcana: 3 } }, power: { chill: 0.12 } },
  { name: "Soaked cape", kind: 'Back', zone: 1, stat: { slot: 'cape', def: 4, hp: 10, ward: { heat: 16 } } },
  { name: "Diver's helm", kind: 'Head', zone: 1, stat: { slot: 'helmet', def: 7, hp: 6, ward: { heat: 18 } }, power: { ward: 0.08 } },
  { name: "Choir band", kind: 'Ring', zone: 1, stat: { slot: 'ring', atk: 4, attr: { arcana: 2 }, ward: { heat: 12 } } },
  // the Rust Works: thick and earthed, against the live rail
  { name: "Rivet gun", kind: 'Weapon', zone: 2, stat: { slot: 'weapon', style: 'ranged', atk: 12, attr: { tech: 3 } }, power: { rend: 0.03 } },
  { name: "Furnace plate", kind: 'Body', zone: 2, stat: { slot: 'chest', def: 11, hp: 10, ward: { shock: 22 } }, power: { thorns: 0.5 } },
  { name: "Earthed gauntlets", kind: 'Hands', zone: 2, stat: { slot: 'gloves', atk: 2, def: 5, ward: { shock: 18 } } },
  { name: "Cog leggings", kind: 'Legs', zone: 2, stat: { slot: 'legs', def: 8, hp: 6, ward: { shock: 18 } } },
  // the Dead Line: wool and lining, against the White Floor's cold
  { name: "Signal lance", kind: 'Weapon', zone: 6, stat: { slot: 'weapon', style: 'melee', atk: 14, attr: { might: 3, guard: 2 } }, power: { tempo: 0.4 } },
  { name: "Conductor's coat", kind: 'Back', zone: 6, stat: { slot: 'cape', def: 6, hp: 14, ward: { cold: 22 } } },
  { name: "Lined boots", kind: 'Feet', zone: 6, stat: { slot: 'boots', def: 7, hp: 6, ward: { cold: 20 } }, power: { dodge: 0.04 } },
  { name: "Stopped watch", kind: 'Charm', zone: 6, stat: { slot: 'trinket', atk: 4, hp: 6, ward: { cold: 16 } }, power: { haste: 0.12 } },
  // the White Floor: sealed and clean, against the cold of the Archive
  { name: "White needle", kind: 'Weapon', zone: 3, stat: { slot: 'weapon', style: 'magic', atk: 15, attr: { arcana: 4 } }, power: { execute: 0.5 } },
  { name: "Clean suit", kind: 'Body', zone: 3, stat: { slot: 'chest', def: 13, hp: 15, ward: { cold: 28 } } },
  { name: "Blank visor", kind: 'Head', zone: 3, stat: { slot: 'helmet', def: 9, hp: 6, ward: { cold: 24 } }, power: { crit: 0.08 } },
  { name: "Quiet gloves", kind: 'Hands', zone: 3, stat: { slot: 'gloves', atk: 5, def: 3, ward: { cold: 18 } } },
  // the Archive: copies of you, against everything the Source sends
  { name: "Your own blade", kind: 'Weapon', zone: 7, stat: { slot: 'weapon', style: 'melee', atk: 17, attr: { might: 4 } }, power: { rage: 0.5 } },
  { name: "Mirror shard", kind: 'Tool', zone: 7, stat: { slot: 'accessory', atk: 7, attr: { tech: 3 }, ward: { rot: 14, shock: 14, heat: 14, cold: 14 } }, power: { counter: 0.8 } },
  { name: "Reflected ring", kind: 'Ring', zone: 7, stat: { slot: 'ring', atk: 6, attr: { arcana: 3 }, ward: { rot: 14, shock: 14, heat: 14, cold: 14 } } },
  { name: "Second shadow", kind: 'Back', zone: 7, stat: { slot: 'cape', def: 8, hp: 18, ward: { rot: 18, shock: 18, heat: 18, cold: 18 } }, power: { opener: 0.6 } },
  // the Source
  { name: "The first tone", kind: 'Weapon', zone: 8, stat: { slot: 'weapon', style: 'magic', atk: 20, attr: { arcana: 5 } }, power: { echo: 0.25 } },
  { name: "Carrier crown", kind: 'Head', zone: 8, stat: { slot: 'helmet', def: 12, hp: 14, ward: { rot: 22, shock: 22, heat: 22, cold: 22 } }, power: { over: 0.25 } },
  { name: "Root cables", kind: 'Legs', zone: 8, stat: { slot: 'legs', def: 13, hp: 12, ward: { rot: 22, shock: 22, heat: 22, cold: 22 } }, power: { regen: 0.006 } },
  { name: "Zero ring", kind: 'Ring', zone: 8, stat: { slot: 'ring', atk: 10, attr: { precision: 4 }, ward: { rot: 14, shock: 14, heat: 14, cold: 14 } }, power: { bounty: 0.4 } },
]
export const baseOf = (b: number): Base | Gear | undefined => (b >= LEGEND_BASE ? LEGENDS[b - LEGEND_BASE] : b >= DROP_BASE ? DROPS[b - DROP_BASE] : GEAR[b])
/** Sprite of a base's icon. */
export const iconOf = (b: number) => (b >= LEGEND_BASE ? 'legend' + (b - LEGEND_BASE) : b >= DROP_BASE ? 'drop' + (b - DROP_BASE) : 'gear' + b)

/** roll: 0 to 1 for attack, defence, health and paths together with the quirk, in that order. lv: the item's level. */
/** more: further quirks of the better tiers, each with its own roll. */
export interface Item { id: number; base: number; tier: number; lv: number; roll: number[]; quirk: QuirkId; plus: number; keep: boolean; more?: { q: QuirkId; r: number }[] }
/** Quirks on top of the first, by tier. */
export const MORE_QUIRKS = [0, 0, 1, 1, 2, 3]
export const ROLLS = 5
/** The worst and best roll of a stat, as a share of the base's number. */
export const ROLL_RANGE: [number, number] = [0.8, 1.2]
export const LEVEL_GAIN = 0.08
export const PLUS_GAIN = 0.07
export const MAX_PLUS = 10
export const BAG = 60

const span = (q: number) => ROLL_RANGE[0] + (ROLL_RANGE[1] - ROLL_RANGE[0]) * q
/** Everything about an item that multiplies its stats, before the rolls. */
const power = (i: Item) => TIERS[i.tier].mult * (1 + LEVEL_GAIN * (i.lv - 1)) * (1 + PLUS_GAIN * i.plus)
export interface Stats { atk: number; def: number; hp: number; attr: Partial<Record<Attr, number>>; ward: Partial<Record<Ward, number>> }
export function statsOf(i: Item): Stats {
  const s = baseOf(i.base)!.stat, k = power(i), n = (v: number | undefined, r: number) => (v ? Math.max(1, Math.round(v * k * span(i.roll[r]))) : 0)
  // paths grow slower than the rest, so skills stay their main source
  const a = Math.sqrt(k) * span(i.roll[3])
  return { atk: n(s.atk, 0), def: n(s.def, 1), hp: n(s.hp, 2), attr: Object.fromEntries(Object.entries(s.attr ?? {}).map(([p, v]) => [p, Math.max(1, Math.round((v as number) * a))])),
    ward: Object.fromEntries(WARDS.filter((w) => s.ward?.[w]).map((w) => [w, Math.round(s.ward![w]! * a)])) }
}
const size = (i: Item, q: QuirkId, r: number) => QUIRK[q].n * span(r) * (1 + 0.15 * i.tier)
export const quirkSize = (i: Item) => size(i, i.quirk, i.roll[4])
/** Every quirk on a piece with its size, the main one first. */
export const quirksOf = (i: Item): [QuirkId, number][] => [[i.quirk, quirkSize(i)], ...(i.more ?? []).map((e): [QuirkId, number] => [e.q, size(i, e.q, e.r)])]
/** What a named piece does besides its numbers; better tiers do more of it. */
export const powerOf = (i: Item): Mods => Object.fromEntries(Object.entries((baseOf(i.base) as Base).power ?? {}).map(([f, n]) => [f, (n as number) * (1 + 0.15 * i.tier)]))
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
  const i: Item = { id: m.nextItem++, base, tier, lv: Math.max(1, Math.floor(lv)), roll: Array.from({ length: ROLLS }, () => rnd()), quirk: QUIRKS[Math.floor(rnd() * QUIRKS.length)], plus: 0, keep: false }
  if (MORE_QUIRKS[tier]) {
    const pool = QUIRKS.filter((q) => q !== i.quirk)
    i.more = Array.from({ length: MORE_QUIRKS[tier] }, () => ({ q: pool.splice(Math.floor(rnd() * pool.length), 1)[0], r: rnd() }))
  }
  return i
}
/** What the weaponsmith makes gets better with Weaponcraft: its level (made to fit the hero, so never too strong to wear), and the odds of a better tier (epic at most). */
export const craftLevel = (m: Mine) => Math.min(1 + Math.floor(level(m, 'armory') / 7), Math.max(1, Math.floor(combatLevel(m) / 4)))
export const craftItem = (m: Mine, g: number, rnd: () => number) => newItem(m, g, rollTier(rnd, level(m, 'armory') / 60 + mod(m, 'smith'), 3), craftLevel(m), rnd)
/** Two drops in three are the zone's own gear. */
export const OWN_SHARE = 0.67
export function dropItem(m: Mine, lv: number, luck: number, rnd: () => number, zone = -1, atLeast = 0) {
  const own = DROPS.map((_, k) => k).filter((k) => DROPS[k].zone === zone), any = DROPS.map((_, k) => k).filter((k) => DROPS[k].zone === undefined)
  const pool = own.length && rnd() < OWN_SHARE ? own : any
  return newItem(m, DROP_BASE + pool[Math.floor(rnd() * pool.length)], Math.max(atLeast, rollTier(rnd, luck)), lv, rnd)
}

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
/** Better and higher-level pieces cost more to upgrade; from +7 on each step also takes a boss core. */
export const plusCost = (i: Item) => ({ scrap: Math.round((2 + i.plus * 2) * (1 + 0.5 * i.tier) * (1 + 0.1 * (i.lv - 1))), bars: 1 + Math.floor(i.plus / 3), cash: Math.round(50 * 1.7 ** i.plus * (1 + 0.3 * i.tier) * (1 + 0.3 * (i.lv - 1))), cores: i.plus >= 6 ? 1 : 0 })
const barsHeld = (m: Mine) => m.bars.reduce((a, n) => a + n, 0)
export function canPlus(m: Mine, i: Item): boolean {
  const c = plusCost(i)
  return m.armory && i.plus < MAX_PLUS && m.scrap >= c.scrap && barsHeld(m) >= c.bars && m.money >= c.cash && m.raid.cores >= c.cores
}
/** Try to upgrade. A failed try uses the materials; the item itself is never harmed. */
export function plusUp(m: Mine, id: number, rnd: () => number = Math.random): 'up' | 'fail' | null {
  const i = find(m, id)
  if (!i || !canPlus(m, i)) return null
  const c = plusCost(i), ok = rnd() < plusOdds(m, i)
  m.scrap -= c.scrap; m.money -= c.cash; m.raid.cores -= c.cores
  takeBars(m, c.bars)
  if (ok) i.plus++
  return ok ? 'up' : 'fail'
}
/** Take ingots, always from the fullest rack. */
export function takeBars(m: Mine, n: number) { for (; n > 0; n--) m.bars[m.bars.indexOf(Math.max(...m.bars))]-- }
/** Refining raises a piece by one tier, up to legendary. This is where late gems and static ore go. */
export const refineCost = (i: Item) => ({ cash: Math.round(2500 * 6 ** i.tier * (1 + 0.2 * (i.lv - 1))), gems: 50 * 3 ** i.tier, rare: 25 * 3 ** i.tier, cores: i.tier * 2 })
export const canRefine = (m: Mine, i: Item) => { const c = refineCost(i); return m.armory && i.base < LEGEND_BASE && i.tier < 4 && m.money >= c.cash && m.gems >= c.gems && m.rare >= c.rare && m.raid.cores >= c.cores }
export function refine(m: Mine, id: number, rnd: () => number = Math.random): boolean {
  const i = find(m, id)
  if (!i || !canRefine(m, i)) return false
  const c = refineCost(i)
  m.money -= c.cash; m.gems -= c.gems; m.rare -= c.rare; m.raid.cores -= c.cores
  i.tier++
  // the better tiers bring another quirk
  while ((i.more?.length ?? 0) < MORE_QUIRKS[i.tier]) { const pool = QUIRKS.filter((q) => q !== i.quirk && !i.more?.some((e) => e.q === q)); (i.more ??= []).push({ q: pool[Math.floor(rnd() * pool.length)], r: rnd() }) }
  refit(m)
  return true
}
export const rerollCost = (i: Item) => ({ scrap: 4 + 4 * i.tier, rare: 1 + i.tier })
export const canReroll = (m: Mine, i: Item) => m.armory && m.scrap >= rerollCost(i).scrap && m.rare >= rerollCost(i).rare
/** Swap the quirk for a different one, with a fresh size. */
export function reroll(m: Mine, id: number, rnd: () => number = Math.random): boolean {
  const i = find(m, id)
  if (!i || !canReroll(m, i)) return false
  const c = rerollCost(i), pool = QUIRKS.filter((q) => q !== i.quirk && !i.more?.some((e) => e.q === q))
  m.scrap -= c.scrap; m.rare -= c.rare
  i.quirk = pool[Math.floor(rnd() * pool.length)]
  i.roll[4] = rnd()
  refit(m)
  return true
}

// ------------------------------------------------------------------ what worn quirks and the skill tree add up to
import { FISH } from './fish'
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
    for (const i of on) { for (const [q, n] of quirksOf(i)) add({ [q]: n }); add(powerOf(i)); const l = legendOf(i.base); if (l) add({ [l.id]: 1 }) }
    for (const s of SETS) { const n = setCount(s, on); if (n > 1) add(s.two); if (n >= s.bases.length) add(s.three) }
    for (const id of m.tree) add(nodeOf(id)!.fx)
    for (const id of m.done) add(projectOf(id)!.fx)
    for (const h of HOUSES.slice(0, m.houses)) add(h.fx)
    for (const q of perkMods(m)) add(q)
    FISH.forEach((f, k) => { if (f.old && m.fish.best[k]) add(f.old) })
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
        ...(Array.isArray(q.more) && q.more.length ? { more: q.more.filter((e) => e && QUIRK[e.q]).slice(0, 3).map((e) => ({ q: e.q, r: Math.min(1, num(e.r, 0.5)) })) } : {}),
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
