import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as M from './mine'

const run = (m: M.Mine, sec: number) => { for (let i = 0; i < sec * 10; i++) M.tick(m, 0.1) }


/** A new game with every skill at 50, so the old checks aren't held back by level gates. */
const skilled = () => { const m = M.newMine(); for (const p of M.PLACES) m.xp[p] = M.XP_AT[50]; return m }

describe('mine', () => {
  // these check one building at a time, so every building runs at full speed here; focus has its own tests
  beforeAll(() => { M.SPEED.slow = 1; M.SPEED.level = 0 })
  afterAll(() => { M.SPEED.slow = 0.1; M.SPEED.level = 0.01 })
  it('drills ore over time', () => {
    const m = skilled()
    run(m, 60)
    expect(m.ore[0]).toBeCloseTo(60 * M.ORE_PER_SEC, 3)
  })
  it('puts the first gem by the drill, the rest anywhere in solid rock, up to the cap', () => {
    const m = skilled()
    run(m, 7)
    expect(m.field.length).toBe(1)
    expect(Math.abs(m.field[0].x)).toBeLessThanOrEqual(M.FIRST_AREA.x)
    const solid = (x: number, y: number) => Math.hypot(x, y - 400) > 300 // a pretend cave
    for (let i = 0; i < 6000; i++) M.tick(m, 0.1, Math.random, solid)
    expect(m.field.length).toBe(M.MAX_FIELD)
    for (const g of m.field.slice(1)) {
      expect(solid(g.x, g.y)).toBe(true)
      expect(Math.abs(g.x)).toBeLessThanOrEqual(M.GEM_AREA.x)
      expect(g.y).toBeGreaterThanOrEqual(M.GEM_AREA.top)
      expect(g.y).toBeLessThanOrEqual(M.GEM_AREA.bottom)
    }
    expect(Math.max(...m.field.map((g) => Math.abs(g.x)))).toBeGreaterThan(200)
  })
  it('finds no gem when there is no solid rock', () => {
    const m = skilled()
    for (let i = 0; i < 300; i++) M.tick(m, 0.1, Math.random, () => false)
    expect(m.field.length).toBe(0)
  })
  it('gives ore for clicking the drill', () => {
    const m = skilled()
    for (let i = 0; i < 5; i++) M.tapDrill(m)
    expect(m.ore[0]).toBe(5 * M.ORE_PER_TAP)
  })
  it('digs up static ore now and then, more often with the sensor', () => {
    const m = skilled()
    for (let i = 0; i < 100; i++) M.tick(m, 0.1, () => 0.5)
    expect(m.rare).toBe(0)
    const got = M.tick(m, 0.1, () => 0)
    expect(got.some((e) => e.type === 'static')).toBe(true)
    expect(M.tapDrill(m, () => 0)).toEqual({ ore: M.ORE_PER_TAP, rare: 1 })
    expect(m.rare).toBe(2)
    const before = M.staticChance(m)
    m.money = 1000
    M.buyUpgrade(m, 'sensor')
    expect(M.staticChance(m)).toBeGreaterThan(before)
    expect(M.sellStatic(m)).toBe(2 * M.STATIC_PRICE)
    expect(M.sellStatic(m)).toBe(0)
    expect(m.rareFound).toBe(2)
  })
  it('sells extra ore in lots and leaves the forge its share', () => {
    const m = skilled()
    m.ore[0] = 127.5
    expect(M.sellOre(m)).toBe(12)
    expect(m.ore[0]).toBeCloseTo(7.5)
    expect(M.sellOre(m)).toBe(0)
    m.forge = true
    m.ore[0] = 300
    expect(M.sellOre(m, 0.5)).toBe(8) // half of the 175 extra, in whole lots
    expect(m.ore[0]).toBe(220)
    expect(M.sellOre(m)).toBe(9)
    expect(m.ore[0]).toBe(130)
    expect(m.money).toBe(29)
    m.rare = 10
    expect(M.sellStatic(m, 0.25)).toBe(2 * M.STATIC_PRICE)
    m.rare = 1
    expect(M.sellStatic(m, 0.1)).toBe(M.STATIC_PRICE) // always at least one
  })
  it('sells upgrades for cash, only where there is a building, up to their limit', () => {
    const m = skilled()
    expect(M.buyUpgrade(m, 'motor')).toBe(false)
    m.money = 1000
    expect(M.buyUpgrade(m, 'heat')).toBe(false) // no forge yet
    expect(M.buyUpgrade(m, 'motor')).toBe(true)
    expect(m.money).toBe(950)
    expect(M.perSec(m)).toBeCloseTo(1.15, 5)
    expect(M.upgradeCost(m, 'motor')).toBe(80)
    m.money = 1e15
    m.forge = true
    for (let i = 0; i < 100; i++) M.buyUpgrade(m, 'moulds')
    expect(M.maxed(m, 'moulds')).toBe(true)
    expect(M.barOre(m)).toBe(M.BAR_ORE - 8)
    const again = M.loadMine(JSON.parse(JSON.stringify(m)))
    expect(again.up).toEqual(m.up)
  })
  it('every upgrade makes its number better', () => {
    const read = (m: M.Mine) => [M.perSec(m), M.perTap(m), M.gemSpeed(m), M.staticChance(m), -M.smeltSec(m), -M.barOre(m), M.maxBars(m), M.ringPrice(m), -M.craftSec(m), M.maxRings(m), -M.gearSec(m), M.warePrice(m, 0), M.maxGoods(m), -M.chopSec(m), -M.growSec(m), M.maxWood(m), -M.ripeSec(m, 0), M.cropGet(m, 0), M.maxCrops(m), M.maxPen(m), -M.carveSec(m), M.maxMeat(m)]
    M.UPGRADES.forEach((u, i) => {
      const m = skilled(), before = read(m)
      for (const b of M.BUILDINGS) m[b] = true
      m.money = 1e6
      expect(M.buyUpgrade(m, u.id)).toBe(true)
      expect(read(m)[i]).toBeGreaterThan(before[i])
    })
  })
  it('collects a gem once', () => {
    const m = skilled()
    run(m, 7)
    const id = m.field[0].id
    expect(M.collect(m, id)).toBeTruthy()
    expect(M.collect(m, id)).toBeNull()
    expect(m.gems).toBe(1)
  })
  it('builds with gems, then turns ore and gems into rings and money', () => {
    const m = skilled()
    expect(M.build(m, 'forge')).toBe(false)
    m.gems = 13
    Object.assign(m.seen, { forge: true, jeweler: true, armory: true })
    m.bars[0] = 5
    expect(M.build(m, 'forge') && M.build(m, 'jeweler')).toBe(true)
    expect(M.build(m, 'forge')).toBe(false)
    expect(m.gems).toBe(3)
    run(m, 240)
    expect(m.gems).toBe(0) // three gems became three rings, by themselves
    expect(m.money).toBe(3 * M.RINGS[0].price) // customers buy without a click
    expect([m.sold, m.rings.length]).toEqual([3, 0])
    expect(m.customers.length).toBe(0)
  })
  it('stops when shelves are full and never overspends', () => {
    const m = skilled()
    m.gems = 100
    Object.assign(m.seen, { forge: true, jeweler: true, armory: true })
    m.bars[0] = 5
    M.build(m, 'forge'); M.build(m, 'jeweler')
    for (let i = 0; i < 9000; i++) {
      M.tick(m, 0.1)
      expect(m.stock[0]).toBeLessThanOrEqual(M.MAX_STOCK)
      expect(m.rings.length).toBeLessThanOrEqual(M.maxRings(m))
      expect(m.bars[0]).toBeLessThanOrEqual(M.maxBars(m))
    }
    expect(m.gems).toBe(90 - m.st.rings - (m.craft >= 0 ? 1 : 0)) // one gem a ring, never more
    m.rings = Array(M.MAX_RINGS).fill(0); m.craft = -1
    expect(M.makeRing(m)).toBe(false)
  })
  it('makes rings by itself', () => {
    const m = skilled()
    m.forge = m.jeweler = true
    m.gems = 10
    run(m, 600)
    expect(m.sold).toBeGreaterThan(2)
    expect(m.gems).toBeLessThan(10)
  })
  it('pays back the old auto upgrades once, for saves from before skills', () => {
    const old = { ...JSON.parse(JSON.stringify(M.newMine())), auto: true, smeltAuto: true, smeltAutoOn: false, gems: 3, bars: [1, 0, 0, 0], forge: true, jeweler: true }
    delete old.xp
    delete old.focus
    const m = M.loadMine(old)
    expect(m.gems).toBe(3 + M.AUTO_COST)
    expect(m.bars).toEqual([1, 0, 0, 0].map((n) => n + M.SMELT_AUTO_BARS))
    expect(m.smeltAutoOn).toBe(true)
    const again = M.loadMine(JSON.parse(JSON.stringify(m)))
    expect(again.gems).toBe(m.gems)
    expect(again.bars).toEqual(m.bars.map((n) => Math.min(n, M.maxBars(m))))
  })
  it('serves a line of customers one at a time', () => {
    const m = skilled()
    m.jeweler = true
    m.rings = [0, 0, 0, 0]
    const sales: number[] = []
    for (let i = 0; i < 1500; i++) for (const e of M.tick(m, 0.1)) if (e.type === 'sale') sales.push(i)
    expect(sales.length).toBe(4)
    expect(Math.min(...sales.slice(1).map((s, i) => s - sales[i]))).toBeGreaterThanOrEqual(M.BROWSE_SEC * 10 - 1)
    expect(m.money).toBe(4 * M.RINGS[0].price)
  })
  it('keeps the shops, and a bar being carried, through a save', () => {
    const m = skilled()
    m.gems = 20
    Object.assign(m.seen, { forge: true, jeweler: true })
    m.bars[0] = 5
    M.build(m, 'forge'); M.build(m, 'jeweler')
    m.bars[0] = 1
    M.tick(m, 0.1)
    expect(m.runner.leg).toBe('go')
    const a = M.loadMine(JSON.parse(JSON.stringify(m)))
    expect([a.forge, a.jeweler, a.stock[0]]).toEqual([true, true, 1])
  })
  it('keeps ingots back for the next build, and gives the shops what comes on top', () => {
    const m = skilled()
    Object.assign(m, { forge: true, jeweler: true, gems: 50, veins: 4 }); m.seen.armory = true
    const need = M.BUILD_COST.armory.bars
    m.bars = [need, 0, 0, 0]
    expect([M.saving(m)?.name, M.holds(m, 'bars')]).toEqual(['armory', true])
    m.bars[0]++
    expect(M.holds(m, 'bars')).toBe(false)
    m.gems = 0
    expect(M.saving(m)).toBeNull()
  })
  it('works faster while a tapped fire is hot, and cools down', () => {
    const m = skilled()
    expect(M.stoke(m, 'forge')).toBe(false)
    m.forge = true; m.ore[0] = 500
    run(m, 0.2)
    for (let i = 0; i < 9; i++) M.stoke(m, 'forge')
    expect(M.heatSpeed(m, 'forge')).toBe(1 + M.HEAT.more)
    run(m, M.SMELT_SEC / 2)
    expect(m.bars[0]).toBe(1)
    expect(M.loadMine(JSON.parse(JSON.stringify(m))).heat.forge).toBeCloseTo(m.heat.forge)
    run(m, M.HEAT.cool)
    expect(M.heatSpeed(m, 'forge')).toBe(1)
  })
  it('digs a mix: each metal turns up by its chance once Mining reaches it', () => {
    const m = M.newMine()
    for (let i = 0; i < 40; i++) M.tapDrill(m)
    expect(m.ore.slice(1)).toEqual([0, 0, 0])
    m.xp.drill = M.XP_AT[15] - 1
    M.tapDrill(m)
    expect(m.veins).toBe(3)
    m.ore = [0, 0, 0, 0]
    for (let i = 0; i < 1200; i++) { m.xp.drill = M.XP_AT[15]; M.tapDrill(m) }
    const all = m.ore.reduce((a, n) => a + n, 0), p = M.chances(m)
    expect(all).toBeGreaterThan(3590)
    m.ore.forEach((n, k) => expect(Math.abs(n / all - p[k])).toBeLessThan(0.05))
    expect(p.reduce((a, n) => a + n, 0)).toBeCloseTo(1)
    expect(M.loadMine(JSON.parse(JSON.stringify(m))).veins).toBe(3)
  })
  it('digs the same mix while you are away', () => {
    const m = skilled()
    m.veins = 4
    M.offline(m, 4 * 3600)
    const all = m.ore.reduce((a, n) => a + n, 0)
    m.ore.forEach((n, k) => expect(Math.abs(n / all - M.chances(m)[k])).toBeLessThan(0.05))
  })
  it('finishes the bar in the furnace when the metal is switched', () => {
    const m = skilled()
    m.forge = true; m.veins = 2; m.ore = [M.BAR_ORE, 0, 0, 0]; m.vein = 1
    M.tick(m, 0.1)
    M.smeltNext(m, 1)
    run(m, 30)
    expect(m.bars).toEqual([1, 0, 0, 0])
  })
  it('keeps making the chosen goods to sell while switched on', () => {
    const m = skilled()
    m.gems = 25
    expect(M.build(m, 'armory')).toBe(false) // hasn't shown up
    m.forge = m.jeweler = true
    m.seen.armory = true
    expect(M.build(m, 'armory')).toBe(false) // no ingots
    m.bars = [3, 4, 0, 0]
    expect(M.build(m, 'armory')).toBe(true)
    expect([m.gems, m.bars]).toEqual([20, [0, 2, 0, 0]]) // gold goes first
    m.gems = 0 // so the jeweler sells nothing
    m.wareOn = false
    run(m, 5)
    expect(m.job).toBeNull()
    m.wareOn = true
    run(m, 200)
    expect([m.goods.length, m.st.gearSold, m.money]).toEqual([0, 1, M.WARES[0].price])
    m.bars[1] = 5; m.wareOn = true
    m.goods = Array(M.MAX_GOODS).fill(0)
    expect(M.wareState(m)).toBe('full')
  })
  it('makes your own gear ahead of goods, once each, and never sells it', () => {
    const m = skilled()
    m.armory = true
    m.bars = [5, 5, 5, 5]; m.gems = 30
    M.tick(m, 0.1)
    expect(m.job).toMatchObject({ gear: 0, keep: false })
    expect(M.makeGear(m, 0)).toBe(false) // the goods took two of the iron
    m.bars[1] = 5
    expect(M.makeGear(m, 0)).toBe(true)
    expect([m.bars[1], m.wait]).toEqual([0, 0])
    expect(M.gearState(m, 3)).toBe('busy')
    expect(M.loadMine(JSON.parse(JSON.stringify(m))).wait).toBe(0)
    m.wareOn = false
    run(m, 500)
    expect([m.own[0], m.wait, m.job, m.goods.length]).toEqual([1, null, null, 0])
    expect(m.bag.length).toBe(1)
    expect(m.worn.weapon).toBe(m.bag[0].id) // the slot was empty, so it goes straight on
    expect(m.money).toBe(M.WARES[0].price)
  })
  it('makes the chosen ring from its own metals', () => {
    const m = skilled()
    m.forge = m.jeweler = true
    m.bars = [2, 2, 0, 0]; m.gems = 2; m.ring = 4
    m.melt = 1
    run(m, 1)
    expect(M.jewelerState(m)).toBe('bar')
    run(m, 9)
    expect(m.craft >= 0 || m.st.rings > 0).toBe(true) // started by itself
    m.ring = 0 // the one in work stays what it was
    run(m, 55)
    expect(m.rings).toEqual([4])
    run(m, 60)
    expect([m.gems, m.money]).toEqual([0, M.RINGS[4].price])
  })
  it('smelts every metal by itself until a metal is picked by hand', () => {
    const m = skilled()
    m.forge = true; m.veins = 4; m.up.rack = 3
    m.ore = [9000, 9000, 9000, 9000]
    run(m, 9000)
    expect(m.bars).toEqual(Array(4).fill(M.maxBars(m)))
    M.smeltNext(m, 2)
    expect(m.smeltAutoOn).toBe(false)
  })
  it('sends the hired worm to fetch gems, slowly', () => {
    const m = skilled()
    expect(M.hireWorm(m)).toBe(false)
    m.money = M.WORM.cost
    expect(M.hireWorm(m)).toBe(true)
    expect([m.money, M.hireWorm(m)]).toEqual([0, false])
    m.field = [{ id: 1, x: 300, y: 300, kind: 0, age: 0 }, { id: 2, x: -500, y: 700, kind: 1, age: 0 }]
    m.nextGem = 1e9
    run(m, 10)
    expect(m.gems).toBe(0)
    run(m, 25)
    expect([m.gems, m.field.length]).toEqual([1, 1])
    run(m, 65)
    expect([m.gems, m.field.length]).toEqual([2, 0])
    run(m, 60) // idles without leaving the ground
    expect(m.worm!.y).toBeGreaterThanOrEqual(16)
    expect(M.loadMine(JSON.parse(JSON.stringify(m))).worm).toBeTruthy()
  })
  it('caps every upgrade low and pays back levels bought before the caps', () => {
    for (const u of M.UPGRADES) expect(u.max).toBeLessThanOrEqual(5)
    const m = M.loadMine({ ore: 40, bars: 3, forge: true, money: 10, up: { motor: 7 } })
    expect([m.ore[0], m.bars[0], m.up.motor]).toEqual([40, 3, 5])
    expect(m.money).toBe(10 + Math.round(50 * 1.6 ** 5) + Math.round(50 * 1.6 ** 6))
  })
  it('counts what was done over a lifetime, and keeps it in the save', () => {
    const m = skilled()
    m.forge = true
    run(m, 30)
    M.tapDrill(m)
    m.ore[0] = 300
    const paid = M.sellOre(m)
    expect(paid).toBeGreaterThan(0)
    expect(m.st.time).toBeCloseTo(30)
    expect(m.st.dug).toBeCloseTo(30 + M.ORE_PER_TAP)
    expect([m.st.taps, m.st.smelted, m.st.earned]).toEqual([1, 0, paid]) // 25 ore by 25 s, then 8 s in the furnace
    expect(M.loadMine(JSON.parse(JSON.stringify(m))).st).toEqual(m.st)
  })
  it('shows each building at its milestone and keeps it shown', () => {
    const m = skilled(), seen: string[] = []
    const go = (sec: number) => { for (let i = 0; i < sec * 10; i++) for (const e of M.tick(m, 0.1)) if (e.type === 'seen') seen.push(e.building) }
    go(18)
    expect(M.offered(m, 'forge')).toBe(false)
    go(3)
    expect(seen).toEqual(['forge'])
    m.gems = m.gemsFound = 5
    expect(M.build(m, 'forge')).toBe(true) // gems only
    go(30)
    expect(seen.length).toBe(1)
    m.ore[0] = 200
    go(150)
    expect(seen).toEqual(['forge', 'jeweler'])
    m.gems = 5; m.bars[0] = 5
    m.money = 600
    go(1)
    expect(M.offered(m, 'armory')).toBe(false) // after the jeweler
    expect(M.build(m, 'jeweler')).toBe(true)
    go(1)
    expect(seen).toEqual(['forge', 'jeweler', 'armory'])
    m.money = 0
    expect(M.offered(M.loadMine(JSON.parse(JSON.stringify(m))), 'armory')).toBe(true)
  })
  it('unlocks the forester, farm and slaughterer one after another, paid partly in wood', () => {
    const m = skilled()
    m.forge = m.jeweler = m.armory = true
    m.wareOn = false
    m.gems = 50; m.bars[0] = 5
    m.st.gearSold = 5
    run(m, 1)
    expect([m.seen.forester, m.seen.farm]).toEqual([true, false])
    m.bars[0] = 5 // the runner may have taken one
    expect(M.build(m, 'forester')).toBe(true)
    run(m, 400)
    expect(m.seen.farm).toBe(true)
    m.bars[0] = 5; m.wood = 9
    expect(M.build(m, 'farm')).toBe(false)
    m.wood = 12
    expect(M.build(m, 'farm')).toBe(true)
    expect(m.wood).toBe(2)
    m.st.crops = 20
    run(m, 1)
    expect(m.seen.butcher).toBe(true)
  })
  it('grows trees and fells them by hand or by the woodcutter, up to the room there is', () => {
    const m = skilled()
    expect(M.tapTree(m, 0)).toBeNull()
    m.forester = true
    for (let i = 0; i < M.TAPS_PER_TREE; i++) expect(m.wood + (M.tapTree(m, 0) ? 0 : 99)).toBe(0)
    expect([m.wood, m.trees[0].grow]).toEqual([M.WOOD_PER_TREE, 0])
    expect(M.tapTree(m, 0)).toBeNull() // still growing
    run(m, 5000)
    expect(m.wood).toBe(M.maxWood(m))
    expect(M.tapTree(m, 0)).toBeNull()
  })
  it('burns one wood for each ingot to smelt it faster', () => {
    const m = skilled()
    m.forge = true; m.fuelOn = true; m.wood = 1; m.ore[0] = 100
    run(m, M.SMELT_SEC * M.FUEL + 0.2)
    expect([m.bars[0], m.wood]).toEqual([1, 0])
    run(m, M.SMELT_SEC * M.FUEL + 0.2)
    expect(m.bars[0]).toBe(1) // out of wood: back to the usual time
    run(m, 12)
    expect(m.bars[0]).toBe(2)
  })
  it('grows, sells and keeps crops', () => {
    const m = skilled()
    m.farm = true; m.cropSell = false; m.sow = 1
    expect(M.reap(m, 0)).toBeNull()
    run(m, 15.2)
    expect(M.reap(m, 3)).toMatchObject([{ k: 0, n: 2 }])
    expect(m.plots[3].k).toBe(1) // the chosen crop goes in next
    run(m, 600)
    expect(m.crops[1]).toBe(M.maxCrops(m))
    m.crops = [5, 0, 0]; m.plots.forEach((p) => { p.t = -1e6 })
    m.cropSell = true
    run(m, 60)
    expect([m.crops[0], m.money]).toEqual([0, 5 * M.CROPS[0].price])
    m.butcher = true
    m.crops = [14, 0, 0]
    expect(M.baskets(m)).toEqual([]) // the beasts' share stays
  })
  it('feeds beasts and turns them into meat, hide and bone', () => {
    const m = skilled()
    m.butcher = true; m.meatSell = false
    run(m, 60)
    expect([m.pen.length, m.meat]).toEqual([2, 0]) // nothing to eat
    m.crops = [0, 0, 20]
    run(m, 60)
    expect(m.meat).toBeGreaterThanOrEqual(3)
    expect(m.hide).toBe((m.meat / 3) * 2)
    run(m, 600)
    m.crops = [0, 0, 20]
    run(m, 600)
    expect(m.meat).toBe(M.maxMeat(m))
    m.meatSell = true
    run(m, 40)
    expect(m.money).toBeGreaterThanOrEqual(M.MEAT_PRICE)
    const a = M.loadMine(JSON.parse(JSON.stringify(m)))
    expect([a.butcher, a.meat, a.hide, a.pen.length]).toEqual([true, m.meat, m.hide, m.pen.length])
  })
  it('sends a customer home when what they came for is gone', () => {
    const m = skilled()
    m.butcher = true; m.meat = 1
    run(m, 5)
    expect(m.customers.length).toBe(1)
    m.meat = 0
    run(m, 30)
    expect([m.customers.length, m.money]).toEqual([0, 0])
  })
  it('makes armour from hide and bone', () => {
    const m = skilled()
    m.armory = true; m.wareOn = false
    m.bars = [5, 5, 5, 5]; m.hide = 14; m.bone = 3
    expect(M.gearState(m, 7)).toBe('need')
    m.bone = 4
    expect(M.makeGear(m, 7)).toBe(true)
    expect([m.hide, m.bone]).toEqual([0, 0])
    run(m, 110)
    expect(m.own[7]).toBe(1)
  })
  it('caps time away and survives bad saves', () => {
    const m = skilled()
    expect(M.offline(m, 1e9).seconds).toBe(M.OFFLINE_CAP)
    expect(M.offline(m, -5).ore).toBe(0)
    expect(M.loadMine({ ore: 'x', gems: NaN, field: [null, { x: 40 }] })).toEqual(M.newMine())
    const again = M.loadMine(JSON.parse(JSON.stringify(m)))
    expect(again.ore).toEqual(m.ore)
  })
})

