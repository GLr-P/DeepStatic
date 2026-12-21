import { describe, expect, it } from 'vitest'
import * as M from './mine'

// A bot taps 4 times a second for the first 5 minutes, then plays idle, always buying the best ore-per-cost upgrade.
// Guards the clicker pacing: quick first buys, a new layer every few minutes early on, still going after hours.

function play(minutes: number) {
  const m = M.newMine()
  const log = { firstBuy: -1, layers: {} as Record<number, number>, owned: 0 }
  for (let t = 0; t <= minutes * 60; t++) {
    if (t < 300) for (let k = 0; k < 4; k++) M.tap(m)
    M.tick(m, 1)
    for (let k = 0; k < 50; k++) {
      const tapValue = t < 300 ? 4 : 0
      const best = M.UPGRADES.map((u) => ({ id: u.id, v: (u.tap ? M.gain(m, u.id) * tapValue : M.gain(m, u.id)) / M.cost(m, u.id) }))
        .filter((x) => x.v > 0)
        .sort((a, b) => b.v - a.v)[0]
      if (!best || !M.buy(m, best.id)) break
      if (log.firstBuy < 0) log.firstBuy = t
    }
    if (t % 600 === 0) log.layers[t / 60] = M.layer(m)
  }
  log.owned = Object.values(m.owned).reduce((a, b) => a + b, 0)
  return log
}

describe('mine pacing', () => {
  it('first buy fast, layers keep coming, still progressing at 3 h', () => {
    const log = play(180)
    console.log(JSON.stringify(log))
    expect(log.firstBuy).toBeLessThan(10)
    expect(log.layers[10]).toBeGreaterThanOrEqual(2)
    expect(log.layers[10]).toBeLessThanOrEqual(5)
    expect(log.layers[180]).toBeGreaterThan(log.layers[60])
  })
})
