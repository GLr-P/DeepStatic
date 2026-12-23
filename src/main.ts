import './style.css'
import { GEM_RGB, METAL_RGB, RING_RGB, spriteUrl } from './art'
import * as M from './core/mine'
import { frameStep } from './core/time'
import { fmt, fmtTime } from './format'
import { missing, priceText, roomPages } from './rooms-ui'
import { fishing } from './fish-ui'
import { ROOM_AT, WORK_AT } from './render'
import { treePage } from './tree-ui'
import { raidPage } from './raid-ui'
import { heroPage, nameOf, quirkText } from './hero-ui'
import { MARK, PLACE, Renderer, TAG } from './render'
import { dressUi } from './ui'
import * as A from './account'
import { prefs, setPref } from './prefs'
import { profileOf, socialPages } from './social-ui'

const { SAVE_KEY } = A
const $ = (id: string) => document.getElementById(id)!

function load(): { m: M.Mine; savedAt: number | null } {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as { m: unknown; savedAt: number } | null
    if (raw) return { m: M.loadMine(raw.m), savedAt: Number(raw.savedAt) || null }
  } catch { /* fresh start */ }
  return { m: M.newMine(), savedAt: null }
}
dressUi()
await A.pull() // the newest save, if there is an account
const { m, savedAt } = load()
/** Off while another device or tab plays, or a different save is on its way in. */
let saving = true
/** The moment the town has been worked out to. */
let clock = savedAt ?? Date.now()
const save = () => { if (!saving) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify({ m, savedAt: clock, unsynced: A.sync.unsynced })) } catch { /* storage blocked */ } }

const canvas = $('view') as HTMLCanvasElement
let view: Renderer
try { view = new Renderer(canvas) } catch (e) {
  // Say so instead of leaving a blank page.
  const p = document.createElement('p')
  p.className = 'broken'
  p.textContent = `The game couldn't start its graphics on this device. (${e instanceof Error ? e.message : e})`
  document.body.append(p)
  throw e
}
m.field = m.field.filter((g) => view.solid(g.x, g.y)) // the caves may have changed since the save
const { s } = view.atlas
const gemUrl = GEM_RGB.map((_, i) => spriteUrl(view.atlas.canvas, s['gem' + i]))
;($('ic-money') as HTMLImageElement).src = spriteUrl(view.atlas.canvas, s.coin)


// ------------------------------------------------------------------ counts on the buildings
// The counts are scraped into the walls (drawn by the renderer); the overview menu lists them all.
const PLACES = ['drill', ...M.BUILDINGS] as const
const NAME: Record<M.Place, string> = { drill: 'Drill', forge: 'Forge', jeweler: 'Jeweler', armory: 'Weaponsmith', forester: 'Forester', farm: 'Farm', butcher: 'Slaughterer', yard: 'Training yard' }
const spots = PLACES.map((b) => {
  const open = document.createElement('button')
  open.type = 'button'
  open.className = 'open'
  open.setAttribute('aria-label', `${NAME[b]} info and upgrades`)
  open.addEventListener('click', () => (shown === b ? closePanel() : openPanel(b)))
  $('hud').prepend(open)
  return { b, open }
})
/** Keep the invisible buttons on their plates. */
function placeSpots() {
  const z = view.cam.zoom
  for (const q of spots) {
    const c = view.toScreen(MARK[q.b].bx + 6.5, MARK[q.b].by + 3.5)
    q.open.hidden = !!run || angling.on || (q.b !== 'drill' && !m[q.b]) || z < 1.15 || c.x < 0 || c.x > innerWidth || c.y < 0 || c.y > innerHeight
    q.open.style.transform = `translate(${Math.round(c.x)}px, ${Math.round(c.y)}px) translate(-50%, -50%)`
  }
}

