// Skills: one per building, levelled 1 to 99 by putting time into it. Part of core/mine.ts.
// Every building runs by itself. The one in focus runs at full speed and is the only one that gains XP;
// the rest crawl along at SLOW. Each level makes its building a little faster.
import { type Event, type Mine, openVeins, type Place } from './mine'
import { type Mods, mod, refit } from './loot'
import { type FxId, fxText } from './tree'

export const SKILL: Record<Place, string> = {
  drill: 'Mining', forge: 'Smithing', jeweler: 'Jewelcraft', armory: 'Weaponcraft', forester: 'Forestry', farm: 'Farming', butcher: 'Butchery', yard: 'Training',
}
export const PLACES: Place[] = ['drill', 'forge', 'jeweler', 'armory', 'forester', 'farm', 'butcher', 'yard']
export const MAX_LEVEL = 99
/** slow: how fast a building runs out of focus; level: speed added per level (1%: a 99 runs about twice as fast).
 *  An object so tests of single buildings can switch both off. */
export const SPEED = { slow: 0.1, level: 0.01 }
/** XP per action grows with level, so the top levels take weeks instead of years. */
export const XP_GROWTH = 0.02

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
export const fishLevel = (m: Mine) => levelOf(m.fish.xp)
export function fishProgress(m: Mine): number { const l = fishLevel(m); return l >= MAX_LEVEL ? 1 : (m.fish.xp - XP_AT[l]) / (XP_AT[l + 1] - XP_AT[l]) }
/** Every building's skill, and what fishing has gone up by. */
export const totalLevel = (m: Mine) => PLACES.reduce((a, p) => a + level(m, p), 0) + fishLevel(m) - 1

// ------------------------------------------------------------------ perks
/** What a perk changes at its building. speed, xp, price: +share. double: chance of two. save: chance the inputs
 *  aren't used. idle: out-of-focus speed times (1 + n). find: rare finds (1 + n) times as often. gems, static: the drill's. */
