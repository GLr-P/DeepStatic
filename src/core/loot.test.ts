import { describe, expect, it } from 'vitest'
import * as M from './mine'

const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
function smithy() { const m = M.newMine(); m.armory = m.yard = true; return m }
const copy = (m: M.Mine) => M.loadMine(JSON.parse(JSON.stringify(m)))

describe('loot', () => {
  it('two of the same piece differ, and rolls stay within their range', () => {
    const m = smithy(), rnd = seeded(5), base = M.GEAR[7].stat
    const all = Array.from({ length: 50 }, () => M.newItem(m, 7, 0, 1, rnd))
    expect(new Set(all.map((i) => i.id)).size).toBe(50)
    expect(new Set(all.map((i) => `${M.statsOf(i).hp} ${i.quirk}`)).size).toBeGreaterThan(5)
    for (const i of all) {
      expect(M.statsOf(i).hp).toBeGreaterThanOrEqual(Math.floor(base.hp! * M.ROLL_RANGE[0]))
      expect(M.statsOf(i).hp).toBeLessThanOrEqual(Math.ceil(base.hp! * M.ROLL_RANGE[1]))
    }
  })
  it('better tiers, levels and upgrades are always stronger', () => {
    const m = smithy(), at = (tier: number, lv: number, plus: number) => { const i = M.newItem(m, 101, tier, lv, () => 0.5); i.plus = plus; return M.worth(i) }
    for (let t = 1; t < M.TIERS.length; t++) expect(at(t, 1, 0)).toBeGreaterThan(at(t - 1, 1, 0))
    expect(at(0, 5, 0)).toBeGreaterThan(at(0, 1, 0))
    expect(at(0, 1, 5)).toBeGreaterThan(at(0, 1, 0))
  })
  it('tiers get rarer going up, and luck helps', () => {
    const count = (luck: number) => { const rnd = seeded(9), n = M.TIERS.map(() => 0); for (let i = 0; i < 40000; i++) n[M.rollTier(rnd, luck)]++; return n }
    const plain = count(0), lucky = count(1)
    for (let t = 1; t < plain.length; t++) expect(plain[t]).toBeLessThan(plain[t - 1])
    expect(plain[5]).toBeGreaterThan(0)
    expect(lucky[3]).toBeGreaterThan(plain[3] * 2)
    expect(M.rollTier(() => 0.9999999, 5, 3)).toBe(3) // crafting stops at epic
  })
  it('every slot has a drop, and every base its numbers', () => {
    for (const s of M.SLOTS) expect(M.DROPS.some((d) => d.stat.slot === s)).toBe(true)
    expect(M.baseOf(M.DROP_BASE + M.DROPS.length)).toBeUndefined()
  })
  it('breaking down gives scrap, but never what is worn or marked to keep', () => {
    const m = smithy()
    m.bag = [M.newItem(m, 1, 0, 1, () => 0.5), M.newItem(m, 1, 1, 1, () => 0.5), M.newItem(m, 1, 0, 1, () => 0.5), M.newItem(m, 1, 0, 1, () => 0.5)]
    M.wear(m, 1); m.bag[2].keep = true
    expect(M.salvage(m, 1)).toBe(0)
    expect(M.salvage(m, 3)).toBe(0)
    expect(M.salvageAll(m, 0)).toBe(M.TIERS[0].scrap)
    expect(m.bag.map((i) => i.id)).toEqual([1, 2, 3])
    expect(m.scrap).toBe(1)
  })
  it('a full bag breaks new finds down instead of losing them', () => {
    const m = smithy()
    for (let i = 0; i < M.BAG; i++) expect(M.stow(m, M.newItem(m, 1, 0, 1, () => 0.5))).toBe(0)
    expect(M.stow(m, M.newItem(m, 1, 2, 1, () => 0.5))).toBe(M.TIERS[2].scrap)
    expect(m.bag.length).toBe(M.BAG)
  })
  it('upgrades cost materials, are certain to +4, and a failed one never hurts the item', () => {
    const m = smithy()
    m.scrap = 1e4; m.raid.cores = 99; m.money = 1e7; m.bars = [99, 0, 0, 0]
    m.bag = [M.newItem(m, 1, 0, 1, () => 0.5)]
    for (let i = 0; i < 4; i++) expect(M.plusUp(m, 1, () => 0.999)).toBe('up')
    const before = [m.scrap, m.bars[0]]
    expect(M.plusUp(m, 1, () => 0.999)).toBe('fail')
    expect(m.bag[0].plus).toBe(4)
    expect(m.scrap).toBeLessThan(before[0]); expect(m.bars[0]).toBeLessThan(before[1])
    while (m.bag[0].plus < M.MAX_PLUS) M.plusUp(m, 1, () => 0)
    expect(M.plusUp(m, 1, () => 0)).toBeNull()
  })
  it('a new quirk is always a different one, and shows up in the totals at once', () => {
    const m = smithy()
    m.scrap = 1e4; m.rare = 1000
    m.bag = [M.newItem(m, 1, 0, 1, () => 0)]
    M.wear(m, 1)
    for (let k = 0; k < 30; k++) {
      const was = m.bag[0].quirk
      expect(M.reroll(m, 1, seeded(k + 1))).toBe(true)
      expect(m.bag[0].quirk).not.toBe(was)
      expect(Object.keys(M.mods(m))).toEqual([m.bag[0].quirk])
    }
  })
  it('strong gear takes a strong hero', () => {
    const m = smithy(), i = M.newItem(m, 1, 0, 6, () => 0.5); m.bag = [i]
    expect(M.wear(m, i.id)).toBe(false)
    for (const s of M.STATS) m.cxp[s] = M.XP_AT[20]
    expect(M.wear(m, i.id)).toBe(true)
  })
  it('refining goes up a tier, brings quirks and stops at legendary', () => {
    const m = smithy(), i = M.newItem(m, 1, 0, 3, () => 0.5); m.bag = [i]
    expect(M.refine(m, i.id)).toBe(false)
    Object.assign(m, { money: 1e9, gems: 1e5, rare: 1e5 }); m.raid.cores = 99
    const was = M.worth(i)
    for (let k = 0; k < 4; k++) expect(M.refine(m, i.id, seeded(k + 3))).toBe(true)
    expect(M.refine(m, i.id)).toBe(false)
    expect([i.tier, i.more!.length]).toEqual([4, 2])
    expect(new Set([i.quirk, ...i.more!.map((q) => q.q)]).size).toBe(3)
    expect(M.worth(i)).toBeGreaterThan(was * 2)
    expect(copy(m).bag).toEqual(m.bag)
  })
  it('zones drop their own gear most of the time', () => {
    const m = smithy(), rnd = seeded(4); let own = 0
    for (let k = 0; k < 300; k++) if ((M.baseOf(M.dropItem(m, 5, 0, rnd, 2).base) as M.Base).zone === 2) own++
    expect(own / 300).toBeGreaterThan(0.55)
    M.ZONES.forEach((_, z) => expect(M.DROPS.filter((d) => d.zone === z).length).toBe(4))
  })
  it('town quirks speed up buildings', () => {
    const m = smithy(), was = [M.pace(m, 'drill'), M.pace(m, 'forge')]
    m.bag = [M.newItem(m, 1, 0, 1, () => 0.5), M.newItem(m, 7, 0, 1, () => 0.5)]
    m.bag[0].quirk = 'foreman'; m.bag[1].quirk = 'crew'
    M.wear(m, 1); M.wear(m, 2)
    expect(M.pace(m, 'drill')).toBeGreaterThan(was[0])
    expect(M.pace(m, 'forge')).toBeGreaterThan(was[1])
  })
  it('old saves turn owned designs into items and keep them on', () => {
    const m = smithy(), raw = JSON.parse(JSON.stringify(m))
    delete raw.bag; delete raw.nextItem; delete raw.scrap
    raw.own[1] = 1; raw.own[6] = 1; raw.own[0] = 1
    raw.worn.weapon = 1; raw.worn.helmet = 6
    const back = M.loadMine(raw)
    expect(back.bag.map((i) => i.base).sort()).toEqual([0, 1, 6])
    expect(M.inSlot(back, 'weapon')!.base).toBe(1)
    expect(M.inSlot(back, 'helmet')!.base).toBe(6)
    expect(copy(back).bag).toEqual(back.bag)
    expect(copy(back).worn).toEqual(back.worn)
  })
  it('a boss always drops gear, and winning brings it home', () => {
    const m = smithy(), rnd = seeded(3), r = M.startRaid(m)!, ev: M.RaidEvent[] = []
    Object.assign(r, { atk: 60, def: 60, max: 900, hp: 900 })
    for (let i = 0; i < 20000 && r.phase !== 'won'; i++) { M.stepRaid(r, m, 0.05, rnd, ev); if (r.phase === 'boon') M.pickBoon(r, 0, ev) }
    expect(r.phase).toBe('won')
    expect(r.pot.items.length).toBeGreaterThan(0)
    const n = r.pot.items.length
    M.finish(r, m)
    expect(m.bag.length).toBe(n)
  })
})
