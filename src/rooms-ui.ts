// Pages for the town below: the research lab and the deep traders.
import * as M from './core/mine'
import { fmt, fmtTime } from './format'
import { nameOf, quirkText } from './hero-ui'

interface Deps { m: M.Mine; url: (name: string, size: number) => string; bar: (k: number) => string; changed: () => void; tip: (t: string) => void; sparks: (r: M.Room) => void; raise: (k: number) => void }
/** Icons for prices, by name; filled in when the pages are set up. */
const PRICE_ICON: Record<string, string> = {}
/** Where to get what a price asks for. */
const SOURCE: Record<string, string> = { gems: 'come up with the ore from the drill', ingots: 'are made in the forge', wood: 'comes from the forester', 'static ore': 'is a rare find of the drill', 'boss cores': 'drop when you beat the boss of a raid' }
const bitsOf = (m: M.Mine, p: M.Price) => ([['$', m.money, p.cash ?? 0], ['gems', m.gems, p.gems ?? 0], ['ingots', M.allBars(m), p.bars ?? 0], ['wood', m.wood, p.wood ?? 0], ['static ore', m.rare, p.rare ?? 0], ['boss cores', m.raid.cores, p.cores ?? 0]] as [name: string, have: number, need: number][]).filter((q) => q[2])
/** What is missing for a price, and where it comes from. */
export function missing(m: M.Mine, p: M.Price): string {
  const short = bitsOf(m, p).filter(([, have, n]) => have < n), first = short.find(([name]) => name !== '$')
  if (!first) return short.length ? `You need $${fmt(short[0][2])}` : ''
  return `${first[0][0].toUpperCase()}${first[0].slice(1)} ${SOURCE[first[0]]}. You have ${fmt(first[1])} of ${fmt(first[2])}`
}
/** A price as icons with amounts and names; what is missing is marked and shows how much you have. */
export function priceText(m: M.Mine, p: M.Price): string {
  return bitsOf(m, p).map(([name, have, n]) => `<i class="chip${have < n ? ' short' : ''}">${name === '$' ? `$${fmt(n)}` : `<img alt="" src="${PRICE_ICON[name]}">${have < n ? `${fmt(have)}/` : ''}${fmt(n)} ${name === 'boss cores' && n === 1 ? 'boss core' : name}`}</i>`).join('')
}
export function roomPages(d: Deps) {
  Object.assign(PRICE_ICON, { gems: d.url('gem0', 16), ingots: d.bar(1), wood: d.url('log', 16), 'static ore': d.url('staticicon', 16), 'boss cores': d.url('core', 16) })
  const { m } = d, lab = document.getElementById('p-lab')!, shop = document.getElementById('p-trade')!, town = document.getElementById('p-town')!
  let labKey = '', shopKey = '', townKey = ''
  const effects = (p: { fx: M.Project['fx'] }) => Object.entries(p.fx).map(([f, n]) => M.fxText(f as M.FxId, n)).join('. ')
  const mins = (n: number) => (n < 60 ? `${n} min` : `${+(n / 60).toFixed(1)} h`)
  function updateLab() {
    const now = JSON.stringify([m.done, M.mod(m, 'lab'), m.project?.id, M.PROJECTS.map((p) => M.projectState(m, p) + priceText(m, p.cost))])
    if (now !== labKey) {
      labKey = now
      const open = M.PROJECTS.filter((p) => ['ok', 'need', 'wait'].includes(M.projectState(m, p))), locked = M.PROJECTS.filter((p) => M.projectState(m, p) === 'locked'), done = M.PROJECTS.filter((p) => m.done.includes(p.id)), on = m.project && M.projectOf(m.project.id)!
      lab.innerHTML = (on ? `<h3>Working on</h3><div class="up skill busy"><b>${on.name}</b><em></em><small>${effects(on)}</small><i class="xpbar"><i></i></i></div>` : '<p class="hero-none">The lab is idle. Pick a project.</p>') +
        (open.length ? `<h3>Projects</h3>${open.map((p) => `<button type="button" class="up proj" data-id="${p.id}" ${M.projectState(m, p) === 'ok' ? '' : 'disabled'}><b>${p.name}</b><em>${mins(Math.ceil(p.minutes / (1 + M.mod(m, 'lab'))))}</em><small>${effects(p)}</small><small class="cost">${priceText(m, p.cost)}</small></button>`).join('')}` : '') +
        (locked.length ? `<h3>Later</h3><ul class="sums">${locked.map((p) => `<li>${p.name}, after ${M.projectOf(p.after!)!.name}</li>`).join('')}</ul>` : '') +
        (done.length ? `<h3>Done</h3><ul class="sums">${done.map((p) => `<li><b>${p.name}</b> ${effects(p)}</li>`).join('')}</ul>` : '')
    }
    if (m.project) {
      const whole = M.projectOf(m.project.id)!.minutes * 60
      lab.querySelector('.busy em')!.textContent = `${fmtTime(Math.ceil(m.project.left / (1 + M.mod(m, 'lab'))))} left`
      lab.querySelector<HTMLElement>('.busy .xpbar i')!.style.width = `${((1 - m.project.left / whole) * 100).toFixed(1)}%`
    }
  }
  const label = (o: M.Offer): [string, string, string] => o.item ? [nameOf(o.item), M.iconOf(o.item.base), `${M.TIERS[o.item.tier].name} ${M.SLOT_NAME[M.slotOf(o.item)].toLowerCase()}, level ${o.item.lv}`]
    : o.kind === 'cores' ? ['Boss core', 'core', 'For the skill tree and the beacon'] : o.kind === 'rare' ? [`${o.n} static ore`, 'staticicon', 'For quirks and research'] : o.kind === 'gems' ? [`${o.n} gems`, 'gem0', 'Cut from deep rock'] : [`${o.n} ${M.METALS[o.metal ?? 0].name} ingots`, 'bar', 'Already smelted']
  function statLine(i: M.Item) {
    const s = M.statsOf(i), on = M.inSlot(m, M.slotOf(i)), diff = M.worth(i) - (on ? M.worth(on) : 0)
    return [s.atk ? `${s.atk} attack` : '', s.def ? `${s.def} defence` : '', s.hp ? `${s.hp} health` : '', ...M.ATTRS.map((a) => (s.attr[a] ? `${s.attr[a]} ${M.ATTR[a].name}` : ''))].filter(Boolean).join(', ') + `. ${quirkText(i)}.` + (on ? ` <i class="${diff > 0 ? 'more' : 'less'}">${diff > 0 ? 'Better' : 'Weaker'} than what you wear</i>` : '')
  }
  function updateShop() {
    const now = JSON.stringify([m.offers.map((o, k) => [o.price, o.sold, M.canBuy(m, k)]), M.findsWorth(m), m.scrap, m.money >= M.HURRY_COST, m.worn])
    if (now !== shopKey) {
      shopKey = now
      shop.innerHTML = `<h3>For sale <span class="due-in"></span></h3>${m.offers.map((o, k) => { const [name, icon, note] = label(o); return `<button type="button" class="up offer ${o.item ? `t${o.item.tier}` : ''}" data-buy="${k}" ${M.canBuy(m, k) ? '' : 'disabled'}><img alt="" src="${o.kind === 'bars' ? d.bar(o.metal ?? 0) : d.url(icon, o.item ? 20 : 16)}"><b>${name}</b><em class="price">${o.sold ? 'Sold' : `$${fmt(o.price)}`}</em><small>${note}</small>${o.item && !o.sold ? `<small class="cost">${statLine(o.item)}</small>` : ''}</button>` }).join('')}
        <button type="button" class="up sell" data-do="hurry" ${m.money >= M.HURRY_COST ? '' : 'disabled'}><b>Send for new stock</b><em></em><small>Right away</small><span>$${fmt(M.HURRY_COST)}</span></button>
        <h3>They buy</h3><button type="button" class="up sell" data-do="finds" ${M.findsWorth(m) ? '' : 'disabled'}><b>Rare finds</b><em>${m.finds.reduce((a, n) => a + n, 0)}</em><small>Twice what the surface pays</small><span>$${fmt(M.findsWorth(m))}</span></button>
        <button type="button" class="up sell" data-do="scrap" ${m.scrap ? '' : 'disabled'}><b>Scrap</b><em>${fmt(m.scrap)}</em><small>All of it</small><span>$${fmt(m.scrap * M.SCRAP_PRICE)}</span></button>`
    }
    shop.querySelector('.due-in')!.textContent = `New in ${fmtTime(Math.max(1, Math.ceil(m.restock)))}`
  }
  function updateTown() {
    const next = M.HOUSES[m.houses], now = JSON.stringify([m.houses, M.canHouse(m), next && priceText(m, next.cost)])
    if (now === townKey) return
    townKey = now
    town.innerHTML = (next ? `<h3>Next house</h3><button type="button" class="up proj build" ${M.canHouse(m) ? '' : 'disabled'}><b>${next.name}</b><em class="price">Build</em><small>${effects(next)}</small><small class="cost">${priceText(m, next.cost)}</small></button>` : '<p class="hero-none">Every house stands. The cave has never been this loud.</p>') +
      (m.houses ? `<h3>Built</h3><ul class="sums">${M.HOUSES.slice(0, m.houses).map((h) => `<li><b>${h.name}</b> ${effects(h)}</li>`).join('')}</ul>` : '') +
      (M.HOUSES.length > m.houses + 1 ? `<h3>Later</h3><ul class="sums">${M.HOUSES.slice(m.houses + 1).map((h) => `<li>${h.name}</li>`).join('')}</ul>` : '')
  }
  town.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest('.build')) return
    const h = M.buildHouse(m)
    if (h) { d.raise(m.houses - 1); d.tip(`${h.name} built`); d.changed() }
  })
  lab.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button')
    if (b?.dataset.id && M.research(m, b.dataset.id)) { d.sparks('lab'); d.changed() }
  })
  shop.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button'), q = b?.dataset
    if (!b || !q) return
    if (q.buy) { const o = m.offers[+q.buy]; if (!M.buyOffer(m, +q.buy)) return; d.tip(`Bought: ${label(o)[0]}`); d.sparks('trade') }
    else if (q.do === 'hurry') M.hurry(m)
    else if (q.do === 'finds') d.tip(`+$${fmt(M.tradeFinds(m))}`)
    else if (q.do === 'scrap') d.tip(`+$${fmt(M.tradeScrap(m))}`)
    d.changed()
  })
  return { updateLab, updateShop, updateTown, due: () => m.dug.lab && !m.project && M.PROJECTS.some((p) => M.projectState(m, p) === 'ok') }
}