describe('skills and focus', () => {
  it('runs the focused building at full speed and the rest slowly', () => {
    const m = M.newMine()
    m.forge = true; m.ore = [1000, 0, 0, 0]
    run(m, 80)
    const slow = m.st.smelted
    expect(m.xp.forge).toBe(0) // out of focus: no XP
    expect(M.setFocus(m, 'forge')).toBe(true)
    run(m, 80)
    expect(m.st.smelted - slow).toBeGreaterThan(slow * 5)
    expect(m.xp.forge).toBeGreaterThan(0)
    expect(M.setFocus(m, 'farm')).toBe(false) // not built
  })
  it('levels up along the usual curve and gets a little faster', () => {
    expect([M.XP_AT[2], M.XP_AT[50], M.XP_AT[99]]).toEqual([83, 101333, 13034431])
    expect([M.levelOf(0), M.levelOf(83), M.levelOf(13034431 * 2)]).toEqual([1, 2, 99])
    const m = M.newMine()
    const ev: M.Event[] = []
    for (let i = 0; i < 1200; i++) ev.push(...M.tick(m, 0.1))
    expect(M.level(m, 'drill')).toBe(2) // first level in a couple of minutes
    expect(ev.some((e) => e.type === 'level' && e.at === 'drill' && e.level === 2)).toBe(true)
    const before = M.perSec(m)
    m.xp.drill = M.XP_AT[51]
    expect(M.perSec(m)).toBeCloseTo(before * 1.5 / 1.01, 5)
  })
  it('keeps focus and XP in the save, and refuses a focus on a building not built', () => {
    const m = M.newMine()
    m.farm = true; m.focus = 'farm'; m.xp.farm = 500
    const again = M.loadMine(JSON.parse(JSON.stringify(m)))
    expect([again.focus, again.xp.farm]).toEqual(['farm', 500])
    expect(M.loadMine({ ...JSON.parse(JSON.stringify(m)), farm: false }).focus).toBe('drill')
  })
  it('lets the weaponsmith robot fetch at full speed even out of focus', () => {
    const m = M.newMine()
    m.armory = true; m.bars = [5, 5, 5, 5]
    run(m, M.FETCH_SEC + 0.2)
    expect(m.job!.t).toBeGreaterThanOrEqual(M.FETCH_SEC) // the walk is done; only the making is slow
    expect(M.pieceSec(m)).toBeCloseTo(M.FETCH_SEC + M.gearSec(m) / M.SPEED.slow, 5)
  })
  it('works at half speed while away', () => {
    const m = M.newMine()
    const r = M.offline(m, 3600)
    expect(r.ore).toBeGreaterThan(1800 * 0.9) // iron joins in on the way, and is slower to dig
    expect(r.ore).toBeLessThan(1800 * 1.05)
    expect(m.xp.drill).toBe(0) // nobody learns while you are away
    m.yard = true; m.focus = 'yard'; M.offline(m, 3600)
    expect([m.xp.yard, m.cxp.melee]).toEqual([0, 0])
    M.tick(m, 60); expect(m.cxp.melee).toBeGreaterThan(0)
  })
})

