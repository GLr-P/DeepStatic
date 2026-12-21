// Progress kept between runs: Blueprints, the meta tree, best depth.
import { META, metaNode, RIGS, type Tag } from './content'

export interface Meta {
  blueprints: number
  totalBlueprints: number
  bestDepth: number
  runs: number
  rig: string
  nodes: Record<string, number>
}

export const newMeta = (): Meta => ({ blueprints: 0, totalBlueprints: 0, bestDepth: 0, runs: 0, rig: 'excavator', nodes: {} })
export const lvl = (m: Meta, id: string) => m.nodes[id] ?? 0

export function unlockedTags(m: Meta): Tag[] {
  const tags: Tag[] = ['heat', 'arc', 'kinetic']
  if (lvl(m, 'tag_growth')) tags.push('growth')
  if (lvl(m, 'tag_swarm')) tags.push('swarm')
  if (lvl(m, 'tag_void')) tags.push('void')
  return tags
}

export const rigUnlocked = (m: Meta, rigId: string) => {
  const r = RIGS.find((x) => x.id === rigId)
  return !!r && (!r.unlock || lvl(m, r.unlock) > 0)
}

export function nodeCost(m: Meta, id: string): number | null {
  const n = metaNode(id)
  const l = lvl(m, id)
  return l >= n.max ? null : n.cost(l)
}

export function buyNode(m: Meta, id: string): boolean {
  const c = nodeCost(m, id)
  if (c === null || m.blueprints < c) return false
  m.blueprints -= c
  m.nodes[id] = lvl(m, id) + 1
  return true
}

export const startMoney = (m: Meta) => [0, 60, 400, 2500][lvl(m, 'grant')]

export function blueprintsFor(m: Meta, r: { depth: number; bossesBeaten: number; kills: number }): number {
  const raw = Math.floor(r.depth / 100) * 2 + r.bossesBeaten * 8 + Math.floor(r.kills / 50)
  return Math.floor(raw * (1 + 0.2 * lvl(m, 'archive')))
}

export function loadMeta(raw: unknown): Meta {
  const m = newMeta()
  if (!raw || typeof raw !== 'object') return m
  const o = raw as Partial<Meta>
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0)
  m.blueprints = num(o.blueprints)
  m.totalBlueprints = num(o.totalBlueprints)
  m.bestDepth = num(o.bestDepth)
  m.runs = num(o.runs)
  if (typeof o.rig === 'string' && rigUnlocked({ ...m, nodes: o.nodes ?? {} }, o.rig)) m.rig = o.rig
  for (const n of META) {
    const v = Math.floor(num(o.nodes?.[n.id]))
    if (v > 0) m.nodes[n.id] = Math.min(v, n.max)
  }
  return m
}