// ------------------------------------------------------------------ info and upgrades
/** 'all' is the overview: every resource and upgrade in one place. */
type Page = 'upgrades' | 'levels' | 'hero' | 'resources' | 'skills' | 'research' | 'raid' | 'stats' | 'all' | 'dev' | 'crew' | 'trade' | 'town' | 'pool' | 'friends' | 'settings'
/** 'gear' is the weaponsmith's second page: things made for yourself. */
type Shown = M.Place | Page | 'gear'
/** The bottom bar, left to right: label and neon colour. */
const PAGES: Record<Page, [string, string]> = {
  upgrades: ['Upgrades', '#5cf09a'], levels: ['Skills', '#7cffd8'], hero: ['Hero', '#ffb84a'], resources: ['Resources', '#ffc84a'], skills: ['Skill tree', '#b07cff'], research: ['Research', '#5fe4ff'],
  raid: ['Raid', '#ff5a5a'], stats: ['Stats', '#ff9a4a'], all: ['Home', '#ff62d0'], dev: ['Dev', '#ffffff'], crew: ['Crew quarters', '#ffc06a'], trade: ['Deep traders', '#d88cff'], town: ['Cave town', '#8cf0d0'], pool: ['Flooded cave', '#6ad0e8'], friends: ['Friends', '#7cc8ff'], settings: ['Settings', '#c9ccd6'],
}
/** Dev tools: open the game with ?dev once (remembered on this device, ?dev=off forgets). */
const DEV = (() => {
  const q = new URLSearchParams(location.search).get('dev')
  try { if (q === 'off') localStorage.removeItem('deepstatic.dev'); else if (q !== null) localStorage.setItem('deepstatic.dev', '1'); return localStorage.getItem('deepstatic.dev') === '1' } catch { return q !== null && q !== 'off' }
})()
const isPage = (b: Shown | null): b is Page => b !== null && b in PAGES
/** Pages that aren't made yet. */
const SOON: Partial<Record<Page, string>> = {
  research: 'Projects are run in the research lab, dug out beside the shaft after the crew quarters.', raid: 'Raids open with the training yard. Build it, train your hero there and gear them up on the Hero page.',
}
type Part = 'ups' | 'focus' | 'smeltauto' | 'worm' | 'dig' | 'smelt' | 'rings' | 'wares' | 'gear' | 'sell' | 'fuel' | 'sow' | 'crops' | 'meat'
/** Which tab each part of a building's page is on. */
const ON_TAB: Record<Part, Tab | 'focus'> = { ups: 'ups', worm: 'ups', focus: 'focus', smeltauto: 'make', dig: 'make', smelt: 'make', rings: 'make', wares: 'make', gear: 'gear', sell: 'sell', fuel: 'make', sow: 'make', crops: 'make', meat: 'make' }
const PARTS: Partial<Record<Page, Part[]>> = { upgrades: ['ups', 'worm'], resources: ['sell', 'crops', 'meat'] }
let shown: Shown | null = null
/** One sentence on what each building or page is for. */
const ABOUT: Partial<Record<Shown, string>> = {
  drill: 'Digs ore all by itself, and shakes gems loose underground.', forge: 'Melts ore into ingots. Everything else is made from them.', jeweler: 'Turns ingots and gems into rings. Customers buy them.',
  armory: 'Turns ingots into tools and weapons for customers.', gear: 'Gear for your own hero. It is never sold to customers.', forester: 'Cuts trees for wood: fuel for the forge, and part of some goods.',
  farm: 'Grows crops to sell, and to feed the beasts.', butcher: 'Beasts eat crops and give meat, hide and bone. Your hero eats the meat in raids.', yard: 'Your hero trains here between raids.',
  upgrades: 'Bought with cash, and they last for good.', levels: 'The building in focus works fast and earns XP. Every 10 levels you pick a perk.',
  resources: 'Everything you hold.', research: 'One project at a time, in real time. It goes on while you are away.', raid: 'Your hero goes down into the cave for gear, gems and boss cores.',
  trade: 'They sell gear and materials the surface doesn\'t have, and pay double for rare finds.', town: 'Each house adds something for good.', stats: 'What you have done so far.',
  pool: 'The drill broke into this one. Something down there bites.',
  crew: 'With the crew here, two buildings can be in focus.', all: 'Every building at a glance.',
}
/** The shops hold back while the next build is being saved for. */
function savingText(what: string) { const n = M.saving(m)!.name; return `Saving ${what} for the ${(NAME[n as M.Place] ?? M.ROOM[n as M.Room]?.name ?? n).toLowerCase()}` }
/** What a building is doing right now, or what it is waiting for. */
function doing(b: M.Place): [text: string, ok: boolean] {
  if (b === 'drill') return ['Digging. Tap the drill to help', true]
  if (b === 'forge') {
    if (m.smelt >= 0) return [`Smelting ${M.METALS[m.hot].name.toLowerCase()}`, true]
    return m.bars.some((n, k) => k < m.veins && n >= M.maxBars(m)) && !m.ore.some((n, k) => k < m.veins && m.bars[k] < M.maxBars(m) && n >= M.barOre(m)) ? ['Rack full. The shops will use the ingots up', true] : [`Waiting for ore: ${M.barOre(m)} for one ingot. Tap the drill`, false]
  }
  if (b === 'jeweler') { const s = M.jewelerState(m); if (s === 'bar' && M.holds(m, 'bars')) return [savingText('ingots'), true]; if (s === 'bar' && M.RINGS[m.ring].bars.every((n, k) => m.bars[k] + m.stock[k] >= n)) return ['The robot is bringing ingots over', true]; return s === 'busy' || s === 'ready' ? [`Making a ${M.RINGS[m.ring].name.toLowerCase()}`, true] : s === 'full' ? ['Shelf full. Customers are on their way', true] : [s === 'locked' ? 'Pick a ring you have the level for' : s === 'bar' ? 'Waiting for ingots from the forge' : s === 'gem' ? 'Waiting for gems. Tap them underground' : 'Waiting for static ore from the drill', false] }
  if (b === 'armory') { const s = M.wareState(m); return m.job ? [`Making: ${bench()}`, true] : !m.wareOn ? ['Goods are switched off. Only makes your own gear', false] : s === 'full' ? ['Rack full. Customers are on their way', true] : s === 'locked' ? ['Pick a piece you have the level for', false] : s === 'saving' ? [savingText(M.holds(m, 'bars', 9) ? 'ingots' : 'wood'), true] : s === 'need' ? ['Waiting for materials', false] : ['Starting the next piece', true] }
  if (b === 'forester') return m.wood >= M.maxWood(m) ? ['Shed full of wood', false] : ['Cutting. Tap a grown tree to help', true]
  if (b === 'farm') return m.crops[m.sow] >= M.maxCrops(m) ? ['Silo full of ' + M.CROPS[m.sow].name.toLowerCase(), false] : ['Growing. Tap a ripe plot to pick it', true]
  if (b === 'butcher') return m.meat >= M.maxMeat(m) ? ['Cold store full of meat', false] : m.pen.some((q) => q.fed < 1) && !m.crops.some((n) => n > 0) ? ['The beasts are hungry. Grow more crops', false] : ['Raising beasts', true]
  return m.focus === b || m.also.includes(b) ? ['Training ' + M.STAT_NAME[m.train].toLowerCase(), true] : ['Resting. Focus the yard to train', false]
}
/** The waiting line of a building's page leads to whatever it waits for. */
let blocked: M.Place | 'gem' | null = null
function showBlock(at: M.Place) {
  blocked = M.blockedBy(m, at)
  const el = $('p-doing') as HTMLButtonElement, em = el.querySelector('em')!
  em.textContent = blocked === 'gem' ? 'Find gems' : blocked ? NAME[blocked] : ''
  em.hidden = !blocked
  el.disabled = !blocked
}
$('p-doing').addEventListener('click', () => {
  if (blocked === 'gem') { closePanel(); const g = m.field[0]; if (g) view.peek(g.x, g.y); else tip('No gems right now. The drill will shake one loose soon') }
  else if (blocked) { if (blocked === 'drill') view.home(); else view.town(blocked); openPanel(blocked) }
})
const shows = (b: M.Place, part: Part) => (shown === 'gear' ? b === 'armory' && (part === 'gear' || part === 'focus') : shown === b && ON_TAB[part] === tab) || (isPage(shown) && !!PARTS[shown]?.includes(part) && (b === 'drill' || m[b]))
const sec = (n: number) => (n < 10 ? `${n.toFixed(1)}s` : n < 90 ? `${Math.round(n)}s` : fmtTime(n))
/** Neon colour of each building's icons and tabs. */
const TINT: Record<M.Place, string> = { drill: '#5fe0ff', forge: '#ff8a4a', jeweler: '#ff6ad0', armory: '#5cf09a', forester: '#a8f04a', farm: '#8aa4ff', butcher: '#ff6a72', yard: '#ffc45a' }
const icon = (name: string, at: M.Place) => `<i class="bico" style="--c:${TINT[at]};--i:var(--ic-${name})"></i>`
/** The part of a building's page that shows. */
type Tab = 'make' | 'gear' | 'ups' | 'perks' | 'sell'
const TABS: Record<M.Place, [Tab, string][]> = {
  drill: [['make', 'Ore'], ['sell', 'Sell'], ['ups', 'Upgrades'], ['perks', 'Perks']], forge: [['make', 'Smelt'], ['ups', 'Upgrades'], ['perks', 'Perks']], jeweler: [['make', 'Rings'], ['ups', 'Upgrades'], ['perks', 'Perks']],
  armory: [['make', 'Shop'], ['gear', 'My gear'], ['ups', 'Upgrades'], ['perks', 'Perks']], forester: [['ups', 'Upgrades'], ['perks', 'Perks']], farm: [['make', 'Crops'], ['ups', 'Upgrades'], ['perks', 'Perks']],
  butcher: [['make', 'Meat'], ['ups', 'Upgrades'], ['perks', 'Perks']], yard: [['make', 'Train'], ['perks', 'Perks']],
}
let tab: Tab = 'make'
const bench = () => (m.job ? `${(m.job.keep ? M.GEAR : M.WARES)[m.job.gear].name} ${Math.floor((m.job.t / (M.FETCH_SEC + M.gearSec(m))) * 100)}%` : 'Nothing')
const STATS: Record<Shown, () => [string, string][]> = {
  upgrades: () => [['Cash', `$${fmt(m.money)}`]], resources: () => [], dev: () => [], friends: () => [], settings: () => [],
  town: () => [['Houses', `${m.houses} of ${M.HOUSES.length}`]],
  pool: () => [['Fishing', `Level ${M.fishLevel(m)}`], ['Fish caught', fmt(m.fish.caught)]],
  hero: () => [], trade: () => [['Cash', `$${fmt(m.money)}`]],
  crew: () => [['In focus', `${1 + m.also.length} of ${M.focusSlots(m)}`], ['The rest run at', `${Math.round(M.SPEED.slow * (1 + M.CREW_SPEED + M.mod(m, 'crew')) * 100)}% speed`]],
  yard: () => tab !== 'make' ? [] : [['XP per bout', M.focused(m, 'yard') ? fmt(Math.round(M.BOUT_XP * M.xpRate(m, 'yard'))) : 'None out of focus']],
  levels: () => [['In focus', [m.focus, ...m.also].map((p) => NAME[p]).join(', ')], ['Total level', fmt(M.totalLevel(m))], ['Others run at', `${Math.round(M.SPEED.slow * (1 + (m.dug.crew ? M.CREW_SPEED : 0) + M.mod(m, 'crew')) * 100)}% speed`]], skills: () => [], research: () => [], raid: () => (m.yard ? [['Boss cores', fmt(m.raid.cores)]] : []),
  stats: () => [['Time played', fmtTime(m.st.time)], ['Money earned', `$${fmt(m.st.earned)}`], ['Ore dug', fmt(Math.floor(m.st.dug))], ['Drill clicks', fmt(m.st.taps)], ['Static ore found', fmt(m.rareFound)], ['Gems found', fmt(m.gemsFound)],
    ['Metals found', `${m.veins} of ${M.METALS.length}`], ['Ingots smelted', fmt(m.st.smelted)], ['Rings made', fmt(m.st.rings)], ['Rings sold', fmt(m.sold)], ['Tools and weapons made', fmt(m.st.gear)], ['Tools and weapons sold', fmt(m.st.gearSold)],
    ...(m.forester ? [['Wood cut', fmt(m.st.wood)] as [string, string]] : []), ...(m.farm ? [['Crops grown', fmt(m.st.crops)], ['Crops sold', fmt(m.st.cropsSold)]] as [string, string][] : []), ...(m.butcher ? [['Beasts raised', fmt(m.st.beasts)], ['Meat sold', fmt(m.st.meatSold)]] as [string, string][] : []),
    ...(m.yard ? [['Raids', fmt(m.raid.runs)], ['Bosses beaten', fmt(m.raid.clears)]] as [string, string][] : []),
    ['Upgrades bought', `${M.UPGRADES.reduce((a, u) => a + m.up[u.id], 0)} of ${M.UPGRADES.reduce((a, u) => a + u.max, 0)}`]],
  all: () => [],
  drill: () => tab !== 'make' ? [] : [...(m.worm ? [['Gem worm', m.worm.eat ? 'Working a gem loose' : m.field.length ? 'On its way to a gem' : 'Waiting for gems'] as [string, string]] : []), ['Ore per click', fmt(M.perTap(m))], ['A gem about every', sec((M.GEM_EVERY[0] + M.GEM_EVERY[1]) / 2 / M.gemSpeed(m))]],
  forge: () => [], jeweler: () => [], armory: () => [],
  forester: () => [],
  farm: () => tab !== 'make' ? [] : M.CROPS.map((c, k): [string, string] => [c.name, `${m.crops[k]} of ${M.maxCrops(m)}`]),
  butcher: () => tab !== 'make' ? [] : [['Beasts ready', `${m.pen.filter((b) => b.fed >= 1).length} of ${M.maxPen(m)}`], ['Hide', `${m.hide} of ${M.maxHide(m)}`], ['Bone', `${m.bone} of ${M.maxHide(m)}`], ['Meat sells for', `$${M.meatPrice(m)}`]],
  gear: () => [['Next', m.wait === null ? 'Nothing waiting' : M.GEAR[m.wait].name], ['Made at', `level ${M.craftLevel(m)}`]],
}
/** What an upgrade changes, read from the game itself one level on. */
const VALUE: Record<M.UpgradeId, [string, (q: M.Mine) => string]> = {
  motor: ['ore/s', (q) => (M.perSec(q) < 10 ? M.perSec(q).toFixed(2) : fmt(M.perSec(q)))], bit: ['ore per click', (q) => fmt(M.perTap(q))],
  scanner: ['per gem', (q) => sec((M.GEM_EVERY[0] + M.GEM_EVERY[1]) / 2 / M.gemSpeed(q))],
  sensor: ['static ore', (q) => `${+(M.staticChance(q) * 100).toFixed(1)}%`],
  heat: ['per ingot', (q) => sec(M.smeltSec(q))], moulds: ['ore per ingot', (q) => `${M.barOre(q)}`], rack: ['ingots stored', (q) => `${M.maxBars(q)}`],
  cut: ['per ring', (q) => `$${fmt(M.ringPrice(q))}`], hands: ['per ring', (q) => sec(M.craftSec(q))], counter: ['rings on show', (q) => `${M.maxRings(q)}`],
  anvil: ['per piece', (q) => sec(M.pieceSec(q))], temper: ['prices', (q) => `+${q.up.temper * 10}%`], stand: ['pieces for sale', (q) => `${M.maxGoods(q)}`],
  saw: ['per tree', (q) => sec(M.chopSec(q))], roots: ['to regrow', (q) => sec(M.growSec(q))], shed: ['wood stored', (q) => `${M.maxWood(q)}`],
  soil: ['to ripen', (q) => sec(M.ripeSec(q, q.sow))], seed: ['crops per plot', (q) => `${M.cropGet(q, q.sow)}`], silo: ['of each crop', (q) => `${M.maxCrops(q)}`],
  pen: ['beasts', (q) => `${M.maxPen(q)}`], blade: ['per beast', (q) => sec(M.carveSec(q))], cold: ['meat stored', (q) => `${M.maxMeat(q)}`],
}
// Choices: the vein to dig, the metal to smelt, the piece to make.
const url = (name: string, size: number) => spriteUrl(view.atlas.canvas, s[name], size)
const nugUrl = M.METALS.map((_, k) => url('nug' + k, 16)), barUrl = M.METALS.map((_, k) => url('bar' + k, 11)), rareUrl = url('staticicon', 16)
let design = 15
/** Pick a piece of gear, and bring its price and button into view. */
const showDesign = (k: number) => { design = k; requestAnimationFrame(() => $('make-gear').scrollIntoView({ block: 'nearest' })) }
function picks(id: string, n: number, img: (k: number) => string, name: (k: number) => string, act: (k: number) => void) {
  return Array.from({ length: n }, (_, k) => {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'pick'
    el.innerHTML = '<img alt=""><b></b><small></small>'
    el.querySelector('img')!.src = img(k)
    if (name(k)) el.querySelector('b')!.textContent = name(k); else el.querySelector('b')!.remove()
    el.addEventListener('click', () => { act(k); update(); save() })
    document.querySelector(`#${id} .picks`)!.append(el)
    return { el, note: el.querySelector('small')! }
  })
}
const mix = M.METALS.map((q, k) => {
  const el = document.createElement('div')
  el.className = 'mrow'
  el.innerHTML = `<img alt="" src="${nugUrl[k]}"><b>${q.name}</b><span class="mbar"><i style="background:rgb(${METAL_RGB[k].join()})"></i></span><em></em><small></small>`
  document.querySelector('#p-dig .mix')!.append(el)
  return { el, bar: el.querySelector<HTMLElement>('.mbar i')!, odds: el.querySelector('em')!, held: el.querySelector('small')! }
})
const melts = picks('p-smelt', 4, (k) => barUrl[k], (k) => M.METALS[k].name, (k) => M.smeltNext(m, k))
const plain = (n: number, sprite: string) => (k: number) => url(sprite + k, n)
const ringPicks = picks('p-rings', M.RINGS.length, plain(20, 'bigring'), (k) => M.RINGS[k].name, (k) => { m.ring = k })
const warePicks = picks('p-wares', M.WARES.length, plain(20, 'ware'), (k) => M.WARES[k].name, (k) => { m.ware = k })
/** By number in GEAR, shown on two shelves in the order they open up. */
const gearPicks: ReturnType<typeof picks> = []
for (const [id, worn] of [['p-make', false], ['p-armour', true]] as const) {
  const on = M.GEAR.map((_, k) => k).filter((k) => M.isArmour(M.GEAR[k]) === worn).sort((a, b) => M.GEAR[a].lv - M.GEAR[b].lv)
  picks(id, on.length, (i) => url('gear' + on[i], 20), (i) => M.GEAR[on[i]].name, (i) => showDesign(on[i])).forEach((q, i) => { gearPicks[on[i]] = q })
}
const sowPicks = picks('p-sow', M.CROPS.length, plain(16, 'icrop'), (k) => M.CROPS[k].name, (k) => { m.sow = k })
const findUrl = [url('staticicon', 16), url('log', 16), url('icrop2', 16), url('bone', 16)]
const cropUrl = M.CROPS.map((_, k) => url('icrop' + k, 16)), woodUrl = url('log', 16), meatUrl = url('meat', 16), hideUrl = url('hide', 16), boneUrl = url('bone', 16)
for (const [list, of] of [[ringPicks, M.RINGS], [warePicks, M.WARES], [gearPicks, M.GEAR], [sowPicks, M.CROPS]] as const) list.forEach((q, k) => q.el.setAttribute('aria-label', of[k].name))
$('to-gear').addEventListener('click', () => openPanel('gear'))
$('make-gear').addEventListener('click', () => {
  if (!M.makeGear(m, design)) return
  view.sparks(PLACE.armory.x + 84, -50, [0.3, 1, 0.65], 16)
  update()
  save()
})
/** Name and price list of the picked design, redrawn only when a number changes. */
const costKeys: Record<string, string> = {}
function cost(id: string, r: M.Recipe, note: string, bars: number[]) {
  const need: [string, string, number, number][] = [...r.bars.map((n, k): [string, string, number, number] => [barUrl[k], `${M.METALS[k].name.toLowerCase()} ${n === 1 ? 'ingot' : 'ingots'}`, bars[k], n]), [gemUrl[0], r.gems === 1 ? 'gem' : 'gems', m.gems, r.gems], [rareUrl, 'static ore', m.rare, r.rare], [woodUrl, 'wood', m.wood, r.wood ?? 0], [hideUrl, 'hide', m.hide, r.hide ?? 0], [boneUrl, 'bone', m.bone, r.bone ?? 0]]
  const key = r.name + note + need.map((q) => q[2]).join()
  if (key === costKeys[id]) return
  costKeys[id] = key
  document.querySelector(`#${id} .make-info`)!.innerHTML = `<div><b>${r.name}</b><small>${note}</small></div><p class="make-cost">${need.filter((q) => q[3]).map(([src, alt, have, n]) => `<span class="${have < n ? 'short' : ''}"><img src="${src}" alt="">${fmt(have)}/${n} ${alt}</span>`).join('')}</p>`
}
/** A choice that a skill level opens: shows the level it needs until then, and can't be picked. */
function lockable(q: { el: HTMLButtonElement; note: HTMLElement }, open: boolean, lv: number, note: string, on: boolean) {
  q.note.textContent = open ? note : `Level ${lv}`
  q.el.classList.toggle('locked', !open)
  q.el.disabled = !open
  q.el.setAttribute('aria-pressed', String(on))
}
function updatePicks() {
  if (shows('drill', 'dig')) {
    const p = M.chances(m)
    mix.forEach((q, k) => {
      const on = k < m.veins
      q.el.classList.toggle('locked', !on)
      q.bar.style.width = `${p[k] * 100}%`
      q.odds.textContent = on ? `${Math.round(p[k] * 100)}%` : ''
      q.held.textContent = on ? `${fmt(Math.floor(m.ore[k]))} held` : `Mining level ${M.METALS[k].lv}`
    })
  }
  if (shows('forge', 'smelt')) melts.forEach((q, k) => {
    const lock = k < m.veins && !M.metalOpen(m, k)
    q.note.textContent = k >= m.veins ? `Mining ${M.METALS[k].lv}` : lock ? `Smithing ${M.METALS[k].lv}` : `${m.bars[k]} of ${M.maxBars(m)}`
    q.el.classList.toggle('locked', lock)
    q.el.setAttribute('aria-pressed', String(k === m.melt))
    q.el.disabled = k >= m.veins || lock
  })
  if (shows('jeweler', 'rings')) {
    ringPicks.forEach((q, k) => lockable(q, M.ringOpen(m, k), M.RINGS[k].lv, `$${fmt(M.ringPrice(m, k))}`, k === m.ring))
    cost('p-rings', M.RINGS[m.ring], '1 ring takes', m.bars.map((n, k) => n + m.stock[k]))
  }
  if (shows('armory', 'wares')) {
    warePicks.forEach((q, k) => { q.el.hidden = k >= M.WOOD_WARES && !m.forester; lockable(q, M.wareOpen(m, k), M.WARES[k].lv, `$${fmt(M.warePrice(m, k))}`, k === m.ware) })
    cost('p-wares', M.WARES[m.ware], '1 piece takes', m.bars)
    const st = M.wareState(m)
    $('ware-switch').setAttribute('aria-checked', String(m.wareOn))
    $('ware-switch').querySelector('small')!.textContent = !m.wareOn ? 'Off: only makes your own gear' : st === 'locked' ? 'On: pick a piece you have the level for' : st === 'full' ? 'On: rack is full' : st === 'need' ? 'On: waiting for materials' : 'On: sells to customers'
  }
  if (shows('farm', 'sow')) sowPicks.forEach((q, k) => lockable(q, M.cropOpen(m, k), M.CROPS[k].lv, `$${M.cropPrice(m, k)}, ${Math.round(M.ripeSec(m, k))}s`, k === m.sow))
  const flip = (id: string, on: boolean, text: string) => { $(id).setAttribute('aria-checked', String(on)); $(id).querySelector('small')!.textContent = text }
  $('fuel-switch').hidden = !(shows('forge', 'fuel') && m.forester)
  $('crop-switch').hidden = !shows('farm', 'crops')
  $('meat-switch').hidden = !shows('butcher', 'meat')
  $('p-land').hidden = !$('p-land').querySelector('button:not([hidden])')
  flip('fuel-switch', m.fuelOn, m.fuelOn ? 'On: 1 wood for each ingot' : `Off: 1 wood makes an ingot ${Math.round((1 - M.FUEL) * 100)}% faster`)
  flip('crop-switch', m.cropSell, !m.cropSell ? 'Off: keeps every crop' : m.butcher ? `On: keeps ${M.KEEP_CROPS} of each for the beasts` : `On: ${M.BASKET} at a time`)
  flip('meat-switch', m.meatSell, m.meatSell ? `On: $${M.meatPrice(m)} each` : 'Off: keeps the meat')
  if (!shows('armory', 'gear')) return
  gearPicks.forEach((q, k) => { const has = m.bag.filter((i) => i.base === k).length; q.note.textContent = has ? `Have ${has}` : M.gearOpen(m, k) ? M.GEAR[k].kind : `Level ${M.GEAR[k].lv}`; q.el.classList.toggle('locked', !M.gearOpen(m, k)); q.el.classList.toggle('have', has > 0); q.el.hidden = !has && M.GEAR[k].lv > M.level(m, 'armory') + 12; q.el.setAttribute('aria-pressed', String(k === design)) })
  const g = M.GEAR[design], st = M.gearState(m, design), el = $('make-gear') as HTMLButtonElement
  cost('p-make', g, statText(g), m.bars)
  el.disabled = st !== 'ok'
  el.querySelector('b')!.textContent = `Make ${g.name}`
  el.querySelector('small')!.textContent = st === 'locked' ? `Needs Weaponcraft ${g.lv}` : st === 'busy' ? (m.wait === design ? 'Up next' : m.job?.keep && m.job.gear === design ? 'Being made' : 'After the piece in work') : st === 'need' ? 'Not enough materials' : 'Every one rolls its own stats'
}
let rows: { u: M.Upgrade; el: HTMLButtonElement; lvl: HTMLElement; now: HTMLElement; cost: HTMLElement }[] = []
let stats: HTMLElement[] = []
function openPanel(b: Shown, to?: Tab) {
  shown = b
  const at = b === 'gear' ? 'armory' : isPage(b) ? null : b
  tab = b === 'gear' ? 'gear' : to ?? (at ? TABS[at][0][0] : 'make')
  fillTabs(at)
  $('p-icon').hidden = !at && b === 'dev'
  if (at) { $('panel').style.setProperty('--c', TINT[at]); $('p-icon').style.setProperty('--i', `var(--ic-${at})`) } else if (isPage(b)) { $('panel').style.setProperty('--c', PAGES[b][1]); $('p-icon').style.setProperty('--i', b === 'crew' || b === 'trade' || b === 'town' || b === 'pool' ? `var(--ic-${b})` : `var(--nav-${b})`) }
  $('p-icon').classList.toggle('nav', !at && b !== 'crew' && b !== 'trade' && b !== 'town' && b !== 'pool')
  $('p-home').hidden = b !== 'all'
  if (b === 'all') fillHome()
  $('panel').classList.toggle('wide', b === 'hero')
  $('p-name').textContent = isPage(b) ? PAGES[b][0] : NAME[b === 'gear' ? 'armory' : b]
  $('p-stats').replaceChildren(...STATS[b]().flatMap(([k]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd')
    dt.textContent = k
    return [dt, dd]
  }))
  stats = [...$('p-stats').querySelectorAll('dd')]
  rows = M.UPGRADES.filter((u) => shows(u.at, 'ups')).map((u) => {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'upg'
    el.style.setProperty('--c', TINT[u.at])
    el.innerHTML = `${icon(u.id, u.at)}<b>${u.name}</b><small></small><em class="pips">${'<i></i>'.repeat(u.max)}</em><span class="price"></span>`
    el.addEventListener('click', () => {
      if (!M.buyUpgrade(m, u.id)) return
      el.classList.remove('bought'); void el.offsetWidth; el.classList.add('bought')
      const p = TAG[u.at]
      view.sparks(p.x, p.y + 20, [0.5, 1, 0.55], 26)
      update()
      save()
    })
    return { u, el, lvl: el.querySelector('em')!, now: el.querySelector('small')!, cost: el.querySelector('span')! }
  })
  $('p-about').textContent = ABOUT[b] ?? ''
  $('p-sell').hidden = !shows('drill', 'sell')
  $('p-dig').hidden = !shows('drill', 'dig')
  $('p-smelt').hidden = !shows('forge', 'smelt') || m.veins < 2
  $('p-rings').hidden = !shows('jeweler', 'rings')
  $('p-wares').hidden = !shows('armory', 'wares')
  $('p-sow').hidden = !shows('farm', 'sow')
  $('p-make').hidden = !shows('armory', 'gear')
  $('to-gear').hidden = b !== 'raid' || !m.armory
  focusAt = b === 'gear' ? 'armory' : !isPage(b) ? b : null
  $('p-focus').hidden = !focusAt
  $('p-perks').hidden = !focusAt || tab !== 'perks'
  $('p-flow').hidden = !focusAt || b === 'gear'
  $('p-doing').hidden = !focusAt || b === 'gear'
  if (focusAt) { fillPerks(focusAt); flowKey = '' }
  $('p-skills').hidden = b !== 'levels' && b !== 'crew'
  $('p-lab').hidden = b !== 'research' || !m.dug.lab
  $('p-trade').hidden = b !== 'trade'
  $('p-town').hidden = b !== 'town'
  $('p-pool').hidden = b !== 'pool'
  $('p-train').hidden = b !== 'yard' || tab !== 'make'
  $('p-hero').hidden = b !== 'hero'
  if (b === 'hero') heroUi.open(); else heroUi.close()
  if (b === 'skills') treeUi.open(); else treeUi.close()
  $('p-dev').hidden = b !== 'dev'
  social.show(b)
  $('p-up-head').hidden = true
  const soon = isPage(b) && !(b === 'raid' && m.yard) && !(b === 'research' && m.dug.lab) ? SOON[b] : undefined
  $('p-raid').hidden = b !== 'raid' || !m.yard
  raidUi.open()
  $('p-soon').hidden = !soon
  if (soon && isPage(b)) {
    $('p-soon').querySelector('p')!.textContent = soon
    $('p-soon').style.setProperty('--c', PAGES[b][1])
    $('p-soon').style.setProperty('--i', `var(--nav-${b})`)
  }
  $('p-res').hidden = b !== 'resources'
  fillCells(b)
  $('p-ups').replaceChildren(...rows.flatMap((r, i) => {
    if (!isPage(b) || rows[i - 1]?.u.at === r.u.at) return [r.el]
    const head = document.createElement('h4')
    head.innerHTML = icon(r.u.at, r.u.at) + NAME[r.u.at]
    return [head, r.el]
  }))
  $('panel').scrollTop = 0
  $('panel').hidden = b === 'skills'
  document.body.classList.add('paneled')
  updatePanel()
}
/** Everything held, or for raids the gear kept. */
let cells: { el: HTMLElement; n: HTMLElement; get: () => string; some: () => boolean }[] = []
function fillCells(b: Shown) {
  cells = []
  $('p-res').replaceChildren()
  if (b !== 'resources') return
  type Cell = [string, string, () => number, (() => string)?]
  const groups: [string, Cell[]][] = [
    ['Ore', [...M.METALS.map((q, k): Cell => [nugUrl[k], q.name, () => Math.floor(m.ore[k])]), [rareUrl, 'Static ore', () => m.rare], [gemUrl[0], 'Gems', () => m.gems]]],
    ['Ingots', M.METALS.map((q, k): Cell => [barUrl[k], q.name, () => m.bars[k], () => `${m.bars[k]} of ${M.maxBars(m)}`])],
    ...(m.forester ? [['From the land', [[woodUrl, 'Wood', () => m.wood, () => `${m.wood} of ${M.maxWood(m)}`], ...(m.farm ? M.CROPS.map((c, k): Cell => [cropUrl[k], c.name, () => m.crops[k]]) : []),
      ...(m.butcher ? [[meatUrl, 'Meat', () => m.meat], [hideUrl, 'Hide', () => m.hide], [boneUrl, 'Bone', () => m.bone]] as Cell[] : [])]] as [string, Cell[]]] : []),
    ['Goods', [[url('ring1', 8), 'Rings for sale', () => m.rings.length], [url('ware1', 20), 'Goods for sale', () => m.goods.length]]],
    ...(m.finds.some((n) => n) ? [['Rare finds', M.FINDS.map((q, k): Cell => [findUrl[k], q.name, () => m.finds[k]])] as [string, Cell[]]] : []),
    ...(m.yard || m.bag.length ? [['Hero', [[url('scrap', 16), 'Scrap', () => m.scrap], [url('gear1', 20), 'Gear', () => m.bag.length], [url('core', 16), 'Boss cores', () => m.raid.cores]]] as [string, Cell[]]] : []),
  ]
  for (const [name, list] of groups) {
    const head = document.createElement('h4'), grid = document.createElement('div')
    head.textContent = name
    grid.className = 'cells'
    for (const [src, label, count, text] of list) {
      const el = document.createElement('div')
      el.className = 'cell'
      el.innerHTML = '<img alt=""><b></b><small></small>'
      el.querySelector('img')!.src = src
      el.querySelector('small')!.textContent = label
      grid.append(el)
      cells.push({ el, n: el.querySelector('b')!, get: text ?? (() => fmt(count())), some: () => count() > 0 })
    }
    $('p-res').append(head, grid)
  }
}
function closePanel() {
  treeUi.close()
  shown = null
  for (const q of navs) q.el.setAttribute('aria-pressed', 'false')
  $('panel').hidden = true
  document.body.classList.remove('paneled')
}
function updatePanel() {
  for (const q of spots) {
    view.can[q.b] = M.UPGRADES.some((u) => u.at === q.b && M.canUpgrade(m, u.id)) || (M.canFocus(m, q.b) && M.perksDue(m, q.b) > 0) || (q.b === 'drill' && !m.worm && m.money >= M.WORM.cost)
    q.open.setAttribute('aria-expanded', String(shown === q.b))
  }
  $('menu').classList.toggle('can', PLACES.some((b) => view.can[b]))
  $('menu').setAttribute('aria-expanded', String(shown === 'all'))
  for (const q of navs) q.el.setAttribute('aria-pressed', String(shown === q.b))
  navs[0].el.classList.toggle('can', M.UPGRADES.some((u) => M.canUpgrade(m, u.id)))
  navs.find((q) => q.b === 'levels')?.el.classList.toggle('due', M.PLACES.some((p) => M.canFocus(m, p) && M.perksDue(m, p) > 0))
  if (!shown) return
  STATS[shown]().forEach(([, v], i) => { stats[i].textContent = v })
  updatePicks()
  for (const c of cells) { c.n.textContent = c.get(); c.el.classList.toggle('none', !c.some()) }
  $('p-smeltauto').hidden = !shows('forge', 'smeltauto') || m.veins < 2
  updateStoke()
  if (focusAt) { skillRow(focusEl, focusAt, true); updatePerks(focusAt); const [text, ok] = doing(focusAt); $('p-doing').querySelector('span')!.textContent = text; $('p-doing').classList.toggle('stuck', !ok); showBlock(focusAt); updateFlow(focusAt, ok); updateTabs(focusAt) }
  if (shown === 'all') updateHome()
  if (shown === 'yard') trainPicks.forEach((q, k) => { q.note.textContent = `Level ${M.statLevel(m, M.TRAINS[k])}`; q.el.setAttribute('aria-pressed', String(m.train === M.TRAINS[k])) })
  navs.find((q) => q.b === 'hero')?.el.classList.toggle('due', heroUi.fresh())
  navs.find((q) => q.b === 'research')?.el.classList.toggle('due', rooms.due())
  navs.find((q) => q.b === 'skills')?.el.classList.toggle('due', treeUi.due())
  if (shown === 'skills') treeUi.update()
  if (shown === 'research' && m.dug.lab) rooms.updateLab()
  if (shown === 'trade') rooms.updateShop()
  if (shown === 'town') rooms.updateTown()
  if (shown === 'pool') angling.updatePage()
  if (shown === 'hero') heroUi.update()
  raidUi.update()
  if (shown === 'levels' || shown === 'crew') for (const r of skillRows) { r.el.hidden = !M.canFocus(m, r.at) && r.at !== 'drill' && !m.seen[r.at as M.Building]; skillRow(r.el, r.at) }
  $('smelt-switch').setAttribute('aria-checked', String(m.smeltAutoOn))
  $('smelt-switch').querySelector('small')!.textContent = m.smeltAutoOn ? 'On: fills the rack with every metal' : 'Off: smelts the metal you pick'
  $('p-worm').hidden = !shows('drill', 'worm') || !!m.worm
  ;($('worm-buy') as HTMLButtonElement).disabled = m.money < M.WORM.cost
  $('worm-buy').querySelector('span')!.textContent = `$${fmt(M.WORM.cost)}`
  $('p-cash').textContent = `$${fmt(m.money)}`
  if (shows('drill', 'sell')) {
    const n = M.extraOre(m, share).reduce((a, v) => a + v, 0), kept = M.keptOre(m)
    sellRow('sell-ore', fmt(n), kept ? `keeps ${kept} of each metal` : `$1 for ${M.ORE_LOT}`, M.extraPay(m, share))
    sellRow('sell-static', fmt(M.staticSold(m, share)), `$${M.STATIC_PRICE} each`, M.staticSold(m, share) * M.STATIC_PRICE)
    sellRow('sell-finds', fmt(M.findsSold(m, share).reduce((a, n) => a + n, 0)), 'Kept for crafting later', M.findsPay(m, share))
    $('sell-finds').hidden = !m.finds.some((n) => n)
  }
  for (const r of rows) {
    const id = r.u.id, max = M.maxed(m, id), [unit, value] = VALUE[id]
    const text = `${max ? '' : `${value(m)} → `}<b>${value(max ? m : { ...m, up: { ...m.up, [id]: m.up[id] + 1 } })}</b> ${unit}`
    if (r.now.dataset.t !== text) { r.now.dataset.t = text; r.now.innerHTML = text }
    ;[...r.lvl.children].forEach((el, i) => el.classList.toggle('on', i < m.up[id]))
    r.lvl.setAttribute('aria-label', `Level ${m.up[id]} of ${r.u.max}`)
    r.cost.textContent = max ? 'Max' : `$${fmt(M.upgradeCost(m, id))}`
    r.cost.style.setProperty('--p', `${max ? 0 : Math.min(100, (m.money / M.upgradeCost(m, id)) * 100)}%`)
    r.el.classList.toggle('max', max)
    r.el.disabled = !M.canUpgrade(m, id)
  }
}
// ------------------------------------------------------------------ tabs, and the strip that shows a building at work
let tabEls: { t: Tab; el: HTMLButtonElement }[] = []
function fillTabs(at: M.Place | null) {
  $('p-tabs').hidden = !at
  tabEls = !at ? [] : TABS[at].map(([t, name]) => {
    const el = document.createElement('button')
    el.type = 'button'
    el.innerHTML = `${name}<i></i>`
    el.setAttribute('aria-pressed', String(t === tab))
    el.addEventListener('click', () => (t === 'gear' ? openPanel('gear') : openPanel(at, t)))
    return { t, el }
  })
  $('p-tabs').replaceChildren(...tabEls.map((q) => q.el))
}
/** A dot on a tab that has something to buy or pick. */
function updateTabs(at: M.Place) {
  for (const q of tabEls) q.el.classList.toggle('dot', q.t === 'perks' ? M.perksDue(m, at) > 0 : q.t === 'ups' && (M.UPGRADES.some((u) => u.at === at && M.canUpgrade(m, u.id)) || (at === 'drill' && !m.worm && m.money >= M.WORM.cost)))
}
/** What goes in, how far along it is, and what comes out. */
type Thing = [src: string, text: string, name: string, ok?: boolean]
interface Flow { in: Thing[]; out: Thing[]; t: number; text: string }
const needs = (r: M.Recipe, bars: number[]): Thing[] => ([
  ...r.bars.map((n, k) => [barUrl[k], bars[k], n, `${M.METALS[k].name} ingots`]), [gemUrl[0], m.gems, r.gems, 'Gems'], [rareUrl, m.rare, r.rare, 'Static ore'], [woodUrl, m.wood, r.wood ?? 0, 'Wood'], [hideUrl, m.hide, r.hide ?? 0, 'Hide'], [boneUrl, m.bone, r.bone ?? 0, 'Bone'],
] as [string, number, number, string][]).filter((q) => q[2]).map(([src, have, n, name]) => [src, `${fmt(have)}/${n}`, name, have >= n])
function flow(b: M.Place): Flow {
  if (b === 'drill') return { in: [], t: (m.st.dug % 1), text: `${M.perSec(m) < 10 ? M.perSec(m).toFixed(2) : fmt(M.perSec(m))} ore/s`, out: [[nugUrl[m.vein], fmt(Math.floor(m.ore.reduce((a, n) => a + n, 0))), 'Ore'], [gemUrl[0], fmt(m.gems), 'Gems'], ...(m.rareFound ? [[rareUrl, fmt(m.rare), 'Static ore'] as Thing] : [])] }
  if (b === 'forge') { const on = m.smelt >= 0, k = on ? m.hot : m.melt; return { in: [[nugUrl[k], `${fmt(Math.floor(m.ore[k]))}/${M.barOre(m)}`, `${M.METALS[k].name} ore`, on || m.ore[k] >= M.barOre(m)], ...(m.fuelOn ? [[woodUrl, `${fmt(m.wood)}/1`, 'Wood', m.wood > 0] as Thing] : [])], t: on ? m.smelt / M.smeltSec(m) : 0, text: sec(M.smeltSec(m) / M.heatSpeed(m, 'forge')), out: [[barUrl[k], `${m.bars[k]}/${M.maxBars(m)}`, 'Ingots']] } }
  if (b === 'jeweler') return { in: needs(M.RINGS[m.ring], m.bars.map((n, k) => n + m.stock[k])).map(([s, t, name, ok]) => [s, t, name, ok || m.craft >= 0]), t: m.craft >= 0 ? m.craft / M.craftSec(m) : 0, text: sec(M.craftSec(m) / M.heatSpeed(m, 'jeweler')), out: [[url('bigring' + m.ring, 20), `${m.rings.length}/${M.maxRings(m)}`, 'Rings']] }
  if (b === 'armory') { const j = m.job, r: M.Recipe = j ? (j.keep ? M.GEAR : M.WARES)[j.gear] : M.WARES[m.ware]; return { in: needs(r, m.bars).map(([s, t, name, ok]) => [s, t, name, ok || !!j]), t: j ? j.t / (M.FETCH_SEC + M.gearSec(m)) : 0, text: sec(M.FETCH_SEC + (M.pieceSec(m) - M.FETCH_SEC) / M.heatSpeed(m, 'armory')), out: [[url((j?.keep ? 'gear' : 'ware') + (j?.gear ?? m.ware), 20), j?.keep ? 'For you' : `${m.goods.length}/${M.maxGoods(m)}`, j?.keep ? r.name : 'Goods']] } }
  if (b === 'forester') { const up = m.trees.filter((q) => q.grow >= 1).length; return { in: [[url('sap02', 48), `${up}/${m.trees.length}`, 'Grown trees', up > 0]], t: Math.max(0, ...m.trees.map((q) => q.cut)), text: sec(M.chopSec(m)), out: [[woodUrl, `${m.wood}/${M.maxWood(m)}`, 'Wood']] } }
  if (b === 'farm') { const most = Math.max(0, ...m.plots.map((q) => Math.min(1, q.t / M.ripeSec(m, q.k)))); return { in: [], t: most, text: sec(M.ripeSec(m, m.sow)), out: [[cropUrl[m.sow], `${m.crops[m.sow]}/${M.maxCrops(m)}`, M.CROPS[m.sow].name]] } }
  if (b === 'butcher') { const n = m.crops.reduce((a, c) => a + c, 0); return { in: [[cropUrl[0], fmt(n), 'Crops', n > 0]], t: m.carve >= 0 ? m.carve / M.carveSec(m) : 0, text: sec(M.carveSec(m)), out: [[meatUrl, `${m.meat}/${M.maxMeat(m)}`, 'Meat'], [hideUrl, String(m.hide), 'Hide'], [boneUrl, String(m.bone), 'Bone']] } }
  return { in: [], t: m.bout / M.BOUT_SEC, text: sec(M.BOUT_SEC / M.pace(m, 'yard')), out: [[url(trainIcon[M.TRAINS.indexOf(m.train)], 20), `Level ${M.statLevel(m, m.train)}`, M.STAT_NAME[m.train]]] }
}
let flowKey = ''
function updateFlow(b: M.Place, ok: boolean) {
  if ($('p-flow').hidden) return
  const f = flow(b), el = $('p-flow'), key = JSON.stringify([f.in, f.out])
  if (key !== flowKey) {
    flowKey = key
    const show = (list: Thing[]) => list.map(([src, text, name, good]) => `<span class="${good === false ? 'short' : ''}"><img alt="" src="${src}"><b>${text}<small>${name}</small></b></span>`).join('')
    el.querySelector('.f-in')!.innerHTML = show(f.in)
    el.querySelector('.f-out')!.innerHTML = show(f.out)
    el.classList.toggle('solo', !f.in.length)
  }
  el.classList.toggle('stuck', !ok)
  el.querySelector('.f-mid span')!.textContent = f.text
  ;(el.querySelector('.f-bar i') as HTMLElement).style.width = `${Math.max(0, Math.min(1, f.t)) * 100}%`
}
/** The button that heats the workplace, with how hot it is. */
const STOKE: Record<M.Hot, string> = { forge: 'Stoke the fire', jeweler: 'Heat the crucible', armory: 'Boost the beam' }
function updateStoke() {
  const el = $('p-stoke') as HTMLButtonElement, at = focusAt && shown !== 'gear' && (M.HOT as M.Place[]).includes(focusAt) ? (focusAt as M.Hot) : null
  el.hidden = !at
  if (!at) return
  el.disabled = !M.working(m, at)
  el.querySelector('b')!.textContent = STOKE[at]
  el.querySelector('small')!.textContent = m.heat[at] > 0 ? `Hot for ${fmtTime(Math.ceil(m.heat[at] * M.coolSec(m)))} more` : `Tap to work up to ${+M.topHeat(m).toFixed(2)}x faster`
  el.querySelector('span')!.textContent = `${M.heatSpeed(m, at).toFixed(1)}x`
  ;(el.querySelector('.xpbar i') as HTMLElement).style.width = `${m.heat[at] * 100}%`
}
// the Home page: every building with what it is doing, then the rooms
let homeRows: { at: M.Place; el: HTMLElement }[] = []
function fillHome() {
  const row = (html: string, go: () => void) => {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'hrow'
    el.innerHTML = html
    el.addEventListener('click', go)
    return el
  }
  homeRows = PLACES.filter((b) => b === 'drill' || m[b]).map((at) => ({ at, el: row(`${icon(at, at)}<b>${NAME[at]}</b><em></em><small></small><span></span>`, () => { openPanel(at); if (at === 'drill') view.home(); else view.town(at) }) }))
  const rooms = M.ROOMS.filter((r) => m.dug[r]).map((r) => row(`<b>${M.ROOM[r].name}</b>`, () => { view.lookAt(r); openRoom(r) }))
  rooms.forEach((el) => el.classList.add('hroom'))
  $('p-home').replaceChildren(...homeRows.map((q) => q.el), ...rooms)
}
function updateHome() {
  for (const { at, el } of homeRows) {
    const [text, ok] = doing(at), due = M.perksDue(m, at) > 0
    el.querySelector('em')!.textContent = `Level ${M.level(m, at)}`
    el.querySelector('small')!.textContent = text
    el.querySelector('span')!.textContent = due ? 'Pick a perk' : M.focused(m, at) ? 'In focus' : M.UPGRADES.some((u) => u.at === at && M.canUpgrade(m, u.id)) ? 'Upgrade' : ''
    el.classList.toggle('stuck', !ok)
    el.classList.toggle('due', due)
  }
}
// ------------------------------------------------------------------ skills and focus
/** What a new level opens, for the level-up note. */
function unlocks(at: M.Place, lv: number): string {
  const names = at === 'drill' ? M.METALS.filter((q) => q.lv === lv).map((q) => `${q.name} ore`)
    : at === 'forge' ? M.METALS.filter((q) => q.lv === lv).map((q) => `${q.name} smelting`)
      : at === 'jeweler' ? M.RINGS.filter((q) => q.lv === lv).map((q) => q.name)
        : at === 'armory' ? [...M.WARES, ...M.GEAR].filter((q) => q.lv === lv).map((q) => q.name)
          : at === 'farm' ? M.CROPS.filter((q) => q.lv === lv).map((q) => q.name) : []
  return !names.length ? '' : at === 'drill' ? `: ${names[0].toLowerCase()} starts turning up` : `: ${names.join(', ')} open`
}
let focusAt: M.Place | null = null
const focusEl = $('focus-here') as HTMLButtonElement
/** Fill one skill row: level, XP to the next one, and whether it's in focus. */
function skillRow(el: HTMLElement, at: M.Place, own = false) {
  const lv = M.level(m, at), on = M.focused(m, at), top = lv >= M.MAX_LEVEL, b = el as HTMLButtonElement
  if (own) el.querySelector('b')!.textContent = M.SKILL[at]; else el.querySelector('b')!.innerHTML = icon(at, at) + M.SKILL[at]
  el.querySelector('em')!.textContent = `Level ${lv}`
  el.querySelector('small')!.textContent = top ? 'Maxed' : !M.canFocus(m, at) ? '' : on ? `${fmt(Math.floor(m.xp[at] - M.XP_AT[lv]))} / ${fmt(M.XP_AT[lv + 1] - M.XP_AT[lv])} XP` : own ? `${Math.max(2, Math.round(focusGain(at)))}x faster in focus` : `${Math.round(M.pace(m, at) * 100)}% speed, no XP`
  el.querySelector('span')!.textContent = on ? 'In focus' : M.canFocus(m, at) ? (own ? 'Focus here' : 'Focus') : 'Not built'
  ;(el.querySelector('.xpbar i') as HTMLElement).style.width = `${(M.progress(m, at) * 100).toFixed(1)}%`
  el.setAttribute('aria-pressed', String(on))
  b.disabled = !M.canFocus(m, at)
}
/** How many times faster a building would run in focus. */
const focusGain = (at: M.Place) => (1 + M.mod(m, 'foreman')) / (M.SPEED.slow * (1 + M.fx(m, at, 'idle')) * (1 + M.mod(m, 'crew') + (m.dug.crew ? M.CREW_SPEED : 0)))
function focusOn(at: M.Place | null) {
  if (!at || !M.setFocus(m, at)) return
  const p = TAG[at]
  view.sparks(p.x, p.y + 20, [0.5, 1, 0.85], 24)
  update()
  save()
}
focusEl.addEventListener('click', () => focusOn(focusAt))
// perks: two to pick from every 10 levels; of the locked ones only the next shows
let perkEls: { tier: number; head: HTMLElement; opts: HTMLButtonElement[] }[] = []
/** A picked perk folds into one line; this one is open to change it. */
let perkWide = -1
function fillPerks(at: M.Place) {
  perkWide = -1
  $('p-perks').replaceChildren()
  perkEls = M.PERKS[at].map((pair, tier) => {
    const head = document.createElement('h4')
    head.addEventListener('click', () => { if (m.perks[at][tier] < 0) return; perkWide = perkWide === tier ? -1 : tier; updatePerks(at) })
    $('p-perks').append(head)
    const opts = pair.map((q, pick) => {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'perk'
      el.innerHTML = '<b></b><small></small>'
      el.querySelector('b')!.textContent = q.name
      el.querySelector('small')!.textContent = M.perkText(at, q)
      el.addEventListener('click', () => {
        if (!M.pickPerk(m, at, tier, pick)) return
        perkWide = -1
        const p = TAG[at]
        view.sparks(p.x, p.y + 20, [0.5, 1, 0.85], 30)
        update()
        save()
      })
      $('p-perks').append(el)
      return el
    })
    return { tier, head, opts }
  })
}
function updatePerks(at: M.Place) {
  for (const { tier, head, opts } of perkEls) {
    const open = M.perkOpen(m, at, tier), pick = m.perks[at][tier], lv = (tier + 1) * M.PERK_EVERY
    const had = open && pick >= 0, q = had ? M.PERKS[at][tier][pick] : null
    head.replaceChildren(q ? Object.assign(document.createElement('b'), { textContent: q.name }) : !open ? `Perk at level ${lv}` : `Level ${lv}: pick one perk`)
    head.classList.toggle('had', had)
    if (q) head.append(Object.assign(document.createElement('small'), { textContent: M.perkText(at, q) }), Object.assign(document.createElement('span'), { textContent: perkWide === tier ? `Swap for $${M.repickCost(tier)}` : 'Change' }))
    head.classList.toggle('due', open && pick < 0)
    for (const el of [head, ...opts]) el.style.order = open && pick < 0 ? '-1' : ''
    const far = !open && tier > 0 && !M.perkOpen(m, at, tier - 1)
    head.hidden = far
    for (const el of opts) el.hidden = far || (had && perkWide !== tier)
    opts.forEach((el, i) => { el.disabled = !open || (pick >= 0 && pick !== i && m.money < M.repickCost(tier)); el.setAttribute('aria-pressed', String(pick === i)) })
  }
}
const skillRows = M.PLACES.map((at) => {
  const el = focusEl.cloneNode(true) as HTMLButtonElement
  el.removeAttribute('id')
  el.addEventListener('click', () => focusOn(at))
  $('p-skills').append(el)
  return { at, el }
})

