import { describe, expect, it } from 'vitest'
import * as G from './game'
import { fmt } from './format'

describe('game rules', () => {
  it('drills and pays more in deeper strata', () => {
    const s = G.newState(0)
    G.tick(s, 1, 0)
    expect(s.depth).toBeCloseTo(1)
    expect(s.money).toBeCloseTo(1)
    s.depth = 500
    const before = s.money
    G.tick(s, 1, 0)
    expect(s.money - before).toBeGreaterThan(1.15 ** 5 * 0.99)
  })

  it('buys upgrades only when affordable and raises cost', () => {
    const s = G.newState(0)
    expect(G.buy(s, 'drill')).toBe(false)
    s.money = 10
    expect(G.buy(s, 'drill')).toBe(true)
    expect(s.money).toBe(0)
    expect(G.cost('drill', 1)).toBeGreaterThan(G.cost('drill', 0))
  })

  it('stops coolant at its max level', () => {
    const s = G.newState(0)
    s.levels.cooling = 10
    s.money = 1e12
    expect(G.buy(s, 'cooling')).toBe(false)
  })

  it('overclock triples speed then goes on cooldown', () => {
    const s = G.newState(0)
    expect(G.overclock(s, 1000)).toBe(true)
    expect(G.metersPerSec(s, 2000)).toBeCloseTo(3)
    expect(G.metersPerSec(s, 1000 + G.OVERCLOCK_MS + 1)).toBeCloseTo(1)
    expect(G.overclock(s, 20_000)).toBe(false)
  })

  it('caps offline progress at 8 hours', () => {
    const s = G.newState(0)
    const r = G.offline(s, 48 * 3600 * 1000)
    expect(r.seconds).toBe(G.OFFLINE_CAP_S)
    expect(r.meters).toBeCloseTo(G.OFFLINE_CAP_S)
  })

  it('round-trips a save and rejects junk', () => {
    const s = G.newState(0)
    s.money = 123
    s.levels.tap = 4
    const back = G.deserialize(G.serialize(s, 5))!
    expect(back.money).toBe(123)
    expect(back.levels.tap).toBe(4)
    expect(G.deserialize('{"v":2}')).toBeNull()
    expect(G.deserialize('nope')).toBeNull()
  })
})

describe('format', () => {
  it('shortens numbers', () => {
    expect(fmt(5.25)).toBe('5.3')
    expect(fmt(950)).toBe('950')
    expect(fmt(1250)).toBe('1.25K')
    expect(fmt(12_500_000)).toBe('12.5M')
    expect(fmt(1e40)).toBe('1.00e+40')
  })
})
