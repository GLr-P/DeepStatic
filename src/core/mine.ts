// The whole game state: a drill that makes ore, and gems it sometimes uncovers. Pure: no DOM, no drawing.

export interface Gem { id: number; x: number; y: number; kind: number; age: number }
export interface Mine { ore: number; gems: number; gemsFound: number; field: Gem[]; nextGem: number; nextId: number }

export const ORE_PER_SEC = 1
/** Seconds between gems (random in this range). The first one comes quickly so new players see it. */
export const GEM_EVERY: [number, number] = [12, 30]
export const FIRST_GEM = 6
/** Gems wait until clicked; the drill stops finding more once this many are waiting. */
export const MAX_FIELD = 5
export const GEM_KINDS = 4
export const OFFLINE_CAP = 8 * 3600
/** Where gems can appear, in world pixels around the drill (y is depth). */
export const GEM_AREA = { x: 92, minX: 34, top: 34, bottom: 162 }

export const newMine = (): Mine => ({ ore: 0, gems: 0, gemsFound: 0, field: [], nextGem: FIRST_GEM, nextId: 1 })
export const perSec = (_m: Mine) => ORE_PER_SEC

export function loadMine(raw: unknown): Mine {
  const m = newMine()
  if (!raw || typeof raw !== 'object') return m
  const r = raw as Record<string, unknown>
  const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d)
  m.ore = num(r.ore)
  m.gems = Math.floor(num(r.gems))
  m.gemsFound = Math.floor(num(r.gemsFound))
  m.nextGem = Math.min(GEM_EVERY[1], num(r.nextGem, FIRST_GEM))
  for (const g of Array.isArray(r.field) ? r.field.slice(0, MAX_FIELD) : []) {
    if (g && Number.isFinite(g.x) && Number.isFinite(g.y)) {
      m.field.push({ id: m.nextId++, x: g.x, y: g.y, kind: Math.floor(num(g.kind)) % GEM_KINDS, age: 9 })
    }
  }
  return m
}

function placeGem(m: Mine, rnd: () => number): Gem {
  let x = 0, y = 0
  for (let i = 0; i < 20; i++) {
    x = Math.round((rnd() < 0.5 ? -1 : 1) * (GEM_AREA.minX + rnd() * (GEM_AREA.x - GEM_AREA.minX)))
    y = Math.round(GEM_AREA.top + rnd() * (GEM_AREA.bottom - GEM_AREA.top))
    if (m.field.every((g) => Math.hypot(g.x - x, g.y - y) > 30)) break
  }
  return { id: m.nextId++, x, y, kind: Math.floor(rnd() * GEM_KINDS), age: 0 }
}

/** Advance the game. Returns the gem uncovered during this step, if any. */
export function tick(m: Mine, dt: number, rnd: () => number = Math.random): Gem | null {
  m.ore += perSec(m) * dt
  for (const g of m.field) g.age += dt
  if (m.field.length >= MAX_FIELD) return null
  m.nextGem -= dt
  if (m.nextGem > 0) return null
  m.nextGem = GEM_EVERY[0] + rnd() * (GEM_EVERY[1] - GEM_EVERY[0])
  const g = placeGem(m, rnd)
  m.field.push(g)
  return g
}

export function collect(m: Mine, id: number): Gem | null {
  const i = m.field.findIndex((g) => g.id === id)
  if (i < 0) return null
  m.gems++
  m.gemsFound++
  return m.field.splice(i, 1)[0]
}

/** Time away: the drill keeps working for up to 8 hours. */
export function offline(m: Mine, seconds: number) {
  const s = Math.min(Math.max(0, seconds), OFFLINE_CAP)
  const ore = perSec(m) * s
  m.ore += ore
  return { seconds: s, ore }
}
