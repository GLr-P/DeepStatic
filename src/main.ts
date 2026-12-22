import './style.css'
import { GEM_RGB, METAL_RGB, RING_RGB, spriteUrl } from './art'
import * as M from './core/mine'
import { frameStep } from './core/time'
import { fmt, fmtTime } from './format'
import { priceText, roomPages } from './rooms-ui'
import { ROOM_AT } from './render'
import { treePage } from './tree-ui'
import { heroPage, nameOf, quirkText } from './hero-ui'
import { MARK, PLACE, Renderer, TAG } from './render'
import { dressUi } from './ui'

const SAVE_KEY = 'deepstatic.land.v1'
const $ = (id: string) => document.getElementById(id)!

function load(): { m: M.Mine; savedAt: number | null } {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as { m: unknown; savedAt: number } | null
    if (raw) return { m: M.loadMine(raw.m), savedAt: Number(raw.savedAt) || null }
  } catch { /* fresh start */ }
  return { m: M.newMine(), savedAt: null }
}
const { m, savedAt } = load()
let saving = true
const save = () => { if (!saving) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify({ m, savedAt: Date.now() })) } catch { /* storage blocked */ } }

dressUi()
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
    q.open.hidden = !!run || (q.b !== 'drill' && !m[q.b]) || z < 1.15 || c.x < 0 || c.x > innerWidth || c.y < 0 || c.y > innerHeight
    q.open.style.transform = `translate(${Math.round(c.x)}px, ${Math.round(c.y)}px) translate(-50%, -50%)`
  }
}

