// The town below: rooms carved beside the shaft (crew quarters, research lab, deep traders) and the Static beacon up on
// the surface. Part of core/mine.ts (re-exported there).
import type { Mine, Place } from './mine'
import { craftLevel, mod, dropItem, type Item, refit, stow, takeBars } from './loot'
import { FINDS, totalLevel } from './skills'
import { type FxId } from './tree'
import { ROUTE } from './raid'

export type Room = 'crew' | 'lab' | 'trade' | 'beacon' | 'town' | 'pool'
export const ROOMS: Room[] = ['pool', 'crew', 'lab', 'trade', 'beacon', 'town']
export interface Price { cash?: number; gems?: number; bars?: number; wood?: number; rare?: number; cores?: number }
export const ROOM: Record<Room, { name: string; text: string; cost: Price }> = {
  pool: { name: 'Flooded cave', text: 'Fishing: raid meals, money and old chests', cost: { cash: 250, gems: 4, wood: 8 } },
  crew: { name: 'Crew quarters', text: 'Two buildings in focus at once, and the rest run faster', cost: { cash: 1500, gems: 30, bars: 10, wood: 20 } },
  lab: { name: 'Research lab', text: 'One project at a time, for good', cost: { cash: 4000, gems: 45, bars: 15, rare: 10 } },
  trade: { name: 'Deep traders', text: 'They sell what the surface can\'t', cost: { cash: 9000, gems: 60, wood: 40, rare: 20 } },
  beacon: { name: 'Static beacon', text: 'Points down at the source. Opens the descent', cost: { cash: 12000, bars: 25, rare: 30, cores: 2 } },
  town: { name: 'Cave town', text: 'The lift goes on down to the glowing cave. A place to build houses', cost: { cash: 25000, gems: 80, bars: 40, wood: 60 } },
}
/** Houses of the cave town, built one after another; each adds something for good. */
export interface House { name: string; fx: Partial<Record<FxId, number>>; cost: Price }
export const HOUSES: House[] = [
  { name: 'Mushroom inn', fx: { offline: 0.2, awaycap: 2 }, cost: { cash: 20000, wood: 80 } },
  { name: 'Bell tower', fx: { xp: 0.12 }, cost: { cash: 30000, bars: 60 } },
  { name: "Tinker's yard", fx: { 'at-drill': 0.2, 'at-forge': 0.2, 'at-armory': 0.2 }, cost: { cash: 45000, bars: 60, rare: 40 } },
  { name: 'Glass garden', fx: { 'at-farm': 0.25, 'at-forester': 0.25, 'at-butcher': 0.25 }, cost: { cash: 60000, gems: 150, wood: 80 } },
  { name: 'Listening stone', fx: { luck: 0.3, find: 0.5, static: 0.3 }, cost: { cash: 90000, rare: 100, cores: 5 } },
  { name: 'Long house', fx: { slots: 1, foreman: 0.1 }, cost: { cash: 150000, wood: 200, bars: 100, gems: 200, cores: 8 } },
]
export const canHouse = (m: Mine) => m.dug.town && !!HOUSES[m.houses] && canPay(m, HOUSES[m.houses].cost)
export function buildHouse(m: Mine): House | null {
  if (!canHouse(m)) return null
  const h = HOUSES[m.houses++]
  payPrice(m, h.cost)
  refit(m)
  return h
}
/** When each one is offered: enough skill levels all together, and the one before it dug. */
const DUE: Record<Room, (m: Mine) => boolean> = {
  pool: (m) => m.forester,
  crew: (m) => m.armory && totalLevel(m) >= 50,
  lab: (m) => m.dug.crew && totalLevel(m) >= 70,
  trade: (m) => m.dug.lab && totalLevel(m) >= 100,
  beacon: (m) => m.yard && m.raid.won[0] > 0,
  town: (m) => m.dug.trade && m.raid.won[1] > 0,
}
export const roomOffered = (m: Mine, r: Room) => !m.dug[r] && DUE[r](m)
const held = (m: Mine) => m.bars.reduce((a, n) => a + n, 0)
export const canPay = (m: Mine, p: Price) => m.money >= (p.cash ?? 0) && m.gems >= (p.gems ?? 0) && held(m) >= (p.bars ?? 0) && m.wood >= (p.wood ?? 0) && m.rare >= (p.rare ?? 0) && m.raid.cores >= (p.cores ?? 0)
export function payPrice(m: Mine, p: Price) {
  m.money -= p.cash ?? 0; m.gems -= p.gems ?? 0; m.wood -= p.wood ?? 0; m.rare -= p.rare ?? 0; m.raid.cores -= p.cores ?? 0
  takeBars(m, p.bars ?? 0)
}
export function digRoom(m: Mine, r: Room): boolean {
  if (!roomOffered(m, r) || !canPay(m, ROOM[r].cost)) return false
  payPrice(m, ROOM[r].cost)
  m.dug[r] = true
  if (r === 'trade') restock(m)
  return true
}

