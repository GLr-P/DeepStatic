import { describe, expect, it } from 'vitest'
import * as M from './mine'

function rich(lv = 60) { const m = M.newMine(); for (const p of M.PLACES) m.xp[p] = M.XP_AT[lv]; m.yard = true; m.rare = 1e4; m.raid.cores = 1e3; m.money = 1e7; return m }
const all = (m: M.Mine) => { for (let more = true; more;) { more = false; for (const n of M.NODES) if (M.learn(m, n.id)) more = true } }

describe('skill tree', () => {
  it('holds together: links both ways, everything reachable, nothing on top of anything', () => {
    for (const n of M.NODES) for (const l of n.links) expect(M.nodeOf(l)!.links).toContain(n.id)
    const m = rich(99); m.raid.won = M.ZONES.map(() => 1); m.raid.rank = M.ZONES.map(() => 5); m.raid.depth = 100; all(m)
    const cost = M.NODES.reduce((a, n) => a + M.NODE_COST[n.kind].pts, 0)
    expect(M.treePoints(m)).toBeGreaterThan(cost) // a maxed town can have it all
    expect(m.tree.length).toBe(M.NODES.length - 1)
    for (const a of M.NODES) for (const b of M.NODES) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.name} / ${b.name}`).toBeGreaterThan(23)
  })
  it('every node says what it does', () => {
    for (const n of M.NODES.slice(1)) for (const [f, v] of Object.entries(n.fx)) expect(M.fxText(f as M.FxId, v)).toMatch(/\w{3}/)
    expect(new Set(M.NODES.map((n) => n.name)).size).toBeGreaterThan(M.NODES.length - 3)
  })
  it('gives a point every few levels, from none, and some for raids', () => {
    const m = M.newMine()
    expect(M.treePoints(m)).toBe(0)
    m.raid.won = [3, 0, 0, 0]; m.raid.depth = 11
    expect(M.treePoints(m)).toBe(M.BOSS_POINTS + 2)
    m.raid.won = [0, 0, 0, 0]; m.raid.depth = 0
    m.xp.drill = M.XP_AT[1 + M.LEVELS_PER_TREE_POINT]
    expect(M.treePoints(m)).toBe(1)
    expect(M.nodeState(m, 'might.1')).toBe('far')
    expect(M.learn(m, 'might.0')).toBe(true)
    expect(M.nodeState(m, 'might.1')).toBe('points')
  })
  it('big nodes take static ore and cores, and forgetting gives them back', () => {
    const m = rich()
    m.rare = 3; m.raid.cores = 0
    for (const i of [0, 1, 2]) expect(M.learn(m, `might.${i}`)).toBe(true)
    expect(m.rare).toBe(0)
    expect(M.forgetState(m, 'might.1')).toBe('holds')
    const cash = m.money
    expect(M.forget(m, 'might.2')).toBe(true)
    expect([m.rare, cash - m.money]).toEqual([3, M.NODE_COST.notable.undo])
    expect(M.forgetAll(m)).toBe(true)
    expect(M.pointsLeft(m)).toBe(M.treePoints(m))
  })
  it('changes the hero and the town', () => {
    const m = rich(), h = M.hero(m), pace = M.pace(m, 'drill'), away = M.awaySpeed(m)
    all(m)
    const now = M.hero(m)
    expect(now.atk).toBeGreaterThan(h.atk); expect(now.def).toBeGreaterThan(h.def); expect(now.hp).toBeGreaterThan(h.hp)
    expect(now.attr.might).toBeGreaterThan(h.attr.might)
    expect(M.pace(m, 'drill')).toBeGreaterThan(pace)
    if (m.tree.includes('vigour.9')) expect(M.awaySpeed(m)).toBeGreaterThan(away)
  })
  it('survives a save, and drops what no longer hangs together', () => {
    const m = rich()
    for (const id of ['guard.0', 'guard.1', 'guard.4']) M.learn(m, id)
    const raw = JSON.parse(JSON.stringify(m))
    expect(M.loadMine(raw).tree.sort()).toEqual(['guard.0', 'guard.1', 'guard.4'])
    raw.tree = ['guard.0', 'guard.4', 'nonsense', 7]
    expect(M.loadMine(raw).tree).toEqual(['guard.0'])
  })
  it('the outer ring works: stores, heat, taps, research, and in raids', () => {
    const m = rich(), was = [M.maxBars(m), M.maxWood(m), M.perTap(m), M.topHeat(m)]
    m.tree = ['guard.20', 'tech.15', 'arcana.15', 'tech.17']; M.refit(m)
    const now = [M.maxBars(m), M.maxWood(m), M.perTap(m), M.topHeat(m)]
    now.forEach((n, i) => expect(n).toBeGreaterThan(was[i]))
    m.dug.lab = true; m.project = { id: 'samples', left: 100 }
    M.workRooms(m, 40)
    expect(m.project.left).toBeCloseTo(50)
    m.tree = ['arcana.20', 'might.20']; M.refit(m)
    const r = M.startRaid(m)!
    expect(r.charge).toEqual([1, 1])
  })
  it('keystones change a raid', () => {
    const run = (tree: string[], f: (r: M.Run) => void) => { const m = rich(); m.tree = tree; M.refit(m); const r = M.startRaid(m)!; f(r); return { r, m } }
    // overgrowth: healing past full becomes a shield
    const a = run(['vigour.11'], (r) => { r.phase = 'fight'; r.acts = ['mend', 'mend']; r.charge = [1, 1] })
    M.cast(a.r, 0, () => 0.9, [])
    expect(a.r.shield).toBeGreaterThan(0)
    expect(a.r.shield).toBeLessThanOrEqual(a.r.max * 0.4 + 1)
    // echo: a lucky cast is ready again
    const b = run(['arcana.8'], (r) => { r.phase = 'fight'; r.charge = [1, 1] })
    M.cast(b.r, 1, () => 0.1, [])
    expect(b.r.charge[1]).toBe(1)
    // the sentry shoots without being called
    const c = run(['tech.10'], () => {}), ev: M.RaidEvent[] = []
    for (let i = 0; i < 100; i++) M.stepRaid(c.r, c.m, 0.05, () => 0.5, ev)
    expect(ev.some((e) => e.type === 'turret')).toBe(true)
  })
})
