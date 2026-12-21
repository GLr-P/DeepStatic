import { describe, expect, it } from 'vitest'
import * as C from './content'
import * as G from './game'
import * as R from './raid'

// A bot plays like a patient player: upgrades the lowest building it can afford, sells some ore for cash now and
// then, buys skills, raids every few minutes. The tests guard the slow, material-driven pacing in Information/PLAN.md.

interface Log { first: number; levels: Record<number, number>; depth: Record<number, number>; skills: number; raidTier: number; money: number }

function play(seed: number, minutes: number): Log {
  const g = G.newGame(seed)
  const log: Log = { first: -1, levels: {}, depth: {}, skills: 0, raidTier: 0, money: 0 }
  let s = G.computeStats(g)
  const total = () => C.STATION_IDS.reduce((a, id) => a + g.levels[id], 0)
  for (let t = 0; t <= minutes * 60; t++) {
    if (t % 5 === 0) s = G.computeStats(g)
    g.sell.ore = t % 600 < 60
    g.sell.parts = false
    G.tick(g, s, 1)
    if (t % 1800 === 0) { log.levels[t / 60] = total(); log.depth[1000 + t / 60] = Object.values(g.skills).reduce((a, b) => a + b, 0); log.depth[t / 60] = Math.round(g.depth) }
    for (let k = 0; k < 20; k++) {
      const ids = [...C.STATION_IDS].sort((a, b) => g.levels[a] - g.levels[b])
      if (!ids.some((id) => G.buyStation(g, id))) break
      if (log.first < 0) log.first = t
    }
    for (const sk of C.SKILLS) G.buySkill(g, sk.id)
    while (G.currentOffer(g, s)) { G.choose(g, 0); s = G.computeStats(g) }
    if (t % 300 === 150) {
      for (const id of C.ARMORY_IDS) if (g.stock.parts > 40) G.buyArmory(g, id)
      s = G.computeStats(g)
      const raid = R.newRaid(g.raidTier, s, seed + t)
      R.resolve(raid, s)
      if (raid.won) G.applyRaidReward(g, raid.tier, G.raidReward(g, s, raid.tier, true))
      g.operators.forEach((op, i) => G.assignOperator(g, op, C.STATION_IDS[i]))
      while (G.decode(g)) { /* extra picks */ }
    }
  }
  log.skills = Object.values(g.skills).reduce((a, b) => a + b, 0)
  log.raidTier = g.raidTier - 1
  log.money = Math.round(g.money)
  return log
}
const report = (...a: unknown[]) => console.log(...a)

describe('pacing', () => {
  it('slow, material-driven progression that keeps going for hours', () => {
    const log = play(1, 240)
    report(JSON.stringify(log))
    expect(log.first).toBeGreaterThan(5)
    expect(log.first).toBeLessThan(90)
    expect(log.levels[60]).toBeGreaterThan(20)
    expect(log.levels[60]).toBeLessThan(120)
    expect(log.levels[240]).toBeGreaterThan(log.levels[120])
    expect(log.depth[60]).toBeGreaterThan(100)
    expect(log.skills).toBeGreaterThan(3)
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