// ------------------------------------------------------------------ research
export interface Project { id: string; name: string; text?: string; fx: Partial<Record<FxId, number>>; minutes: number; cost: Price; after?: string }
/** Real time, also while away. Each works for good once done. */
export const PROJECTS: Project[] = [
  { id: 'samples', name: 'Core samples', fx: { 'at-drill': 0.15, static: 0.2 }, minutes: 5, cost: { cash: 1500, gems: 10 } },
  { id: 'alloys', name: 'Better alloys', fx: { 'at-forge': 0.2, 'at-armory': 0.2 }, minutes: 15, cost: { cash: 3000, bars: 15 }, after: 'samples' },
  { id: 'lenses', name: 'Ground lenses', fx: { 'at-jeweler': 0.2, gems: 0.2 }, minutes: 15, cost: { cash: 3000, gems: 25 }, after: 'samples' },
  { id: 'grafts', name: 'Grafted roots', fx: { 'at-forester': 0.2, 'at-farm': 0.2, 'at-butcher': 0.2 }, minutes: 20, cost: { cash: 3500, wood: 40 }, after: 'samples' },
  { id: 'ledger', name: 'Price book', fx: { price: 0.1 }, minutes: 30, cost: { cash: 8000 }, after: 'alloys' },
  { id: 'signal', name: 'Signal theory', fx: { xp: 0.1 }, minutes: 45, cost: { cash: 9000, rare: 15 }, after: 'lenses' },
  { id: 'watch', name: 'Long watch', fx: { awaycap: 4, offline: 0.2 }, minutes: 45, cost: { cash: 10000, wood: 60 }, after: 'grafts' },
  { id: 'anatomy', name: 'Anatomy of static', fx: { crush: 0.1, bane: 0.1 }, minutes: 60, cost: { cash: 12000, rare: 20, cores: 1 }, after: 'signal' },
  { id: 'plating', name: 'Layered plating', fx: { def: 6, hp: 20 }, minutes: 60, cost: { cash: 12000, bars: 40 }, after: 'ledger' },
  { id: 'dowsing', name: 'Dowsing', fx: { luck: 0.25, find: 0.5 }, minutes: 90, cost: { cash: 18000, rare: 30 }, after: 'signal' },
  { id: 'third', name: 'Third shift', fx: { slots: 1 }, minutes: 120, cost: { cash: 40000, gems: 120, cores: 3 }, after: 'watch' },
  { id: 'motors', name: 'Overtuned motors', fx: { foreman: 0.15 }, minutes: 180, cost: { cash: 60000, bars: 80, rare: 40 }, after: 'plating' },
  { id: 'echoes', name: 'Echo chamber', fx: { over: 0.15, haste: 0.1 }, minutes: 180, cost: { cash: 60000, rare: 60, cores: 5 }, after: 'anatomy' },
]
export const projectOf = (id: string) => PROJECTS.find((p) => p.id === id)
export type ProjectState = 'done' | 'busy' | 'locked' | 'wait' | 'need' | 'ok'
export function projectState(m: Mine, p: Project): ProjectState {
  return m.done.includes(p.id) ? 'done' : m.project?.id === p.id ? 'busy' : p.after && !m.done.includes(p.after) ? 'locked' : m.project ? 'wait' : canPay(m, p.cost) ? 'ok' : 'need'
}
export function research(m: Mine, id: string): boolean {
  const p = projectOf(id)
  if (!m.dug.lab || !p || projectState(m, p) !== 'ok') return false
  payPrice(m, p.cost)
  m.project = { id, left: p.minutes * 60 }
  return true
}