describe('level unlocks, perks and finds', () => {
  it('opens veins, metals, rings and goods at their skill levels', () => {
    const m = M.newMine()
    m.money = 1e4; m.gems = 100; m.forge = m.jeweler = m.armory = true
    M.openVeins(m)
    expect(m.veins).toBe(1) // iron needs Mining 5
    m.xp.drill = M.XP_AT[5]
    M.openVeins(m)
    expect(m.veins).toBe(2)
    expect(M.smeltNext(m, 1)).toBe(false) // and Smithing 5 to smelt it
    m.xp.forge = M.XP_AT[5]
    expect(M.smeltNext(m, 1)).toBe(true)
    m.ring = 1
    expect(M.jewelerState(m)).toBe('locked')
    m.ware = 1
    expect(M.wareState(m)).toBe('locked')
    expect(M.gearState(m, 0)).toBe('locked')
  })
  it('keeps whatever an older save already used open', () => {
    const old = JSON.parse(JSON.stringify(M.newMine()))
    delete old.perks
    Object.assign(old, { veins: 3, ring: 2, ware: 3, sow: 1 })
    const m = M.loadMine(old)
    expect([M.level(m, 'drill'), M.level(m, 'forge'), M.level(m, 'jeweler'), M.level(m, 'armory'), M.level(m, 'farm')]).toEqual([15, 15, 15, 20, 10])
    expect(M.loadMine(JSON.parse(JSON.stringify(M.newMine()))).xp.drill).toBe(0) // new saves aren't touched
  })
  it('picks a perk every 10 levels, and a change of mind costs a little', () => {
    const m = M.newMine()
    expect(M.pickPerk(m, 'drill', 0, 0)).toBe(false)
    m.xp.drill = M.XP_AT[10]
    expect(M.perksDue(m, 'drill')).toBe(1)
    const before = M.perSec(m)
    expect(M.pickPerk(m, 'drill', 0, 0)).toBe(true)
    expect(M.perSec(m)).toBeCloseTo(before * 1.2, 5)
    expect(M.pickPerk(m, 'drill', 0, 1)).toBe(false) // no cash for the change
    m.money = M.repickCost(0)
    expect(M.pickPerk(m, 'drill', 0, 1)).toBe(true)
    expect([m.money, M.perSec(m)]).toEqual([0, before])
    expect(M.pickPerk(m, 'drill', 1, 0)).toBe(false) // tier 2 needs level 20
    const again = M.loadMine(JSON.parse(JSON.stringify(m)))
    expect(again.perks.drill).toEqual([1, ...Array(8).fill(-1)])
  })
  it('reaches past its building from level 40 on', () => {
    const m = M.newMine()
    for (const at of M.PLACES) {
      expect(M.PERKS[at]).toHaveLength(9)
      for (const q of M.PERKS[at].flat()) expect(M.perkText(at, q), q.name).toMatch(/^[^N][^]{6,}$/)
    }
    expect(M.pickPerk(m, 'forester', 3, 1)).toBe(false)
    m.xp.forester = M.XP_AT[60]
    expect(M.mod(m, 'leech')).toBe(0)
    expect(M.pickPerk(m, 'forester', 3, 1)).toBe(true)
    expect(M.mod(m, 'leech')).toBeCloseTo(0.025)
    const slow = M.smeltSec(m)
    M.pickPerk(m, 'forester', 5, 1)
    expect(M.smeltSec(m)).toBeCloseTo(slow / 1.3, 5)
    expect(M.mod(M.loadMine(JSON.parse(JSON.stringify(m))), 'leech')).toBeCloseTo(0.025)
  })
  it('runs faster out of focus with an idle perk', () => {
    const m = M.newMine()
    m.forge = true
    m.xp.forge = M.XP_AT[20]
    const slow = M.smeltSec(m)
    m.perks.forge[1] = 0
    expect(M.smeltSec(m)).toBeCloseTo(slow / 3, 5)
  })
  it('turns up rare finds only in focus, and sells them', () => {
    const m = M.newMine()
    m.forester = true
    const ev: M.Event[] = []
    M.seek(m, 'forester', 1000, Math.random, ev)
    expect(m.finds[1]).toBe(0)
    m.focus = 'forester'
    M.seek(m, 'forester', 1500, () => 0.99, ev)
    expect(m.finds[1]).toBe(10)
    expect(ev.some((e) => e.type === 'find' && e.k === 1)).toBe(true)
    expect(M.sellFinds(m)).toBe(10 * M.FINDS[1].price)
    expect(m.finds[1]).toBe(0)
  })
})

