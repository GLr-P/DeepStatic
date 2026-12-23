import { describe, expect, it } from 'vitest'
import * as M from './mine'

/** A repeatable random source. */
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
function ready(levels = 1) {
  const m = M.newMine()
  m.yard = true; m.raid.won[M.FIRST] = 1
  for (const s of M.STATS) m.cxp[s] = M.XP_AT[levels]
  return m
}
/** Play a whole run: 'idle' leaves it on auto and never parries; 'good' casts, parries and grabs everything. */
function play(m: M.Mine, how: 'idle' | 'good', hero?: Partial<Pick<M.Run, 'atk' | 'def' | 'max' | 'style'>>, seed = 7) {
  const rnd = seeded(seed), r = M.startRaid(m, 0)!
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
    const m = ready(40), r = play(m, 'good', { atk: 40, def: 40, max: 200 })
    expect(r.phase).toBe('won')
    expect(r.kills).toBe(24 + 1 + 3)
    const money = m.money, loot = M.finish(r, m)
    expect(m.money).toBe(money + loot.cash)
    expect(m.raid.cores).toBe(1)
    expect(m.raid.clears).toBe(1)
    expect(m.raid.best[0]).toBe(5)
    expect(m.cxp.melee).toBeGreaterThan(M.XP_AT[40])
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
    m.raid = { cores: 3, broken: true, clears: 2, runs: 5, best: M.ZONES.map((_, i) => (i ? 0 : 5)), won: M.ZONES.map((_, i) => (i ? 0 : 2)), depth: 7, trophies: M.ZONES.map(() => 1), rank: M.ZONES.map((_, i) => (i ? 0 : 2)) }
    expect(M.loadMine(JSON.parse(JSON.stringify(m))).raid).toEqual(m.raid)
  })

  // Tuned for a hero of the power the zone names: one who plays well wins, one left on auto mostly doesn't.
  it('balance: the first zone rewards playing it', () => {
    const mid = { atk: 34, def: 30, max: 115 }
    const good = wins('good', mid), idle = wins('idle', mid)
    console.log('hero to match: good', good, 'idle', idle, '| strong idle', wins('idle', { atk: 60, def: 50, max: 220 }), '| weak good', wins('good', { atk: 13, def: 8, max: 50 }),
      '| ranged good', wins('good', { ...mid, style: 'ranged' }), '| magic good', wins('good', { ...mid, style: 'magic' }))
    expect(good).toBeGreaterThanOrEqual(0.5)
    expect(idle).toBeLessThan(good)
    expect(wins('good', { atk: 60, def: 50, max: 220 })).toBe(1)
  })
})

