import * as C from './content'

// Everything kept between cycles (Collapse).

export interface Meta {
  blueprints: number
  totalBlueprints: number
  collapses: number
  bestDepth: number
  nodes: Record<string, number>
  /** Operators found in raids (kept forever) and where each one works. */
  operators: string[]
  assign: Record<string, C.StationId | null>
  /** Highest raid tier ever cleared (operators unlock on first clears). */
  raidBest: number
}

export const newMeta = (): Meta => ({ blueprints: 0, totalBlueprints: 0, collapses: 0, bestDepth: 0, nodes: {}, operators: [], assign: {}, raidBest: 0 })

export const lvl = (m: Meta, id: string) => m.nodes[id] ?? 0

export function unlockedTags(m: Meta): C.Tag[] {
  const tags: C.Tag[] = ['kinetic', 'heat', 'growth', 'arc']
  for (const n of C.META) if (n.unlockTag && lvl(m, n.id) > 0) tags.push(n.unlockTag)
  return tags
}

export function nodeCost(m: Meta, id: string): number | null {
  const n = C.META.find((x) => x.id === id)
  if (!n) return null
  const l = lvl(m, id)
  return l >= n.max ? null : n.cost(l)
}

export function buyNode(m: Meta, id: string): boolean {
  const cost = nodeCost(m, id)
  if (cost === null || m.blueprints < cost) return false
  m.blueprints -= cost
  m.nodes[id] = lvl(m, id) + 1
  return true
}

export const startMoney = (m: Meta) => [0, 200, 5000, 100000][lvl(m, 'grant')]
export const prefabLevel = (m: Meta) => [0, 5, 10, 20][lvl(m, 'prefab')]

/** Assign an operator to a station (or null). One operator per station. */
export function assignOperator(m: Meta, op: string, station: C.StationId | null) {
  if (!m.operators.includes(op)) return
  if (station) for (const k of Object.keys(m.assign)) if (m.assign[k] === station) m.assign[k] = null
  m.assign[op] = station
}

export function operatorOn(m: Meta, station: C.StationId): C.OperatorDef | undefined {
  for (const op of m.operators) if (m.assign[op] === station) return C.operatorDef(op)
  return undefined
}

export function loadMeta(raw: unknown): Meta {
  const m = newMeta()
  if (!raw || typeof raw !== 'object') return m
  const r = raw as Partial<Meta>
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
  m.blueprints = num(r.blueprints)
  m.totalBlueprints = num(r.totalBlueprints)
  m.collapses = num(r.collapses)
  m.bestDepth = num(r.bestDepth)
  m.raidBest = num(r.raidBest)
  if (r.nodes && typeof r.nodes === 'object') for (const n of C.META) m.nodes[n.id] = Math.min(n.max, Math.floor(num((r.nodes as Record<string, unknown>)[n.id])))
  if (Array.isArray(r.operators)) m.operators = r.operators.filter((o): o is string => typeof o === 'string' && !!C.operatorDef(o))
  if (r.assign && typeof r.assign === 'object') {
    for (const op of m.operators) {
      const st = (r.assign as Record<string, unknown>)[op]
      m.assign[op] = typeof st === 'string' && C.STATION_IDS.includes(st as C.StationId) ? (st as C.StationId) : null
    }
  }
  return m
}
