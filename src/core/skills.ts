// Skills: one per building, levelled 1 to 99 by putting time into it. Part of core/mine.ts.
// Every building runs by itself. The one in focus runs at full speed and is the only one that gains XP;
// the rest crawl along at SLOW. Each level makes its building a little faster.
import type { Event, Mine, Place } from './mine'

export const SKILL: Record<Place, string> = {
  drill: 'Mining', forge: 'Smithing', jeweler: 'Jewelcraft', armory: 'Weaponcraft', forester: 'Forestry', farm: 'Farming', butcher: 'Butchery',
}
export const PLACES: Place[] = ['drill', 'forge', 'jeweler', 'armory', 'forester', 'farm', 'butcher']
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

/** How fast a building runs now: focus, then its level. */
export const pace = (m: Mine, at: Place) => (m.focus === at ? 1 : SPEED.slow) * (1 + SPEED.level * (level(m, at) - 1))
/** XP for one action is worth this much more at the building's level. */
export const xpRate = (m: Mine, at: Place) => 1 + XP_GROWTH * (level(m, at) - 1)

/** Add XP for work done at a building; only the focused one learns. */
export function gain(m: Mine, at: Place, xp: number, ev?: Event[]) {
  if (m.focus !== at || xp <= 0) return
  const before = level(m, at)
  m.xp[at] = Math.min(XP_AT[MAX_LEVEL], m.xp[at] + xp * xpRate(m, at))
  const now = level(m, at)
  if (now > before) ev?.push({ type: 'level', at, level: now })
}

export const canFocus = (m: Mine, at: Place) => at === 'drill' || m[at]
export function setFocus(m: Mine, at: Place): boolean {
  if (!canFocus(m, at)) return false
  m.focus = at
  return true
}
