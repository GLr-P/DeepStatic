// Skills: one per building, levelled 1 to 99 by putting time into it. Part of core/mine.ts.
// Every building runs by itself. The one in focus runs at full speed and is the only one that gains XP;
// the rest crawl along at SLOW. Each level makes its building a little faster.
import type { Event, Mine, Place } from './mine'
import { mod } from './loot'

export const SKILL: Record<Place, string> = {
  drill: 'Mining', forge: 'Smithing', jeweler: 'Jewelcraft', armory: 'Weaponcraft', forester: 'Forestry', farm: 'Farming', butcher: 'Butchery', yard: 'Training',
}
export const PLACES: Place[] = ['drill', 'forge', 'jeweler', 'armory', 'forester', 'farm', 'butcher', 'yard']
export const MAX_LEVEL = 99
/** slow: how fast a building runs out of focus; level: speed added per level (1%: a 99 runs about twice as fast).
 *  An object so tests of single buildings can switch both off. */
export const SPEED = { slow: 0.1, level: 0.01 }
/** XP per action grows with level, so the top levels take weeks instead of years. */
export const XP_GROWTH = 0.1

/** Total XP to reach each level (index = level); the usual 1-99 curve: 83 for level 2, about 101k for 50, 13M for 99. */
export const XP_AT: number[] = (() => {
  const t = [0, 0]
  let pts = 0
  for (let l = 1; l < MAX_LEVEL; l++) { pts += Math.floor(l + 300 * 2 ** (l / 7)); t.push(Math.floor(pts / 4)) }
  return t
})()
export function levelOf(xp: number): number {
  let l = 1
  while (l < MAX_LEVEL && xp >= XP_AT[l + 1]) l++
  return l
}
export const level = (m: Mine, at: Place) => levelOf(m.xp[at])
/** 0 to 1 through the current level. */
export function progress(m: Mine, at: Place): number {
  const l = level(m, at)
  return l >= MAX_LEVEL ? 1 : (m.xp[at] - XP_AT[l]) / (XP_AT[l + 1] - XP_AT[l])
}
export const totalLevel = (m: Mine) => PLACES.reduce((a, p) => a + level(m, p), 0)

// ------------------------------------------------------------------ perks
/** What a perk changes at its building. speed, xp, price: +share. double: chance of two. save: chance the inputs
 *  aren't used. idle: out-of-focus speed times (1 + n). find: rare finds (1 + n) times as often. gems, static: the drill's. */
export type Effect = 'speed' | 'xp' | 'price' | 'double' | 'save' | 'idle' | 'find' | 'gems' | 'static'
export interface Perk { name: string; text: string; fx: Effect; n: number }
/** Every PERK_EVERY levels one pick of two. Tiers 10, 20 and 30 for now. */
export const PERK_EVERY = 10
const p = (name: string, text: string, fx: Effect, n: number): Perk => ({ name, text, fx, n })
export const PERKS: Record<Place, [Perk, Perk][]> = {
  drill: [
    [p('Bigger gears', 'Digs 20% faster', 'speed', 0.2), p('Gem nose', 'Gems turn up 30% more often', 'gems', 0.3)],
    [p('Self-feeding', 'Runs at 30% out of focus', 'idle', 2), p('Static sense', '50% more static ore', 'static', 0.5)],
    [p('Prospector', '25% more XP', 'xp', 0.25), p('Deep finds', 'Geodes twice as often', 'find', 1)],
  ],
  forge: [
    [p('Bellows', 'Smelts 20% faster', 'speed', 0.2), p('Thrift', '15% chance the ore isn\'t used', 'save', 0.15)],
    [p('Banked coals', 'Runs at 30% out of focus', 'idle', 2), p('Double pour', '10% chance of two ingots', 'double', 0.1)],
    [p('Master\'s eye', '25% more XP', 'xp', 0.25), p('Clean melt', '15% more chance the ore isn\'t used', 'save', 0.15)],
  ],
  jeweler: [
    [p('Steady hands', 'Makes rings 20% faster', 'speed', 0.2), p('Fine setting', 'Rings sell for 20% more', 'price', 0.2)],
    [p('Apprentice', 'Runs at 30% out of focus', 'idle', 2), p('Gem saver', '15% chance the gems aren\'t used', 'save', 0.15)],
    [p('Loupe', '25% more XP', 'xp', 0.25), p('Twin cut', '10% chance of two rings', 'double', 0.1)],
  ],
  armory: [
    [p('Jig', 'Makes goods 20% faster', 'speed', 0.2), p('Etching', 'Goods sell for 20% more', 'price', 0.2)],
    [p('Night shift', 'Runs at 30% out of focus', 'idle', 2), p('Scrap reuse', '15% chance the ingots aren\'t used', 'save', 0.15)],
    [p('Pattern book', '25% more XP', 'xp', 0.25), p('Batch work', '10% chance of two goods', 'double', 0.1)],
  ],
  forester: [
    [p('Long saw', 'Cuts and regrows 20% faster', 'speed', 0.2), p('Clean fell', '15% chance a tree gives double', 'double', 0.15)],
    [p('Seedlings', 'Runs at 30% out of focus', 'idle', 2), p('Heart search', 'Heartwood twice as often', 'find', 1)],
    [p('Woodlore', '25% more XP', 'xp', 0.25), p('Old growth', '15% more chance of double wood', 'double', 0.15)],
  ],
  farm: [
    [p('Rich soil', 'Grows 20% faster', 'speed', 0.2), p('Big harvest', '15% chance a plot gives double', 'double', 0.15)],
    [p('Scarecrow', 'Runs at 30% out of focus', 'idle', 2), p('Odd seeds', 'Star seeds twice as often', 'find', 1)],
    [p('Almanac', '25% more XP', 'xp', 0.25), p('Market stall', 'Crops sell for 25% more', 'price', 0.25)],
  ],
  butcher: [
    [p('Sharp knives', 'Works 20% faster', 'speed', 0.2), p('Clean cuts', '15% chance of double meat', 'double', 0.15)],
    [p('Feed trough', 'Runs at 30% out of focus', 'idle', 2), p('Trophy hunt', 'Prime horns twice as often', 'find', 1)],
    [p('Old ways', '25% more XP', 'xp', 0.25), p('Smokehouse', 'Meat sells for 25% more', 'price', 0.25)],
  ],
  yard: [
    [p('Heavy bags', 'Bouts 20% faster', 'speed', 0.2), p('Drill sergeant', '20% more XP', 'xp', 0.2)],
    [p('Sparring partner', '15% chance a bout counts twice', 'double', 0.15), p('Cold showers', '15% more XP', 'xp', 0.15)],
    [p('Iron routine', 'Bouts 25% faster', 'speed', 0.25), p('Second wind', '20% more chance a bout counts twice', 'double', 0.2)],
  ],
}
/** Picking again costs this much cash per tier (a cheap change of mind). */
export const REPICK_COST = 100
export const perkOpen = (m: Mine, at: Place, tier: number) => level(m, at) >= (tier + 1) * PERK_EVERY
/** Sum of one effect over the perks picked at a building. */
export const fx = (m: Mine, at: Place, e: Effect) => m.perks[at].reduce((a, pick, tier) => (pick >= 0 && PERKS[at][tier][pick].fx === e ? a + PERKS[at][tier][pick].n : a), 0)
/** Tiers open but not picked yet. */
export const perksDue = (m: Mine, at: Place) => PERKS[at].filter((_, tier) => perkOpen(m, at, tier) && m.perks[at][tier] < 0).length
export const repickCost = (tier: number) => REPICK_COST * (tier + 1)
export function pickPerk(m: Mine, at: Place, tier: number, pick: number): boolean {
  if (!PERKS[at][tier] || (pick !== 0 && pick !== 1) || !perkOpen(m, at, tier) || m.perks[at][tier] === pick) return false
  const had = m.perks[at][tier] >= 0
  if (had && m.money < repickCost(tier)) return false
  if (had) m.money -= repickCost(tier)
  m.perks[at][tier] = pick
  return true
}
/** True with this chance. */
export const roll = (chance: number, rnd: () => number = Math.random) => chance > 0 && rnd() < chance

