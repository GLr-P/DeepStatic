import { describe, expect, it } from 'vitest'
import * as M from './mine'

function town(lv = 30) {
  const m = M.newMine()
  for (const b of M.BUILDINGS) m[b] = m.seen[b] = true
  for (const p of M.PLACES) m.xp[p] = M.XP_AT[lv]
  Object.assign(m, { money: 1e6, gems: 1e3, wood: 1e3, rare: 1e3, bars: [200, 50, 0, 0] })
  m.raid.cores = 50; m.raid.clears = 1; m.raid.won[0] = 1
  return m
}
const all = (m: M.Mine) => { for (const r of M.ROOMS) M.digRoom(m, r) }
const copy = (m: M.Mine) => M.loadMine(JSON.parse(JSON.stringify(m)))

describe('the town below', () => {
  it('rooms open one after another and cost what they say', () => {
    const m = town(2)
    expect(M.roomOffered(m, 'crew')).toBe(false)
    for (const p of M.PLACES) m.xp[p] = M.XP_AT[30]
    expect([M.roomOffered(m, 'crew'), M.roomOffered(m, 'lab')]).toEqual([true, false])
    expect(M.digRoom(m, 'crew')).toBe(true)
    expect([m.money, m.gems, M.allBars(m), m.wood]).toEqual([1e6 - 1500, 970, 240, 980])
    expect(M.digRoom(m, 'crew')).toBe(false)
    expect(M.roomOffered(m, 'lab')).toBe(true)
  })
  it('crew quarters keep two buildings in focus, the last two picked', () => {
    const m = town()
    M.setFocus(m, 'forge'); expect(M.focused(m, 'drill')).toBe(false)
    M.digRoom(m, 'crew')
    M.setFocus(m, 'farm'); expect([M.focused(m, 'forge'), M.focused(m, 'farm')]).toEqual([true, true])
    M.setFocus(m, 'yard'); expect([M.focused(m, 'forge'), M.focused(m, 'farm'), M.focused(m, 'yard')]).toEqual([false, true, true])
    expect(copy(m).also).toEqual(['farm'])
    const xp = m.xp.farm
    M.gain(m, 'farm', 10); expect(m.xp.farm).toBeGreaterThan(xp)
  })
  it('research runs in real time, one at a time, away too, and then works for good', () => {
    const m = town(); all(m)
    const was = M.pace(m, 'drill')
    expect(M.research(m, 'alloys')).toBe(false) // needs samples first
    expect(M.research(m, 'samples')).toBe(true)
    expect(M.research(m, 'samples')).toBe(false)
    M.offline(m, 200); expect(m.project!.left).toBeCloseTo(100, 0)
    M.offline(m, 150); expect(m.done).toEqual(['samples'])
    expect(M.pace(m, 'drill')).toBeGreaterThan(was)
    expect(copy(m).done).toEqual(['samples'])
  })
  it('every project can be reached, in order', () => {
    const m = town(99); all(m); Object.assign(m, { money: 1e9, gems: 1e5, rare: 1e5, wood: 1e5, bars: [1e4, 0, 0, 0] }); m.raid.cores = 1e3
    for (let i = 0; i < 40; i++) { const p = M.PROJECTS.find((q) => M.projectState(m, q) === 'ok'); if (p) { M.research(m, p.id); M.workRooms(m, p.minutes * 60 + 1) } }
    expect(m.done.length).toBe(M.PROJECTS.length)
    expect(M.focusSlots(m)).toBe(3)
    expect(M.awayCap(m)).toBe(M.OFFLINE_CAP + 4 * 3600)
  })
  it('traders restock on time and sell each thing once', () => {
    const m = town(); all(m)
    expect(m.offers.length).toBe(5)
    const [bag, cash] = [m.bag.length, (m.money = 1e9)]
    expect(M.buyOffer(m, 0)).toBe(true)
    expect(M.buyOffer(m, 0)).toBe(false)
    expect([m.bag.length - bag, cash - m.money]).toEqual([1, m.offers[0].price])
    expect(copy(m).offers).toEqual(m.offers)
    M.workRooms(m, M.RESTOCK_MIN * 60 + 1)
    expect(m.offers.every((o) => !o.sold)).toBe(true)
    m.finds = [1, 0, 2, 0]; m.scrap = 10
    expect(M.tradeFinds(m)).toBe(1500); expect(M.tradeScrap(m)).toBe(10 * M.SCRAP_PRICE)
  })
})
describe('the endless descent', () => {
  const dive = (atk: number, max: number) => {
    let seed = 11
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    const m = town(); all(m)
    const r = M.startRaid(m, -1)!, ev: M.RaidEvent[] = []
    Object.assign(r, { atk, def: atk, max, hp: max, wards: { rot: 99, shock: 99, heat: 99, cold: 99 } })
    for (let i = 0; i < 60000 && r.phase !== 'lost' && r.wave < 24; i++) { M.stepRaid(r, m, 0.05, rnd, ev); if (r.phase === 'boon') M.pickBoon(r, 0, ev); if (M.parryOpen(r)) M.parry(r, rnd, ev); M.cast(r, 0, rnd, ev); M.cast(r, 1, rnd, ev) }
    return { m, r }
  }
  it('needs the beacon, goes past bosses, and gets harder', () => {
    expect(M.startRaid(town(), -1)).toBeNull()
    const weak = dive(16, 120), strong = dive(400, 9000)
    expect(weak.r.phase).toBe('lost')
    expect(strong.r.wave).toBeGreaterThan(weak.r.wave + 5)
    expect(M.floorArea(20).scale).toBeGreaterThan(M.floorArea(10).scale * 2)
    M.finish(strong.r, strong.m)
    expect(strong.m.raid.depth).toBeGreaterThan(9)
    expect(strong.m.bag.length).toBeGreaterThan(1)
  })
})
