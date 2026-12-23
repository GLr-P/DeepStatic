import { afterEach, beforeEach, vi, describe, expect, it } from 'vitest'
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
    const want: M.Place = q.id === 'iron' ? 'drill' : q.id === 'ironbar' ? 'forge' : 'build' in q.at ? (bars < 5 ? 'forge' : 'armory') : q.id === 'gear' ? (bars < 3 && !m.job?.keep ? 'forge' : 'armory')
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

/** Raids like a decent player: casts when it helps, parries most big hits, takes the orbs. */
export function raid(m: M.Mine, zone: number, rnd: () => number, away: (s: number) => void, rank = 1) {
  const r = M.startRaid(m, zone, rank)
  if (!r) return ''
  let i = 0
  for (; i < 20 * 60 * 10 && r.phase !== 'won' && r.phase !== 'lost'; i++) {
    const ev: M.RaidEvent[] = []
    M.stepRaid(r, m, 0.05, rnd, ev)
    if (r.phase === 'boon') M.pickBoon(r, 0, ev)
    if (M.parryOpen(r) && rnd() < 0.15) M.parry(r, rnd, ev)
    if (r.foes.length && !r.foes.some((f) => (f.mirror ?? 0) > 0)) for (let k = 0; k < r.acts.length; k++) if (r.charge[k] >= 1) M.cast(r, k, rnd, ev)
    for (const o of [...r.orbs]) if (rnd() < 0.05) M.grab(r, o.id, ev)
  }
  M.finish(r, m)
  away(Math.ceil(i / 20))
  return r.phase
}
/** Wears the strongest gear, then swaps in wards until the zone can be stood. */
export function dress(m: M.Mine, z: number, rank = 1) {
  for (const i of m.bag.filter((q) => M.canWear(m, q))) { const on = M.inSlot(m, M.slotOf(i)); if (!on || M.worth(i) > M.worth(on)) M.wear(m, i.id) }
  const a = M.zoneAt(z, rank)
  for (let n = 0; n < 10; n++) {
    const lack = M.lackOf(a, M.hero(m).wards)
    if (lack <= 0) return
    const w = a.harm.map(([k, need]) => [k, need - M.hero(m).wards[k]] as const).sort((x, y) => y[1] - x[1])[0][0]
    let best: M.Item | null = null, most = 0
    for (const i of m.bag.filter((q) => M.canWear(m, q))) { const on = M.inSlot(m, M.slotOf(i)), more = (M.statsOf(i).ward[w] ?? 0) - (on ? M.statsOf(on).ward[w] ?? 0 : 0); if (more > most) { most = more; best = i } }
    if (!best) return
    M.wear(m, best.id)
  }
}

/** Set to true to print how long each goal takes. */
const PACE = false as boolean

// the same luck every time: a rare bad streak (about 1 in 12) takes the simulated player past the time limit
beforeEach(() => { vi.spyOn(Math, 'random').mockImplementation(seeded(23)) })
afterEach(() => { vi.restoreAllMocks() })

