// The Hero page: a gear tab (what is worn, the bag, and the workbench) and a stats tab (training, paths).
import * as M from './core/mine'
import { fmt } from './format'
import { look, tintOf } from './render'
import { priceText } from './rooms-ui'

export interface HeroDeps {
  m: M.Mine
  url: (name: string, size: number) => string
  sprite: (g: CanvasRenderingContext2D, name: string, x: number, y: number, k: number, tint?: number[]) => void
  sparks: (c: [number, number, number], n: number) => void
  changed: () => void
  tip: (text: string) => void
}
const pc = (n: number) => `${n < 0.02 ? (n * 100).toFixed(1) : Math.round(n * 100)}%`
export const nameOf = (i: M.Item) => `${M.baseOf(i.base)!.name}${i.plus ? ` +${i.plus}` : ''}`
export const quirkText = (i: M.Item) => M.quirksOf(i).map(([q, n]) => M.QUIRK[q].text(pc(n))).join('. ')

export function heroPage(d: HeroDeps) {
  const { m } = d, el = document.getElementById('p-hero')!
  let tab: 'gear' | 'legends' | 'stats' = 'gear', slot: M.Slot | null = null, picked: number | null = null, key = ''
  const seen = new Set(m.bag.map((i) => i.id))

  function portrait(): string {
    const c = document.createElement('canvas'), k = 4, w = m.worn, style = M.hero(m).style
    c.width = 20 * k; c.height = 22 * k
    const g = c.getContext('2d')!
    g.imageSmoothingEnabled = false
    const wear: [M.Slot | null, string][] = [['cape', 'hcape'], [null, 'hero0'], ['legs', 'hlegs'], ['boots', 'hboots'], ['chest', 'hchest'], ['helmet', 'hhelmet'], ['accessory', 'haccessory'], ['trinket', 'htrinket'], ['gloves', 'hgloves0'], ['ring', 'hring0'], ['weapon', 'hw' + style + '0']]
    for (const [slot, n] of wear) if (!slot || w[slot] >= 0) d.sprite(g, (slot && look(M.inSlot(m, slot)) >= 10 ? 'x' : '') + n, -3 * k, -2 * k, k, slot ? tintOf(look(M.inSlot(m, slot))) : undefined)
    return c.toDataURL()
  }
  const icon = (i: M.Item) => d.url(M.iconOf(i.base), 20)
  const cell = (i: M.Item, attrs: string, on: boolean) => `<button type="button" class="item t${i.tier}" ${attrs} aria-pressed="${on}" aria-label="${M.TIERS[i.tier].name} ${nameOf(i)}"><img alt="" src="${icon(i)}">${i.plus ? `<b>+${i.plus}</b>` : ''}${i.keep ? '<i class="kept"></i>' : ''}${seen.has(i.id) ? '' : '<i class="new"></i>'}</button>`
  /** A stat line, with the difference to what is worn in that slot. */
  function lines(i: M.Item): string {
    const s = M.statsOf(i), on = M.inSlot(m, M.slotOf(i)), w = on && on !== i ? M.statsOf(on) : null, other = !!w || (!on && !M.isWorn(m, i))
    const row = (name: string, a: number, b: number) => (a || b ? `<dt>${name}</dt><dd>${a}${other && a !== b ? `<em class="${a > b ? 'more' : 'less'}">${a > b ? '+' : ''}${a - b}</em>` : ''}</dd>` : '')
    return `<dl class="istats">${row('Attack', s.atk, w?.atk ?? 0)}${row('Defence', s.def, w?.def ?? 0)}${row('Health', s.hp, w?.hp ?? 0)}${M.ATTRS.map((a) => row(M.ATTR[a].name, s.attr[a] ?? 0, w?.attr[a] ?? 0)).join('')}${M.WARDS.map((a) => row(`${M.WARD_NAME[a]} ward`, s.ward[a] ?? 0, w?.ward[a] ?? 0)).join('')}</dl>`
  }
  const price = (parts: [string, number, number][]) => parts.map(([name, have, n]) => `<i class="${have < n ? 'short' : ''}">${name === '$' ? `$${fmt(n)}` : `${fmt(n)} ${name}`}</i>`).join(', ')
  function card(i: M.Item): string {
    const on = M.isWorn(m, i), b = M.baseOf(i.base)!, up = M.plusCost(i), re = M.rerollCost(i), odds = M.plusOdds(m, i), bars = M.allBars(m), fine = M.refineCost(i), can = on || M.canWear(m, i), powers = Object.entries(M.powerOf(i)) as [M.FxId, number][]
    return `<div class="icard t${i.tier}"><header><img alt="" src="${icon(i)}"><div><b>${nameOf(i)}</b><small>${M.TIERS[i.tier].name} ${M.SLOT_NAME[M.slotOf(i)].toLowerCase()}, level ${i.lv}${b.stat.style ? `, ${M.STAT_NAME[b.stat.style].toLowerCase()}` : ''}</small></div></header>${lines(i)}
      ${M.legendOf(i.base) ? `<p class="quirk"><b>Legendary</b> ${M.LEGEND_TEXT[M.legendOf(i.base)!.id]}</p>` : ''}${powers.length ? `<p class="quirk power">${powers.map(([f, n]) => M.fxText(f, n)).join('. ')}</p>` : ''}${M.quirksOf(i).map(([q, n]) => `<p class="quirk"><b>${M.QUIRK[q].name}</b> ${M.QUIRK[q].text(pc(n))}</p>`).join('')}${setText(i)}
      <div class="ibtns"><button type="button" class="up" data-do="${on ? 'off' : 'wear'}" ${can ? '' : 'disabled'}><b>${on ? 'Take off' : can ? 'Wear' : `Needs combat level ${M.needLevel(i)}`}</b></button><button type="button" class="up sell" data-do="keep" aria-pressed="${i.keep}"><b>${i.keep ? 'Kept' : 'Keep'}</b></button></div>
      ${m.armory ? `<button type="button" class="up sell" data-do="plus" ${M.canPlus(m, i) ? '' : 'disabled'}><b>${i.plus >= M.MAX_PLUS ? 'Fully upgraded' : `Upgrade to +${i.plus + 1}`}</b><em>${i.plus >= M.MAX_PLUS || odds >= 1 ? '' : `${Math.round(odds * 100)}% chance`}</em><small>${i.plus >= M.MAX_PLUS ? 'As good as it gets' : price([['scrap', m.scrap, up.scrap], [up.bars > 1 ? 'ingots' : 'ingot', bars, up.bars], ['$', m.money, up.cash], ...(up.cores ? [[up.cores > 1 ? 'boss cores' : 'boss core', m.raid.cores, up.cores] as [string, number, number]] : [])])}</small></button>
      ${i.base < M.LEGEND_BASE && i.tier < 4 && m.raid.clears ? `<button type="button" class="up sell" data-do="refine" ${M.canRefine(m, i) ? '' : 'disabled'}><b>Refine to ${M.TIERS[i.tier + 1].name.toLowerCase()}</b><small>${price([['$', m.money, fine.cash], ['gems', m.gems, fine.gems], ['static ore', m.rare, fine.rare], ...(fine.cores ? [['boss cores', m.raid.cores, fine.cores] as [string, number, number]] : [])])}</small></button>` : ''}
      <button type="button" class="up sell" data-do="reroll" ${M.canReroll(m, i) ? '' : 'disabled'}><b>New quirk</b><small>${price([['scrap', m.scrap, re.scrap], ['static ore', m.rare, re.rare]])}</small></button>` : ''}
      <button type="button" class="up sell" data-do="break" ${on || i.keep ? 'disabled' : ''}><b>Break down</b><small>${on ? 'Take it off first' : i.keep ? 'Marked to keep' : `Gives ${fmt(M.scrapOf(m, i))} scrap`}</small></button></div>`
  }
  /** The set a piece belongs to, and which of its bonuses are on. */
  function setText(i: M.Item): string {
    const s = M.setOf(i.base)
    if (!s) return ''
    const n = M.setCount(s, M.worn(m)), say = (fx: M.GearSet['two']) => Object.entries(fx).map(([f, v]) => M.fxText(f as M.FxId, v)).join('. ')
    return `<p class="quirk set"><b>${s.name} set</b> ${n} of ${s.bases.length} worn: ${s.bases.map((b) => M.baseOf(b)!.name).join(', ')}<span class="${n > 1 ? 'on' : ''}">2 worn: ${say(s.two)}</span><span class="${n >= s.bases.length ? 'on' : ''}">${s.bases.length} worn: ${say(s.three)}</span></p>`
  }
  /** One legendary for each path: what it does, and what it takes. */
  function legendTab(): string {
    const order = (z: number) => M.ROUTE.indexOf(z), next = M.nextZone(m), far = next < 0 ? 99 : order(next), list = M.LEGENDS.map((l, k) => ({ l, k })).sort((a, b) => order(a.l.boss) - order(b.l.boss)), hid = list.filter((q) => order(q.l.boss) > far).length
    return `<p class="hero-none">Each takes a trophy from a boss, a part from a skilled building, and materials. Bosses very rarely drop one whole.</p><div class="legends">${list.map(({ l, k }) => {
      const known = order(l.boss) <= far, lv = M.level(m, l.at), has = m.raid.trophies[l.boss], own = m.bag.some((i) => i.base === M.LEGEND_BASE + k)
      const need = (ok: boolean, text: string) => `<i class="${ok ? 'more' : 'less'}">${text}</i>`
      return known ? `<button type="button" class="up offer t4" data-legend="${k}" ${M.legendReady(m, l) ? '' : 'disabled'}><img alt="" src="${d.url('legend' + k, 20)}"><b>${l.name}</b><em>${own ? 'Have one' : M.legendReady(m, l) ? 'Make' : ''}</em><small>${M.SLOT_NAME[l.stat.slot]}, ${M.ATTR[l.path].name}</small><small class="cost"><span class="what">${M.LEGEND_TEXT[l.id]}</span>${need(has > 0, `${M.TROPHY[l.boss]}, from ${M.FOE[M.ZONES[l.boss].boss].name}`)}${need(lv >= l.lv, `${l.part}, needs ${M.SKILL[l.at]} ${l.lv}`)}<span>${priceText(m, l.cost)}</span></small></button>`
        : ''
    }).join('')}</div>${hid ? `<p class="hidden-one">${hid} more from further down</p>` : ''}`
  }
  function gearTab(): string {
    const h = M.hero(m), half = [M.SLOTS.slice(0, 5), M.SLOTS.slice(5)], sel = picked === null ? undefined : M.find(m, picked), none = d.url('slotempty', 20)
    const side = (list: M.Slot[]) => `<div class="side">${list.map((s) => { const i = M.inSlot(m, s); return i ? cell(i, `data-slot="${s}" title="${M.SLOT_NAME[s]}"`, slot === s) : `<button type="button" class="item empty" data-slot="${s}" aria-pressed="${slot === s}" aria-label="${M.SLOT_NAME[s]}: empty" title="${M.SLOT_NAME[s]}"><img alt="" src="${none}"></button>` }).join('')}</div>`
    const bag = m.bag.filter((i) => (!slot || M.slotOf(i) === slot) && !M.isWorn(m, i)).sort((a, b) => b.tier - a.tier || M.worth(b) - M.worth(a))
    const spares = [0, 1].map((t) => M.spare(m, t).filter((i) => i.tier === t).length)
    const make = slot && M.GEAR.find((g) => g.stat.slot === slot)
    return `<div class="cols"><div><div class="doll">${side(half[0])}<div class="me"><img alt="" src="${portrait()}"><b>${h.title}</b><small>Power ${fmt(h.power)}</small><dl><dt>Attack</dt><dd>${h.atk}</dd><dt>Defence</dt><dd>${h.def}</dd><dt>Health</dt><dd>${h.hp}</dd>${M.WARDS.filter((w) => h.wards[w]).map((w) => `<dt>${M.WARD_NAME[w]} ward</dt><dd>${h.wards[w]}</dd>`).join('')}</dl></div>${side(half[1])}</div>
      ${sel ? card(sel) : slot && !M.inSlot(m, slot) && !bag.length ? `<p class="hero-none">Nothing for this slot yet. ${make ? `The weaponsmith can make the ${make.name}, and the Static drop gear in raids.` : 'The Static drop gear in raids.'}</p>` : ''}
      </div><div><h3>${slot ? M.SLOT_NAME[slot] : 'Bag'} <span>${slot ? '<button type="button" class="link" data-all="1">Show all</button>' : `${m.bag.length} of ${M.BAG}`}</span></h3>
      ${bag.length ? `<div class="bag">${bag.map((i) => cell(i, `data-item="${i.id}"`, picked === i.id)).join('')}</div>` : `<p class="hero-none">${slot ? 'Nothing else here for this slot.' : 'Empty. Win raids or make gear at the weaponsmith.'}</p>`}
      ${M.strongest(m).some(Boolean) ? '<button type="button" class="up sell best" data-best="1"><b>Wear the strongest</b><small>By power. Wards and sets are up to you</small></button>' : ''}<div class="scrap"><small>Scrap</small><b>${fmt(m.scrap)}</b>${spares[0] ? `<button type="button" class="link" data-junk="0">Break ${spares[0]} common</button>` : ''}${spares[1] ? `<button type="button" class="link" data-junk="1">Break ${spares[0] + spares[1]} up to uncommon</button>` : ''}</div></div></div>`
  }
  function statsTab(): string {
    const h = M.hero(m)
    const rows = M.STATS.map((s) => `<button type="button" class="up skill" ${s === 'health' ? 'disabled' : `data-train="${s}"`} aria-pressed="${m.train === s}"><b>${M.STAT_NAME[s]}</b><em>Level ${M.statLevel(m, s)}</em><small>${s === 'health' ? 'Grows with every stat' : m.train === s ? 'Training at the yard' : 'Tap to train this'}</small><span>${s === 'health' ? '' : m.train === s ? 'Training' : 'Train'}</span><i class="xpbar"><i data-stat="${s}"></i></i></button>`).join('')
    const paths = M.ATTRS.map((a) => `<dt>${M.ATTR[a].name} ${h.attr[a]}</dt><dd>${M.ATTR[a].from.map((p) => M.SKILL[p]).join(' + ')}: ${M.ATTR[a].text}</dd>`).join('')
    const sums = (Object.entries(M.mods(m)) as [M.FxId, number][]).filter(([q]) => !q.startsWith('at-') && !q.startsWith('w-') && !['atk', 'def', 'hp', 'hpp', ...M.ATTRS].includes(q))
    return `<div class="cols half"><div><dl class="hsum"><dt>Class</dt><dd>${h.title}</dd>${M.CLASS_FX[h.title] ? `<dt>In raids</dt><dd>${Object.entries(M.CLASS_FX[h.title]).map(([f, v]) => M.fxText(f as M.FxId, v!)).join('. ')}</dd>` : ''}<dt>Power</dt><dd>${fmt(h.power)}</dd><dt>Combat level</dt><dd>${fmt(M.combatLevel(m))}</dd><dt>Attack</dt><dd>${h.atk} (${M.STAT_NAME[h.style]})</dd><dt>Defence</dt><dd>${h.def}</dd><dt>Health</dt><dd>${h.hp}</dd>${M.WARDS.map((w) => `<dt>${M.WARD_NAME[w]} ward</dt><dd>${h.wards[w]}</dd>`).join('')}</dl>
      <h3>Combat</h3>${rows}</div><div><h3>Paths</h3><dl class="hero-paths">${paths}</dl>${sums.length ? `<h3>From gear and the skill tree</h3><ul class="sums">${sums.map(([q, n]) => `<li>${M.fxText(q, n)}</li>`).join('')}</ul>` : ''}</div></div>`
  }
  const body = () => {
    if (picked !== null && !M.find(m, picked)) picked = null
    el.innerHTML = `<nav class="tabs"><button type="button" data-tab="gear" aria-pressed="${tab === 'gear'}">Gear</button>${m.raid.clears ? `<button type="button" data-tab="legends" aria-pressed="${tab === 'legends'}">Legendaries</button>` : ''}<button type="button" data-tab="stats" aria-pressed="${tab === 'stats'}">Stats</button></nav>${tab === 'gear' ? gearTab() : tab === 'legends' ? legendTab() : statsTab()}`
  }
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button')
    if (!b || b.disabled) return
    const q = b.dataset, i = picked === null ? undefined : M.find(m, picked)
    if (q.tab) { tab = q.tab as typeof tab; document.getElementById('panel')!.scrollTop = 0 }
    else if (q.legend) { const l = M.makeLegend(m, +q.legend); if (!l) return; d.tip(`${nameOf(l)} is made`); d.sparks([1.2, 0.7, 0.2], 60); tab = 'gear'; slot = M.slotOf(l); picked = l.id }
    else if (q.train) m.train = q.train as M.Train
    else if (q.slot) { const s = q.slot as M.Slot; slot = slot === s ? null : s; picked = slot ? (M.inSlot(m, s)?.id ?? null) : null }
    else if (q.item) { picked = picked === +q.item ? null : +q.item; seen.add(+q.item) }
    else if (q.all) { slot = null; picked = null }
    else if (q.junk) { const n = M.salvageAll(m, +q.junk); d.tip(`+${fmt(n)} scrap`) }
    else if (q.best) { const n = M.wearStrongest(m); d.tip(n > 1 ? `${n} pieces changed` : 'One piece changed'); d.sparks([1, 0.8, 0.4], 14) }
    else if (i && q.do === 'wear') { if (M.wear(m, i.id)) d.sparks([1, 0.8, 0.4], 14) }
    else if (i && q.do === 'refine') { if (M.refine(m, i.id)) { d.tip(`${nameOf(i)} is ${M.TIERS[i.tier].name.toLowerCase()} now`); d.sparks([1.1, 0.8, 0.4], 50) } }
    else if (i && q.do === 'off') M.takeOff(m, M.slotOf(i))
    else if (i && q.do === 'keep') i.keep = !i.keep
    else if (i && q.do === 'break') { d.tip(`+${fmt(M.salvage(m, i.id))} scrap`); picked = null }
    else if (i && q.do === 'reroll') { if (M.reroll(m, i.id)) { d.tip(`${M.QUIRK[i.quirk].name}: ${quirkText(i)}`); d.sparks([0.8, 0.6, 1.2], 20) } }
    else if (i && q.do === 'plus') { const r = M.plusUp(m, i.id); if (r) { d.tip(r === 'up' ? `${nameOf(i)}: it worked` : 'It didn\'t take. The materials are gone, the item is fine'); d.sparks(r === 'up' ? [0.5, 1, 0.6] : [0.5, 0.5, 0.55], r === 'up' ? 30 : 8) } }
    else return
    key = ''
    d.changed()
    if (q.slot || q.item) el.querySelector('.icard')?.scrollIntoView({ block: 'nearest' })
  })
  return {
    /** Rebuilt when something on it changes; the XP bars move in place. */
    update() {
      const now = JSON.stringify([M.STATS.map((s) => M.statLevel(m, s)), M.PLACES.map((p) => M.level(m, p)), m.worn, m.bag, m.train, m.tree, m.scrap, m.rare, m.raid.cores, m.raid.won, M.combatLevel(m), M.allBars(m), m.armory, m.raid.trophies, tab === 'legends' ? M.LEGENDS.map((l) => priceText(m, l.cost)) : 0, picked !== null && M.find(m, picked) ? [M.canPlus(m, M.find(m, picked)!), M.canRefine(m, M.find(m, picked)!)] : 0])
      if (now !== key) { key = now; body() }
      for (const b of el.querySelectorAll<HTMLElement>('[data-stat]')) b.style.width = `${(M.statProgress(m, b.dataset.stat as M.Stat) * 100).toFixed(1)}%`
    },
    /** The page was opened. */
    open() { key = ''; slot = null; picked = null },
    /** Leaving it marks everything as seen. */
    close() { for (const i of m.bag) seen.add(i.id) },
    fresh: () => m.bag.some((i) => !seen.has(i.id)),
  }
}
