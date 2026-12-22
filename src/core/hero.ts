// The hero: one creature, ten gear slots, combat stats trained at the yard, and paths from the building skills.
// Part of core/mine.ts (re-exported there).
import type { Event, Gear, Mine, Place } from './mine'
import { gain, level, levelOf, MAX_LEVEL, pace, roll, fx, XP_AT, xpRate } from './skills'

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
export const BOUT_XP = 12

export interface Hero { atk: number; def: number; hp: number; style: Style; attr: Record<Attr, number>; power: number; title: string }

export const statLevel = (m: Mine, s: Stat) => levelOf(m.cxp[s])
export function statProgress(m: Mine, s: Stat): number {
  const l = statLevel(m, s)
  return l >= MAX_LEVEL ? 1 : (m.cxp[s] - XP_AT[l]) / (XP_AT[l + 1] - XP_AT[l])
}
/** Combat level: the trained stats and health together. */
export const combatLevel = (m: Mine) => Math.floor((statLevel(m, 'defence') + statLevel(m, 'health') + Math.max(statLevel(m, 'melee'), statLevel(m, 'ranged'), statLevel(m, 'magic')) * 1.5) / 3.5 * 1.4)

export const worn = (m: Mine, gear: readonly Gear[]) => SLOTS.map((s) => m.worn[s]).filter((g) => g >= 0).map((g) => gear[g])

export function hero(m: Mine, gear: readonly Gear[]): Hero {
  const on = worn(m, gear)
  const attr = Object.fromEntries(ATTRS.map((a) => {
    const from = ATTR[a].from, lv = from.reduce((s, p) => s + level(m, p), 0) / from.length
    return [a, Math.floor(lv / LEVELS_PER_POINT) + on.reduce((s, g) => s + (g.stat.attr?.[a] ?? 0), 0)]
  })) as Record<Attr, number>
  const weapon = m.worn.weapon >= 0 ? gear[m.worn.weapon] : null
  const style: Style = weapon?.stat.style ?? 'melee'
  const boost = { melee: attr.might, ranged: attr.precision, magic: attr.arcana }[style]
  const atk = statLevel(m, style) + on.reduce((s, g) => s + (g.stat.atk ?? 0), 0) + boost + Math.floor(attr.tech / 2)
  const def = statLevel(m, 'defence') + on.reduce((s, g) => s + (g.stat.def ?? 0), 0) + attr.guard + Math.floor(attr.tech / 2)
  const hp = 20 + 5 * statLevel(m, 'health') + on.reduce((s, g) => s + (g.stat.hp ?? 0), 0) + 3 * attr.vigour
  const power = Math.round(atk * 1.5 + def + hp / 5)
  return { atk, def, hp, style, attr, power, title: title(attr) }
}
/** The class is never picked: it is read from the paths. Two close paths make a hybrid. */
export function title(attr: Record<Attr, number>): string {
  const [a, b] = [...ATTRS].sort((x, y) => attr[y] - attr[x] || ATTRS.indexOf(x) - ATTRS.indexOf(y))
  if (attr[a] < 2) return 'Drifter'
  if (attr[b] >= 2 && attr[b] >= attr[a] * 0.75) return HYBRID[[a, b].sort((x, y) => ATTRS.indexOf(x) - ATTRS.indexOf(y)).join(' ')]
  return ATTR[a].cls
}

export const canWear = (m: Mine, gear: readonly Gear[], g: number) => g >= 0 && g < gear.length && m.own[g] > 0
export function wear(m: Mine, gear: readonly Gear[], g: number): boolean {
  if (!canWear(m, gear, g)) return false
  m.worn[gear[g].stat.slot] = g
  return true
}
export function takeOff(m: Mine, s: Slot) { m.worn[s] = -1 }

/** The yard: bouts run by themselves; in focus each one gives XP to Training and to the stat picked. */
export function workYard(m: Mine, dt: number, rnd: () => number, ev: Event[]) {
  if (!m.yard) return
  m.bout += dt * pace(m, 'yard')
  while (m.bout >= BOUT_SEC) {
    m.bout -= BOUT_SEC
    if (m.focus !== 'yard') continue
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
  train: 'melee' as Train, bout: 0,
})
export function loadHero(m: Mine, r: Record<string, unknown>, gear: readonly Gear[]) {
  const w = (r.worn ?? {}) as Record<string, unknown>, x = (r.cxp ?? {}) as Record<string, unknown>
  for (const s of SLOTS) { const g = w[s]; m.worn[s] = typeof g === 'number' && g >= 0 && g < gear.length && m.own[g] > 0 && gear[g].stat.slot === s ? g : -1 }
  for (const s of STATS) { const v = x[s]; m.cxp[s] = typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(XP_AT[MAX_LEVEL], v) : 0 }
  m.train = (TRAINS as string[]).includes(r.train as string) ? (r.train as Train) : 'melee'
  m.bout = typeof r.bout === 'number' && r.bout >= 0 && r.bout < BOUT_SEC ? r.bout : 0
}