// ------------------------------------------------------------------ the hero
function statText(g: M.Gear) {
  const q = g.stat, parts = [q.atk ? `+${q.atk} attack` : '', q.def ? `+${q.def} defence` : '', q.hp ? `+${q.hp} health` : '', ...Object.entries(q.attr ?? {}).map(([a, n]) => `+${n} ${M.ATTR[a as M.Attr].name}`), ...Object.entries(q.ward ?? {}).map(([a, n]) => `+${n} ${M.WARD_NAME[a as M.Ward].toLowerCase()} ward`)]
  return parts.filter(Boolean).join(', ') + (q.style ? `, ${M.STAT_NAME[q.style]}` : '')
}
const trainIcon = ['gear1', 'gear14', 'gear3', 'gear7']
const trainPicks = picks('p-train', M.TRAINS.length, (k) => url(trainIcon[k], 20), (k) => M.STAT_NAME[M.TRAINS[k]], (k) => { m.train = M.TRAINS[k] })
$('to-hero').addEventListener('click', () => openPanel('hero'))
const rooms = roomPages({ m, url, bar: (k) => barUrl[k], tip: (t) => tip(t), changed: () => { update(); save() }, sparks: (r) => { const q = ROOM_AT[r]; view.sparks(q.x + q.w / 2, q.y - 24, [0.5, 1, 0.9], 30) }, raise: (k) => view.raiseHouse(k) })
const treeUi = treePage({ m, tip: (t) => tip(t), changed: () => { update(); save() }, close: () => closePanel() })
const heroUi = heroPage({
  m, url, tip: (t) => tip(t), changed: () => { update(); save() },
  sprite: (g, name, x, y, k, tint) => {
    const q = s[name], t = document.createElement('canvas'), c = t.getContext('2d')!
    t.width = q.w; t.height = q.h
    c.drawImage(view.atlas.canvas, q.x, q.y, q.w, q.h, 0, 0, q.w, q.h)
    const im = c.getImageData(0, 0, q.w, q.h)
    for (let i = 0; i < im.data.length; i += 4) { for (let n = 0; n < 3; n++) im.data[i + n] *= tint?.[n] ?? 1; if (im.data[i + 3]) im.data[i + 3] = 255 }
    c.putImageData(im, 0, 0)
    g.drawImage(t, x, y, q.w * k, q.h * k)
  },
  sparks: (c, n) => view.sparks(TAG.yard.x, TAG.yard.y + 60, c, n),
})

