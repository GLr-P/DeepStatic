import { describe, expect, it } from 'vitest'
import * as M from './mine'

const seeded = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647 }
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
    if (m.forester) m.trees.forEach((tr, i) => { if (tr.grow >= 1 && t % 5 === 0) M.tapTree(m, i) })
    if (m.farm) m.plots.forEach((_, i) => { if (M.ripe(m, i)) M.reap(m, i) })
    if (q.id !== 'cash') for (const u of M.UPGRADES) if (m.money > M.upgradeCost(m, u.id) * (q.id === 'upgrade' ? 1 : 3)) M.buyUpgrade(m, u.id)
    for (const p of M.PLACES) for (let k = 0; k < 9; k++) if (m.perks[p][k] < 0) M.pickPerk(m, p, k, 0)
    if (q.id === 'gear' || q.id === 'worn') { const g = M.GEAR.findIndex((_, k) => !m.own[k] && M.gearState(m, k) === 'ok'); if (g >= 0) M.makeGear(m, g) }
    if (q.id === 'worn') for (const i of m.bag) if (!M.isWorn(m, i) && m.worn[M.slotOf(i)] < 0) M.wear(m, i.id)
  }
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
