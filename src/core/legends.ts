// Legendaries (one per path, each changes how a run plays), gear sets, and what each class adds in raids.
// Part of core/mine.ts (re-exported there).
import type { Mine, Place } from './mine'
import { type Base, craftLevel, type Item, LEGENDARY, newItem, refit, stow } from './loot'
import { canPay, payPrice, type Price } from './rooms'
import { level } from './skills'
import type { Attr } from './hero'
import type { FxId } from './tree'

export type LegendId = 'l-heart' | 'l-sight' | 'l-glass' | 'l-wall' | 'l-ever' | 'l-eye'
/** What each does, in words. The rules are in raid.ts. */
export const LEGEND_TEXT: Record<LegendId, string> = {
  'l-heart': 'Kills heal 5% of your health. 1% more damage for every 3 Forestry levels',
  'l-sight': 'Every fifth attack goes through every foe as a critical hit',
  'l-glass': 'Every ability also strikes the three nearest foes with lightning',
  'l-wall': 'Blocking sends out a shockwave that deals twice your defence',
  'l-ever': 'Once a raid, get back up with half your health instead of falling',
  'l-eye': 'A turret fights beside you all raid and fires twice as fast',
}
/** Numbers of legendary bases follow this. */
export const LEGEND_BASE = 200
/** boss: whose trophy it takes (zone number). part: what the building makes for it once its skill is high enough. */
export interface Legend extends Base { id: LegendId; path: Attr; boss: number; part: string; at: Place; lv: number; cost: Price }
export const LEGENDS: Legend[] = [
  { id: 'l-heart', name: 'Heartwood cleaver', kind: 'Weapon', path: 'might', boss: 0, part: 'Heartwood', at: 'forester', lv: 30, cost: { cash: 15000, wood: 120, bars: 30, cores: 2 }, stat: { slot: 'weapon', style: 'melee', atk: 10, attr: { might: 4 } } },
  { id: 'l-eye', name: 'The overseer', kind: 'Tool', path: 'tech', boss: 0, part: 'Core motor', at: 'drill', lv: 30, cost: { cash: 15000, rare: 40, bars: 40, cores: 2 }, stat: { slot: 'accessory', atk: 5, attr: { tech: 4 } } },
  { id: 'l-glass', name: 'Choirglass staff', kind: 'Weapon', path: 'arcana', boss: 1, part: 'Flawless lens', at: 'jeweler', lv: 35, cost: { cash: 30000, gems: 120, bars: 20, cores: 3 }, stat: { slot: 'weapon', style: 'magic', atk: 10, attr: { arcana: 4 } } },
  { id: 'l-ever', name: 'Evergreen mantle', kind: 'Back', path: 'vigour', boss: 1, part: 'Evergreen seed', at: 'farm', lv: 35, cost: { cash: 30000, wood: 80, gems: 60, cores: 3 }, stat: { slot: 'cape', def: 4, hp: 16, attr: { vigour: 4 } } },
  { id: 'l-wall', name: 'Lattice plate', kind: 'Body', path: 'guard', boss: 2, part: 'Living steel', at: 'forge', lv: 40, cost: { cash: 50000, bars: 90, rare: 30, cores: 4 }, stat: { slot: 'chest', def: 11, hp: 8, attr: { guard: 4 } } },
  { id: 'l-sight', name: 'Longsight', kind: 'Weapon', path: 'precision', boss: 3, part: 'Black sinew', at: 'butcher', lv: 45, cost: { cash: 80000, wood: 100, rare: 60, cores: 6 }, stat: { slot: 'weapon', style: 'ranged', atk: 11, attr: { precision: 4 } } },
]
export const legendOf = (base: number): Legend | undefined => LEGENDS[base - LEGEND_BASE]
/** What a boss leaves behind, by zone. */
export const TROPHY = ['Dead screen', 'Silver tongue', 'Bent strut', 'First word']
/** Chance of a trophy (certain the first time a boss falls in its own zone), and of the finished legendary itself. */
export const TROPHY_DROP = 0.35, LEGEND_DROP = 0.02

export const legendReady = (m: Mine, l: Legend) => m.armory && m.raid.trophies[l.boss] > 0 && level(m, l.at) >= l.lv && canPay(m, l.cost)
export function makeLegend(m: Mine, k: number, rnd: () => number = Math.random): Item | null {
  const l = LEGENDS[k]
  if (!l || !legendReady(m, l)) return null
  payPrice(m, l.cost)
  m.raid.trophies[l.boss]--
  const i = newItem(m, LEGEND_BASE + k, LEGENDARY, Math.max(craftLevel(m), l.boss * 3 + 1), rnd)
  i.keep = true
  stow(m, i)
  refit(m)
  return i
}

/** Three pieces each: two worn give the first bonus, all three the second as well. Bases are numbers from DROPS. */
export interface GearSet { name: string; bases: number[]; two: Partial<Record<FxId, number>>; three: Partial<Record<FxId, number>> }
export const SETS: GearSet[] = [
  { name: 'Riot', bases: [100, 105, 109], two: { block: 0.08 }, three: { thorns: 0.6, leech: 0.03 } },
  { name: 'Long wave', bases: [101, 106, 111], two: { crit: 0.08 }, three: { ricochet: 0.25, swift: 0.1 } },
  { name: 'Broadcast', bases: [102, 104, 110], two: { haste: 0.15 }, three: { echo: 0.15, over: 0.2 } },
  { name: 'Wanderer', bases: [103, 107, 108], two: { dodge: 0.05 }, three: { greed: 0.3, luck: 0.4, regen: 0.004 } },
]
export const setOf = (base: number) => SETS.find((s) => s.bases.includes(base))
export const setCount = (s: GearSet, on: Item[]) => s.bases.filter((b) => on.some((i) => i.base === b)).length

/** What a class adds in raids: a pure path does one thing, a hybrid something of both. */
export const CLASS_FX: Record<string, Partial<Record<FxId, number>>> = {
  Berserker: { swift: 0.1 }, Mage: { over: 0.2 }, Guardian: { block: 0.08 }, Druid: { regen: 0.006 }, Hunter: { crit: 0.08 }, Engineer: { haste: 0.15 },
  Spellblade: { arc: 0.15 }, Juggernaut: { thorns: 0.5 }, Wildheart: { leech: 0.03 }, Reaver: { execute: 0.35 }, Wrecker: { over: 0.25 },
  Runeguard: { ward: 0.15 }, Grovecaller: { feast: 0.5, regen: 0.003 }, Hexshot: { ricochet: 0.2 }, Technomancer: { haste: 0.2 },
  Sentinel: { ward: 0.1, regen: 0.003 }, Vanguard: { counter: 0.6 }, Bulwark: { block: 0.06, dodge: 0.03 }, Stalker: { opener: 0.5 }, Tinker: { sentry: 1 }, Gunslinger: { swift: 0.06, crit: 0.05 },
}