describe('balance', () => {
  // Every building out of focus runs at the same slow speed, so what one makes should roughly match what the next uses:
  // nothing waits long, and nothing piles up. Focus then gives a surplus (or a draw on stock).
  const near = (supply: number, demand: number, slack = 0.3) => {
    expect(supply / demand).toBeGreaterThan(1 - slack)
    expect(supply / demand).toBeLessThan(1 + slack)
  }
  const all = () => { const m = M.newMine(); for (const b of M.BUILDINGS) m[b] = true; m.focus = 'drill'; m.xp.drill = 0; return m }
  it('the drill feeds the forge, whatever the mix', () => {
    const m = all()
    m.focus = 'farm'
    for (m.veins = 1; m.veins <= M.METALS.length; m.veins++) {
      // seconds the forge needs for one second of digging
      const work = M.chances(m).reduce((a, p, k) => { m.melt = k; return a + ((M.perSec(m) * p) / M.barOre(m)) * M.smeltSec(m) }, 0)
      near(work, 1)
    }
  })
  it('the forge feeds the jeweler and the weaponsmith together', () => {
    const m = all()
    m.focus = 'farm' // forge, jeweler and weaponsmith all slow
    const ingots = 1 / M.smeltSec(m), rings = 1 / M.craftSec(m), goods = M.WARES[0].bars.reduce((a, n) => a + n, 0) / (M.gearSec(m) / M.pace(m, 'armory'))
    near(ingots, rings + goods)
  })
  it('the farm feeds the slaughterer, with a little over to sell', () => {
    const m = all()
    m.focus = 'drill'
    const grown = (M.PLOT_X.length * M.CROPS[0].get) / M.ripeSec(m, 0)
    const eaten = (M.maxPen(m) * M.FEED) / (M.FEED * M.BITE_SEC / M.pace(m, 'butcher') + M.carveSec(m) / M.maxPen(m))
    expect(grown).toBeGreaterThan(eaten)
    expect(grown).toBeLessThan(eaten * 1.8)
  })
  it('the forester grows about the wood the forge and wooden goods burn', () => {
    const m = all()
    const wood = (M.TREE_X.length * M.WOOD_PER_TREE) / (M.growSec(m) + M.chopSec(m))
    const fuel = 1 / M.smeltSec(m), goods = 4 / (M.gearSec(m) / M.pace(m, 'armory') + M.FETCH_SEC)
    near(wood, fuel + goods, 0.5)
  })
})

