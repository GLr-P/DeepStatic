import { describe, expect, it } from 'vitest'
import * as C from './content'
import * as G from './game'
import * as R from './raid'

// A bot plays idle-optimally (cheapest upgrade first, first pick, a raid every 2 min) and the tests guard the
// pacing targets in Information/PLAN.md. The game is endless: progress must keep coming without running away.

interface Log { st1: number; st5: number; at: Record<number, number>; raidTier: number }

function play(seed: number, minutes: number): Log {
  const g = G.newGame(seed)
  const log: Log = { st1: -1, st5: -1, at: {}, raidTier: 0 }
  let s = G.computeStats(g)
  for (let t = 0; t < minutes * 60; t++) {
    if (t % 5 === 0) s = G.computeStats(g)
    g.sell.parts = t % 600 < 300 || g.raidTier > 25
    G.tick(g, s, 1)
    const st = G.stratumOf(g.depth)
    if (st >= 1 && log.st1 < 0) log.st1 = t / 60
    if (st >= 5 && log.st5 < 0) log.st5 = t / 60
    if (t % 1800 === 0) log.at[t / 60] = st
    for (let k = 0; k < 50; k++) {
      const cheapest = C.STATION_IDS.map((id) => ({ id, c: G.stationCost(g, id) })).sort((a, b) => a.c - b.c)[0]
      if (!G.buyStation(g, cheapest.id)) break
    }
    while (G.currentOffer(g, s)) { G.choose(g, 0); s = G.computeStats(g) }
    if (t % 120 === 60) {
      for (let k = 0; k < 50; k++) {
        const ids = C.ARMORY_IDS.filter((id) => !G.armoryMaxed(g, id)).sort((a, b) => C.armoryCost(a, g.armory[a]) - C.armoryCost(b, g.armory[b]))
        if (!ids.length || !G.buyArmory(g, ids[0])) break
      }
      s = G.computeStats(g)
      const raid = R.newRaid(g.raidTier, s, seed + t)
      R.resolve(raid, s)
      if (raid.won) G.applyRaidReward(g, raid.tier, G.raidReward(g, s, raid.tier, true))
      g.operators.forEach((op, i) => G.assignOperator(g, op, C.STATION_IDS[i]))
      while (G.decode(g)) { /* extra picks */ }
    }
  }
  log.at[minutes] = G.stratumOf(g.depth)
  log.raidTier = g.raidTier - 1
  return log
}
const report = (...a: unknown[]) => console.log(...a)

describe('pacing', () => {
  it('first stratum fast, 500 m in 10-75 min, keeps going for hours without running away', () => {
    for (const seed of [1, 2]) {
      const log = play(seed, 240)
      report(seed, JSON.stringify(log))
      expect(log.st1).toBeGreaterThan(0)
      expect(log.st1).toBeLessThan(5)
      expect(log.st5).toBeGreaterThan(10)
      expect(log.st5).toBeLessThan(75)
      expect(log.raidTier).toBeGreaterThanOrEqual(6)
      expect(log.at[240]).toBeGreaterThan(log.at[120])
      expect(log.at[240]).toBeLessThan(60)
    }
  })
})

describe('raids', () => {
  it('tiers 1-2 are winnable from scratch, tier 6 needs the Armory', () => {
    const g = G.newGame(5)
    const s = G.computeStats(g)
    const win = (tier: number) => { const r = R.newRaid(tier, s, 99 + tier); R.resolve(r, s); return r.won }
    expect(win(1)).toBe(true)
    expect(win(2)).toBe(true)
    expect(win(6)).toBe(false)
  })
})