// ------------------------------------------------------------------ info and upgrades
/** 'all' is the overview: every resource and upgrade in one place. */
type Page = 'upgrades' | 'levels' | 'hero' | 'resources' | 'skills' | 'research' | 'raid' | 'stats' | 'all' | 'dev' | 'crew' | 'trade' | 'town'
/** 'gear' is the weaponsmith's second page: things made for yourself. */
type Shown = M.Place | Page | 'gear'
/** The bottom bar, left to right: label and neon colour. */
const PAGES: Record<Page, [string, string]> = {
  upgrades: ['Upgrades', '#5cf09a'], levels: ['Skills', '#7cffd8'], hero: ['Hero', '#ffb84a'], resources: ['Resources', '#ffc84a'], skills: ['Skill tree', '#b07cff'], research: ['Research', '#5fe4ff'],
  raid: ['Raid', '#ff5a5a'], stats: ['Stats', '#ff9a4a'], all: ['Home', '#ff62d0'], dev: ['Dev', '#ffffff'], crew: ['Crew quarters', '#ffc06a'], trade: ['Deep traders', '#d88cff'], town: ['Cave town', '#8cf0d0'],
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
const PARTS: Partial<Record<Page, Part[]>> = { all: ['ups', 'smeltauto', 'worm', 'dig', 'smelt', 'rings', 'wares', 'gear', 'sell', 'fuel', 'sow', 'crops', 'meat'], upgrades: ['ups', 'worm'], resources: ['sell', 'crops', 'meat'] }
let shown: Shown | null = null
const shows = (b: M.Place, part: Part) => (shown === 'gear' ? b === 'armory' && (part === 'gear' || part === 'focus') : shown === b && part !== 'gear') || (isPage(shown) && !!PARTS[shown]?.includes(part) && (b === 'drill' || m[b]))
const sec = (n: number) => `${n.toFixed(1)}s`
const bench = () => (m.job ? `${(m.job.keep ? M.GEAR : M.WARES)[m.job.gear].name} ${Math.floor((m.job.t / (M.FETCH_SEC + M.gearSec(m))) * 100)}%` : 'Nothing')
const STATS: Record<Shown, () => [string, string][]> = {
  upgrades: () => [['Cash', `$${fmt(m.money)}`]], resources: () => [], dev: () => [],
  town: () => [['Houses', `${m.houses} of ${M.HOUSES.length}`]],
  hero: () => [], trade: () => [['Cash', `$${fmt(m.money)}`]],
  crew: () => [['In focus', `${1 + m.also.length} of ${M.focusSlots(m)}`], ['The rest run at', `${Math.round(M.SPEED.slow * (1 + M.CREW_SPEED + M.mod(m, 'crew')) * 100)}% speed`]],
  yard: () => [['Training', M.STAT_NAME[m.train]], ['A bout every', sec(M.BOUT_SEC / M.pace(m, 'yard'))], ['XP per bout', M.focused(m, 'yard') ? fmt(Math.round(M.BOUT_XP * M.xpRate(m, 'yard'))) : 'None out of focus']],
  levels: () => [['In focus', [m.focus, ...m.also].map((p) => NAME[p]).join(', ')], ['Total level', fmt(M.totalLevel(m))], ['Others run at', `${Math.round(M.SPEED.slow * (1 + (m.dug.crew ? M.CREW_SPEED : 0) + M.mod(m, 'crew')) * 100)}% speed`]], skills: () => [], research: () => [], raid: () => (m.yard ? [['Your power', fmt(M.hero(m).power)], ['Runs', fmt(m.raid.runs)], ['Boss beaten', fmt(m.raid.clears)], ['Boss cores', fmt(m.raid.cores)]] : []),
  stats: () => [['Time played', fmtTime(m.st.time)], ['Money earned', `$${fmt(m.st.earned)}`], ['Ore dug', fmt(Math.floor(m.st.dug))], ['Drill clicks', fmt(m.st.taps)], ['Static ore found', fmt(m.rareFound)], ['Gems found', fmt(m.gemsFound)],
    ['Veins open', `${m.veins} of ${M.METALS.length}`], ['Ingots smelted', fmt(m.st.smelted)], ['Rings made', fmt(m.st.rings)], ['Rings sold', fmt(m.sold)], ['Tools and weapons made', fmt(m.st.gear)], ['Tools and weapons sold', fmt(m.st.gearSold)],
    ...(m.forester ? [['Wood cut', fmt(m.st.wood)] as [string, string]] : []), ...(m.farm ? [['Crops grown', fmt(m.st.crops)], ['Crops sold', fmt(m.st.cropsSold)]] as [string, string][] : []), ...(m.butcher ? [['Beasts raised', fmt(m.st.beasts)], ['Meat sold', fmt(m.st.meatSold)]] as [string, string][] : []),
    ['Upgrades bought', `${M.UPGRADES.reduce((a, u) => a + m.up[u.id], 0)} of ${M.UPGRADES.reduce((a, u) => a + u.max, 0)}`]],
  all: () => [['Digging', `${M.METALS[m.vein].name}  +${fmt(M.perSec(m))}/s`], ['Static ore', fmt(m.rare)], ['Gems', fmt(m.gems)],
    ...(m.jeweler ? [['Rings ready', `${m.rings.length} of ${M.maxRings(m)}`] as [string, string]] : []),
    ...(m.armory ? [['Gear held', fmt(m.bag.length)] as [string, string]] : [])],
  drill: () => [...(m.worm ? [['Gem worm', m.worm.eat ? 'Working a gem loose' : m.field.length ? 'On its way to a gem' : 'Waiting for gems'] as [string, string]] : []), ['Ore per second', M.perSec(m).toFixed(2)], ['Ore per click', fmt(M.perTap(m))], ['A gem about every', sec((M.GEM_EVERY[0] + M.GEM_EVERY[1]) / 2 / M.gemSpeed(m))]],
  forge: () => [['1 ingot takes', `${M.barOre(m)} ore`], ['Time per ingot', sec(M.smeltSec(m))], ['Room for each metal', `${M.maxBars(m)} ingots`]],
  jeweler: () => [['Time per ring', sec(M.craftSec(m))], ['Rings ready', `${m.rings.length} of ${M.maxRings(m)}`]],
  armory: () => [['Now', bench()], ['For sale', `${m.goods.length} of ${M.maxGoods(m)}`], ['Time per piece', sec(M.pieceSec(m))]],
  forester: () => [['Wood', `${m.wood} of ${M.maxWood(m)}`], ['1 tree gives', `${M.WOOD_PER_TREE} wood`], ['Time to cut one', sec(M.chopSec(m))], ['Time to regrow', sec(M.growSec(m))]],
  farm: () => [...M.CROPS.map((c, k): [string, string] => [c.name, `${m.crops[k]} of ${M.maxCrops(m)}`]), ['A basket', `${M.BASKET} crops`]],
  butcher: () => [['Beasts ready', `${m.pen.filter((b) => b.fed >= 1).length} of ${M.maxPen(m)}`], ['Meat', `${m.meat} of ${M.maxMeat(m)}`], ['Hide', `${m.hide} of ${M.maxHide(m)}`], ['Bone', `${m.bone} of ${M.maxHide(m)}`], ['Meat sells for', `$${M.meatPrice(m)}`]],
  gear: () => [['Now', bench()], ['Next', m.wait === null ? 'Nothing waiting' : M.GEAR[m.wait].name], ['Made at', `level ${M.craftLevel(m)}`]],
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
let design = 0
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
const digs = picks('p-dig', 4, (k) => nugUrl[k], (k) => M.METALS[k].name, (k) => { if (M.digVein(m, k)) view.sparks(0, -6, METAL_RGB[k].map((v) => v / 255), 30) })
const melts = picks('p-smelt', 4, (k) => barUrl[k], (k) => M.METALS[k].name, (k) => M.smeltNext(m, k))
const plain = (n: number, sprite: string) => (k: number) => url(sprite + k, n)
const ringPicks = picks('p-rings', M.RINGS.length, plain(20, 'bigring'), () => '', (k) => { m.ring = k })
const warePicks = picks('p-wares', M.WARES.length, plain(20, 'ware'), () => '', (k) => { m.ware = k })
const gearPicks = [...picks('p-make', M.ARMOUR, plain(20, 'gear'), () => '', (k) => showDesign(k)), ...picks('p-armour', M.GEAR.length - M.ARMOUR, (k) => url('gear' + (k + M.ARMOUR), 20), () => '', (k) => showDesign(k + M.ARMOUR))]
const sowPicks = picks('p-sow', M.CROPS.length, plain(16, 'icrop'), () => '', (k) => { m.sow = k })
const findUrl = [url('staticicon', 16), url('log', 16), url('icrop2', 16), url('bone', 16)]
const cropUrl = M.CROPS.map((_, k) => url('icrop' + k, 16)), woodUrl = url('log', 16), meatUrl = url('meat', 16), hideUrl = url('hide', 16), boneUrl = url('bone', 16)
for (const [list, of] of [[ringPicks, M.RINGS], [warePicks, M.WARES], [gearPicks, M.GEAR], [sowPicks, M.CROPS]] as const) list.forEach((q, k) => q.el.setAttribute('aria-label', of[k].name))
const tabs = [...document.querySelectorAll<HTMLButtonElement>('#p-tabs button')]
tabs.forEach((el, i) => el.addEventListener('click', () => openPanel(i ? 'gear' : 'armory')))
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
  const need: [string, string, number, number][] = [...r.bars.map((n, k): [string, string, number, number] => [barUrl[k], `${M.METALS[k].name} ingots`, bars[k], n]), [gemUrl[0], 'Gems', m.gems, r.gems], [rareUrl, 'Static ore', m.rare, r.rare], [woodUrl, 'Wood', m.wood, r.wood ?? 0], [hideUrl, 'Hide', m.hide, r.hide ?? 0], [boneUrl, 'Bone', m.bone, r.bone ?? 0]]
  const key = r.name + note + need.map((q) => q[2]).join()
  if (key === costKeys[id]) return
  costKeys[id] = key
  document.querySelector(`#${id} .make-info`)!.innerHTML = `<div><b>${r.name}</b><small>${note}</small></div><p class="make-cost">${need.filter((q) => q[3]).map(([src, alt, have, n]) => `<span class="${have < n ? 'short' : ''}"><img src="${src}" alt="${alt}">${fmt(have)}/${n}</span>`).join('')}</p>`
}
/** A choice that a skill level opens: shows the level it needs until then, and can't be picked. */
function lockable(q: { el: HTMLButtonElement; note: HTMLElement }, open: boolean, lv: number, note: string, on: boolean) {
  q.note.textContent = open ? note : `Level ${lv}`
  q.el.classList.toggle('locked', !open)
  q.el.disabled = !open
  q.el.setAttribute('aria-pressed', String(on))
}
function updatePicks() {
  if (shows('drill', 'dig')) digs.forEach((q, k) => {
    const c = M.METALS[k], open = k < m.veins
    const lock = !open && !M.veinOpen(m, k)
    q.note.textContent = open ? fmt(Math.floor(m.ore[k])) : lock ? `Mining ${c.lv}` : `$${fmt(c.cash)}${c.gems ? `, ${c.gems} gems` : ''}`
    q.el.classList.toggle('locked', lock)
    q.el.setAttribute('aria-pressed', String(k === m.vein))
    q.el.disabled = !open && !M.canOpen(m, k)
  })
  if (shows('forge', 'smelt')) melts.forEach((q, k) => {
    const lock = k < m.veins && !M.metalOpen(m, k)
    q.note.textContent = k >= m.veins ? 'Not found yet' : lock ? `Smithing ${M.METALS[k].lv}` : `${m.bars[k]} of ${M.maxBars(m)}`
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
  $('p-armour').hidden = !m.butcher
  gearPicks.forEach((q, k) => { const has = m.bag.filter((i) => i.base === k).length; q.note.textContent = has ? `Have ${has}` : M.gearOpen(m, k) ? M.GEAR[k].kind : `Level ${M.GEAR[k].lv}`; q.el.classList.toggle('locked', !M.gearOpen(m, k)); q.el.classList.toggle('have', has > 0); q.el.setAttribute('aria-pressed', String(k === design)) })
  const g = M.GEAR[design], st = M.gearState(m, design), el = $('make-gear') as HTMLButtonElement
  cost('p-make', g, statText(g), m.bars)
  el.disabled = st !== 'ok'
  el.querySelector('b')!.textContent = `Make ${g.name}`
  el.querySelector('small')!.textContent = st === 'locked' ? `Needs Weaponcraft ${g.lv}` : st === 'busy' ? (m.wait === design ? 'Up next' : m.job?.keep && m.job.gear === design ? 'Being made' : 'After the piece in work') : st === 'need' ? 'Not enough materials' : 'Every one rolls its own stats'
}
let rows: { u: M.Upgrade; el: HTMLButtonElement; lvl: HTMLElement; now: HTMLElement; cost: HTMLElement }[] = []
let stats: HTMLElement[] = []
function openPanel(b: Shown) {
  shown = b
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
    el.className = 'up'
    el.innerHTML = '<b></b><em></em><small></small><span></span>'
    el.querySelector('b')!.textContent = u.name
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
  $('p-sell').hidden = !shows('drill', 'sell')
  $('p-dig').hidden = !shows('drill', 'dig')
  $('p-smelt').hidden = !shows('forge', 'smelt')
  $('p-rings').hidden = !shows('jeweler', 'rings')
  $('p-wares').hidden = !shows('armory', 'wares')
  $('p-sow').hidden = !shows('farm', 'sow')
  $('p-make').hidden = !shows('armory', 'gear')
  $('p-tabs').hidden = b !== 'armory' && b !== 'gear'
  tabs.forEach((el, i) => el.setAttribute('aria-pressed', String(b === (i ? 'gear' : 'armory'))))
  $('to-gear').hidden = b !== 'raid' || !m.armory
  focusAt = b === 'gear' ? 'armory' : !isPage(b) ? b : null
  $('p-focus').hidden = !focusAt
  $('p-perks').hidden = !focusAt
  if (focusAt) fillPerks(focusAt)
  $('p-skills').hidden = b !== 'levels' && b !== 'crew'
  $('p-lab').hidden = b !== 'research' || !m.dug.lab
  $('p-trade').hidden = b !== 'trade'
  $('p-town').hidden = b !== 'town'
  $('p-train').hidden = b !== 'yard'
  $('p-hero').hidden = b !== 'hero'
  if (b === 'hero') heroUi.open(); else heroUi.close()
  if (b === 'skills') treeUi.open(); else treeUi.close()
  $('p-dev').hidden = b !== 'dev'
  $('p-up-head').hidden = !rows.length || b === 'upgrades'
  const soon = isPage(b) && !(b === 'raid' && m.yard) && !(b === 'research' && m.dug.lab) ? SOON[b] : undefined
  $('p-raid').hidden = b !== 'raid' || !m.yard
  raidPageKey = ''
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
    head.textContent = NAME[r.u.at]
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
    view.can[q.b] = M.UPGRADES.some((u) => u.at === q.b && M.canUpgrade(m, u.id)) || (M.canFocus(m, q.b) && M.perksDue(m, q.b) > 0) || (q.b === 'drill' && !m.worm && m.money >= M.WORM.cost) || (q.b === 'drill' && m.veins < 4 && M.canOpen(m, m.veins))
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
  $('p-smeltauto').hidden = !shows('forge', 'smeltauto')
  if (focusAt) { skillRow(focusEl, focusAt); updatePerks(focusAt) }
  if (shown === 'yard') trainPicks.forEach((q, k) => { q.note.textContent = `Level ${M.statLevel(m, M.TRAINS[k])}`; q.el.setAttribute('aria-pressed', String(m.train === M.TRAINS[k])) })
  navs.find((q) => q.b === 'hero')?.el.classList.toggle('due', heroUi.fresh())
  navs.find((q) => q.b === 'research')?.el.classList.toggle('due', rooms.due())
  navs.find((q) => q.b === 'skills')?.el.classList.toggle('due', treeUi.due())
  if (shown === 'skills') treeUi.update()
  if (shown === 'research' && m.dug.lab) rooms.updateLab()
  if (shown === 'trade') rooms.updateShop()
  if (shown === 'town') rooms.updateTown()
  if (shown === 'hero') heroUi.update()
  updateRaidPage()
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
    r.lvl.textContent = `${m.up[id]}/${r.u.max}`
    r.now.textContent = `${value(m)}${max ? '' : ` → ${value({ ...m, up: { ...m.up, [id]: m.up[id] + 1 } })}`} ${unit}`
    r.cost.textContent = max ? 'Max' : `$${fmt(M.upgradeCost(m, id))}`
    r.el.disabled = !M.canUpgrade(m, id)
  }
}
// ------------------------------------------------------------------ skills and focus
/** What a new level opens, for the level-up note. */
function unlocks(at: M.Place, lv: number): string {
  const names = at === 'drill' ? M.METALS.filter((q) => q.lv === lv).map((q) => `${q.name} vein`)
    : at === 'forge' ? M.METALS.filter((q) => q.lv === lv).map((q) => `${q.name} smelting`)
      : at === 'jeweler' ? M.RINGS.filter((q) => q.lv === lv).map((q) => q.name)
        : at === 'armory' ? [...M.WARES, ...M.GEAR].filter((q) => q.lv === lv).map((q) => q.name)
          : at === 'farm' ? M.CROPS.filter((q) => q.lv === lv).map((q) => q.name) : []
  return names.length ? `: ${names.join(', ')} open` : ''
}
let focusAt: M.Place | null = null
const focusEl = $('focus-here') as HTMLButtonElement
/** Fill one skill row: level, XP to the next one, and whether it's in focus. */
function skillRow(el: HTMLElement, at: M.Place) {
  const lv = M.level(m, at), on = M.focused(m, at), top = lv >= M.MAX_LEVEL, b = el as HTMLButtonElement
  el.querySelector('b')!.textContent = M.SKILL[at]
  el.querySelector('em')!.textContent = `Level ${lv}`
  el.querySelector('small')!.textContent = top ? 'Maxed' : `${fmt(Math.floor(m.xp[at] - M.XP_AT[lv]))} / ${fmt(M.XP_AT[lv + 1] - M.XP_AT[lv])} XP, ${M.pace(m, at) >= 1 ? '' : 'slow, '}${Math.round(M.pace(m, at) * 100)}% speed`
  el.querySelector('span')!.textContent = on ? 'In focus' : M.canFocus(m, at) ? 'Focus' : 'Not built'
  ;(el.querySelector('.xpbar i') as HTMLElement).style.width = `${(M.progress(m, at) * 100).toFixed(1)}%`
  el.setAttribute('aria-pressed', String(on))
  b.disabled = !M.canFocus(m, at)
}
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
function fillPerks(at: M.Place) {
  $('p-perks').replaceChildren()
  perkEls = M.PERKS[at].map((pair, tier) => {
    const head = document.createElement('h4')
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
    head.textContent = !open ? `Perk at level ${lv}` : pick < 0 ? `Level ${lv}: pick one` : `Level ${lv}`
    if (open && pick >= 0) head.append(Object.assign(document.createElement('span'), { textContent: `Switch: $${M.repickCost(tier)}` }))
    head.classList.toggle('due', open && pick < 0)
    const far = !open && tier > 0 && !M.perkOpen(m, at, tier - 1)
    head.hidden = far
    for (const el of opts) el.hidden = far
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
  const q = g.stat, parts = [q.atk ? `+${q.atk} attack` : '', q.def ? `+${q.def} defence` : '', q.hp ? `+${q.hp} health` : '', ...Object.entries(q.attr ?? {}).map(([a, n]) => `+${n} ${M.ATTR[a as M.Attr].name}`)]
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

// ------------------------------------------------------------------ raids
let run: M.Run | null = null
let raidPageKey = ''
let ended = false
const lootText = (l: M.Loot) => [l.cash ? '$' + fmt(l.cash) : '', l.gems ? fmt(l.gems) + (l.gems === 1 ? ' gem' : ' gems') : '', l.static ? fmt(l.static) + ' static ore' : '', l.cores ? (l.cores > 1 ? l.cores + ' boss cores' : 'a boss core') : '', l.items.length ? (l.items.length > 1 ? l.items.length + ' pieces of gear' : 'a piece of gear') : '', ...l.trophies.map((n, z) => (n ? M.TROPHY[z] : ''))].filter(Boolean).join(', ')
function updateRaidPage() {
  if (shown !== 'raid' || !m.yard) return
  const h = M.hero(m), bars = m.bars.reduce((t, b) => t + b, 0)
  const key = JSON.stringify([h.power, m.raid, m.dug.beacon, bars >= M.REPAIR_BARS])
  if (key === raidPageKey) return
  raidPageKey = key
  const acts = M.abilities(h.style, h.attr).map((a) => '<dt>' + M.ABILITY[a].name + '</dt><dd>' + M.ABILITY[a].text + '</dd>').join('')
  const best = (k: number) => { const b = m.raid.best[k], n = M.ZONES[k].waves.length; return m.raid.won[k] ? 'Boss beaten ' + (m.raid.won[k] > 1 ? m.raid.won[k] + ' times' : 'once') : b > n ? 'Best: the boss' : b ? 'Best: wave ' + b : 'Not tried yet' }
  const row = (k: number, name: string, text: string, power: number, note: string) => '<div class="zone"><b>' + name + '</b><small>' + text + '</small><small class="znote"><i class="' + (h.power < power * 0.8 ? 'less' : h.power > power * 1.15 ? 'more' : '') + '">Power ' + power + '</i>' + note + '</small>' + (m.raid.broken ? '' : '<button type="button" class="up" data-raid="' + k + '"><b>Go down</b><span>Raid</span></button>') + '</div>'
  const go = m.raid.broken
    ? '<button type="button" class="up" data-repair ' + (M.canRepair(m) ? '' : 'disabled') + '><b>Repair your hero</b><small>They fell in the last raid</small><span>' + M.REPAIR_BARS + ' ingots</span></button>'
    : ''
  const next = M.ZONES.findIndex((_, k) => !M.zoneOpen(m, k))
  $('p-raid').innerHTML = go + M.ZONES.map((z, k) => (M.zoneOpen(m, k) ? row(k, z.name, z.text, z.power, best(k)) : '')).join('') +
    (M.descentOpen(m) ? row(-1, 'The descent', 'No bottom, no end. A boss every ' + M.BOSS_FLOOR + ' floors, better loot the deeper you go. Leave while you can.', M.floorArea(Math.max(1, m.raid.depth)).power, m.raid.depth ? 'Deepest: floor ' + m.raid.depth : 'Not tried yet') : '') +
    (!m.dug.beacon ? '<p class="how">' + (m.raid.clears ? 'Something deeper is calling. Build the Static beacon on the surface to find it.' : 'Beat the boss to learn where the static comes from.') + '</p>' : next > 0 ? '<p class="how">The beacon points further down. Beat ' + M.FOE[M.ZONES[next - 1].boss].name + ' to open the way.</p>' : '') +
    '<h3>Your abilities</h3><dl class="acts">' + acts + '</dl>' +
    '<p class="how">Your hero fights by themselves. Tap abilities when they glow, tap loot orbs before they fade, and when the boss winds up, tap Parry as its ring turns white. Meat heals between waves.</p>'
}
$('p-raid').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b) return
  if (b.dataset.repair !== undefined) { if (M.repair(m)) { tip('Your hero is ready again'); view.sparks(TAG.yard.x, TAG.yard.y + 60, [1, 0.8, 0.4], 20) } update(); save() }
  else if (b.dataset.raid !== undefined) startRun(+b.dataset.raid)
})
const actEls = [$('r-a0'), $('r-a1')]
function startRun(zone = 0) {
  const r = M.startRaid(m, zone)
  if (!r) return
  run = r; ended = false
  closePanel()
  document.body.classList.add('raiding')
  $('raid').hidden = false
  $('r-end').hidden = true; $('r-boons').hidden = true
  $('r-zone').textContent = r.area.name
  actEls.forEach((el, i) => { const a = M.ABILITY[r.acts[i]]; el.querySelector('b')!.textContent = a.name; el.querySelector('small')!.textContent = a.text })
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
    ? 'The loot from this run is lost. Your hero needs repair before the next raid: <b>' + M.REPAIR_BARS + ' ingots</b>.'
    : (r.endless ? 'Floors cleared: <b>' + M.floorsDone(r) + '</b>, deepest ' + m.raid.depth + '. ' : '') + (got ? 'You brought home <b>' + got + '</b>.' : 'You brought nothing home.') + (r.parries ? ' Parries: <b>' + r.parries + '</b>.' : '')
  $('r-end-items').innerHTML = loot.items.map((i) => '<div class="found t' + i.tier + '"><img alt="" src="' + url(M.iconOf(i.base), 20) + '"><div><b>' + nameOf(i) + '</b><small>' + M.TIERS[i.tier].name + ' ' + M.SLOT_NAME[M.slotOf(i)].toLowerCase() + '. ' + quirkText(i) + '</small></div></div>').join('')
  $('r-boons').hidden = true
  $('r-end').hidden = false
  save()
}
$('r-end-ok').addEventListener('click', () => {
  run = null
  $('raid').hidden = true
  document.body.classList.remove('raiding')
  view.beginRaid(null)
  update(); save()
})
$('r-leave').addEventListener('click', () => { if (run && !ended) endRun() })
$('r-auto').addEventListener('click', () => { if (run) { run.auto = !run.auto; updateRun() } })
actEls.forEach((el, i) => el.addEventListener('click', () => { if (run) { const ev: M.RaidEvent[] = []; M.cast(run, i as 0 | 1, Math.random, ev); raidEvents(ev) } }))
$('r-parry').addEventListener('click', () => { if (run) { const ev: M.RaidEvent[] = []; M.parry(run, Math.random, ev); raidEvents(ev) } })
$('r-cards').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button')
  if (!b || !run) return
  const ev: M.RaidEvent[] = []
  if (M.pickBoon(run, +b.dataset.boon!, ev)) { $('r-boons').hidden = true; raidEvents(ev) }
})
window.addEventListener('keydown', (e) => {
  if (!run || ended) return
  const ev: M.RaidEvent[] = []
  if (e.key === ' ' || e.key === 'p') { e.preventDefault(); M.parry(run, Math.random, ev) }
  else if (e.key === '1' || e.key === '2') M.cast(run, (+e.key - 1) as 0 | 1, Math.random, ev)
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
    else if (e.type === 'wave') tip(run.endless ? 'Floor ' + (e.wave + 1) : 'Wave ' + (e.wave + 1) + ' of ' + run.area.waves.length)
    else if (e.type === 'boss') { $('r-boss-name').textContent = M.FOE[run.area.boss].name; tip(M.FOE[run.area.boss].name + '. ' + run.area.tip) }
    else if (e.type === 'summon') tip('It calls for help')
    else if (e.type === 'song') tip('It starts to sing. Land an ability!')
    else if (e.type === 'hush') { const p = view.foeSpot('choir', e.x); rise('Silenced', p.x, p.y - 26, 'parry') }
    else if (e.type === 'shell') { const p = view.foeSpot('lattice', e.x); rise(e.up ? 'Shell up' : 'Cracked!', p.x, p.y - 26, e.up ? 'hurt' : 'parry') }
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
  if (boss) ($('r-boss').querySelector('i') as HTMLElement).style.width = pct(boss.hp / boss.max)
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
    ['', 'Open every vein', () => { m.veins = M.METALS.length }], ['', 'Max every upgrade', () => { for (const u of M.UPGRADES) m.up[u.id] = u.max }],
    ['', 'One of each design', () => { M.GEAR.forEach((_, g) => { m.own[g]++; M.stow(m, M.craftItem(m, g, Math.random)) }) }], ['', '10 random drops', () => { for (let i = 0; i < 10; i++) M.stow(m, M.dropItem(m, 1 + Math.floor(Math.random() * 6), 2, Math.random)) }], ['', '+500 scrap', () => { m.scrap += 500 }], ['', '+5 boss cores', () => { m.raid.cores += 5 }], ['Hero', 'Combat stats to 30', () => { for (const s of M.STATS) m.cxp[s] = Math.max(m.cxp[s], M.XP_AT[30]) }], ['', 'Combat stats to 10', () => { for (const s of M.STATS) m.cxp[s] = Math.max(m.cxp[s], M.XP_AT[10]) }], ['Raid', 'Repair hero', () => { m.raid.broken = false }], ['', 'Start a raid', () => { m.yard = true; m.raid.broken = false; startRun() }], ['', '+1 of each rare find', () => { m.finds = m.finds.map((n) => n + 1) }], ['', 'Hire the worm', () => { if (!m.worm) { m.money += M.WORM.cost; M.hireWorm(m) } }],
    ['Skills', '+1 level in focus', () => { const l = M.level(m, m.focus); m.xp[m.focus] = M.XP_AT[Math.min(M.MAX_LEVEL, l + 1)] }],
    ['', '+10 levels in focus', () => { const l = M.level(m, m.focus); m.xp[m.focus] = M.XP_AT[Math.min(M.MAX_LEVEL, l + 10)] }],
    ['', 'Every skill to 50', () => { for (const p of M.PLACES) m.xp[p] = Math.max(m.xp[p], M.XP_AT[50]) }], ['', 'Skills back to 1', () => { for (const p of M.PLACES) m.xp[p] = 0 }],
    ['Below', 'Dig every room', () => { for (const r of M.ROOMS) { if (!m.dug[r]) view.digOut(r); m.dug[r] = true } if (!m.offers.length) M.restock(m); view.setBuilt(m) }], ['', 'Finish the project', () => { if (m.project) m.project.left = 1 }], ['', 'Look below', () => { view.lookAt('below') }],
    ['Raids', 'Open every zone', () => { m.raid.won = m.raid.won.map((n) => Math.max(1, n)); m.raid.clears = Math.max(1, m.raid.clears); m.dug.beacon = true }], ['', '+1 of each trophy', () => { m.raid.trophies = m.raid.trophies.map((n) => n + 1) }], ['', 'Next house', () => { if (m.dug.town && m.houses < M.HOUSES.length) { m.houses++; M.refit(m); view.raiseHouse(m.houses - 1) } }],
    ['Time', 'Skip 10 minutes', () => { M.run(m, 600) }], ['', 'Skip 1 hour', () => { M.run(m, 3600) }],
    ['', 'Away for 8 hours', () => { const r = M.offline(m, 8 * 3600); tip(`8 h away: ${fmt(r.ore)} ore, $${fmt(r.money)}, +${r.levels} levels`) }],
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
const navs = (Object.keys(PAGES) as Page[]).filter((b) => (b !== 'dev' || DEV) && b !== 'crew' && b !== 'trade' && b !== 'town').map((b) => {
  const el = document.createElement('button')
  el.type = 'button'
  el.setAttribute('aria-label', PAGES[b][0])
  el.style.setProperty('--c', PAGES[b][1])
  el.style.setProperty('--i', `var(--nav-${b})`)
  el.innerHTML = '<i class="nico"></i><i class="dot"></i><small></small>'
  el.querySelector('small')!.textContent = PAGES[b][0]
  el.addEventListener('click', () => (shown === b ? closePanel() : openPanel(b)))
  $('nav').append(el)
  return { b, el }
})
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
  el.innerHTML = `<b>${INFO[b].name}</b><small>${INFO[b].text}</small><span><img src="${gemUrl[0]}" alt="Gems"><i></i>${M.BUILD_COST[b].bars ? `<img src="${barUrl[0]}" alt="Ingots"><i></i>` : ''}${M.BUILD_COST[b].wood ? `<img src="${woodUrl}" alt="Wood"><i></i>` : ''}</span>`
  el.addEventListener('click', () => build(b))
  $('cards').append(el)
  return { b, el, cost: [...el.querySelectorAll('i')] }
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
  if (!M.digRoom(m, r)) { view.lookAt(r); return }
  view.setBuilt(m)
  view.digOut(r)
  view.lookAt(r)
  tip(`${M.ROOM[r].name}: ${r === 'crew' ? 'two buildings can be in focus now' : r === 'lab' ? 'pick a project on the Research page' : r === 'trade' ? 'tap the room to see what they sell' : r === 'town' ? 'tap it to build houses' : 'the descent is open on the Raid page'}`)
  if (isPage(shown)) openPanel(shown)
  update(); save()
}
function openRoom(r: M.Room) { if (m.dug[r]) openPanel(r === 'lab' ? 'research' : r === 'beacon' ? 'raid' : r); else digRoom(r) }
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
  float(`+${fmt(got.ore)}`, x + (Math.random() - 0.5) * 34, y - 16, true)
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
    c.cost.forEach((el, i) => { el.textContent = price[i] })
  }
  for (const c of roomCards) {
    c.el.hidden = !M.roomOffered(m, c.r)
    if (c.el.hidden) continue
    const ok = M.canPay(m, M.ROOM[c.r].cost), text = priceText(m, M.ROOM[c.r].cost)
    c.el.classList.toggle('poor', !ok)
    if (text !== c.key) { c.key = text; c.cost.innerHTML = text }
  }
  const say = m.gemsFound === 0 && m.field.length ? 'Gem found. Tap it!'
    : m.forge && m.st.smelted < 3 && m.focus === 'drill' ? 'Buildings out of focus run slowly. Open one to focus it' : ''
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
    if (e.type === 'wood') { rise(`+${e.n}`, e.x, -40); view.sparks(e.x, -14, [0.7, 1, 0.35], 14); view.ping('forester') }
    else if (e.type === 'crop') { rise(`+${e.n}`, e.x, -30); view.sparks(e.x, -14, [0.5, 0.65, 1], 12); view.ping('farm') }
    else if (e.type === 'meat') { rise(`+${e.n}`, PLACE.butcher.x + 74, -40); view.sparks(PLACE.butcher.x + 74, -18, [1, 0.35, 0.4], 18); view.ping('butcher') }
  }
}
function rise(text: string, x: number, y: number, cls: boolean | string = true) {
  const p = view.toScreen(x, y)
  if (p.x > 0 && p.x < innerWidth) float(text, p.x, p.y, cls)
}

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
  for (const b of M.BUILDINGS) { const q = PLACE[b]; if ((m[b] || M.offered(m, b)) && p.x > q.x && p.x < q.x + q.w && p.y > -q.h && p.y < 0) return () => about(b) }
  for (const r of M.ROOMS) { const q = ROOM_AT[r]; if ((m.dug[r] || M.roomOffered(m, r)) && p.x > q.x && p.x < q.x + q.w && p.y > q.y - q.h && p.y < q.y) return () => openRoom(r) }
  if (view.onDrill(p.x, p.y, slack)) return () => drill(x, y)
  return null
}

