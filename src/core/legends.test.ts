import { describe, expect, it } from 'vitest'
import * as M from './mine'

const seeded = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647 }
function ready(lv = 50, st = 40) {
  const m = M.newMine()
  for (const b of M.BUILDINGS) m[b] = m.seen[b] = true
  for (const p of M.PLACES) m.xp[p] = M.XP_AT[lv]
  for (const s of M.STATS) m.cxp[s] = M.XP_AT[st]
  Object.assign(m, { money: 1e6, gems: 1e3, wood: 1e3, rare: 1e3, bars: [500, 0, 0, 0] })
  m.raid.cores = 50; m.dug.beacon = true; m.raid.won = M.ZONES.map(() => 1)
  return m
}
const put = (m: M.Mine, base: number, tier = 1) => { const i = M.newItem(m, base, tier, 1, () => 0.5); i.quirk = 'greed'; m.bag.push(i); M.wear(m, i.id); return i }
const boss = (m: M.Mine, z: number) => {
  const r = M.startRaid(m, z)!, ev: M.RaidEvent[] = [], rnd = seeded(5)
  r.phase = 'boss'; r.wave = r.area.waves.length; r.queue = [r.area.boss]; r.max = r.hp = 1e6; r.atk = 1; r.lack = 0
  for (let i = 0; i < 20; i++) M.stepRaid(r, m, 0.05, rnd, ev)
  return { r, ev, rnd, f: r.foes[0] }
}

