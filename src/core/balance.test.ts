import { describe, expect, it } from 'vitest'
import * as C from './content'
import * as G from './game'
import * as M from './meta'
import * as R from './raid'

// A bot plays whole cycles idle-optimally (cheapest upgrade first, first pick, raids when it can win) and the tests
// guard the pacing targets in Information/PLAN.md. Rerun after changing any number.

interface Log { st1: number; st5: number; collapseAt: number; raidTier: number; bp: number; strata: number }

function cycle(meta: M.Meta, seed: number, maxMin = 240): Log {
  const g = G.newGame(meta, seed)
  const log: Log = { st1: -1, st5: -1, collapseAt: -1, raidTier: 0, bp: 0, strata: 0 }
  let s = G.computeStats(meta, g)
  let lastSt = 0
  let lastStAt = 0
  for (let t = 0; t < maxMin * 60; t++) {
    if (t % 5 === 0) s = G.computeStats(meta, g)
    g.sell.parts = t % 600 < 300 || g.raidTier > 25
    G.tick(g, s, 1)
    const st = G.stratumOf(g.depth)
    if (st > lastSt) { lastSt = st; lastStAt = t }
    if (st >= 1 && log.st1 < 0) log.st1 = t / 60
    if (st >= 5 && log.st5 < 0) log.st5 = t / 60
    // buy cheapest station upgrades
    for (let k = 0; k < 50; k++) {
      const cheapest = C.STATION_IDS.map((id) => ({ id, c: G.stationCost(g, id) })).sort((a, b) => a.c - b.c)[0]
      if (!G.buyStation(g, meta, cheapest.id)) break
    }
    while (G.currentOffer(g, meta, s)) { G.choose(g, 0); s = G.computeStats(meta, g) }
    if (t % 120 === 60) {
      for (let k = 0; k < 50; k++) {
        const ids = C.ARMORY_IDS.filter((id) => !G.armoryMaxed(g, id)).sort((a, b) => C.armoryCost(a, g.armory[a]) - C.armoryCost(b, g.armory[b]))
        if (!ids.length || !G.buyArmory(g, ids[0])) break
      }
      s = G.computeStats(meta, g)
      const raid = R.newRaid(g.raidTier, s, seed + t)
      R.resolve(raid, s)
      if (raid.won) G.applyRaidReward(g, meta, raid.tier, G.raidReward(g, meta, s, raid.tier, true))
      while (G.decode(g)) { /* extra picks */ }
    }
    // Collapse once past 500 m and the next stratum is far away
    if (G.canCollapse(g) && t - lastStAt > 12 * 60) break
  }
  log.collapseAt = t2m(g.time)
  log.raidTier = g.raidTier - 1
  log.strata = G.stratumOf(g.depth)
  log.bp = G.collapse(meta, g).bp
  return log
}
const report = (...a: unknown[]) => console.log(...a)
const t2m = (s: number) => Math.round(s / 6) / 10

function spend(meta: M.Meta) {
  for (let k = 0; k < 100; k++) {
    const ids = C.META.map((n) => ({ id: n.id, c: M.nodeCost(meta, n.id) })).filter((x) => x.c !== null).sort((a, b) => a.c! - b.c!)
    if (!ids.length || !M.buyNode(meta, ids[0].id)) break
  }
}

describe('pacing', () => {
  it('first cycle: first stratum fast, Collapse in 20-75 min, raids progress', () => {
    for (const seed of [1, 2, 3]) {
      const log = cycle(M.newMeta(), seed)
      report('cycle1', seed, JSON.stringify(log))
      expect(log.st1).toBeGreaterThan(0)
      expect(log.st1).toBeLessThan(5)
      expect(log.st5).toBeGreaterThan(15)
      expect(log.st5).toBeLessThan(75)
      expect(log.raidTier).toBeGreaterThanOrEqual(4)
      expect(log.bp).toBeGreaterThanOrEqual(5)
    }
  })

  it('later cycles get faster and deeper', () => {
    const meta = M.newMeta()
    const logs: Log[] = []
    for (let i = 0; i < 5; i++) {
      logs.push(cycle(meta, 10 + i))
      spend(meta)
    }
    report('cycles', logs.map((l) => JSON.stringify(l)).join('\n'))
    expect(logs[4].st5).toBeLessThan(logs[0].st5)
    expect(logs[4].strata).toBeGreaterThan(logs[0].strata)
  })
})

describe('raids', () => {
  it('tiers 1-2 are winnable from scratch, tier 6 needs the Armory', () => {
    const meta = M.newMeta()
    const g = G.newGame(meta, 5)
    const s = G.computeStats(meta, g)
    const win = (tier: number) => { const r = R.newRaid(tier, s, 99 + tier); R.resolve(r, s); return r.won }
    expect(win(1)).toBe(true)
    expect(win(2)).toBe(true)
    expect(win(6)).toBe(false)
  })
})