// ------------------------------------------------------------------ friends and settings
const social = socialPages({ m, tip: (t) => tip(t), changed: () => { view.calm = { shake: !prefs.shake, flash: !prefs.flashes }; update(); save() } })
for (const k of ['friends', 'settings'] as const) {
  const el = $('q-' + k)
  el.style.setProperty('--c', PAGES[k][1]); el.style.setProperty('--i', `var(--nav-${k})`)
  el.addEventListener('click', () => (shown === k ? closePanel() : openPanel(k)))
}

// ------------------------------------------------------------------ fishing
const angling = fishing({
  m, url, tip: (t) => tip(t), changed: () => { update(); save() },
  enter: () => { closePanel(); document.body.classList.add('fishing'); view.lookAt('pool') },
  leave: (toPage) => { document.body.classList.remove('fishing'); if (toPage) openPanel('pool') },
  effect: (e, c) => view.fishFx(e, c),
})

// ------------------------------------------------------------------ raids
let run: M.Run | null = null
let ended = false
const lootText = (l: M.Loot) => [l.cash ? '$' + fmt(l.cash) : '', l.gems ? fmt(l.gems) + (l.gems === 1 ? ' gem' : ' gems') : '', l.static ? fmt(l.static) + ' static ore' : '', l.cores ? (l.cores > 1 ? l.cores + ' boss cores' : 'a boss core') : '', l.items.length ? (l.items.length > 1 ? l.items.length + ' pieces of gear' : 'a piece of gear') : '', ...l.trophies.map((n, z) => (n ? M.TROPHY[z] : ''))].filter(Boolean).join(', ')
const raidUi = raidPage({
  m, url, start: (z, rank) => startRun(z, rank), changed: () => { update(); save() },
  repaired: () => { tip('Your hero is ready again'); view.sparks(TAG.yard.x, TAG.yard.y + 60, [1, 0.8, 0.4], 20) },
})
const actEls = [$('r-a0'), $('r-a1'), $('r-a2')]
function startRun(zone = M.FIRST, rank = 1) {
  const r = M.startRaid(m, zone, rank)
  if (!r) return
  run = r; ended = false
  r.auto = prefs.auto
  closePanel()
  document.body.classList.add('raiding')
  $('raid').hidden = false
  $('r-end').hidden = true; $('r-boons').hidden = true
  $('r-zone').textContent = r.area.name + (r.rank > 1 ? ', rank ' + r.rank : '')
  actEls.forEach((el, i) => { el.hidden = !r.acts[i]; if (el.hidden) return; const a = M.ABILITY[r.acts[i]]; el.querySelector('b')!.textContent = a.name; el.querySelector('small')!.textContent = a.text })
  view.beginRaid(r)
  updateRun()
}
/** Leave the cave: the run's loot comes home (unless the hero fell). */
function endRun() {
  if (!run) return
  const r = run, loot = M.finish(r, m), got = lootText(loot)
  ended = true
  $('r-end-h').textContent = r.phase === 'won' ? M.FOE[r.area.boss].name + ' is down' : r.phase === 'lost' ? 'Your hero fell' + (r.endless ? ' on floor ' + (r.wave + 1) : '') : r.endless ? 'Back from floor ' + (r.wave + 1) : 'You left the cave'
  $('r-end-p').innerHTML = r.phase === 'lost'
    ? M.whyLost(m, r).filter(Boolean).map((s, k) => (k ? '<b>' + s + '</b>' : s)).join(' ') + '<br><br>The loot from this run is lost, and repairs take ' + M.REPAIR_BARS + ' ingots.'
    : (r.endless ? 'Floors cleared: <b>' + M.floorsDone(r) + '</b>, deepest ' + m.raid.depth + '. ' : '') + (got ? 'You brought home <b>' + got + '</b>.' : 'You brought nothing home.') + (r.parries ? ' Parries: <b>' + r.parries + '</b>.' : '')
  found = loot.items
  showFound()
  const again = $('r-end-again') as HTMLButtonElement, have = Math.floor(m.bars.reduce((a, n) => a + n, 0))
  again.disabled = m.raid.broken && !M.canRepair(m)
  again.querySelector('b')!.textContent = m.raid.broken ? 'Repair and go again' : 'Go again'
  again.querySelector('small')!.textContent = m.raid.broken ? `${have}/${M.REPAIR_BARS} ingots` : ''
  $('r-boons').hidden = true
  $('r-end').hidden = false
  save()
}
/** What the raid brought back, and whether it beats what is on. */
let found: M.Item[] = []
function showFound() {
  $('r-end-items').innerHTML = found.filter((i) => m.bag.includes(i)).map((i) => '<div class="found t' + i.tier + '"><img alt="" src="' + url(M.iconOf(i.base), 20) + '"><div><b>' + nameOf(i) + '</b><small>' + M.TIERS[i.tier].name + ' ' + M.SLOT_NAME[M.slotOf(i)].toLowerCase() + '. ' + quirkText(i) + '</small>' + foundNote(i) + '</div>').join('')
}
function foundNote(i: M.Item): string {
  if (M.isWorn(m, i)) return '<em>Your hero is wearing it</em></div>'
  if (!M.canWear(m, i)) return '<em class="no">Needs combat level ' + M.needLevel(i) + '</em></div>'
  const g = M.gainOf(m, i)
  return '<em class="' + (g > 0 ? '' : 'no') + '">' + (g > 0 ? '+' + g + ' power' : g < 0 ? g + ' power' : 'Same power') + '</em></div><button type="button" class="up' + (g > 0 ? '' : ' sell') + '" data-wear="' + i.id + '"><b>Wear</b></button>'
}
$('r-end-items').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-wear]')
  if (b && M.wear(m, +b.dataset.wear!)) { showFound(); save() }
})
$('r-end-again').addEventListener('click', () => {
  if (!run) return
  const { zone, rank } = run
  $('r-end-ok').click()
  if (m.raid.broken) M.repair(m)
  startRun(zone, rank)
})
$('r-end-ok').addEventListener('click', () => {
  run = null
  $('raid').hidden = true
  document.body.classList.remove('raiding')
  view.beginRaid(null)
  update(); save()
  void A.push()
})
$('r-leave').addEventListener('click', () => { if (run && !ended) endRun() })
$('r-auto').addEventListener('click', () => { if (run) { run.auto = !run.auto; setPref('auto', run.auto); updateRun() } })
actEls.forEach((el, i) => el.addEventListener('click', () => { if (run) { const ev: M.RaidEvent[] = []; M.cast(run, i, Math.random, ev); raidEvents(ev) } }))
$('r-parry').addEventListener('click', () => { if (run) { const ev: M.RaidEvent[] = []; M.parry(run, Math.random, ev); raidEvents(ev) } })
$('r-cards').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button')
  if (!b || !run) return
  const ev: M.RaidEvent[] = []
  if (M.pickBoon(run, +b.dataset.boon!, ev)) { $('r-boons').hidden = true; raidEvents(ev) }
})
window.addEventListener('keydown', (e) => {
  if (!run || ended || document.querySelector('.modal')) return
  const ev: M.RaidEvent[] = []
  if (e.key === ' ' || e.key === 'p') { e.preventDefault(); M.parry(run, Math.random, ev) }
  else if (['1', '2', '3'].includes(e.key)) M.cast(run, +e.key - 1, Math.random, ev)
  else if (run.phase === 'boon' && ['q', 'w', 'e'].includes(e.key)) { if (M.pickBoon(run, ['q', 'w', 'e'].indexOf(e.key), ev)) $('r-boons').hidden = true }
  raidEvents(ev)
})
function orbAt(x: number, y: number, touch: boolean): M.Orb | null {
  if (!run) return null
  const p = view.toWorld(x, y), reach = (touch ? 22 : 12) / view.cam.zoom + 4
  let best: M.Orb | null = null, d = reach
  for (const o of run.orbs) { const q = view.orbSpot(o), k = Math.hypot(q.x - p.x, q.y - p.y); if (k < d) { d = k; best = o } }
  return best
}
/** A tap in the cave: grab an orb, or parry the boss's wind-up. */
function raidTap(x: number, y: number, touch: boolean) {
  if (!run || ended) return
  const ev: M.RaidEvent[] = [], o = orbAt(x, y, touch)
  if (o) M.grab(run, o.id, ev)
  else if (M.windUp(run)) M.parry(run, Math.random, ev)
  raidEvents(ev)
}
function raidEvents(ev: M.RaidEvent[]) {
  if (!run) return
  for (const e of ev) {
    view.raidFx(e)
    if (e.type === 'hit') { const p = view.foeSpot(e.kind, e.x); rise(e.crit ? e.dmg + '!' : String(e.dmg), p.x + (Math.random() - 0.5) * 8, p.y - 10, e.crit ? 'crit' : 'hit') }
    else if (e.type === 'hurt') { const p = view.heroSpot; rise(e.dodged ? 'Dodge' : e.blocked ? 'Block' : '-' + e.dmg, p.x, p.y - 14, e.dodged || e.blocked ? 'heal' : 'hurt') }
    else if (e.type === 'parry') { const p = view.heroSpot; rise(e.ok ? 'Parry!' : 'Too early', p.x + 10, p.y - 20, e.ok ? 'parry' : 'hurt') }
    else if (e.type === 'eat') { const p = view.heroSpot; rise('+' + e.heal, p.x, p.y - 14, 'heal'); tip('Your hero ate some meat') }
    else if (e.type === 'cast' && (e.ability === 'mend' || e.ability === 'second')) { const p = view.heroSpot; rise('Healed', p.x, p.y - 14, 'heal') }
    else if (e.type === 'grab') { const p = view.orbSpot(e.orb); if (e.orb.item) { const i = e.orb.item; rise(M.TIERS[i.tier].name + ' ' + nameOf(i), p.x, p.y - 8, 'loot t' + i.tier); if (i.tier > 1) tip(M.TIERS[i.tier].name + ': ' + nameOf(i)) } else rise(e.orb.kind === 'cash' ? '$' + fmt(e.orb.n) : e.orb.kind === 'gems' ? '+' + e.orb.n + ' gems' : e.orb.kind === 'static' ? '+1 static ore' : e.orb.kind === 'trophy' ? M.TROPHY[e.orb.n] : 'Boss core', p.x, p.y - 8) }
    else if (e.type === 'wave') tip(m.raid.runs === 0 && e.wave < 2 ? (e.wave ? 'Tap the loot orbs before they fade' : 'Your hero fights alone. Tap an ability when it lights up') : e.wave === 0 && run.lack > 0.05 ? 'Not enough ' + run.area.harm.filter(([w, n]) => run!.wards[w] < n).map(([w]) => M.WARD_NAME[w].toLowerCase()).join(', ') + ' ward. This place wears you down' : run.endless ? 'Floor ' + (e.wave + 1) : 'Wave ' + (e.wave + 1) + ' of ' + run.area.waves.length)
    else if (e.type === 'boss') { $('r-boss-name').textContent = M.FOE[run.area.boss].name; tip(M.FOE[run.area.boss].name + '. ' + run.area.tip) }
    else if (e.type === 'summon') tip('It calls for help')
    else if (e.type === 'song') tip('It starts to sing. Land an ability!')
    else if (e.type === 'hush') { const p = view.foeSpot('choir', e.x); rise('Silenced', p.x, p.y - 26, 'parry') }
    else if (e.type === 'shell') { const p = view.foeSpot('lattice', e.x); rise(e.up ? 'Shell up' : 'Cracked!', p.x, p.y - 26, e.up ? 'hurt' : 'parry') }
    else if (e.type === 'mirror') { const p = view.foeSpot('double', e.x); rise(e.up ? 'Mirror up' : 'Mirror down', p.x, p.y - 30, e.up ? 'hurt' : 'parry'); if (e.up) tip('Its mirror is up. Hold your abilities') }
    else if (e.type === 'thrown') { const p = view.heroSpot; rise('Thrown back -' + e.dmg, p.x, p.y - 18, 'hurt') }
    else if (e.type === 'rise') { const p = view.heroSpot; rise('Back up!', p.x, p.y - 18, 'heal') }
    else if (e.type === 'deeper') { tip('The way down opens into ' + M.ZONES[e.look].name) }
    else if (e.type === 'stat') tip(M.STAT_NAME[e.stat] + ' level ' + e.level)
    else if (e.type === 'boon') showBoons()
  }
  updateRun()
}
function showBoons() {
  if (!run) return
  $('r-cards').innerHTML = run.offer.map((b, i) => '<button type="button" class="up" data-boon="' + i + '"><b>' + M.BOON[b].name + '</b>' + (run!.boons[b] ? '<em>Have ' + run!.boons[b] + '</em>' : '') + '<small>' + M.BOON[b].text + '</small></button>').join('')
  $('r-boons').hidden = false
}
function stepRun(dt: number) {
  if (!run) return
  const ev: M.RaidEvent[] = []
  // small steps, so a slow frame plays out the same as many quick ones
  for (let left = dt; left > 1e-4 && run.phase !== 'boon'; left -= 0.05) M.stepRaid(run, m, Math.min(0.05, left), Math.random, ev)
  raidEvents(ev)
  if ((run.phase === 'won' || run.phase === 'lost') && run.endT > 1.8 && !ended) endRun()
}
let runKey = ''
function updateRun() {
  const r = run
  if (!r) return
  const pct = (v: number) => Math.max(0, Math.min(100, v * 100)).toFixed(1) + '%'
  const hp = $('r-hp')
  ;(hp.children[0] as HTMLElement).style.width = pct(r.hp / r.max)
  ;(hp.children[1] as HTMLElement).style.width = pct(r.shield / r.max)
  const boss = r.foes.find((f) => f.kind === r.area.boss)
  $('r-boss').hidden = !boss
  if (boss) {
    ($('r-boss').querySelector('i') as HTMLElement).style.width = pct(boss.hp / boss.max)
    const say = M.guarded(r, boss) ? 'Kill the spores first' : (boss.mirror ?? 0) > 0 ? 'Mirror up, hold your abilities' : boss.song > 0 ? 'Singing, land an ability' : boss.shell > 0 ? 'In its shell' : ''
    if ($('r-boss-say').textContent !== say) $('r-boss-say').textContent = say
  }
  r.charge.forEach((c, i) => { const el = actEls[i]; (el.querySelector('.r-fill') as HTMLElement).style.height = pct(c); el.classList.toggle('ready', c >= 1 && (r.phase === 'fight' || r.phase === 'boss')) })
  const w = M.windUp(r), pe = $('r-parry')
  pe.classList.toggle('wind', !!w); pe.classList.toggle('open', M.parryOpen(r))
  const key = JSON.stringify([Math.ceil(r.hp), Math.ceil(r.max), r.wave, r.phase, r.pot, r.auto])
  if (key === runKey) return
  runKey = key
  hp.querySelector('span')!.textContent = Math.ceil(r.hp) + ' / ' + Math.ceil(r.max)
  $('r-wave').textContent = r.phase === 'drop' ? 'Going down' : r.endless ? 'Floor ' + (r.wave + 1) + (r.phase === 'boss' ? ', boss' : '') : r.phase === 'boss' || (r.phase === 'won' && r.wave >= r.area.waves.length) ? 'Boss' : 'Wave ' + (r.wave + 1) + ' of ' + r.area.waves.length
  $('r-loot').textContent = lootText(r.pot)
  $('r-auto').setAttribute('aria-checked', String(r.auto))
}