// ------------------------------------------------------------------ drag, pinch, wheel
const down = new Map<number, { x: number; y: number }>()
let moved = 0
let pinched = false
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return
  canvas.setPointerCapture(e.pointerId)
  if (!down.size) { moved = 0; pinched = false }
  down.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (down.size > 1) pinched = true
})
canvas.addEventListener('pointermove', (e) => {
  const p = down.get(e.pointerId)
  if (!p) { canvas.style.cursor = run ? (orbAt(e.clientX, e.clientY, false) ? 'pointer' : 'default') : target(e.clientX, e.clientY, false) ? 'pointer' : 'grab'; return }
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
  if (!down.delete(e.pointerId)) return
  if (run) { if (e.type === 'pointerup' && !down.size) raidTap(e.clientX, e.clientY, e.pointerType !== 'mouse'); return }
  if (e.type === 'pointerup' && !down.size && !pinched && moved <= 7) {
    target(e.clientX, e.clientY, e.pointerType !== 'mouse')?.()
  }
}
canvas.addEventListener('pointerup', up)
canvas.addEventListener('pointercancel', up)
canvas.addEventListener('wheel', (e) => {
  e.preventDefault()
  if (run) return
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
let clock = savedAt ?? Date.now()
let uiT = 0
let saveT = 5
function frame(t: number) {
  requestAnimationFrame(frame) // first, so one bad frame can't stop the game
  const now = Date.now()
  const real = Math.max(0, (now - clock) / 1000) // true time passed, also while the tab slept
  clock = now
  if (real > 2) {
    const r = M.offline(m, real)
    if (real > 120) {
      $('away-text').innerHTML = `Everything ran at ${Math.round(M.awaySpeed(m) * 100)}% speed for <b>${fmtTime(r.seconds)}</b>. The drill dug <b>${fmt(Math.floor(r.ore))} ore</b>${r.rare ? ` and <b>${fmt(r.rare)} static ore</b>` : ''}.${r.money ? ` The shops sold <b>$${fmt(r.money)}</b> worth.` : ''}${r.levels ? ` ${M.SKILL[m.focus]} went up <b>${r.levels} level${r.levels > 1 ? 's' : ''}</b>.` : ''}`
      $('away').hidden = false
    }
  } else {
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
  view.draw(dt, m)
  placeSpots()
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
update()
requestAnimationFrame(frame)

;(window as unknown as { deepStatic: unknown }).deepStatic = { m, M, view, collect, build, openPanel, update, raid: { start: startRun, step: stepRun, get run() { return run } } }
