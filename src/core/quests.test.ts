import { describe, expect, it } from 'vitest'
import * as M from './mine'

const seeded = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647 }
/** Taps on the fire every 10 seconds. */
const STOKES = 3
/** A player who does what the goals say: taps now and then, keeps the right building in focus, builds and buys. */
export function play(m: M.Mine, hours: number, until: string, log?: (id: string, t: number) => void) {
  const rnd = seeded(7)
  for (let t = 0; t < hours * 3600; t++) {
    M.tick(m, 1, rnd)
    const q = M.quest(m)
    if (!q || q.id === until) return
    if (M.questDone(m)) { log?.(q.id, t); M.claimQuest(m) }
    if (t % 6 === 0 && m.field[0]) M.collect(m, m.field[0].id)
    if (Math.min(...m.ore.slice(0, m.veins)) < 60) M.tapDrill(m)
    for (const b of M.BUILDINGS) M.build(m, b)
    const bars = M.allBars(m)
    const want: M.Place = q.id === 'iron' ? 'drill' : q.id === 'ironbar' ? 'forge' : 'build' in q.at || q.id === 'gear' || q.id === 'worn' ? (bars < 12 ? 'forge' : 'armory')
      : m.forge && (q.id === 'goods' ? M.wareState(m) === 'need' : bars < 3) && !['wood', 'crops', 'meat', 'train'].includes(q.id) ? 'forge' : 'place' in q.at ? (q.at.place === 'drill' && m.forge ? 'forge' : q.at.place) : m.jeweler ? 'jeweler' : m.forge ? 'forge' : 'drill'
    if (M.canFocus(m, want)) M.setFocus(m, want)
    if (t % 10 === 0) for (const h of M.HOT) if (h === want || q.id === 'stoke') for (let k = 0; k < STOKES; k++) M.stoke(m, h)
    if (m.forester) m.trees.forEach((tr, i) => { if (tr.grow >= 1 && t % 5 === 0) M.tapTree(m, i) })
    if (m.farm) m.plots.forEach((_, i) => { if (M.ripe(m, i)) M.reap(m, i) })
    if (q.id !== 'cash') for (const u of M.UPGRADES) if (m.money > M.upgradeCost(m, u.id) * (q.id === 'upgrade' ? 1 : 3)) M.buyUpgrade(m, u.id)
    for (const p of M.PLACES) for (let k = 0; k < 9; k++) if (m.perks[p][k] < 0) M.pickPerk(m, p, k, 0)
    if (q.id === 'gear' || q.id === 'worn') { const g = M.GEAR.findIndex((_, k) => !m.own[k] && M.gearState(m, k) === 'ok'); if (g >= 0) M.makeGear(m, g) }
    if (q.id === 'worn') for (const i of m.bag) if (!M.isWorn(m, i) && m.worn[M.slotOf(i)] < 0) M.wear(m, i.id)
  }
}

/** Raids like a decent player: casts at once, parries most big hits, takes the orbs. */
function raid(m: M.Mine, zone: number, rnd: () => number, away: (s: number) => void) {
  const r = M.startRaid(m, zone)
  if (!r) return ''
  let i = 0
  for (; i < 20 * 60 * 10 && r.phase !== 'won' && r.phase !== 'lost'; i++) {
    const ev: M.RaidEvent[] = []
    M.stepRaid(r, m, 0.05, rnd, ev)
    if (r.phase === 'boon') M.pickBoon(r, 0, ev)
    if (M.parryOpen(r) && rnd() < 0.15) M.parry(r, rnd, ev)
    for (const k of [0, 1] as const) if (r.charge[k] >= 1 && r.foes.length) M.cast(r, k, rnd, ev)
    for (const o of [...r.orbs]) if (rnd() < 0.05) M.grab(r, o.id, ev)
  }
  M.finish(r, m)
  away(Math.ceil(i / 20))
  return r.phase
}

/** Set to true to print how long each goal takes. */
const PACE = false as boolean