describe('what the deeper zones ask for', () => {
  /** A hero who can stand anything, in front of a zone's boss. */
  function facing(z: number, set: Partial<M.Run> = {}, rank = 1) {
    const m = ready(60); m.dug.beacon = true; m.raid.won = M.ZONES.map(() => 1); m.raid.rank = M.ZONES.map(() => 4)
    const r = M.startRaid(m, z, rank)!, ev: M.RaidEvent[] = [], rnd = seeded(5)
    r.phase = 'boss'; r.wave = r.area.waves.length; r.queue = [r.area.boss]; r.max = r.hp = 1e6; r.atk = 1; r.lack = 0; Object.assign(r, set)
    for (let i = 0; i < 8; i++) M.stepRaid(r, m, 0.05, rnd, ev)
    const f = r.foes[0]
    f.max = f.hp = 1e9; f.summoned = 9; f.cd = 1e9
    return { m, r, f, ev, rnd, step: (sec: number) => { for (let i = 0; i < sec * 20; i++) M.stepRaid(r, m, 0.05, rnd, ev) } }
  }
  it('no ward: the place wears you down and hits land harder', () => {
    const m = ready(20); m.dug.beacon = true; m.raid.won[0] = 1
    const r = M.startRaid(m, 5)!
    expect(r.lack).toBe(1)
    r.foes = []; r.queue = []; r.phase = 'fight'; r.spawnT = 99
    expect(M.lackOf(M.ZONES[5], { rot: 15, shock: 0, heat: 0, cold: 0 })).toBeCloseTo(0.5)
    expect(M.lackOf(M.ZONES[5], { rot: 30, shock: 0, heat: 0, cold: 0 })).toBe(0)
    const t = facing(5, { lack: 1 }), s = facing(5), a = t.r.hp, b = s.r.hp
    t.step(2); s.step(2)
    expect(a - t.r.hp).toBeGreaterThan(b - s.r.hp + 5e4)
  })
  it('the Bloom is safe while its spores live', () => {
    const t = facing(5); t.step(2)
    expect(t.r.foes.some((f) => f.kind === 'spore')).toBe(true)
    expect(M.guarded(t.r, t.f)).toBe(true)
    t.r.foes = [t.f]; expect(M.guarded(t.r, t.f)).toBe(false)
  })
  it('the Conductor hits three times, and each can be parried', () => {
    const t = facing(6); t.f.x = t.r.x + 15; t.f.big = 0
    let n = 0
    for (let i = 0; i < 200 && n < 3; i++) { t.step(0.05); t.r.parryLock = 0; if (M.parryOpen(t.r)) { expect(M.parry(t.r, t.rnd, t.ev)).toBe(true); n++ } }
    expect(n).toBe(3); expect(t.f.wind).toBe(-1); expect(t.f.stun).toBeGreaterThan(0)
  })
  it('the Double throws abilities back while its mirror is up', () => {
    const t = facing(7); t.f.mirror = 1; t.r.acts = ['cleave', 'second']; t.r.charge = [1, 1]; t.f.x = t.r.x + 10
    const hp = t.r.hp, foe = t.f.hp
    M.cast(t.r, 0, t.rnd, t.ev)
    expect(t.r.hp).toBeLessThan(hp); expect(t.f.hp).toBe(foe)
    t.f.mirror = -5; t.r.charge = [1, 1]; M.cast(t.r, 0, t.rnd, t.ev)
    expect(t.f.hp).toBeLessThan(foe)
  })
  it('higher ranks open one by one, hit harder and pay better', () => {
    const m = ready(20)
    expect(M.rankOpen(m, 4, 1)).toBe(true); expect(M.rankOpen(m, 4, 2)).toBe(false); expect(M.startRaid(m, 4, 2)).toBeNull()
    m.raid.rank[4] = 1; expect(M.startRaid(m, 4, 2)!.rank).toBe(2)
    for (let k = 2; k <= M.RANKS; k++) for (const z of M.ROUTE) { const a = M.zoneAt(z, k - 1), b = M.zoneAt(z, k); expect(b.scale).toBeGreaterThan(a.scale); expect(b.power).toBeGreaterThan(a.power); expect(b.lv).toBeGreaterThanOrEqual(a.lv) }
  })
  it('each zone on the way is stronger than the last', () => {
    for (let k = 1; k < M.ROUTE.length; k++) { expect(M.ZONES[M.ROUTE[k]].power).toBeGreaterThan(M.ZONES[M.ROUTE[k - 1]].power); expect(M.ZONES[M.ROUTE[k]].lv).toBeGreaterThan(M.ZONES[M.ROUTE[k - 1]].lv) }
  })
  it('abilities come from the weapon, the paths and the skill tree, and can be swapped', () => {
    const m = ready(20)
    expect(M.loadout(m)).toEqual(['cleave', 'second'])
    m.tree = ['might.0', 'might.1', 'might.2']; M.refit(m)
    expect(M.known(m)).toContain('leap'); expect(M.loadout(m)[1]).toBe('leap')
    M.setAct(m, 0, 'second'); expect(M.loadout(m)[1]).toBe('second')
    m.tree.push('tech.9'); M.refit(m)
    expect(M.loadout(m).length).toBe(3); expect(new Set(M.loadout(m)).size).toBe(3)
    M.setAct(m, 0, M.loadout(m)[2]); expect(new Set(M.loadout(m)).size).toBe(3)
    expect(M.startRaid(m)!.charge.length).toBe(3)
    expect(M.loadMine(JSON.parse(JSON.stringify(m))).acts).toEqual(m.acts)
  })
  it('a mine blows up under the first foe to reach it', () => {
    const t = facing(0); t.r.acts = ['cleave', 'mine']; t.r.charge = [0, 1]; t.f.x = t.r.x + 80
    M.cast(t.r, 1, t.rnd, t.ev); expect(t.r.mines.length).toBe(1)
    t.f.x = t.r.x + 30; t.step(0.1)
    expect(t.r.mines.length).toBe(0); expect(t.ev.some((e) => e.type === 'boom')).toBe(true)
  })
})

describe('after a fall', () => {
  it('says what would have helped', () => {
    const m = M.newMine(); m.yard = m.dug.beacon = true; m.raid.won = m.raid.won.map(() => 1); m.raid.rank = m.raid.rank.map(() => 1)
    const go = (z: number) => { m.raid.broken = false; const r = M.startRaid(m, z, 1)!; for (let i = 0; i < 40000 && r.phase !== 'lost' && r.phase !== 'won'; i++) { if (r.phase === 'boon') M.pickBoon(r, 0); M.stepRaid(r, m, 0.05, () => 0.6, []) } return r }
    const weak = go(5)
    expect(weak.phase).toBe('lost')
    expect(M.whyLost(m, weak)[1]).toMatch(/rot ward to/)
    const r = go(0)
    expect(r.phase).toBe('lost')
    expect(M.whyLost(m, r)[1]).toMatch(/power/)
    expect(r.took.hits).toBeGreaterThan(0)
  })
  it('knows how much power a piece adds', () => {
    const m = M.newMine(), i = M.newItem(m, 15, 3, 1, () => 0.5)
    M.stow(m, i); m.worn.weapon = -1
    const p = M.hero(m).power, g = M.gainOf(m, i)
    expect(g).toBeGreaterThan(0)
    expect(m.worn.weapon).toBe(-1)
    M.wear(m, i.id)
    expect(Math.round(M.hero(m).power - p)).toBe(g)
  })
})
