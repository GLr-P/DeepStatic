import { describe, expect, it } from 'vitest'
import * as M from './mine'

/** A repeatable random source. */
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
function ready(levels = 1) {
  const m = M.newMine()
  m.yard = true
  for (const s of M.STATS) m.cxp[s] = M.XP_AT[levels]
  return m
}
/** Play a whole run: 'idle' leaves it on auto and never parries; 'good' casts, parries and grabs everything. */
function play(m: M.Mine, how: 'idle' | 'good', hero?: Partial<Pick<M.Run, 'atk' | 'def' | 'max' | 'style'>>, seed = 7) {
  const rnd = seeded(seed), r = M.startRaid(m)!
  Object.assign(r, hero); r.hp = r.max
  r.auto = how === 'idle'
  for (let i = 0; i < 20 * 60 * 8 && r.phase !== 'won' && r.phase !== 'lost'; i++) {
    const ev: M.RaidEvent[] = []
    M.stepRaid(r, m, 0.05, rnd, ev)
    if (r.phase === 'boon') M.pickBoon(r, 0, ev)
    if (how === 'good') {
      if (M.parryOpen(r)) M.parry(r, rnd, ev)
      for (const i of [0, 1] as const) if (r.charge[i] >= 1 && r.foes.length) M.cast(r, i, rnd, ev)
      for (const o of [...r.orbs]) M.grab(r, o.id, ev)
    }
  }
  return r
}
const wins = (how: 'idle' | 'good', hero: Partial<Pick<M.Run, 'atk' | 'def' | 'max' | 'style'>>) => {
  let n = 0
  for (let s = 1; s <= 20; s++) if (play(ready(), how, hero, s).phase === 'won') n++
  return n / 20
}

describe('raids', () => {
  it('opens with the training yard, and a fallen hero needs repair first', () => {
    const m = M.newMine()
    expect(M.startRaid(m)).toBeNull()
    m.yard = true
    expect(M.startRaid(m)).not.toBeNull()
    m.raid.broken = true
    expect(M.startRaid(m)).toBeNull()
    expect(M.repair(m)).toBe(false)
    m.bars = [2, 1, 1, 0]
    expect(M.repair(m)).toBe(true)
    expect(m.bars.reduce((s, b) => s + b, 0)).toBe(0)
    expect(M.canRaid(m)).toBe(true)
  })

  it('a strong hero clears the zone and brings the loot home', () => {
    const m = ready(30), r = play(m, 'good')
    expect(r.phase).toBe('won')
    expect(r.kills).toBe(24 + 1 + 3)
    const money = m.money, loot = M.finish(r, m)
    expect(m.money).toBe(money + loot.cash)
    expect(m.raid.cores).toBe(1)
    expect(m.raid.clears).toBe(1)
    expect(m.raid.best[0]).toBe(5)
    expect(m.cxp.melee).toBeGreaterThan(M.XP_AT[30])
  })

  it('a weak hero falls, loses the loot and needs repair', () => {
    const m = ready(1), r = play(m, 'idle', { atk: 3, def: 1, max: 25 })
    expect(r.phase).toBe('lost')
    const gems = m.gems
    M.finish(r, m)
    expect(m.gems).toBe(gems)
    expect(m.raid.broken).toBe(true)
  })

  it('parrying the big hit takes no damage and staggers the boss', () => {
    const m = ready(10), r = M.startRaid(m)!, rnd = seeded(3), ev: M.RaidEvent[] = []
    r.phase = 'boss'; r.wave = 4
    r.foes.push({ id: 99, kind: 'murmur', x: r.x + 20, hp: 400, max: 400, cd: 9, stun: 0, burn: 0, burnT: 0, wind: 1.2, big: 0, summoned: 1, hurt: 0, age: 0, song: 0, shell: 0 })
    expect(M.parry(r, rnd, ev)).toBe(false) // too early
    r.parryLock = 0; r.foes[0].wind = 0.3
    const hp = r.hp
    expect(M.parry(r, rnd, ev)).toBe(true)
    expect(r.hp).toBe(hp)
    expect(r.foes[0].stun).toBeGreaterThan(0)
    expect(r.foes[0].hp).toBeLessThan(400)
  })

  it('boons are three different ones, and the magnet only once', () => {
    const r = M.startRaid(ready())!
    r.boons.magnet = 1
    for (let s = 1; s < 30; s++) {
      const o = M.offer(r, seeded(s))
      expect(new Set(o).size).toBe(3)
      expect(o).not.toContain('magnet')
    }
  })

  it('a run is a raid save round trip', () => {
    const m = ready()
    m.raid = { cores: 3, broken: true, clears: 2, runs: 5, best: M.ZONES.map((_, i) => (i ? 0 : 5)), won: M.ZONES.map((_, i) => (i ? 0 : 2)), depth: 7, trophies: M.ZONES.map(() => 1) }
    expect(M.loadMine(JSON.parse(JSON.stringify(m))).raid).toEqual(m.raid)
  })

  // The zone is tuned for a hero around power 35: one who plays well wins, one left on auto mostly doesn't.
  it('balance: the first zone rewards playing it', () => {
    const mid = { atk: 12, def: 8, max: 50 }
    const good = wins('good', mid), idle = wins('idle', mid)
    console.log('power-35 hero: good', good, 'idle', idle, '| strong idle', wins('idle', { atk: 20, def: 14, max: 80 }), '| weak good', wins('good', { atk: 7, def: 4, max: 36 }),
      '| ranged good', wins('good', { ...mid, style: 'ranged' }), '| magic good', wins('good', { ...mid, style: 'magic' }))
    expect(good).toBeGreaterThanOrEqual(0.8)
    expect(idle).toBeLessThan(good)
    expect(wins('good', { atk: 20, def: 14, max: 80 })).toBe(1)
  })
})