// ------------------------------------------------------------------ dev tools (?dev)
if (DEV) {
  const give = (f: () => void) => () => { f(); view.setBuilt(m); update(); save() }
  const each = (n: number) => M.METALS.map(() => n)
  const tools: [string, string, () => void][] = [
    ['Resources', '+$10k', () => { m.money += 1e4 }], ['', '+100 gems', () => { m.gems += 100 }],
    ['', '+50 static ore', () => { m.rare += 50 }], ['', '+500 ore each', () => { m.ore = m.ore.map((n) => n + 500) }],
    ['', '+20 ingots each', () => { m.bars = m.bars.map((n, k) => n + each(20)[k]) }], ['', '+50 wood', () => { m.wood += 50 }],
    ['', '+50 crops each', () => { m.crops = m.crops.map((n) => n + 50) }], ['', '+20 meat, hide, bone', () => { m.meat += 20; m.hide += 20; m.bone += 20 }],
    ['Unlocks', 'Show every building', () => { for (const b of M.BUILDINGS) m.seen[b] = true }],
    ['', 'Build every building', () => { for (const b of M.BUILDINGS) { if (!m[b]) view.raise(b); m.seen[b] = m[b] = true } }],
    ['', 'Find every metal', () => { m.veins = M.METALS.length }], ['', 'Max every upgrade', () => { for (const u of M.UPGRADES) m.up[u.id] = u.max }],
    ['', 'One of each design', () => { M.GEAR.forEach((_, g) => { m.own[g]++; M.stow(m, M.craftItem(m, g, Math.random)) }) }], ['', '10 random drops', () => { for (let i = 0; i < 10; i++) M.stow(m, M.dropItem(m, 1 + Math.floor(Math.random() * 6), 2, Math.random)) }], ['', '+500 scrap', () => { m.scrap += 500 }], ['', '+5 boss cores', () => { m.raid.cores += 5 }], ['Hero', 'Combat stats to 30', () => { for (const s of M.STATS) m.cxp[s] = Math.max(m.cxp[s], M.XP_AT[30]) }], ['', 'Combat stats to 10', () => { for (const s of M.STATS) m.cxp[s] = Math.max(m.cxp[s], M.XP_AT[10]) }], ['Raid', 'Repair hero', () => { m.raid.broken = false }], ['', 'Start a raid', () => { m.yard = true; m.raid.broken = false; startRun() }], ['', '+1 of each rare find', () => { m.finds = m.finds.map((n) => n + 1) }], ['', 'Hire the worm', () => { if (!m.worm) { m.money += M.WORM.cost; M.hireWorm(m) } }],
    ['Skills', '+1 level in focus', () => { const l = M.level(m, m.focus); m.xp[m.focus] = M.XP_AT[Math.min(M.MAX_LEVEL, l + 1)] }],
    ['', '+10 levels in focus', () => { const l = M.level(m, m.focus); m.xp[m.focus] = M.XP_AT[Math.min(M.MAX_LEVEL, l + 10)] }],
    ['', 'Every skill to 50', () => { for (const p of M.PLACES) m.xp[p] = Math.max(m.xp[p], M.XP_AT[50]) }], ['', 'Skills back to 1', () => { for (const p of M.PLACES) m.xp[p] = 0 }],
    ['Below', 'Dig every room', () => { for (const r of M.ROOMS) { if (!m.dug[r]) view.digOut(r); m.dug[r] = true } if (!m.offers.length) M.restock(m); view.setBuilt(m) }], ['', 'Fishing level +5', () => { m.fish.xp = M.XP_AT[Math.min(99, M.fishLevel(m) + 5)]; m.fish.held = m.fish.held.map((n, k) => (M.isOld(k) ? 0 : n + 1)) }], ['', 'Finish the project', () => { if (m.project) m.project.left = 1 }], ['', 'Look below', () => { view.lookAt('below') }],
    ['Raids', 'Open every zone', () => { m.raid.won = m.raid.won.map((n) => Math.max(1, n)); m.raid.rank = m.raid.rank.map((n) => Math.max(1, n)); m.raid.clears = Math.max(1, m.raid.clears); m.dug.beacon = true }], ['', 'Open every rank', () => { m.raid.rank = m.raid.rank.map(() => M.RANKS) }], ['', '20 zone drops, level 10', () => { for (let i = 0; i < 20; i++) M.stow(m, M.dropItem(m, 10, 3, Math.random, i % 9)) }], ['', '+1 of each trophy', () => { m.raid.trophies = m.raid.trophies.map((n) => n + 1) }], ['', 'Next house', () => { if (m.dug.town && m.houses < M.HOUSES.length) { m.houses++; M.refit(m); view.raiseHouse(m.houses - 1) } }],
    ['Time', 'Skip 10 minutes', () => { M.run(m, 600) }], ['', 'Skip 1 hour', () => { M.run(m, 3600) }],
    ['', 'Away for 8 hours', () => { const r = M.offline(m, 8 * 3600); tip(`8 h away: ${fmt(r.ore)} ore, $${fmt(r.money)}`) }],
    ['', 'Start over', () => { if (confirm('Wipe this save and start over?')) { localStorage.removeItem(SAVE_KEY); saving = false; location.reload() } }],
  ]
  for (const [head, label, act] of tools) {
    if (head) { const h = document.createElement('h4'); h.textContent = head; $('p-dev').append(h) }
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'up'
    el.textContent = label
    el.addEventListener('click', give(act))
    $('p-dev').append(el)
  }
}
$('smelt-switch').addEventListener('click', () => { m.smeltAutoOn = !m.smeltAutoOn; update(); save() })
$('ware-switch').addEventListener('click', () => { m.wareOn = !m.wareOn; update(); save() })
for (const [id, key] of [['fuel-switch', 'fuelOn'], ['crop-switch', 'cropSell'], ['meat-switch', 'meatSell']] as const) $(id).addEventListener('click', () => { m[key] = !m[key]; update(); save() })
$('worm-buy').addEventListener('click', () => {
  if (!M.hireWorm(m)) return
  view.sparks(60, 4, [0.6, 0.5, 0.45], 40)
  tip('The gem worm is digging in')
  update()
  save()
})
function sellRow(id: string, count: string, note: string, pay: number) {
  const el = $(id) as HTMLButtonElement
  el.querySelector('em')!.textContent = count
  el.querySelector('small')!.textContent = note
  el.querySelector('span')!.textContent = `$${fmt(pay)}`
  el.disabled = pay <= 0
}
// how much of each row a sale takes; remembered on this device
const SHARES = [0.1, 0.25, 0.5, 1]
let share = 1
try { const v = Number(localStorage.getItem('deepstatic.share')); if (SHARES.includes(v)) share = v } catch { /* storage blocked */ }
const shareEls = [...document.querySelectorAll<HTMLButtonElement>('#sell-share button')]
const showShare = () => shareEls.forEach((el, i) => el.setAttribute('aria-pressed', String(SHARES[i] === share)))
shareEls.forEach((el, i) => el.addEventListener('click', () => { share = SHARES[i]; try { localStorage.setItem('deepstatic.share', String(share)) } catch { /* storage blocked */ } showShare(); update() }))
showShare()
for (const [id, sell] of [['sell-ore', M.sellOre], ['sell-static', M.sellStatic], ['sell-finds', M.sellFinds]] as const) $(id).addEventListener('click', () => {
  const paid = sell(m, share)
  if (!paid) return
  view.callHauler()
  const p = view.toScreen(73, -50)
  float(`+$${fmt(paid)}`, p.x, p.y)
  pop('menu')
  update()
  save()
})
const navs = (Object.keys(PAGES) as Page[]).filter((b) => (b !== 'dev' || DEV) && b !== 'crew' && b !== 'trade' && b !== 'town' && b !== 'pool' && b !== 'friends' && b !== 'settings').map((b) => {
  const el = document.createElement('button')
  el.type = 'button'
  el.setAttribute('aria-label', PAGES[b][0])
  el.style.setProperty('--c', PAGES[b][1])
  el.style.setProperty('--i', `var(--nav-${b})`)
  el.innerHTML = '<i class="nico"></i><i class="dot"></i><small></small>'
  el.querySelector('small')!.textContent = PAGES[b][0]
  el.addEventListener('click', () => { el.classList.remove('new'); if (shown === b) closePanel(); else openPanel(b) })
  $('nav').append(el)
  return { b, el }
})
/** Pages join the bottom bar once there is something on them. */
const NAV_OPEN: Partial<Record<Page, () => boolean>> = {
  upgrades: () => m.jeweler || m.st.earned > 0, levels: () => m.forge, hero: () => m.yard || m.bag.length > 0, resources: () => m.forge, skills: () => M.treePoints(m) > 0 && m.armory, research: () => m.dug.crew, raid: () => m.yard, stats: () => m.jeweler, all: () => m.forge,
}
let navReady = false
function updateNav() {
  let some = false
  for (const q of navs) {
    const on = NAV_OPEN[q.b]?.() ?? true
    if (on && q.el.hidden && navReady) q.el.classList.add('new')
    q.el.hidden = !on
    some ||= on
  }
  $('nav').hidden = !some
  navReady = true
}

