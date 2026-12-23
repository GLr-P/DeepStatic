import { describe, expect, it } from 'vitest'
import * as M from './mine'

const seeded = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
function pond(lv = 1, rod = 0) {
  const m = M.newMine()
  m.dug.pool = true; m.fish.xp = M.XP_AT[lv]; m.fish.rod = rod; m.fish.caught = 5
  return m
}
/** Play one cast; hold says whether the button is down. */
function play(m: M.Mine, rnd: () => number, hold: (c: M.Cast) => boolean, kind?: number) {
  const c = M.castLine(m, rnd)!
  if (kind !== undefined) { c.kind = kind; c.kg = M.FISH[kind].kg[1] }
  for (let i = 0; i < 4000 && c.phase !== 'landed' && c.phase !== 'lost'; i++) {
    M.stepCast(m, c, 0.05, rnd)
    if (c.phase === 'bite') M.pull(c)
    if (c.phase === 'fight') c.hold = hold(c)
  }
  return c
}
const careful = (c: M.Cast) => c.surge <= 0 && c.tension < (c.hold ? 0.84 : 0.6)

describe('fishing', () => {
  it('needs the flooded cave, and uses up the bait', () => {
    const m = M.newMine()
    expect(M.castLine(m)).toBeNull()
    m.dug.pool = true; m.crops[0] = 1; m.fish.bait = 1
    expect(M.castLine(m)!.bait).toBe(1)
    expect(m.crops[0]).toBe(0)
    expect(M.castLine(m)!.bait).toBe(0)
  })
  it('loses the fish when struck early or late', () => {
    const m = pond(), c = M.castLine(m, seeded(3))!
    expect(M.pull(c)).toBe('lost')
    const d = M.castLine(m, seeded(4))!
    for (let i = 0; i < 400; i++) M.stepCast(m, d, 0.05)
    expect(d.phase).toBe('lost')
  })
  it('is won by reeling with care, and lost by only holding or never holding', () => {
    const rnd = seeded(11), count = (hold: (c: M.Cast) => boolean, kind: number, lv: number, rod: number) => { let n = 0; for (let i = 0; i < 40; i++) if (play(pond(lv, rod), rnd, hold, kind).phase === 'landed') n++; return n }
    expect(count(careful, 0, 1, 0)).toBeGreaterThan(34)
    expect(count(careful, 7, 38, 2)).toBeGreaterThan(25)
    expect(count(careful, 12, 60, 3)).toBeGreaterThan(12)
    expect(count(() => true, 2, 5, 0)).toBeLessThan(4)
    expect(count(() => false, 0, 1, 0)).toBe(0)
  })
  it('gives a meal that helps on one raid', () => {
    const m = pond(10)
    m.yard = true
    m.fish.held[3] = 1; m.fish.meal = 3
    const plain = M.hero(m), fed = M.readied(m)
    expect(fed.hp).toBeGreaterThan(plain.hp)
    expect(fed.wards.rot).toBe(plain.wards.rot + 12)
    const r = M.startRaid(m)!
    expect(r.max).toBe(fed.hp)
    expect(m.fish.held[3]).toBe(0)
    expect(M.readied(m).hp).toBe(plain.hp)
  })
  it('keeps what the old ones give, also after a load', () => {
    const m = pond(20)
    play(m, seeded(5), () => false)
    m.fish.best[10] = 60; M.refit(m)
    expect(M.mod(m, 'hpp')).toBeCloseTo(0.05)
    const back = M.loadMine(JSON.parse(JSON.stringify(m)))
    expect(back.fish).toEqual(m.fish)
    expect(M.mod(back, 'hpp')).toBeCloseTo(0.05)
    expect(M.loadMine({ ...JSON.parse(JSON.stringify(m)), fish: undefined }).fish).toEqual(M.newFish())
  })
})