describe('goals', () => {
  it('can all be reached in order from a new game up to the first raid', () => {
    const m = M.newMine(), at: [string, number][] = []
    play(m, 12, 'raid', (id, t) => at.push([id, t]))
    if (PACE) console.log(at.map(([id, t], i) => `${id} ${Math.floor(t / 60)}m (+${Math.round((t - (at[i - 1]?.[1] ?? 0)) / 60)})`).join('\n'))
    expect(M.quest(m)?.id).toBe('raid')
    expect(at.find((q) => q[0] === 'jeweler')![1]).toBeLessThan(15 * 60)
  }, 300000)
  it('can all be reached from the first raid to the end', () => {
    const m = M.newMine(), rnd = seeded(11), log: string[] = []
    play(m, 12, 'raid')
    let t = 0, turn = 0, tally: Record<string, number> = {}, lastT = 0
    const town = (s: number) => { for (let i = 0; i < s; i++) { M.tick(m, 1, rnd); t++ } }
    while (t < 150 * 3600) {
      const q = M.quest(m)
      if (!q || q.id === 'rank5') break
      if (M.questDone(m)) { log.push(`${q.id} ${(t / 3600).toFixed(1)}h (+${((t - lastT) / 3600).toFixed(1)}) power ${Math.round(M.hero(m).power)} total ${M.totalLevel(m)} $${Math.round(m.money)} raids ${JSON.stringify(tally)} ${info(m)}`); lastT = t; tally = {}; M.claimQuest(m); continue }
      // one look every 10 s, a decision round every 5 min
      for (const b of M.BUILDINGS) M.build(m, b)
      for (let k = 0; k < (m.raid.won[0] ? 30 : 6); k++) {
        town(10)
        for (const g of m.field.slice(0, 2)) M.collect(m, g.id)
        if (Math.min(...m.ore.slice(0, m.veins)) < 60) for (let c = 0; c < 5; c++) M.tapDrill(m)
        m.trees.forEach((tr, i) => { if (tr.grow >= 1) M.tapTree(m, i) })
        m.plots.forEach((_, i) => { if (M.ripe(m, i)) M.reap(m, i) })
      }
      const order: M.Place[] = M.PLACES.filter((p) => M.canFocus(m, p)).sort((a, b) => M.level(m, a) - M.level(m, b))
      turn++
      const asked = 'place' in q.at && turn % 2 ? q.at.place : null
      M.setFocus(m, asked ? asked : turn % 4 === 0 ? 'yard' : M.allBars(m) < 10 || q.id === 'beacon' && turn % 4 === 3 ? 'forge' : turn % 4 < 3 ? order[0] : m.money < 3000 ? 'jeweler' : 'armory')
      // the best things each level allows
      M.RINGS.forEach((r, k) => { if (M.level(m, 'jeweler') >= r.lv) m.ring = k })
      M.WARES.forEach((r, k) => { if (M.level(m, 'armory') >= r.lv && (m.forester || k < M.WOOD_WARES)) m.ware = k })
      for (const p of M.PLACES) for (let k = 0; k < 9; k++) if (m.perks[p][k] < 0) M.pickPerk(m, p, k, 0)
      for (const r of M.ROOMS) M.digRoom(m, r)
      const saving = 'room' in q.at
      if (!saving) { for (const u of M.UPGRADES) if (m.money > M.upgradeCost(m, u.id) * 2) M.buyUpgrade(m, u.id); for (const p of M.PROJECTS) M.research(m, p.id) }
      if (!saving) M.buildHouse(m)
      if (q.id === 'legend') M.LEGENDS.forEach((l, k) => { if (M.legendReady(m, l)) M.makeLegend(m, k, rnd) })
      for (const n of M.NODES) if (M.nodeState(m, n.id) === 'ok') M.learn(m, n.id)
      const next = M.nextZone(m), aim = next < 0 ? 8 : next
      // a piece never made, or once all are, another try at one that is worn
      const g = M.GEAR.findIndex((_, k) => !m.own[k] && M.gearState(m, k) === 'ok')
      if (g >= 0) M.makeGear(m, g)
      dress(m, aim)
      M.salvageAll(m, m.bag.length > 40 ? 3 : 2)
      for (const i of M.worn(m)) if (i.plus < 7 && M.canPlus(m, i)) M.plusUp(m, i.id, rnd)
      if (m.bag.length > 50) for (const i of m.bag.filter((q) => !M.isWorn(m, q)).sort((a, b) => M.worth(a) - M.worth(b)).slice(0, 20)) M.salvage(m, i.id)
      if (q.id !== 'legend') for (const i of M.worn(m)) if (M.canRefine(m, i)) { M.refine(m, i.id, rnd); break }
      M.repair(m)
      if (turn % 2) continue
      // the next zone once it looks fair, now and then too early; until then the hardest one that is
      const fair = (z: number, rank: number) => { const a = M.zoneAt(z, rank); return M.hero(m).power >= a.power * 0.95 && M.lackOf(a, M.hero(m).wards) < 0.15 }
      let z = aim, rank = 1
      if (next < 0) rank = Math.min(5, m.raid.rank[8] + 1)
      if (q.id === 'depth') z = -1
      else if (!(M.zoneOpen(m, z) && fair(z, rank))) {
        // where the gear is good, best of all if it keeps out what the next zone does
        let top = -1; z = 4; rank = 1
        const lack = M.ZONES[aim].harm.filter(([w, need]) => M.hero(m).wards[w] < need).map(([w]) => w)
        for (const k of M.ROUTE) for (let r = 1; r <= 5; r++) if (M.zoneOpen(m, k) && M.rankOpen(m, k, r)) {
          dress(m, k, r)
          if (!fair(k, r)) continue
          const v = Math.min(M.zoneAt(k, r).lv, M.combatLevel(m) / 4) + (m.raid.rank[k] < r ? 6 : 0) + (M.DROPS.some((b) => b.zone === k && lack.some((w) => b.stat.ward?.[w])) ? 5 : 0) + rnd() * 3
          if (v > top) { top = v; z = k; rank = r }
        }
        if (z !== aim) dress(m, z, rank)
      }
      const res = raid(m, z, rnd, town, rank)
      if (res) { const k = z + '.' + rank + res; tally[k] = (tally[k] ?? 0) + 1 }
    }
    log.push('END ' + (t / 3600).toFixed(1) + 'h ' + M.quest(m)?.id + ' power ' + M.hero(m).power + ' ' + JSON.stringify(tally) + JSON.stringify(M.hero(m).wards) + info(m))
    if (PACE) console.log(log.join('\n'))
    expect(['rank5', undefined]).toContain(M.quest(m)?.id)
  }, 300000)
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
const info = (m: M.Mine) => { const h = M.hero(m); return `| atk ${h.atk} def ${h.def} hp ${h.hp} ${M.STATS.map((s) => s[0] + M.statLevel(m, s)).join(' ')} gear ${M.worn(m).map((i) => i.tier + ':' + i.lv + '+' + i.plus).join(' ')} tree ${m.tree.length} mod ${['atk', 'def', 'hp', 'hpp', 'crush'].map((f) => f + (M.mod(m, f as M.FxId)).toFixed(1)).join(' ')} scrap ${Math.round(m.scrap)} gems ${m.gems} rare ${m.rare}` }

describe('the goal leads to whatever holds things up', () => {
  const at = (m: M.Mine) => M.aim(m).at
  const start = () => { const m = M.newMine(); m.forge = m.jeweler = true; m.quest = M.quests().findIndex((q) => q.id === 'cash'); m.gems = 5; m.bars[0] = 0; m.stock[0] = 0; return m }
  it('sends you from the empty jeweler to the forge, the drill, and back', () => {
    const m = start(); m.focus = 'jeweler'; m.ore[0] = 100
    expect(M.blockedBy(m, 'jeweler')).toBe('forge')
    expect(at(m)).toMatchObject({ place: 'forge' })
    m.focus = 'forge'; m.ore[0] = 0
    expect(at(m)).toMatchObject({ place: 'drill' })
    m.ore[0] = 100; m.bars[0] = 1
    expect(at(m)).toMatchObject({ place: 'drill' }) // a few more first
    m.bars[0] = 5
    expect(at(m)).toMatchObject({ place: 'jeweler' })
  })
  it('looks for gems when there are none', () => { const m = start(); m.focus = 'jeweler'; m.bars[0] = m.stock[0] = 3; m.gems = 0; expect(at(m)).toMatchObject({ gem: true }) })
})
