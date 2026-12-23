// The hero: one creature, ten gear slots, combat stats trained at the yard, and paths from the building skills.
// Part of core/mine.ts (re-exported there).
import type { Event, Mine, Place } from './mine'
import { ABILITY, type Ability } from './raid'
import { baseOf, find, isWorn, type Item, mod, refit, slotOf, statsOf } from './loot'
import { focused, gain, LEARN, level, levelOf, MAX_LEVEL, pace, roll, fx, XP_AT, xpRate } from './skills'

export type Slot = 'weapon' | 'accessory' | 'helmet' | 'chest' | 'legs' | 'cape' | 'boots' | 'gloves' | 'ring' | 'trinket'
export const SLOTS: Slot[] = ['weapon', 'accessory', 'helmet', 'chest', 'legs', 'cape', 'boots', 'gloves', 'ring', 'trinket']
export const SLOT_NAME: Record<Slot, string> = {
  weapon: 'Weapon', accessory: 'Weapon accessory', helmet: 'Helmet', chest: 'Chestplate', legs: 'Leggings', cape: 'Cape', boots: 'Boots', gloves: 'Gloves', ring: 'Ring', trinket: 'Trinket',
}
export type Style = 'melee' | 'ranged' | 'magic'
export type Stat = Style | 'defence' | 'health'
export const STATS: Stat[] = ['melee', 'ranged', 'magic', 'defence', 'health']
export const STAT_NAME: Record<Stat, string> = { melee: 'Melee', ranged: 'Ranged', magic: 'Magic', defence: 'Defence', health: 'Health' }
/** The stats the yard can train; health grows by itself with each of them. */
export type Train = Exclude<Stat, 'health'>
export const TRAINS: Train[] = ['melee', 'ranged', 'magic', 'defence']
/** Health gets this share of all combat XP. */
export const HEALTH_SHARE = 1 / 3

/** Paths: each comes from building skills and leans toward a kind of build. */
export type Attr = 'might' | 'arcana' | 'guard' | 'vigour' | 'precision' | 'tech'
export const ATTRS: Attr[] = ['might', 'arcana', 'guard', 'vigour', 'precision', 'tech']
export const ATTR: Record<Attr, { name: string; from: Place[]; cls: string; text: string }> = {
  might: { name: 'Might', from: ['forester'], cls: 'Berserker', text: 'Melee hits harder' },
  arcana: { name: 'Arcana', from: ['jeweler'], cls: 'Mage', text: 'Magic hits harder' },
  guard: { name: 'Guard', from: ['forge', 'armory'], cls: 'Guardian', text: 'More defence' },
  vigour: { name: 'Vigour', from: ['farm'], cls: 'Druid', text: 'More health' },
  precision: { name: 'Precision', from: ['butcher'], cls: 'Hunter', text: 'Ranged hits harder' },
  tech: { name: 'Tech', from: ['drill'], cls: 'Engineer', text: 'A little of everything' },
}
/** What the deeper zones do to anyone who comes unprepared, and the gear that keeps it out. */
export type Ward = 'rot' | 'shock' | 'heat' | 'cold'
export const WARDS: Ward[] = ['rot', 'shock', 'heat', 'cold']
export const WARD_NAME: Record<Ward, string> = { rot: 'Rot', shock: 'Shock', heat: 'Heat', cold: 'Cold' }
/** Mixed paths, by the two strongest (in ATTRS order). */
const HYBRID: Record<string, string> = {
  'might arcana': 'Spellblade', 'might guard': 'Juggernaut', 'might vigour': 'Wildheart', 'might precision': 'Reaver', 'might tech': 'Wrecker',
  'arcana guard': 'Runeguard', 'arcana vigour': 'Grovecaller', 'arcana precision': 'Hexshot', 'arcana tech': 'Technomancer',
  'guard vigour': 'Sentinel', 'guard precision': 'Vanguard', 'guard tech': 'Bulwark', 'vigour precision': 'Stalker', 'vigour tech': 'Tinker', 'precision tech': 'Gunslinger',
}
/** Skill levels for one point of a path. */
export const LEVELS_PER_POINT = 5