// ------------------------------------------------------------------ goals
/** Seconds the arrow still shows after a tap on the goal. The first goals always show it. */
let pointT = 0
const ALWAYS_POINT = 19
const rewardText = (r: M.Reward) => [r.gems ? `${r.gems} gem${r.gems > 1 ? 's' : ''}` : '', r.cash ? `$${fmt(r.cash)}` : '', r.rare ? `${r.rare} static ore` : ''].filter(Boolean).join(', ')
function updateGoal() {
  const q = M.quest(m), el = $('goal'), done = M.questDone(m)
  el.hidden = !q
  if (!q) return
  const [n, of] = q.count(m), say = (c: string, text: string) => { const e = el.querySelector(c)!; if (e.textContent !== text) e.textContent = text }
  say('.g-n', `Goal ${m.quest + 1} of ${M.quests().length}`)
  say('b', q.name)
  say('.g-t', (!done && M.aim(m).hint) || q.text)
  say('.g-r', done ? `Done! Tap to get ${rewardText(q.get)}` : `Reward: ${rewardText(q.get)}`)
  ;(el.querySelector('.g-t') as HTMLElement).hidden = done
  ;(el.querySelector('.g-bar') as HTMLElement).hidden = done || of < 2
  say('.g-bar em', `${fmt(Math.min(of, Math.floor(n)))} / ${fmt(of)}`)
  ;(el.querySelector('.g-bar i') as HTMLElement).style.width = `${Math.min(100, (n / of) * 100)}%`
  el.classList.toggle('done', done)
}
$('goal').addEventListener('click', () => {
  const got = M.claimQuest(m)
  if (got) {
    const r = $('goal').getBoundingClientRect()
    float('+' + rewardText(got), r.left + r.width / 2, r.bottom + 34)
    pop('goal'); pop('menu')
    pointT = 0
    update(); save()
    return
  }
  goThere()
})
/** Show where the goal is: move the view, or open its page. */
function goThere() {
  const q = M.quest(m)
  if (!q) return
  const { at } = M.aim(m)
  pointT = 8
  if ('page' in at) { if (NAV_OPEN[at.page]?.() ?? true) openPanel(at.page); return }
  if ('gem' in at) { closePanel(); const g = m.field[0]; if (g) view.peek(g.x, g.y); else tip('No gems right now. The drill will shake one loose soon'); return }
  if ('room' in at) { closePanel(); if (M.roomOffered(m, at.room)) view.lookAt(at.room); else tip(at.room === 'beacon' ? 'Beat The Murmur first' : at.room === 'town' ? 'Needs the deep traders, and The Choir beaten' : `Your total level is ${M.totalLevel(m)}`); return }
  if ('build' in at) { closePanel(); if (m.seen[at.build]) view.town(at.build); return }
  if ('work' in at) { closePanel(); view.town(at.work); return }
  if (at.place === 'drill') { view.home(); if (at.panel) openPanel('drill'); else closePanel(); return }
  view.town(at.place)
  if (at.gear) openPanel('gear'); else if (at.panel) openPanel(at.place); else closePanel()
}
/** The arrow hangs over whatever the goal needs next. */
function placeArrow() {
  const el = $('arrow'), q = M.quest(m)
  let x = -1, y = -1
  const over = (e: Element | null | undefined) => { const r = e?.getBoundingClientRect(); if (r?.width) { x = r.left + r.width / 2; y = r.top + 4 } }
  if (q && prefs.goal && !run && !angling.on && !M.questDone(m) && (m.quest < ALWAYS_POINT || pointT > 0) && $('away').hidden) {
    const { at } = M.aim(m), world = (wx: number, wy: number) => { const p = view.toScreen(wx, wy); if (p.x > 10 && p.x < innerWidth - 10 && p.y > 50 && p.y < innerHeight - 60) { x = p.x; y = p.y } }
    if ('page' in at) { if (shown !== at.page) over(navs.find((n) => n.b === at.page)?.el); else if (at.page === 'upgrades') over(rows.find((r) => !r.el.disabled && r.el.getBoundingClientRect().bottom < $('panel').getBoundingClientRect().bottom)?.cost) }
    else if ('build' in at) over(cards.find((c) => c.b === at.build)?.el)
    else if ('room' in at) over(roomCards.find((c) => c.r === at.room)?.el)
    else if ('work' in at) { if (shown === at.work) over($('p-stoke')); else if (shown === null) { const w = WORK_AT[at.work]; world(PLACE[at.work].x + w.hot[0], w.hot[1] - 8) } }
    else if (shown === null) {
      if ('gem' in at) { const g = m.field[0]; if (g) world(g.x, g.y - 8) }
      else if (at.place === 'drill' && !at.panel) { if ((q.id !== 'smelt' && q.id !== 'more') || m.ore[0] < M.barOre(m)) world(0, -60) }
      else if (!at.panel || !M.focused(m, at.place)) { const p = at.place === 'drill' ? null : PLACE[at.place]; if (p) world(p.x + p.w / 2, -p.h * 0.62); else world(MARK.drill.bx + 6, MARK.drill.by - 4) }
    } else if ('place' in at && at.panel && shown === at.place && !M.focused(m, at.place)) over(focusEl)
    else if ('place' in at && at.gear && shown === 'gear') { if (!($('make-gear') as HTMLButtonElement).disabled) over($('make-gear')) }
    else if ('place' in at && at.gear && shown === 'armory') over(tabEls.find((t) => t.t === 'gear')?.el)
    // over the panel's edge there is nothing to point at
    if (shown !== null && !('page' in at) && !('work' in at) && x >= 0) { const r = $('panel').getBoundingClientRect(); if (!('panel' in at) && !('gear' in at) && x > r.left && y > r.top) x = -1 }
  }
  el.hidden = x < 0
  if (x >= 0) el.style.transform = `translate(${Math.round(x - 13)}px, ${Math.round(y - 38)}px)`
}
$('menu').addEventListener('click', () => (shown === 'all' ? closePanel() : openPanel('all')))
$('p-close').addEventListener('click', closePanel)
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePanel() })