// ------------------------------------------------------------------ rare finds
/** Gathering buildings in focus sometimes turn up something rare: chance per action, and what it sells for. Kept for crafting later. */
export interface Find { name: string; at: Place; chance: number; price: number }
export const FINDS: Find[] = [
  { name: 'Glitch geode', at: 'drill', chance: 1 / 1500, price: 250 },
  { name: 'Heartwood', at: 'forester', chance: 1 / 150, price: 250 },
  { name: 'Star seed', at: 'farm', chance: 1 / 400, price: 250 },
  { name: 'Prime horn', at: 'butcher', chance: 1 / 60, price: 250 },
]
/** Roll for finds after n actions at a building in focus. */
export function seek(m: Mine, at: Place, n: number, rnd: () => number = Math.random, ev?: Event[]) {
  if (!focused(m, at) || n <= 0) return
  const k = FINDS.findIndex((q) => q.at === at)
  if (k < 0) return
  const due = n * FINDS[k].chance * (1 + fx(m, at, 'find') + mod(m, 'find')), got = Math.floor(due) + (rnd() < due % 1 ? 1 : 0)
  if (!got) return
  m.finds[k] += got
  ev?.push({ type: 'find', k, n: got })
}

/** Buildings that can be in focus at once: one, one more with crew quarters, and later one from research. */
export const focusSlots = (m: Mine) => 1 + (m.dug.crew ? 1 : 0) + mod(m, 'slots')
export const focused = (m: Mine, at: Place) => m.focus === at || m.also.includes(at)
/** Crew quarters also speed up everything out of focus. */
export const CREW_SPEED = 0.5
/** How fast a building runs now: focus (or its idle perk), its level and its speed perks. */
export const pace = (m: Mine, at: Place) => (focused(m, at) ? 1 + mod(m, 'foreman') : SPEED.slow * (1 + fx(m, at, 'idle')) * (1 + mod(m, 'crew') + (m.dug.crew ? CREW_SPEED : 0))) * (1 + SPEED.level * (level(m, at) - 1)) * (1 + fx(m, at, 'speed') + mod(m, `at-${at}`))
/** XP for one action is worth this much more at the building's level, and with XP perks. */
export const xpRate = (m: Mine, at: Place) => (1 + XP_GROWTH * (level(m, at) - 1)) * (1 + fx(m, at, 'xp') + mod(m, 'xp'))

/** Add XP for work done at a building; only the focused one learns. */
export function gain(m: Mine, at: Place, xp: number, ev?: Event[]) {
  if (!focused(m, at) || xp <= 0) return
  const before = level(m, at)
  m.xp[at] = Math.min(XP_AT[MAX_LEVEL], m.xp[at] + xp * xpRate(m, at))
  const now = level(m, at)
  if (now > before) ev?.push({ type: 'level', at, level: now })
}

export const canFocus = (m: Mine, at: Place) => at === 'drill' || m[at]
export function setFocus(m: Mine, at: Place): boolean {
  if (!canFocus(m, at)) return false
  if (focused(m, at)) return true
  // the last picks stay in focus, as many as there are slots
  m.also = [m.focus, ...m.also].slice(0, focusSlots(m) - 1)
  m.focus = at
  return true
}