/** A bout at the yard: seconds at full speed, and the XP it gives. */
export const BOUT_SEC = 6
export const BOUT_XP = 4

export interface Hero { atk: number; def: number; hp: number; style: Style; attr: Record<Attr, number>; power: number; title: string; wards: Record<Ward, number> }

export const statLevel = (m: Mine, s: Stat) => levelOf(m.cxp[s])
export function statProgress(m: Mine, s: Stat): number {
  const l = statLevel(m, s)
  return l >= MAX_LEVEL ? 1 : (m.cxp[s] - XP_AT[l]) / (XP_AT[l + 1] - XP_AT[l])
}
/** Combat level: the trained stats and health together. */
export const combatLevel = (m: Mine) => Math.floor((statLevel(m, 'defence') + statLevel(m, 'health') + Math.max(statLevel(m, 'melee'), statLevel(m, 'ranged'), statLevel(m, 'magic')) * 1.5) / 3.5 * 1.4)

export const worn = (m: Mine): Item[] => m.bag.filter((i) => isWorn(m, i))
export const inSlot = (m: Mine, s: Slot) => (m.worn[s] >= 0 ? find(m, m.worn[s]) : undefined)

/** A level alone gives little; it makes the gear you wear count for more. Good gear without the levels, or levels without gear, both fall short. */
export const LEVEL_PART = 0.4
export const SKILL_WITH = 0.012
export function hero(m: Mine): Hero {
  const on = worn(m).map(statsOf)
  const attr = Object.fromEntries(ATTRS.map((a) => {
    const from = ATTR[a].from, lv = from.reduce((s, p) => s + level(m, p), 0) / from.length
    return [a, Math.floor(lv / LEVELS_PER_POINT) + on.reduce((s, g) => s + (g.attr[a] ?? 0), 0) + mod(m, a)]
  })) as Record<Attr, number>
  const weapon = inSlot(m, 'weapon')
  const style: Style = (weapon && baseOf(weapon.base)!.stat.style) ?? 'melee'
  const boost = { melee: attr.might, ranged: attr.precision, magic: attr.arcana }[style]
  const strong = Math.round(1 + statLevel(m, style) * LEVEL_PART + (mod(m, 'atk') + on.reduce((s, g) => s + g.atk, 0)) * (1 + statLevel(m, style) * SKILL_WITH)) + boost + Math.floor(attr.tech / 2)
  const tough = Math.round(1 + statLevel(m, 'defence') * LEVEL_PART + (mod(m, 'def') + on.reduce((s, g) => s + g.def, 0)) * (1 + statLevel(m, 'defence') * SKILL_WITH)) + attr.guard + Math.floor(attr.tech / 2)
  const hp = Math.round((20 + 3 * statLevel(m, 'health') + mod(m, 'hp') + on.reduce((s, g) => s + g.hp, 0) + 3 * attr.vigour) * (1 + mod(m, 'hpp')))
  const def = tough + Math.round(hp * mod(m, 'bark')), atk = strong + Math.round(def * mod(m, 'bulk'))
  const power = Math.round(atk * 1.5 + def + hp / 5)
  const wards = Object.fromEntries(WARDS.map((w) => [w, Math.round(mod(m, `w-${w}`) + on.reduce((s, g) => s + (g.ward[w] ?? 0), 0))])) as Record<Ward, number>
  return { atk, def, hp, style, attr, power, title: title(attr), wards }
}
/** The class is never picked: it is read from the paths. Two close paths make a hybrid. */
export function title(attr: Record<Attr, number>): string {
  const [a, b] = [...ATTRS].sort((x, y) => attr[y] - attr[x] || ATTRS.indexOf(x) - ATTRS.indexOf(y))
  if (attr[a] < 2) return 'Drifter'
  if (attr[b] >= 2 && attr[b] >= attr[a] * 0.75) return HYBRID[[a, b].sort((x, y) => ATTRS.indexOf(x) - ATTRS.indexOf(y)).join(' ')]
  return ATTR[a].cls
}