describe('legendaries', () => {
  it('take a trophy, a skilled building and materials', () => {
    const m = ready(20)
    m.raid.trophies[0] = 1
    expect(M.makeLegend(m, 0)).toBeNull() // Forestry too low
    m.xp.forester = M.XP_AT[30]
    const i = M.makeLegend(m, 0)!
    expect([i.tier, M.baseOf(i.base)!.name, m.raid.trophies[0], m.money]).toEqual([M.LEGENDARY, 'Heartwood cleaver', 0, 985000])
    expect(M.makeLegend(m, 0)).toBeNull()
    M.wear(m, i.id)
    expect(M.mod(m, 'l-heart')).toBe(1)
    const again = M.loadMine(JSON.parse(JSON.stringify(m)))
    expect(M.inSlot(again, 'weapon')!.base).toBe(M.LEGEND_BASE)
  })
  it('the mantle gets the hero up once', () => {
    const m = ready(); put(m, 203, 4)
    const r = M.startRaid(m)!, ev: M.RaidEvent[] = []
    r.phase = 'fight'; r.queue = ['mote']; r.spawnT = 99; r.hp = -5
    M.stepRaid(r, m, 0.01, () => 0.5, ev)
    expect(r.phase).toBe('fight'); expect(r.hp).toBeGreaterThan(r.max * 0.4)
    r.hp = -5; M.stepRaid(r, m, 0.01, () => 0.5, ev)
    expect(r.phase).toBe('lost')
  })
  it('sets count pieces worn', () => {
    const m = ready(); put(m, 103)
    expect(M.mod(m, 'dodge')).toBe(0)
    put(m, 107); expect(M.mod(m, 'dodge')).toBeCloseTo(0.05)
    put(m, 108); expect(M.mod(m, 'luck')).toBeCloseTo(0.4)
  })
  it('every class has a bonus and every set piece exists', () => {
    for (const a of M.ATTRS) for (const b of M.ATTRS) { const attr = Object.fromEntries(M.ATTRS.map((q) => [q, q === a || q === b ? 9 : 0])) as Record<M.Attr, number>; expect(M.CLASS_FX[M.title(attr)], M.title(attr)).toBeTruthy() }
    for (const s of M.SETS) for (const b of s.bases) expect(M.baseOf(b)).toBeTruthy()
  })
})
describe('deeper zones', () => {
  it('open one after another', () => {
    const m = ready(); const open = () => M.ROUTE.map((z) => M.zoneOpen(m, z))
    m.raid.won = M.ZONES.map((_, z) => (z === 4 || z === 0 ? 1 : 0))
    expect(open()).toEqual([true, true, true, false, false, false, false, false, false])
    m.dug.beacon = false; expect(M.zoneOpen(m, 5)).toBe(false)
    m.raid.won = M.ZONES.map(() => 0); expect(open().filter(Boolean).length).toBe(1)
    // a save from before the zones in between were there keeps what it had
    m.dug.beacon = true; m.raid.won[2] = 1; expect(open().slice(0, 6).every(Boolean)).toBe(true)
  })
  it('the Choir heals while it sings, until an ability lands', () => {
    const { r, f, ev, rnd } = boss(ready(), 1)
    f.x = r.x + 10; f.hp = f.max * 0.9; f.song = 0.01; f.summoned = 9
    const hp = f.hp
    for (let i = 0; i < 10; i++) M.stepRaid(r, ready(), 0.05, rnd, ev)
    expect(f.hp).toBeGreaterThan(hp)
    r.charge = [1, 1]; r.acts = ['cleave', 'second']; r.x = f.x - 10
    M.cast(r, 0, rnd, ev)
    expect(f.song).toBeLessThan(0); expect(ev.some((e) => e.type === 'hush')).toBe(true)
  })
  it('the Lattice\'s shell cracks and grows back', () => {
    const { r, f, ev, rnd } = boss(ready(), 2), m = ready()
    f.max = f.hp = 1e9; f.summoned = 9; f.cd = 1e9; f.big = 1e9
    for (let i = 0; i < 1200 && f.shell > 0; i++) M.stepRaid(r, m, 0.05, rnd, ev)
    expect(f.shell).toBeLessThanOrEqual(0)
    r.swing = 1e9
    for (let i = 0; i < 400 && f.shell <= 0; i++) M.stepRaid(r, m, 0.05, rnd, ev)
    expect(f.shell).toBe(M.SHELL.hits)
  })
  it('a boss leaves its trophy the first time, and it comes home', () => {
    const m = ready(); m.raid.won[3] = 0
    const { r, f, ev } = boss(m, 3)
    f.hp = 0; f.summoned = 9
    for (let i = 0; i < 40 && r.phase !== 'won'; i++) M.stepRaid(r, m, 0.05, () => 0.9, ev)
    expect(r.phase).toBe('won')
    M.finish(r, m)
    expect([m.raid.trophies[3], m.raid.won[3]]).toEqual([1, 1])
  })
  it('going deeper in the descent keeps boss loot lying around', () => {
    const m = ready(), r = M.startRaid(m, -1)!, ev: M.RaidEvent[] = []
    r.phase = 'boon'; r.wave = 4; r.area = M.floorArea(5); r.offer = ['sharp']
    r.orbs = [{ id: 9, x: 50, kind: 'core', n: 1, life: 999 }]
    M.pickBoon(r, 0, ev)
    expect([r.pot.cores, r.area.look]).toEqual([1, M.ROUTE[2]]); expect(ev.some((e) => e.type === 'deeper')).toBe(true)
  })
})
describe('the cave town', () => {
  it('houses go up in order and add up', () => {
    const m = ready(); m.raid.won[1] = 0; m.dug.trade = true
    expect(M.roomOffered(m, 'town')).toBe(false)
    m.raid.won[1] = 1; expect(M.digRoom(m, 'town')).toBe(true)
    for (const h of M.HOUSES) { m.money = 1e6; m.wood = m.gems = m.rare = 1e4; m.bars = [500, 0, 0, 0]; expect(M.buildHouse(m)).toBe(h) }
    expect(M.buildHouse(m)).toBeNull()
    expect(M.focusSlots(m)).toBe(2)
    expect(M.loadMine(JSON.parse(JSON.stringify(m))).houses).toBe(6)
  })
})