describe('goals', () => {
  it('can all be reached in order from a new game up to the first raid', () => {
    const m = M.newMine(), at: [string, number][] = []
    play(m, 12, 'raid', (id, t) => at.push([id, t]))
    if (PACE) console.log(at.map(([id, t], i) => `${id} ${Math.floor(t / 60)}m (+${Math.round((t - (at[i - 1]?.[1] ?? 0)) / 60)})`).join('\n'))
    expect(M.quest(m)?.id).toBe('raid')
    expect(at.find((q) => q[0] === 'jeweler')![1]).toBeLessThan(15 * 60)
  }, 60000)
  it('can all be reached from the first raid to the last boss', () => {
    const m = M.newMine(), rnd = seeded(11), log: string[] = []
    play(m, 12, 'raid')
    let t = 0, turn = 0, tally: Record<string, number> = {}, lastT = 0
    const town = (s: number) => { for (let i = 0; i < s; i++) { M.tick(m, 1, rnd); t++ } }
    while (t < 40 * 3600) {
      const q = M.quest(m)
      if (!q) break
      if (M.questDone(m)) { log.push(`${q.id} ${(t / 3600).toFixed(1)}h (+${((t - lastT) / 3600).toFixed(1)}) power ${Math.round(M.hero(m).power)} total ${M.totalLevel(m)} $${Math.round(m.money)} raids ${JSON.stringify(tally)}`); lastT = t; tally = {}; M.claimQuest(m); continue }
      // one look every 10 s, a decision round every 5 min
      for (let k = 0; k < 30; k++) {
        town(10)
        for (const g of m.field.slice(0, 2)) M.collect(m, g.id)
        if (Math.min(...m.ore.slice(0, m.veins)) < 60) for (let c = 0; c < 5; c++) M.tapDrill(m)
        m.trees.forEach((tr, i) => { if (tr.grow >= 1) M.tapTree(m, i) })
        m.plots.forEach((_, i) => { if (M.ripe(m, i)) M.reap(m, i) })
      }
      const order: M.Place[] = [...M.PLACES].sort((a, b) => M.level(m, a) - M.level(m, b))
      M.setFocus(m, ++turn % 4 === 0 ? 'yard' : M.allBars(m) < 10 || q.id === 'beacon' && turn % 4 === 3 ? 'forge' : turn % 4 < 3 ? order[0] : m.money < 3000 ? 'jeweler' : 'armory')
      // the best things each level allows
      M.RINGS.forEach((r, k) => { if (M.level(m, 'jeweler') >= r.lv) m.ring = k })
      M.WARES.forEach((r, k) => { if (M.level(m, 'armory') >= r.lv) m.ware = k })
      for (const p of M.PLACES) for (let k = 0; k < 9; k++) if (m.perks[p][k] < 0) M.pickPerk(m, p, k, 0)
      for (const r of M.ROOMS) M.digRoom(m, r)
      const saving = 'room' in q.at
      if (!saving) { for (const u of M.UPGRADES) if (m.money > M.upgradeCost(m, u.id) * 2) M.buyUpgrade(m, u.id); for (const p of M.PROJECTS) M.research(m, p.id) }
      if (!saving) M.buildHouse(m)
      for (const n of M.NODES) if (M.nodeState(m, n.id) === 'ok') M.learn(m, n.id)
      const g = M.GEAR.findIndex((_, k) => !m.own[k] && M.gearState(m, k) === 'ok')
      if (g >= 0) M.makeGear(m, g)
      for (const i of [...m.bag]) { const on = M.inSlot(m, M.slotOf(i)); if (!on || M.worth(i) > M.worth(on)) M.wear(m, i.id) }
      M.salvageAll(m, 2)
      for (const i of M.worn(m)) if (i.plus < 5 && M.canPlus(m, i)) M.plusUp(m, i.id, rnd)
      M.repair(m)
      if (turn % 2) continue
      const power = M.hero(m).power
      let z = 0
      M.ZONES.forEach((a, k) => { if (M.zoneOpen(m, k) && power >= a.power * 0.9) z = k })
      const res = raid(m, z, rnd, town)
      if (res) tally[z + res] = (tally[z + res] ?? 0) + 1
    }
    if (PACE) console.log(log.join('\n'))
    expect(M.quest(m)?.id).toBeUndefined()
  }, 60000)
  it('never ask for more than the stores can hold', () => {
    const m = M.newMine()
    m.up.rack = 3; m.up.shed = 3
    for (const p of M.PLACES) m.xp[p] = M.XP_AT[50]
    for (const c of [...Object.values(M.ROOM), ...M.HOUSES, ...M.PROJECTS, ...M.LEGENDS].map((q) => q.cost)) {
      expect(c.bars ?? 0).toBeLessThanOrEqual(M.maxBars(m) * 4 - 6)
      expect(c.wood ?? 0).toBeLessThanOrEqual(M.maxWood(m) - 6)
    }
  })
  it('moves a save from before the stoking goal along by one', () => {
    const old = JSON.parse(JSON.stringify(M.newMine()))
    old.quest = 9; delete old.st.stokes
    expect(M.loadMine(old).quest).toBe(10)
    old.quest = 2
    expect(M.loadMine(old).quest).toBe(2)
  })
  it('pays once, only when done', () => {
    const m = M.newMine()
    expect(M.claimQuest(m)).toBeNull()
    for (let i = 0; i < 10; i++) M.tapDrill(m)
    expect(M.claimQuest(m)).toEqual({ gems: 2 })
    expect([m.gems, m.quest]).toEqual([2, 1])
    expect(M.claimQuest(m)).toBeNull()
    expect(M.loadMine(JSON.parse(JSON.stringify(m))).quest).toBe(1)
  })
  it('start where an older save already is, without paying for it', () => {
    const old = JSON.parse(JSON.stringify(M.newMine()))
    delete old.quest
    Object.assign(old, { forge: true, gemsFound: 9 }); old.st.taps = 50; old.st.smelted = 9
    const m = M.loadMine(old)
    expect([M.quest(m)!.id, m.gems]).toEqual(['jeweler', 0])
  })
  it('have their own ids, and a reward each', () => {
    const ids = M.quests().map((q) => q.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const q of M.quests()) expect(Object.values(q.get).some((n) => n > 0), q.id).toBe(true)
  })
})
