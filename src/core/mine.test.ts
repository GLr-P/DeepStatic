import { describe, expect, it } from 'vitest'
import * as M from './mine'

const run = (m: M.Mine, sec: number) => { for (let i = 0; i < sec * 10; i++) M.tick(m, 0.1) }

describe('mine', () => {
  it('drills ore over time', () => {
    const m = M.newMine()
    run(m, 60)
    expect(m.ore).toBeCloseTo(60 * M.ORE_PER_SEC, 3)
  })
  it('uncovers gems up to the cap, clear of the shaft and inside the area', () => {
    const m = M.newMine()
    run(m, 7)
    expect(m.field.length).toBe(1)
    run(m, 600)
    expect(m.field.length).toBe(M.MAX_FIELD)
    for (const g of m.field) {
      expect(Math.abs(g.x)).toBeGreaterThanOrEqual(M.GEM_AREA.minX)
      expect(Math.abs(g.x)).toBeLessThanOrEqual(M.GEM_AREA.x)
      expect(g.y).toBeGreaterThanOrEqual(M.GEM_AREA.top)
      expect(g.y).toBeLessThanOrEqual(M.GEM_AREA.bottom)
    }
  })
  it('collects a gem once', () => {
    const m = M.newMine()
    run(m, 7)
    const id = m.field[0].id
    expect(M.collect(m, id)).toBeTruthy()
    expect(M.collect(m, id)).toBeNull()
    expect(m.gems).toBe(1)
  })
  it('caps time away and survives bad saves', () => {
    const m = M.newMine()
    expect(M.offline(m, 1e9).ore).toBe(M.OFFLINE_CAP * M.ORE_PER_SEC)
    expect(M.offline(m, -5).ore).toBe(0)
    expect(M.loadMine({ ore: 'x', gems: NaN, field: [null, { x: 40 }] })).toEqual(M.newMine())
    const again = M.loadMine(JSON.parse(JSON.stringify(m)))
    expect(again.ore).toBe(m.ore)
  })
})