/** Put on an item from the bag, by its id. */
/** Strong gear takes a strong hero: four combat levels for each level of the piece. */
export const needLevel = (i: Item) => (i.lv < 2 ? 0 : Math.min(125, i.lv * 4))
export const canWear = (m: Mine, i: Item) => combatLevel(m) >= needLevel(i)
export function wear(m: Mine, id: number): boolean {
  const i = find(m, id)
  if (!i || !canWear(m, i)) return false
  m.worn[slotOf(i)] = id
  refit(m)
  return true
}
/** How much power a piece would add, put on in place of what is there. */
export function gainOf(m: Mine, i: Item): number {
  const s = slotOf(i), was = m.worn[s], p = hero(m).power
  m.worn[s] = i.id; refit(m)
  const q = hero(m).power
  m.worn[s] = was; refit(m)
  return Math.round(q - p)
}
/** For each slot, a piece from the bag that would make the hero stronger than what is on, if there is one. */
export function strongest(m: Mine): (Item | undefined)[] {
  const was = { ...m.worn }, style = hero(m).style
  const out = SLOTS.map((s) => {
    let best = hero(m).power, pick: Item | undefined
    for (const i of m.bag) {
      if (slotOf(i) !== s || i.id === was[s] || !canWear(m, i)) continue
      const its = baseOf(i.base)!.stat.style
      if (its && was.weapon >= 0 && its !== style) continue // which kind of weapon is the player's choice
      m.worn[s] = i.id; refit(m)
      const p = hero(m).power
      if (p > best) { best = p; pick = i }
    }
    m.worn[s] = was[s]; refit(m)
    return pick
  })
  return out
}
export function wearStrongest(m: Mine): number { let n = 0; for (const i of strongest(m)) if (i && wear(m, i.id)) n++; return n }
export function takeOff(m: Mine, s: Slot) { m.worn[s] = -1; refit(m) }

/** The yard: bouts run by themselves; in focus each one gives XP to Training and to the stat picked. */
export function workYard(m: Mine, dt: number, rnd: () => number, ev: Event[]) {
  if (!m.yard) return
  m.bout += dt * pace(m, 'yard')
  while (m.bout >= BOUT_SEC) {
    m.bout -= BOUT_SEC
    if (!focused(m, 'yard') || !LEARN.on) continue
    const times = roll(fx(m, 'yard', 'double'), rnd) ? 2 : 1
    gain(m, 'yard', BOUT_XP * times, ev)
    const xp = BOUT_XP * times * xpRate(m, 'yard')
    for (const [s, n] of [[m.train, xp], ['health', xp * HEALTH_SHARE]] as [Stat, number][]) {
      const before = statLevel(m, s)
      m.cxp[s] = Math.min(XP_AT[MAX_LEVEL], m.cxp[s] + n)
      const now = statLevel(m, s)
      if (now > before) ev.push({ type: 'stat', stat: s, level: now })
    }
  }
}
export const newHero = () => ({
  worn: Object.fromEntries(SLOTS.map((s) => [s, -1])) as Record<Slot, number>,
  cxp: Object.fromEntries(STATS.map((s) => [s, 0])) as Record<Stat, number>,
  train: 'melee' as Train, bout: 0, acts: [] as Ability[],
})
export function loadHero(m: Mine, r: Record<string, unknown>) {
  const w = (r.worn ?? {}) as Record<string, unknown>, x = (r.cxp ?? {}) as Record<string, unknown>
  for (const s of SLOTS) { const i = typeof w[s] === 'number' ? find(m, w[s]) : undefined; m.worn[s] = i && slotOf(i) === s ? i.id : -1 }
  for (const s of STATS) { const v = x[s]; m.cxp[s] = typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(XP_AT[MAX_LEVEL], v) : 0 }
  m.train = (TRAINS as string[]).includes(r.train as string) ? (r.train as Train) : 'melee'
  m.acts = (Array.isArray(r.acts) ? r.acts : []).filter((a): a is Ability => typeof a === 'string' && a in ABILITY).slice(0, 2)
  m.bout = typeof r.bout === 'number' && r.bout >= 0 && r.bout < BOUT_SEC ? r.bout : 0
}