// ------------------------------------------------------------------ deep traders
export type OfferKind = 'gear' | 'cores' | 'rare' | 'gems' | 'bars'
export interface Offer { kind: OfferKind; n: number; metal?: number; price: number; item?: Item; sold: boolean }
export const RESTOCK_MIN = 30
/** What gear of each tier costs down there, before its level. */
const GEAR_PRICE = [400, 1200, 4000, 14000, 70000, 300000]
/** Asking for new stock before it's due. */
export const HURRY_COST = 750
export function restock(m: Mine, rnd: () => number = Math.random) {
  const lv = Math.max(craftLevel(m), 1 + Math.floor(m.raid.depth / 3)), between = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1))
  const gear = (): Offer => { const been = ROUTE.filter((z) => m.raid.won[z] > 0), item = dropItem(m, lv, 1.5, rnd, been.length ? been[Math.floor(rnd() * been.length)] : -1, 2), tier = item.tier; return { kind: 'gear', n: 1, item, price: Math.round((GEAR_PRICE[tier] * (1 + 0.25 * (lv - 1)) * (0.85 + rnd() * 0.3)) / 50) * 50, sold: false } }
  const goods: (() => Offer)[] = [
    () => ({ kind: 'cores', n: 1, price: between(55, 80) * 100, sold: false }), () => { const n = between(8, 15); return { kind: 'rare', n, price: n * between(14, 20) * 10, sold: false } },
    () => { const n = between(15, 30); return { kind: 'gems', n, price: n * between(5, 8) * 10, sold: false } }, () => { const metal = Math.floor(rnd() * m.veins), n = between(5, 10); return { kind: 'bars', metal, n, price: n * between(5, 8) * 10 * (metal + 1), sold: false } },
  ]
  goods.splice(Math.floor(rnd() * goods.length), 1)
  m.offers = [gear(), gear(), ...goods.map((g) => g())]
  m.restock = RESTOCK_MIN * 60
}
export const canBuy = (m: Mine, k: number) => m.dug.trade && !!m.offers[k] && !m.offers[k].sold && m.money >= m.offers[k].price
export function buyOffer(m: Mine, k: number): boolean {
  if (!canBuy(m, k)) return false
  const o = m.offers[k]
  m.money -= o.price
  o.sold = true
  if (o.item) stow(m, o.item)
  else if (o.kind === 'cores') m.raid.cores += o.n
  else if (o.kind === 'rare') m.rare += o.n
  else if (o.kind === 'gems') m.gems += o.n
  else m.bars[o.metal ?? 0] += o.n
  return true
}
export function hurry(m: Mine): boolean {
  if (!m.dug.trade || m.money < HURRY_COST) return false
  m.money -= HURRY_COST
  restock(m)
  return true
}
/** They pay double for rare finds, and buy scrap. */
export const SCRAP_PRICE = 12
export const findsWorth = (m: Mine) => m.finds.reduce((a, n, k) => a + n * FINDS[k].price * 2, 0)
export function tradeFinds(m: Mine): number { const paid = findsWorth(m); m.finds = m.finds.map(() => 0); m.money += paid; m.st.earned += paid; return paid }
export function tradeScrap(m: Mine): number { const paid = m.scrap * SCRAP_PRICE; m.scrap = 0; m.money += paid; m.st.earned += paid; return paid }

// ------------------------------------------------------------------ time and saves
/** Real seconds passing below; returns the project that finished, if one did. */
export function workRooms(m: Mine, dt: number, rnd: () => number = Math.random): string | null {
  if (m.dug.trade && (m.restock -= dt) <= 0) restock(m, rnd)
  if (!m.project || (m.project.left -= dt * (1 + mod(m, 'lab'))) > 0) return null
  const { id } = m.project
  m.done.push(id)
  m.project = null
  refit(m)
  return id
}
export interface RoomState { dug: Record<Room, boolean>; done: string[]; project: { id: string; left: number } | null; offers: Offer[]; restock: number; also: Place[]; houses: number }
export const newRooms = (): RoomState => ({ dug: { crew: false, lab: false, trade: false, beacon: false, town: false, pool: false }, done: [], project: null, offers: [], restock: 0, also: [], houses: 0 })
export function loadRooms(m: Mine, r: Record<string, unknown>) {
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)
  for (const k of ROOMS) m.dug[k] = (r.dug as Record<string, unknown> | undefined)?.[k] === true
  m.done = (Array.isArray(r.done) ? r.done : []).filter((id, i, a): id is string => !!projectOf(id) && a.indexOf(id) === i)
  const p = r.project as RoomState['project']
  if (p && projectOf(p.id) && !m.done.includes(p.id)) m.project = { id: p.id, left: Math.min(num(p.left), projectOf(p.id)!.minutes * 60) }
  m.houses = m.dug.town ? Math.min(HOUSES.length, Math.floor(num(r.houses))) : 0
  refit(m)
  if (!m.dug.trade) return
  const ok = Array.isArray(r.offers) && (r.offers as Offer[]).every((o) => o && num(o.price) && num(o.n) && (o.kind === 'gear' ? o.item && Array.isArray(o.item.roll) : ['cores', 'rare', 'gems', 'bars'].includes(o.kind)))
  if (ok) { m.offers = r.offers as Offer[]; m.restock = Math.min(num(r.restock), RESTOCK_MIN * 60) } else restock(m)
  m.nextItem = Math.max(m.nextItem, 1 + m.offers.reduce((a, o) => Math.max(a, o.item?.id ?? 0), 0))
}
