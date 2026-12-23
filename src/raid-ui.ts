// The Raids page: one place open at a time (what it takes, its boss, what it drops, its rank), the rest as a list,
// and the abilities that go along.
import * as M from './core/mine'
import { fmt } from './format'
import { mealText } from './fish-ui'

export interface RaidDeps { m: M.Mine; url: (name: string, size: number) => string; start: (zone: number, rank: number) => void; repaired: () => void; changed: () => void }
/** The Raids page shows the descent under this number. */
const DESCENT = -1

export function raidPage(d: RaidDeps) {
  const { m } = d, el = document.getElementById('p-raid')!
  let key = '', at: number | null = null, slot = -1, eating = false
  const rank: number[] = M.ZONES.map(() => 0)
  /** The rank shown for a zone: the one tapped, or the first not beaten yet. */
  const rankAt = (z: number) => rank[z] || Math.min(M.RANKS, m.raid.rank[z] + 1)
  const fit = (area: M.Zone, h: M.Hero) => {
    const lack = M.lackOf(area, h.wards), p = h.power / area.power
    return p < 0.75 || lack > 0.6 ? ['less', 'This will kill you'] : p < 0.95 || lack > 0.25 ? ['even', 'Risky'] : p > 1.5 && !lack ? ['more', 'Easy'] : ['more', 'You can take it']
  }
  const line = (ok: boolean, name: string, have: number, need: number) => `<dt>${name}</dt><dd class="${ok ? 'more' : 'less'}">${fmt(have)} of ${fmt(need)}</dd>`

  function open(z: number, h: M.Hero): string {
    const deep = z === DESCENT, r = deep ? 1 : rankAt(z), a = deep ? M.floorArea(Math.max(1, m.raid.depth)) : M.zoneAt(z, r), [c, say] = fit(a, h), match = M.matchOf(a)
    const drops = deep ? [] : M.DROPS.map((b, k) => ({ b, k })).filter(({ b }) => b.zone === z), set = drops.length ? M.setOf(M.DROP_BASE + drops[0].k) : undefined
    const ranks = deep || !m.raid.won[z] ? '' : `<nav class="ranks" aria-label="Rank">${Array.from({ length: M.RANKS }, (_, i) => `<button type="button" data-rank="${i + 1}" aria-pressed="${r === i + 1}" ${M.rankOpen(m, z, i + 1) ? '' : 'disabled'}>${i ? '' : 'Rank '}${i + 1}</button>`).join('')}</nav>`
    return `<div class="zone on ${c}"><b>${deep ? 'The descent' : M.ZONES[z].name}</b><small>${deep ? `No bottom. A boss every ${M.BOSS_FLOOR} floors, better loot the deeper you go. Leave while you can.` : a.text}</small>${ranks}
      <dl>${line(h.power >= a.power * 0.95, 'Power', h.power, a.power)}${a.harm.map(([w, n]) => line(h.wards[w] >= n, `${M.WARD_NAME[w]} ward`, h.wards[w], n)).join('')}
      ${deep ? `<dt>Deepest</dt><dd>${m.raid.depth ? `Floor ${m.raid.depth}` : 'Not tried yet'}</dd>` : `<dt>Boss</dt><dd>${M.FOE[a.boss].name}</dd>${match.weak ? `<dt>Weak to</dt><dd class="${match.weak === h.style ? 'more' : ''}">${M.STAT_NAME[match.weak]}</dd>` : ''}${match.tough ? `<dt>Resists</dt><dd class="${match.tough === h.style ? 'less' : ''}">${M.STAT_NAME[match.tough]}</dd>` : ''}`}</dl>
      ${deep ? '' : `<small>${a.tip}</small>`}
      <button type="button" class="price" data-raid="${z}" ${m.raid.broken ? 'disabled' : ''}><b>Raid</b><i class="${c}">${say}</i></button>
      ${drops.length ? `<h4>Drops${set ? `: ${set.name} set` : ''}, level ${a.lv}</h4><ul class="drops">${drops.map(({ b, k }) => `<li class="${m.bag.some((i) => i.base === M.DROP_BASE + k) ? 'have' : ''}"><img alt="" src="${d.url(`drop${k}`, 20)}">${b.name}</li>`).join('')}</ul>` : ''}</div>`
  }
  function row(z: number): string {
    if (z === DESCENT) return `<button type="button" class="up sell zrow" data-zone="-1"><b>The descent</b><em></em><small>${m.raid.depth ? `Deepest: floor ${m.raid.depth}` : 'Not tried yet'}</small><span></span></button>`
    const won = m.raid.rank[z], n = M.ZONES[z].waves.length, best = m.raid.best[z]
    return `<button type="button" class="up sell zrow" data-zone="${z}"><b>${M.ZONES[z].name}</b><em></em><small>${won ? `Beaten at rank ${won}` : best > n ? 'Best: the boss' : best ? `Best: wave ${best} of ${n}` : 'Not tried yet'}</small><span>${won ? '' : `Power ${fmt(M.ZONES[z].power)}`}</span></button>`
  }
  function acts(): string {
    const load = M.loadout(m), all = M.known(m)
    return `<h3>Abilities</h3>${load.map((a, i) => `<button type="button" class="up sell act" data-slot="${i}" aria-expanded="${slot === i}" ${i && all.length > load.length - 1 ? '' : 'disabled'}><b>${M.ABILITY[a].name}</b><em></em><small>${M.ABILITY[a].text}</small><span>${i ? (all.length > load.length - 1 ? 'Swap' : '') : 'From your weapon'}</span></button>${slot === i ? `<div class="swap">${all.filter((q) => !load.includes(q)).map((q) => `<button type="button" class="up sell" data-act="${q}"><b>${M.ABILITY[q].name}</b><small>${M.ABILITY[q].text}</small></button>`).join('')}</div>` : ''}`).join('')}`
  }
  /** What goes in the pack: one of the fish held, eaten as the raid starts. */
  function meal(): string {
    if (!m.dug.pool) return ''
    const got = M.FISH.map((_, k) => k).filter((k) => m.fish.held[k] > 0), k = m.fish.meal, e = M.mealOf(m)
    if (!got.length) return '<h3>Meal</h3><p class="how">Fish from the flooded cave can be eaten before a raid.</p>'
    return `<h3>Meal</h3><button type="button" class="up sell act" data-pack aria-expanded="${eating}"><b>${e ? M.FISH[k].name : 'Nothing packed'}</b><em></em><small>${e ? mealText(e) : 'Pick a fish to eat before the raid'}</small><span>${e ? `${m.fish.held[k]} left` : 'Pick'}</span></button>${eating ? `<div class="swap">${got.filter((q) => q !== k || !e).map((q) => `<button type="button" class="up sell act" data-meal="${q}"><b>${M.FISH[q].name}</b><em></em><small>${mealText(M.FISH[q].meal)}</small><span>${m.fish.held[q]}</span></button>`).join('')}${e ? '<button type="button" class="up sell act" data-meal="-1"><b>Nothing</b></button>' : ''}</div>` : ''}`
  }
  function body() {
    const h = M.readied(m), next = M.nextZone(m), seen = M.ROUTE.filter((z) => M.zoneOpen(m, z)), list = [...seen].reverse()
    if (M.descentOpen(m)) list.push(DESCENT)
    if (at === null || !list.includes(at)) at = list.includes(next) ? next : list[0]
    const shut = next >= 0 && !M.zoneOpen(m, next)
    el.innerHTML = `${m.raid.broken ? `<button type="button" class="up" data-repair ${M.canRepair(m) ? '' : 'disabled'}><b>Repair your hero</b><small>They fell in the last raid</small><span>${M.REPAIR_BARS} ingots</span></button>` : ''}${open(at, h)}
      ${shut && !m.dug.beacon ? '<p class="how">Something deeper is calling. Build the Static beacon to find it.</p>' : next >= 0 && next === at && m.raid.won[M.FIRST] ? `<p class="how">Beat ${M.FOE[M.ZONES[next].boss].name} to open the way down.</p>` : ''}
      ${list.length > 1 ? `<div class="zones">${list.filter((z) => z !== at).map((z) => row(z)).join('')}</div>` : ''}${meal()}${acts()}`
  }
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button')
    if (!b || b.disabled) return
    const q = b.dataset
    if (q.repair !== undefined) { if (M.repair(m)) d.repaired() }
    else if (q.raid !== undefined) { d.start(+q.raid, +q.raid < 0 ? 1 : rankAt(+q.raid)); return }
    else if (q.zone !== undefined) { at = +q.zone; document.getElementById('panel')!.scrollTop = 0 }
    else if (q.rank) rank[at!] = +q.rank
    else if (q.pack !== undefined) eating = !eating
    else if (q.meal) { m.fish.meal = +q.meal; eating = false }
    else if (q.slot) slot = slot === +q.slot ? -1 : +q.slot
    else if (q.act) { M.setAct(m, slot - 1, q.act as M.Ability); slot = -1 }
    else return
    key = ''
    d.changed()
  })
  return {
    update() {
      const h = M.readied(m), now = JSON.stringify([h, m.fish.held, m.fish.meal, m.dug.pool, m.raid, m.dug.beacon, m.acts, m.tree.length, M.canRepair(m), m.bag.length])
      if (now === key) return
      key = now
      body()
    },
    /** The page was opened: on to the next place to beat. */
    open() { key = ''; at = null; slot = -1; eating = false; rank.fill(0) },
  }
}