export type Effect = 'speed' | 'xp' | 'price' | 'double' | 'save' | 'idle' | 'find' | 'gems' | 'static'
/** From level 40 on, some reach past their building (mods): the hero, the building next door, the whole town. */
export interface Perk { name: string; text: string; fx: Effect | null; n: number; mods?: Mods }
/** Every PERK_EVERY levels one pick of two, up to level 90. */
export const PERK_EVERY = 10
const p = (name: string, text: string, fx: Effect, n: number): Perk => ({ name, text, fx, n })
const t = (name: string, mods: Mods): Perk => ({ name, text: '', fx: null, n: 0, mods })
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
/** 40: the hero. 50: this building. 60: its neighbours. 70: the hero again. 80: the town. 90: the big one. */
const HIGH: Record<Place, [Perk, Perk][]> = {
  drill: [
    [t('Quick hands', { swift: 0.08 }), t('Rock skin', { def: 6, hp: 15 })],
    [p('Core tap', '', 'speed', 0.3), p('Crystal seams', '', 'gems', 0.5)],
    [t('Ore chute', { 'at-forge': 0.3 }), t('Gem chute', { 'at-jeweler': 0.3 })],
    [t('Rock breaker', { bane: 0.15 }), t('Motor arm', { sentry: 1 })],
    [t('Deep crew', { crew: 0.4 }), p('Rich seams', '', 'static', 1)],
    [t('Heart of the drill', { foreman: 0.25 }), t('Live wire', { arc: 0.2, tech: 5 })],
  ],
  forge: [
    [t('Tempered', { thorns: 0.4 }), t('Fire breath', { burn: 0.15 })],
    [p('White heat', '', 'speed', 0.3), p('Triple mould', '', 'double', 0.2)],
    [t('Standing order', { 'at-armory': 0.3 }), t('Hot tools', { 'at-drill': 0.3 })],
    [t('Banded iron', { block: 0.08 }), t('Slag armour', { bulk: 0.1 })],
    [t('Slow burn', { offline: 0.3 }), p('Nothing wasted', '', 'save', 0.25)],
    [t('Molten core', { burn: 0.35, crush: 0.1 }), t('Unbroken', { ward: 0.25, guard: 5 })],
  ],
  jeweler: [
    [t('Focus stone', { haste: 0.12 }), t('Lucky charm', { luck: 0.3 })],
    [p('Fast setting', '', 'speed', 0.3), p('Private buyers', '', 'price', 0.35)],
    [t('Gem call', { gems: 0.4 }), t('Fine fittings', { 'at-armory': 0.3 })],
    [t('Prism', { over: 0.15 }), t('Bright cut', { crit: 0.08 })],
    [t('Good name', { price: 0.12 }), p('Triplets', '', 'double', 0.2)],
    [t('Resonance', { echo: 0.2, arcana: 5 }), t('Star of the shop', { price: 0.2, greed: 0.5 })],
  ],
  armory: [
    [t('Own steel', { atk: 5 }), t('Fitted plates', { def: 7 })],
    [p('Assembly line', '', 'speed', 0.3), p('Maker\'s mark', '', 'price', 0.35)],
    [t('Better picks', { 'at-drill': 0.3 }), t('Better saws', { 'at-forester': 0.3 })],
    [t('Sharpened', { crush: 0.1 }), t('Sight glass', { opener: 0.4 })],
    [t('Long shifts', { awaycap: 4 }), p('Two by two', '', 'double', 0.2)],
    [t('Master smith', { crush: 0.18, atk: 10 }), t('Quartermaster', { luck: 0.6, greed: 0.4 })],
  ],
  forester: [
    [t('Bark coat', { bark: 0.05 }), t('Sap drinker', { leech: 0.025 })],
    [p('Fast growth', '', 'speed', 0.3), p('Split trunks', '', 'double', 0.25)],
    [t('Fence posts', { 'at-farm': 0.3 }), t('Dry fuel', { 'at-forge': 0.3 })],
    [t('Felling blow', { execute: 0.35 }), t('Deep roots', { regen: 0.005 })],
    [t('Warm houses', { crew: 0.4 }), p('Heart of the wood', '', 'find', 1.5)],
    [t('Bloodwood grove', { leech: 0.05, might: 5 }), t('Old giant', { hpp: 0.2, bark: 0.08 })],
  ],
  farm: [
    [t('Good meals', { hp: 30 }), t('Packed lunch', { feast: 0.5 })],
    [p('Two seasons', '', 'speed', 0.3), p('Heavy heads', '', 'double', 0.25)],
    [t('Fat feed', { 'at-butcher': 0.3 }), t('Pollen', { 'at-forester': 0.3 })],
    [t('Overgrowth', { overheal: 1 }), t('Herb garden', { regen: 0.005 })],
    [t('Full stores', { offline: 0.3 }), p('Farm shop', '', 'price', 0.4)],
    [t('Endless summer', { offline: 0.3, awaycap: 6 }), t('Life in bloom', { hpp: 0.18, vigour: 5 })],
  ],
  butcher: [
    [t('Clean strike', { crit: 0.06 }), t('Thick hide', { def: 7 })],
    [p('Second table', '', 'speed', 0.3), p('Whole beast', '', 'double', 0.25)],
    [t('Manure', { 'at-farm': 0.3 }), t('Leather straps', { 'at-yard': 0.3 })],
    [t('Weak spots', { execute: 0.35 }), t('Bone spurs', { thorns: 0.5 })],
    [t('Feast day', { crew: 0.4 }), p('Horn collector', '', 'find', 1.5)],
    [t('The hunt', { crit: 0.12, precision: 5 }), t('Iron stomach', { feast: 0.8, riposte: 0.15 })],
  ],
  yard: [
    [t('Footwork', { dodge: 0.05 }), t('Reading foes', { riposte: 0.12 })],
    [p('Long bouts', '', 'speed', 0.3), p('Notebook', '', 'xp', 0.35)],
    [t('Morning run', { 'at-drill': 0.2, 'at-forge': 0.2 }), t('Shared drills', { 'at-forester': 0.2, 'at-farm': 0.2 })],
    [t('Heavy hitter', { crush: 0.1 }), t('Counterblow', { counter: 0.4 })],
    [t('Veteran', { scholar: 0.35 }), p('Perfect form', '', 'double', 0.25)],
    [t('Champion', { crush: 0.15, hpp: 0.1 }), t('Untouchable', { dodge: 0.08, counter: 0.4 })],
  ],
}
for (const at of PLACES) PERKS[at].push(...HIGH[at])
const THING: Record<Place, string> = { drill: 'ore', forge: 'ingots', jeweler: 'rings', armory: 'goods', forester: 'wood', farm: 'crops', butcher: 'meat', yard: 'training' }
export function perkText(at: Place, q: Perk): string {
  if (q.text) return q.text
  if (q.mods) return (Object.entries(q.mods) as [FxId, number][]).map(([f, n]) => fxText(f, n)).join('. ')
  const pc = `${Math.round(q.n * 100)}%`
  switch (q.fx) {
    case 'speed': return `Works ${pc} faster`
    case 'double': return `${pc} more chance of double ${THING[at]}`
    case 'save': return `${pc} more chance the ore isn't used`
    case 'price': return `${THING[at][0].toUpperCase() + THING[at].slice(1)} sell${at === 'butcher' ? 's' : ''} for ${pc} more`
    case 'xp': return `${pc} more XP`
    case 'gems': return `Gems turn up ${pc} more often`
    case 'static': return `${pc} more static ore`
    default: return `Rare finds ${pc} more often`
  }
}
/** Everything the picked perks give beyond their own buildings. */
export const perkMods = (m: Mine): Mods[] => PLACES.flatMap((at) => m.perks[at].flatMap((pick, tier) => (pick >= 0 ? PERKS[at][tier][pick].mods ?? [] : [])))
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
  refit(m)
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

/** Off while the time away is worked through: the town keeps making things, but nobody learns. */
export const LEARN = { on: true }
/** Add XP for work done at a building; only the focused one learns. */
export function gain(m: Mine, at: Place, xp: number, ev?: Event[]) {
  if (!LEARN.on || !focused(m, at) || xp <= 0) return
  const before = level(m, at)
  m.xp[at] = Math.min(XP_AT[MAX_LEVEL], m.xp[at] + xp * xpRate(m, at))
  const now = level(m, at)
  if (now > before) { if (at === 'drill') openVeins(m); ev?.push({ type: 'level', at, level: now }) }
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