// ------------------------------------------------------------------ buildings
const INFO: Record<M.Building, { name: string; text: string }> = {
  forge: { name: 'Forge', text: 'Smelts ore into ingots' },
  jeweler: { name: 'Jeweler', text: 'Ingots + gems into rings' },
  armory: { name: 'Weaponsmith', text: 'Ingots into tools and weapons' },
  forester: { name: 'Forester', text: 'Cuts sap trees for wood' },
  farm: { name: 'Farm', text: 'Grows crops to sell or feed' },
  butcher: { name: 'Slaughterer', text: 'Beasts into meat, hide and bone' },
  yard: { name: 'Training yard', text: 'Trains your hero' },
}
const cards = M.BUILDINGS.map((b) => {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = 'card'
  el.innerHTML = `<b>${INFO[b].name}</b><small>${INFO[b].text}</small><span><img src="${gemUrl[0]}" alt=""><i></i>${M.BUILD_COST[b].bars ? `<img src="${barUrl[0]}" alt=""><i></i>` : ''}${M.BUILD_COST[b].wood ? `<img src="${woodUrl}" alt=""><i></i>` : ''}</span>`
  el.addEventListener('click', () => build(b))
  $('cards').append(el)
  return { b, el, cost: [...el.querySelectorAll('i')], pays: [0, ...(M.BUILD_COST[b].bars ? [1] : []), ...(M.BUILD_COST[b].wood ? [2] : [])] }
})
// rooms below the town, and the beacon
const roomCards = M.ROOMS.map((r) => {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = 'card room'
  el.innerHTML = `<b>${M.ROOM[r].name}</b><small>${M.ROOM[r].text}</small><small class="cost"></small>`
  el.addEventListener('click', () => digRoom(r))
  $('cards').append(el)
  return { r, el, cost: el.querySelector('.cost')!, key: '' }
})
function digRoom(r: M.Room) {
  if (!M.digRoom(m, r)) { view.lookAt(r); const t = missing(m, M.ROOM[r].cost); if (t) tip(t); return }
  view.setBuilt(m)
  view.digOut(r)
  view.lookAt(r)
  tip(`${M.ROOM[r].name}: ${r === 'crew' ? 'two buildings can be in focus now' : r === 'lab' ? 'pick a project on the Research page' : r === 'trade' ? 'tap the room to see what they sell' : r === 'town' ? 'tap it to build houses' : r === 'pool' ? 'tap the water to fish' : 'the descent is open on the Raid page'}`)
  if (isPage(shown)) openPanel(shown)
  update(); save()
}
function openRoom(r: M.Room) { if (r === 'pool' && m.dug.pool) angling.open(); else if (m.dug[r]) openPanel(r === 'lab' ? 'research' : r === 'beacon' ? 'raid' : r); else digRoom(r) }
const priceOf = (b: M.Building) => { const c = M.BUILD_COST[b]; return [`${Math.min(m.gems, c.gems)}/${c.gems}`, `${Math.min(M.allBars(m), c.bars)}/${c.bars}`, `${Math.min(m.wood, c.wood)}/${c.wood}`] }
function build(b: M.Building) {
  if (!M.build(m, b)) return
  view.raise(b)
  view.setBuilt(m)
  if (isPage(shown)) openPanel(shown)
  if (view.narrow || PLACE[b].x < 0) view.town(b); else view.home()
  update()
  save()
}
let tipT = 0
function tip(text: string) {
  $('tip').textContent = text
  $('tip').hidden = false
  tipT = 3.5
}
function about(b: M.Building) {
  if (!m[b]) { if (!M.canBuild(m, b)) tip(`${INFO[b].name}: ${priceOf(b)[0]} gems${M.BUILD_COST[b].bars ? `, ${priceOf(b)[1]} ingots` : ''}${M.BUILD_COST[b].wood ? `, ${priceOf(b)[2]} wood` : ''}`); else build(b); return }
  openPanel(b)
}
function sold(x: number, paid: number) {
  view.sparks(x, -24, [0.5, 1, 0.55], 22)
  const p = view.toScreen(x, -34)
  float(`+$${fmt(paid)}`, p.x, p.y)
  pop('menu')
  update()
  save()
}
function float(text: string, x: number, y: number, ore: boolean | string = false) {
  if (!prefs.floaters) return
  const el = document.createElement('div')
  el.className = 'floater' + (ore === true ? ' ore' : ore ? ' ' + ore : '')
  el.textContent = text
  el.style.left = `${x}px`; el.style.top = `${y}px`
  el.addEventListener('animationend', () => el.remove())
  $('hud').append(el)
}
function drill(x: number, y: number) {
  const got = M.tapDrill(m)
  view.bite(view.toWorld(x, y).y)
  if (got.rare) view.strike()
  float(`+${fmt(got.ore)} ore`, x + (Math.random() - 0.5) * 34, y - 16, true)
  update()
}
function pop(id: string) { const el = $(id); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop') }

function update() {
  updatePanel()
  $('money').textContent = `$${fmt(m.money)}`
  for (const c of cards) {
    c.el.hidden = !M.offered(m, c.b)
    c.el.disabled = !M.canBuild(m, c.b)
    const price = priceOf(c.b)
    c.cost.forEach((el, i) => { const k = c.pays[i]; el.textContent = `${price[k]} ${['gems', 'ingots', 'wood'][k]}` })
  }
  $('cards').classList.toggle('many', cards.filter((c) => !c.el.hidden).length > 2)
  for (const c of roomCards) {
    c.el.hidden = !M.roomOffered(m, c.r)
    if (c.el.hidden) continue
    const ok = M.canPay(m, M.ROOM[c.r].cost), text = priceText(m, M.ROOM[c.r].cost)
    c.el.classList.toggle('poor', !ok)
    if (text !== c.key) { c.key = text; c.cost.innerHTML = text }
  }
  const say = '' as string
  updateGoal()
  updateNav()
  $('q-friends').querySelector<HTMLElement>('.dot')!.hidden = !A.sync.news
  for (const k of ['friends', 'settings']) $('q-' + k).setAttribute('aria-pressed', String(shown === k))
  $('hint').hidden = !say || !$('tip').hidden
  $('hint').textContent = say
}

// ------------------------------------------------------------------ gems
/** Closest gem under the pointer. Fingers get a bigger target, and small zoom doesn't shrink it. */
function gemAt(x: number, y: number, touch: boolean) {
  const p = view.toWorld(x, y), reach = Math.max(11, (touch ? 30 : 16) / view.cam.zoom)
  return m.field.map((g) => ({ g, d: Math.hypot(g.x - p.x, g.y - p.y) })).filter((q) => q.d < reach).sort((a, b) => a.d - b.d)[0]?.g
}
function collect(id: number) {
  const g = M.collect(m, id)
  if (g) collected(g)
}
/** A gem was picked up: it bursts and flies to its count. */
function collected(g: M.Gem) {
  view.burst(g.x, g.y, g.kind)
  const from = view.toScreen(g.x, g.y), wall = view.toScreen(MARK.jeweler.x + 4, MARK.jeweler.y + 4), to = $('menu').getBoundingClientRect()
  const away = !m.jeweler || wall.x < 0 || wall.x > innerWidth || wall.y < 0 || wall.y > innerHeight // then it flies to the overview button
  const img = document.createElement('img')
  img.src = gemUrl[g.kind]
  img.className = 'fly'
  $('hud').append(img)
  const tx = away ? to.left + to.width / 2 : wall.x, ty = away ? to.top + to.height / 2 : wall.y
  const at = (x: number, y: number, k: number) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${k})`
  const arrive = () => { img.remove(); if (away) pop('menu'); else view.ping('jeweler') }
  const a = img.animate([
    { transform: at(from.x, from.y, 1), easing: 'cubic-bezier(.2,.8,.4,1)' },
    { transform: at(from.x + (from.x - tx) * 0.06, from.y - 46, 1.5), offset: 0.35, easing: 'cubic-bezier(.6,0,.9,.6)' },
    { transform: at(tx, ty, 0.7) },
  ], 750)
  a.onfinish = arrive
  a.oncancel = arrive
  update()
  save()
}

function chop(i: number) {
  const ev = M.tapTree(m, i)
  if (ev) view.chop(i)
  happened(ev, 'The shed is full of wood')
}
/** Show what came in from the land; null means there was no room. */
function happened(ev: M.Event[] | null, full: string) {
  if (!ev) { tip(full); return }
  for (const e of ev) {
    if (e.type === 'wood') { rise(`+${e.n} wood`, e.x, -40); view.sparks(e.x, -14, [0.7, 1, 0.35], 14); view.ping('forester') }
    else if (e.type === 'crop') { rise(`+${e.n} ${M.CROPS[e.k].name.toLowerCase()}`, e.x, -30); view.sparks(e.x, -14, [0.5, 0.65, 1], 12); view.ping('farm') }
    else if (e.type === 'meat') { rise(`+${e.n} meat`, PLACE.butcher.x + 74, -40); view.sparks(PLACE.butcher.x + 74, -18, [1, 0.35, 0.4], 18); view.ping('butcher') }
  }
}
function rise(text: string, x: number, y: number, cls: boolean | string = true) {
  const p = view.toScreen(x, y)
  if (p.x > 0 && p.x < innerWidth) float(text, p.x, p.y, cls)
}

/** Heat a workplace by hand. */
function stoke(at: M.Hot) {
  if (!M.stoke(m, at)) { tip(doing(at)[0]); return }
  const p = view.stoke(at)
  if (shown === null || innerWidth > 720) { document.querySelector('.floater.heat')?.remove(); rise(`${M.heatSpeed(m, at).toFixed(1)}x`, p.x, p.y - 22, 'ore heat') }
  update()
}
$('p-stoke').addEventListener('click', () => { if (focusAt && (M.HOT as M.Place[]).includes(focusAt)) stoke(focusAt as M.Hot) })
/** Whatever a tap at this point would do: a gem, a building or the drill. */
function target(x: number, y: number, touch: boolean): (() => void) | null {
  const p = view.toWorld(x, y), slack = (touch ? 14 : 4) / view.cam.zoom
  const g = gemAt(x, y, touch)
  if (g) return () => collect(g.id)
  if (p.y < 4) {
    if (m.forester && p.y > -66) { const i = M.TREE_X.findIndex((q, k) => Math.abs(p.x - q) < 13 + slack / 2 && m.trees[k].grow >= 1); if (i >= 0) return () => chop(i) }
    if (m.farm && p.y > -28 - slack) { const i = M.PLOT_X.findIndex((q, k) => Math.abs(p.x - q) < 11 && M.ripe(m, k)); if (i >= 0) return () => happened(M.reap(m, i), 'The silo is full of these') }
    if (m.butcher && p.y > -20 - slack) { const b = m.pen.find((q) => q.fed < 1 && Math.abs(p.x - q.x) < 11 + slack); if (b) return () => { if (M.feed(m, b)) view.sparks(b.x, -12, [0.6, 0.72, 1], 10); else tip('No crops to feed it') } }
  }
  for (const h of M.HOT) { const q = WORK_AT[h]; if (m[h] && p.x > q.x && p.x < q.x + q.w && p.y > q.y - q.h && p.y < q.y) return () => (M.working(m, h) ? stoke(h) : about(h)) }
  for (const b of M.BUILDINGS) { const q = PLACE[b]; if ((m[b] || M.offered(m, b)) && p.x > q.x && p.x < q.x + q.w && p.y > -q.h && p.y < 0) return () => about(b) }
  for (const r of M.ROOMS) { const q = ROOM_AT[r]; if ((m.dug[r] || M.roomOffered(m, r)) && p.x > q.x && p.x < q.x + q.w && p.y > q.y - q.h && p.y < q.y) return () => openRoom(r) }
  if (view.onDrill(p.x, p.y, slack)) return () => drill(x, y)
  return null
}

// ------------------------------------------------------------------ drag, pinch, wheel
const down = new Map<number, { x: number; y: number }>()
let moved = 0
let pinched = false
/** Holding still on the drill keeps digging: the timer, and how many beats it has run (the first two only wait). */
let holding = 0
let held = 0
const onDrill = (x: number, y: number, touch: boolean) => { const p = view.toWorld(x, y); return !gemAt(x, y, touch) && view.onDrill(p.x, p.y, (touch ? 14 : 4) / view.cam.zoom) }
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return
  canvas.setPointerCapture(e.pointerId)
  if (angling.on) { angling.press(); return } // the whole scene is the button
  if (!down.size) { moved = 0; pinched = false }
  down.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (down.size > 1) pinched = true
  held = 0
  clearInterval(holding)
  if (prefs.hold && !run && down.size === 1 && onDrill(e.clientX, e.clientY, e.pointerType !== 'mouse')) holding = window.setInterval(() => { if (!down.size || moved > 7 || pinched || run) { clearInterval(holding); return } if (++held > 2) drill(e.clientX, e.clientY) }, 150)
})
canvas.addEventListener('pointermove', (e) => {
  const p = down.get(e.pointerId)
  if (!p) { canvas.style.cursor = angling.on ? 'pointer' : run ? (orbAt(e.clientX, e.clientY, false) ? 'pointer' : 'default') : target(e.clientX, e.clientY, false) ? 'pointer' : 'grab'; return }
  const dx = e.clientX - p.x, dy = e.clientY - p.y
  if (run) return
  if (down.size === 1) {
    moved += Math.hypot(dx, dy)
    if (moved > 7) { view.pan(dx, dy); canvas.style.cursor = 'grabbing' }
  } else if (down.size === 2) {
    const o = [...down.entries()].find(([id]) => id !== e.pointerId)![1]
    const before = Math.hypot(p.x - o.x, p.y - o.y), after = Math.hypot(e.clientX - o.x, e.clientY - o.y)
    view.pan(dx / 2, dy / 2)
    view.zoomAt(after / Math.max(1, before), (e.clientX + o.x) / 2, (e.clientY + o.y) / 2, true)
  }
  p.x = e.clientX; p.y = e.clientY
})
const up = (e: PointerEvent) => {
  if (angling.on) { angling.release(); return }
  if (!down.delete(e.pointerId)) return
  clearInterval(holding)
  if (run) { if (e.type === 'pointerup' && !down.size) raidTap(e.clientX, e.clientY, e.pointerType !== 'mouse'); return }
  if (e.type === 'pointerup' && !down.size && !pinched && moved <= 7 && held < 3) {
    target(e.clientX, e.clientY, e.pointerType !== 'mouse')?.()
  }
}
canvas.addEventListener('pointerup', up)
canvas.addEventListener('pointercancel', up)
canvas.addEventListener('wheel', (e) => {
  e.preventDefault()
  if (run || angling.on) return
  const px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY
  view.zoomAt(Math.exp(-Math.max(-240, Math.min(240, px)) * 0.0022), e.clientX, e.clientY)
}, { passive: false })
document.addEventListener('gesturestart', (e) => e.preventDefault())
$('zin').addEventListener('click', () => view.zoomAt(1.5))
$('zout').addEventListener('click', () => view.zoomAt(1 / 1.5))
$('zhome').addEventListener('click', () => { view.nextStop() })
window.addEventListener('resize', () => view.resize())

// ------------------------------------------------------------------ loop
let last = performance.now()
let uiT = 0
let saveT = 5
function frame(t: number) {
  requestAnimationFrame(frame) // first, so one bad frame can't stop the game
  if (prefs.battery && t - last < 30) return
  // behind the sign-up window, or while another device plays, the town only waits
  if (!saving || document.querySelector('.modal.gate')) { view.draw(frameStep(t, last), m); last = t; return }
  const now = Date.now()
  const real = Math.max(0, (now - clock) / 1000) // true time passed, also while the tab slept
  clock = now
  if (real > 2) {
    const r = M.offline(m, real)
    if (real > 120 && prefs.away) {
      $('away-text').innerHTML = `Everything ran at ${Math.round(M.awaySpeed(m) * 100)}% speed for <b>${fmtTime(r.seconds)}</b>. The drill dug <b>${fmt(Math.floor(r.ore))} ore</b>${r.rare ? ` and <b>${fmt(r.rare)} static ore</b>` : ''}.${r.money ? ` The shops sold <b>$${fmt(r.money)}</b> worth.` : ''} Skills only grow while you play.`
      $('away').hidden = false
    }
  } else {
    A.sync.unsynced += real
    for (const e of M.tick(m, real, Math.random, view.solid)) {
      if (e.type === 'gem') view.reveal(e.gem.x, e.gem.y, e.gem.kind)
      else if (e.type === 'static') { view.strike(); view.ping('drill') }
      else if (e.type === 'ring') view.sparks(PLACE.jeweler.x + 54, -20, RING_RGB[e.kind].map((v) => v / 255), 20)
      else if (e.type === 'seen') { view.announce(e.building, m); tip(`New building: ${INFO[e.building].name}`); update(); save() }
      else if (e.type === 'worm') collected(e.gem)
      else if (e.type === 'wood' || e.type === 'crop' || e.type === 'meat') happened([e], '')
      else if (e.type === 'gear') { view.sparks(PLACE.armory.x + 87, -20, [0.3, 1, 0.65], 26); view.ping('armory'); if (e.item) tip(`${M.TIERS[e.item.tier].name} ${M.GEAR[e.gear].name} finished${M.isWorn(m, e.item) ? '. Your hero put it on' : ''}`) }
      else if (e.type === 'sale') sold(e.x, e.paid)
      else if (e.type === 'drop') view.sparks(M.SPOT.jeweler, -8, [1, 0.7, 0.3], 8)
      else if (e.type === 'level') { const p = TAG[e.at]; view.sparks(p.x, p.y + 20, [0.5, 1, 0.85], 40); tip(`${M.SKILL[e.at]} level ${e.level}${e.level % M.PERK_EVERY === 0 && e.level <= M.PERKS[e.at].length * M.PERK_EVERY ? ': pick a perk' : unlocks(e.at, e.level)}`) }
      else if (e.type === 'stat') { const p = TAG.yard; view.sparks(p.x, p.y + 30, [1, 0.8, 0.4], 30); tip(`${M.STAT_NAME[e.stat]} level ${e.level}`) }
      else if (e.type === 'done') { const p = M.projectOf(e.id)!, q = ROOM_AT.lab; view.sparks(q.x + 65, q.y - 30, [0.4, 1, 0.8], 50); tip(`Research done: ${p.name}`); update(); save() }
      else if (e.type === 'find') { const p = TAG[M.FINDS[e.k].at]; view.sparks(p.x, p.y + 30, [1, 0.85, 0.4], 60); view.strike(); tip(`Rare find: ${M.FINDS[e.k].name}`); update(); save() }
    }
  }
  const dt = frameStep(t, last)
  last = t
  if (run) stepRun(Math.min(0.5, real > 2 ? 0.5 : real))
  if (angling.on) angling.step(Math.min(0.5, real))
  view.line = angling.on ? angling.cast : null; view.angling = angling.on
  view.draw(dt, m)
  placeSpots()
  if (pointT > 0) pointT -= dt
  placeArrow()
  if (tipT > 0 && (tipT -= dt) <= 0) $('tip').hidden = true
  uiT -= dt
  if (uiT <= 0) { update(); uiT = 0.1 }
  saveT -= dt
  if (saveT <= 0) { save(); saveT = 5 }
}
$('away-ok').addEventListener('click', () => { $('away').hidden = true })
document.addEventListener('visibilitychange', () => { if (document.hidden) save() })
window.addEventListener('pagehide', save)

view.setBuilt(m)
view.resize()
view.calm = { shake: !prefs.shake, flash: !prefs.flashes }
update()
requestAnimationFrame(frame)
A.start({
  snapshot: () => ({ m, savedAt: clock }), profile: () => profileOf(m), tip,
  stop: () => { save(); saving = false }, go: () => { saving = true; clock = Date.now() },
})

;(window as unknown as { deepStatic: unknown }).deepStatic = { m, M, WORK_AT, view, collect, build, openPanel, angling, update, raid: { start: startRun, step: stepRun, get run() { return run } } }