describe('hero', () => {
  const yard = () => { const m = M.newMine(); m.armory = m.yard = true; m.focus = 'yard'; return m }
  it('the yard shows up once you keep a piece of gear', () => {
    const m = M.newMine(); m.forge = m.jeweler = m.armory = true
    M.tick(m, 0.1, () => 0.5, () => true)
    expect(m.seen.yard).toBe(false)
    m.own[0] = 1
    M.tick(m, 0.1, () => 0.5, () => true)
    expect(m.seen.yard).toBe(true)
  })
  it('bouts in focus train the picked stat and health; out of focus they give nothing', () => {
    const m = yard(); m.train = 'ranged'
    M.workYard(m, M.BOUT_SEC * 10 + 0.01, () => 0.99, [])
    expect(m.cxp.ranged).toBeGreaterThan(0)
    expect(m.cxp.health).toBeCloseTo(m.cxp.ranged * M.HEALTH_SHARE)
    expect(m.cxp.melee).toBe(0)
    expect(m.xp.yard).toBeGreaterThan(0)
    const before = m.cxp.ranged
    m.focus = 'drill'
    M.workYard(m, 1000, () => 0.99, [])
    expect(m.cxp.ranged).toBe(before)
  })
  it('only owned gear is worn, in its own slot, and it adds to the hero', () => {
    const m = yard()
    const bare = M.hero(m)
    expect(M.wear(m, 1)).toBe(false)
    m.bag = [M.newItem(m, 1, 0, 1, () => 0.5), M.newItem(m, 7, 0, 1, () => 0.5)]
    expect(M.wear(m, 1) && M.wear(m, 2)).toBe(true)
    expect([m.worn.weapon, m.worn.chest]).toEqual([1, 2])
    const h = M.hero(m)
    expect(h.atk).toBeGreaterThan(bare.atk)
    expect(h.def).toBeGreaterThan(bare.def)
    expect(h.hp).toBeGreaterThan(bare.hp)
    M.takeOff(m, 'weapon')
    expect(m.worn.weapon).toBe(-1)
  })
  it('every slot has a piece that fits it', () => {
    for (const s of M.SLOTS) expect(M.GEAR.some((g) => g.stat.slot === s)).toBe(true)
  })
  it('the class comes from the paths; two close ones make a hybrid', () => {
    const a = { might: 0, arcana: 0, guard: 0, vigour: 0, precision: 0, tech: 0 }
    expect(M.title(a)).toBe('Drifter')
    expect(M.title({ ...a, might: 6, arcana: 1 })).toBe('Berserker')
    expect(M.title({ ...a, might: 6, arcana: 5 })).toBe('Spellblade')
    expect(M.title({ ...a, precision: 4, tech: 4 })).toBe('Gunslinger')
  })
  it('saves keep the hero, and drop gear that is no longer owned', () => {
    const m = yard(); m.bag = [M.newItem(m, 6, 1, 1, () => 0.7)]; M.wear(m, 1); m.cxp.magic = 500; m.train = 'magic'
    const back = M.loadMine(JSON.parse(JSON.stringify(m)))
    expect([back.worn.helmet, back.cxp.magic, back.train, back.yard]).toEqual([1, 500, 'magic', true])
    expect(back.bag).toEqual(m.bag)
    const lost = M.loadMine(JSON.parse(JSON.stringify({ ...m, bag: [] })))
    expect(lost.worn.helmet).toBe(-1)
  })
})
