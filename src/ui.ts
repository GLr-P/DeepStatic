import { fmt, fmtTime, money } from './format'
import * as C from './core/content'
import * as G from './core/game'
import * as M from './core/meta'
import * as R from './core/raid'

// The HTML overlay: crisp full-resolution text over the pixelated scene. Elements are built once and updated in place,
// so taps never land on a node that was just replaced.

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const h = (tag: string, cls = '', html = '') => {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (html) el.innerHTML = html
  return el
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const tagChip = (t: C.Tag, extra = '') => `<span class="chip" style="--c:${C.TAGS[t].css}">${C.TAGS[t].name}${extra}</span>`
const rate = (n: number) => (n >= 10 ? fmt(n) : n.toFixed(2))

export interface Handlers {
  buy: (id: C.StationId) => void
  mode: (m: G.BuyMode) => void
  toggleSell: (r: C.Res) => void
  togglePause: (id: C.StationId) => void
  cycleOperator: (op: string) => void
  openPick: () => void
  choose: (i: number) => void
  reroll: () => void
  closePick: () => void
  armory: (id: C.ArmoryId) => void
  decode: () => void
  raid: (watch: boolean) => void
  skip: () => void
  closeResult: () => void
  collapse: () => void
  confirmCollapse: () => void
  buyNode: (id: string) => void
}

interface Card { el: HTMLElement; lvl: HTMLElement; line: HTMLElement; sub: HTMLElement; status: HTMLElement; buy: HTMLButtonElement; sell?: HTMLButtonElement; pause?: HTMLButtonElement }
const RES_OF: Partial<Record<C.StationId, C.Res>> = { mine: 'ore', forestry: 'wood', smelter: 'bars', workshop: 'parts' }

export class Hud {
  private cards = {} as Record<C.StationId, Card>
  private arm = {} as Record<C.ArmoryId, { el: HTMLButtonElement; lvl: HTMLElement; eff: HTMLElement; cost: HTMLElement }>
  private toastTimer = 0
  private buildKey = ''
  private opKey = ''
  private nodeKey = ''
  tab = 'base'

  constructor(private on: Handlers) {
    const list = $('stations')
    for (const st of C.STATIONS) {
      const el = h('div', 'st')
      el.style.setProperty('--c', C.TAGS[st.tag].css)
      el.innerHTML = `<div class="st-main"><div class="st-name">${st.name}<em></em></div><div class="st-line"></div><div class="st-sub"><span class="status"></span></div></div>`
      const buy = h('button', 'st-buy') as HTMLButtonElement
      buy.type = 'button'
      buy.innerHTML = '<b></b><span></span>'
      buy.addEventListener('click', () => on.buy(st.id))
      el.append(buy)
      const card: Card = { el, lvl: el.querySelector('em')!, line: el.querySelector('.st-line')!, sub: el.querySelector('.st-sub')!, status: el.querySelector('.status')!, buy }
      const res = RES_OF[st.id]
      if (res) {
        card.sell = h('button', 'mini') as HTMLButtonElement
        card.sell.type = 'button'
        card.sell.addEventListener('click', () => on.toggleSell(res))
        card.sub.append(card.sell)
      }
      if (st.id === 'smelter' || st.id === 'workshop') {
        card.pause = h('button', 'mini') as HTMLButtonElement
        card.pause.type = 'button'
        card.pause.addEventListener('click', () => on.togglePause(st.id))
        card.sub.append(card.pause)
      }
      list.append(el)
      this.cards[st.id] = card
    }
    for (const b of document.querySelectorAll<HTMLButtonElement>('#buymode button')) {
      b.addEventListener('click', () => {
        for (const o of document.querySelectorAll('#buymode button')) o.classList.toggle('on', o === b)
        const m = b.dataset.mode!
        on.mode(m === 'max' ? 'max' : (Number(m) as 1 | 10))
      })
    }
    const armory = $('armory')
    for (const a of C.ARMORY) {
      const el = h('button', 'arm') as HTMLButtonElement
      el.type = 'button'
      el.innerHTML = `<span class="name">${a.name}<em></em></span><span class="eff"></span><span class="cost"></span>`
      el.addEventListener('click', () => on.armory(a.id))
      armory.append(el)
      this.arm[a.id] = { el, lvl: el.querySelector('em')!, eff: el.querySelector('.eff')!, cost: el.querySelector('.cost')! }
    }
    $('pickbtn').addEventListener('click', on.openPick)
    $('reroll').addEventListener('click', on.reroll)
    $('pick-later').addEventListener('click', on.closePick)
    $('decode').addEventListener('click', on.decode)
    $('raid-watch').addEventListener('click', () => on.raid(true))
    $('raid-quick').addEventListener('click', () => on.raid(false))
    $('rh-skip').addEventListener('click', on.skip)
    $('result-ok').addEventListener('click', on.closeResult)
    $('collapse').addEventListener('click', on.collapse)
    $('confirm-yes').addEventListener('click', on.confirmCollapse)
    $('confirm-no').addEventListener('click', () => { $('confirm').hidden = true })
    for (const b of document.querySelectorAll<HTMLButtonElement>('.tabs button')) {
      b.addEventListener('click', () => {
        this.tab = b.dataset.tab!
        for (const o of document.querySelectorAll('.tabs button')) o.classList.toggle('on', o === b)
        for (const t of ['base', 'build', 'raids', 'collapse']) $(`tab-${t}`).hidden = t !== this.tab
      })
    }
  }

  update(g: G.Game, s: C.Stats, meta: M.Meta, mode: G.BuyMode) {
    $('money').textContent = money(g.money)
    $('rate').textContent = `+${money(g.flow.money)}/s`
    $('depth').textContent = `${fmt(g.depth)} m`
    const st = G.stratumOf(g.depth)
    $('stratum').textContent = `${C.stratumName(st)} · ore x${fmt(C.grade(st))}`

    for (const def of C.STATIONS) this.updateCard(def, g, s, meta, mode)
    this.updateOperators(meta)

    $('pickbtn').hidden = g.pendingPicks === 0
    $('pickcount').textContent = String(g.pendingPicks)
    $('buildcount').textContent = String(g.cores.length + g.relics.length)
    const key = g.cores.join() + '|' + g.relics.join()
    if (key !== this.buildKey) { this.buildKey = key; this.renderBuild(g) }

    // Raids
    const tier = g.raidTier
    $('raid-tier').textContent = `Tier ${tier}`
    const nextOp = C.OPERATORS.find((o) => !meta.operators.includes(o.id) && o.unlockTier >= tier)
    $('raid-note').textContent = tier % C.SEAL_EVERY === 0 ? 'Seal boss: wins a Relic' : nextOp ? `Operator ${nextOp.name} at tier ${nextOp.unlockTier}` : ''
    $('raid-parts').textContent = fmt(g.stock.parts)
    $('raid-shards').textContent = `${g.shards} shards`
    $('raid-tip').textContent = g.levels.workshop === 0
      ? 'Build the Workshop to make parts for the Armory.'
      : g.sell.parts ? 'Parts are being sold. Tap "Selling parts" on the Workshop to keep them for the Armory.' : 'Win raids for cash, shards (extra Core picks), Operators and Relics.'
    for (const a of C.ARMORY) {
      const c = this.arm[a.id]
      const maxed = G.armoryMaxed(g, a.id)
      const cost = C.armoryCost(a.id, g.armory[a.id])
      c.lvl.textContent = `Lv ${g.armory[a.id]}`
      c.eff.textContent = a.show(s)
      c.cost.textContent = maxed ? 'MAX' : `${fmt(cost)} parts`
      c.el.disabled = maxed || g.stock.parts < cost
    }
    const dc = G.decodeCost(g)
    const dec = $<HTMLButtonElement>('decode')
    dec.textContent = `Decode signal: ${dc} shards → extra Core pick`
    dec.disabled = g.shards < dc

    // Collapse
    $('bp').textContent = fmt(meta.blueprints)
    $('best').textContent = `${fmt(Math.max(meta.bestDepth, g.depth))} m`
    $('collapses').textContent = String(meta.collapses)
    const can = G.canCollapse(g)
    const cb = $<HTMLButtonElement>('collapse')
    cb.disabled = !can
    cb.textContent = can ? `Collapse for ${G.blueprintsFor(meta, g)} Blueprints` : `Reach ${C.COLLAPSE_DEPTH} m to Collapse (now ${fmt(g.depth)} m)`
    $('collapsedot').textContent = can ? '•' : ''
    const nk = JSON.stringify(meta.nodes) + meta.blueprints
    if (nk !== this.nodeKey) { this.nodeKey = nk; this.renderNodes(meta) }
  }

  private updateCard(def: C.StationDef, g: G.Game, s: C.Stats, meta: M.Meta, mode: G.BuyMode) {
    const c = this.cards[def.id]
    const L = g.levels[def.id]
    const built = L > 0
    c.el.classList.toggle('unbuilt', !built)
    c.lvl.textContent = built ? `Lv ${L}` : ''
    const { n, cost } = G.bulk(g, meta, def.id, mode)
    ;(c.buy.firstElementChild as HTMLElement).textContent = built ? `+${n}` : 'Build'
    ;(c.buy.lastElementChild as HTMLElement).textContent = money(cost)
    c.buy.disabled = g.money < cost
    let status = ''
    const op = M.operatorOn(meta, def.id)
    const opText = op ? ` · ${op.name} x${C.operatorMult(op, def.id)}` : ''
    let line: string
    if (!built) line = esc(def.text)
    else if (def.id === 'mine') line = `Ore <b>+${rate(s.oreRate)}/s</b> · ${money(G.price(g, s, 'ore'))} each${opText}`
    else if (def.id === 'drill') {
      const v = G.drillRate(g, s)
      const left = (G.stratumOf(g.depth) + 1) * C.STRATUM_M - g.depth
      line = `<b>${v >= 1 ? v.toFixed(1) : v.toFixed(2)} m/s</b> · next layer in ${fmtTime(left / Math.max(v, 1e-9))}${opText}`
    } else if (def.id === 'forestry') line = `Wood <b>+${rate(s.woodRate)}/s</b> · ${money(G.price(g, s, 'wood'))} each${opText}`
    else if (def.id === 'smelter') {
      line = `Bars <b>+${rate(g.flow.bars)}/s</b> of ${rate(s.smeltRate)} · ${money(G.price(g, s, 'bars'))} each${opText}`
      if (!g.paused.smelter && g.use.smelter < 0.95) status = 'Needs more ore'
    } else if (def.id === 'workshop') {
      line = `Parts <b>+${rate(g.flow.parts)}/s</b> of ${rate(s.craftRate)} · ${money(G.price(g, s, 'parts'))} each${opText}`
      if (!g.paused.workshop && g.use.workshop < 0.95) status = g.stock.bars < 2 && g.flow.bars < s.craftRate * 2 ? 'Needs more bars' : 'Needs more wood'
    } else line = `Sell prices <b>x${s.sellMult.toFixed(2)}</b>${opText}`
    if (c.line.innerHTML !== line) c.line.innerHTML = line
    c.status.textContent = status
    c.status.classList.toggle('warn', !!status)
    const res = RES_OF[def.id]
    if (c.sell && res) {
      c.sell.hidden = !built
      c.sell.textContent = g.sell[res] ? `Selling ${C.RES[res].name.toLowerCase()}` : `Keeping ${fmt(g.stock[res])} ${C.RES[res].name.toLowerCase()}`
      c.sell.classList.toggle('off', !g.sell[res])
    }
    if (c.pause) {
      c.pause.hidden = !built
      c.pause.textContent = g.paused[def.id] ? 'Paused' : 'Running'
      c.pause.classList.toggle('off', g.paused[def.id])
    }
  }

  private updateOperators(meta: M.Meta) {
    const key = meta.operators.join() + JSON.stringify(meta.assign)
    if (key === this.opKey) return
    this.opKey = key
    const box = $('operators')
    box.innerHTML = ''
    if (!meta.operators.length) return
    box.append(h('h4', '', 'Operators <small>(tap to move)</small>'))
    for (const id of meta.operators) {
      const op = C.operatorDef(id)!
      const at = meta.assign[id]
      const b = h('button', 'op') as HTMLButtonElement
      b.type = 'button'
      b.style.setProperty('--c', C.TAGS[op.tag].css)
      b.innerHTML = `<b>${op.name}</b>${tagChip(op.tag)}<span>${at ? `${C.stationDef(at).name} x${C.operatorMult(op, at)}` : 'Idle'}</span>`
      b.addEventListener('click', () => this.on.cycleOperator(id))
      box.append(b)
    }
  }

  private renderBuild(g: G.Game) {
    const el = $('tab-build')
    el.innerHTML = ''
    const counts = G.tagCounts(g.cores)
    const tags = C.TAG_LIST.filter((t) => counts[t] > 0)
    if (!tags.length) el.append(h('p', 'empty', 'No Cores yet. You get a pick every 100 m the drill goes down.'))
    for (const t of tags) {
      const row = h('div', 'tagrow')
      row.style.setProperty('--c', C.TAGS[t].css)
      const syn = C.SYNERGY[t].map((x) => `<li class="${counts[t] >= x.at ? 'on' : ''}"><b>${x.at}</b> ${esc(x.text)}</li>`).join('')
      row.innerHTML = `<div class="tagname">${C.TAGS[t].name}<span>${counts[t]}</span></div><ul>${syn}</ul>`
      el.append(row)
    }
    const owned = new Map<string, number>()
    for (const id of g.cores) owned.set(id, (owned.get(id) ?? 0) + 1)
    const list = h('div', 'owned')
    for (const [id, n] of owned) {
      const c = C.coreDef(id)!
      const item = h('div', 'core-mini', `<b>${esc(c.name)}${n > 1 ? ` x${n}` : ''}</b><small>${esc(c.text)}</small>`)
      item.style.setProperty('--c', C.TAGS[c.tags[0]].css)
      list.append(item)
    }
    for (const id of g.relics) {
      const rl = C.relicDef(id)!
      list.append(h('div', 'core-mini relic', `<b>${esc(rl.name)}</b><small>${esc(rl.text)}</small>`))
    }
    if (list.childElementCount) el.append(list)
  }

  private renderNodes(meta: M.Meta) {
    const nodes = $('nodes')
    nodes.innerHTML = ''
    for (const n of C.META) {
      const l = M.lvl(meta, n.id)
      const cost = M.nodeCost(meta, n.id)
      const el = h('button', `node${cost === null ? ' done' : ''}`) as HTMLButtonElement
      el.type = 'button'
      el.innerHTML = `<b>${esc(n.name)}${n.max > 1 ? ` <em>${l}/${n.max}</em>` : ''}</b><small>${esc(n.text)}</small><span class="cost">${cost === null ? (n.max > 1 ? 'MAX' : 'Owned') : `${cost} BP`}</span>`
      el.disabled = cost === null || meta.blueprints < cost
      el.addEventListener('click', () => this.on.buyNode(n.id))
      nodes.append(el)
    }
  }

  showPick(g: G.Game, s: C.Stats, offer: string[]) {
    $('pick-title').textContent = g.pendingPicks > 1 ? `Choose a Core (${g.pendingPicks} waiting)` : 'Choose a Core'
    $('pick-sub').textContent = 'Stack a colour for its synergies. The right pairs unlock Fusions.'
    const box = $('pick-cards')
    box.innerHTML = ''
    const counts = G.tagCounts(g.cores)
    offer.forEach((id, i) => {
      const c = C.coreDef(id)!
      const card = h('button', `card ${c.rarity}`) as HTMLButtonElement
      card.type = 'button'
      card.style.setProperty('--c', C.TAGS[c.tags[0]].css)
      const have = g.cores.filter((x) => x === id).length
      const next = c.tags
        .map((t) => {
          const syn = C.SYNERGY[t].find((x) => x.at === counts[t] + 1)
          return syn ? `<div class="unlock" style="--c:${C.TAGS[t].css}">${C.TAGS[t].name} ${counts[t] + 1}: ${esc(syn.text)}</div>` : ''
        })
        .join('')
      card.innerHTML = `<span class="rar" style="color:${C.RARITY[c.rarity].css}">${C.RARITY[c.rarity].name}${have ? ` · have ${have}` : ''}</span>
        <b>${esc(c.name)}</b><div class="chips">${c.tags.map((t) => tagChip(t)).join('')}</div><p>${esc(c.text)}</p>${next}`
      card.addEventListener('click', () => this.on.choose(i))
      box.append(card)
    })
    const left = s.rerolls - g.rerollsUsed
    const rr = $<HTMLButtonElement>('reroll')
    rr.textContent = `Reroll (${Math.max(0, left)})`
    rr.disabled = left <= 0
    $('pick').hidden = false
  }

  hidePick() { $('pick').hidden = true }
  get pickOpen() { return !$('pick').hidden }

  raidHud(r: R.Raid | null) {
    $('raidhud').hidden = !r
    $('panel').classList.toggle('raiding', !!r)
    if (!r) return
    $('rh-title').textContent = `RAID · TIER ${r.tier}`
    $('rh-wave').textContent = `Wave ${Math.max(1, r.wave)} / ${r.waves}`
    $('rh-hull').style.transform = `scaleX(${Math.max(0, r.hull / r.hullMax)})`
    $('rh-hulltext').textContent = `Outpost ${fmt(Math.max(0, r.hull))} / ${fmt(r.hullMax)}`
    const seal = r.foes.find((f) => f.boss)
    $('rh-bossbar').hidden = !seal
    if (seal) $('rh-boss').style.transform = `scaleX(${Math.max(0, seal.hp / seal.max)})`
  }

  showResult(tier: number, won: boolean, rw: G.RaidReward) {
    $('result-title').textContent = won ? `Tier ${tier} cleared` : `Tier ${tier} lost`
    $('result-title').className = won ? '' : 'danger'
    const rows: string[] = []
    if (won) {
      rows.push(`<div><span>Cash</span><b>+${money(rw.money)}</b></div>`)
      if (rw.shards) rows.push(`<div><span>Shards</span><b>+${rw.shards}</b></div>`)
      if (rw.relic) { const r = C.relicDef(rw.relic)!; rows.push(`<div class="relic"><span>Relic</span><b>${esc(r.name)}</b><small>${esc(r.text)}</small></div>`) }
      for (const op of rw.operators) { const o = C.operatorDef(op)!; rows.push(`<div class="op-new"><span>New operator</span><b>${o.name}</b><small>x2 on a ${C.TAGS[o.tag].name} station, x1.5 anywhere. Assign on the Base tab.</small></div>`) }
      if (!rw.first) rows.push('<p class="sub">Replays pay less.</p>')
    } else {
      rows.push('<p class="sub">The Static broke through. Nothing is lost: upgrade the Armory with parts or pick raid Cores, then try again.</p>')
    }
    $('result-body').innerHTML = rows.join('')
    $('result').hidden = false
  }

  hideResult() { $('result').hidden = true }

  confirmCollapse(bp: number) {
    $('confirm-text').innerHTML = `The base, Cores, relics and raid progress reset. You get <b>${bp} Blueprints</b> for permanent upgrades. Operators stay.`
    $('confirm').hidden = false
  }
  hideConfirm() { $('confirm').hidden = true }

  float(text: string, x: number, y: number, color: string, big = false) {
    const el = h('div', big ? 'floater big' : 'floater')
    el.textContent = text
    el.style.left = `${x}px`
    el.style.top = `${y}px`
    el.style.color = color
    const f = $('floaters')
    f.append(el)
    if (f.childElementCount > 30) f.firstElementChild?.remove()
    el.addEventListener('animationend', () => el.remove())
  }

  toast(title: string, sub: string, color: string) {
    const t = $('toast')
    t.innerHTML = '<b></b><small></small>'
    ;(t.firstElementChild as HTMLElement).textContent = title
    ;(t.lastElementChild as HTMLElement).textContent = sub
    t.style.setProperty('--c', color)
    t.classList.add('show')
    clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 2400)
  }

  away(seconds: number, earned: number, depth: number, onClose: () => void) {
    $('away-text').innerHTML = `The base ran for <b>${fmtTime(seconds)}</b>: earned <b>${money(earned)}</b> and drilled <b>${fmt(depth)} m</b>.`
    $('away').hidden = false
    $('away-ok').onclick = () => { $('away').hidden = true; onClose() }
  }

  /** Space the panel covers (right column on wide screens, bottom block on phones). */
  panelInsets(): { right: number; bottom: number } {
    const r = $('panel').getBoundingClientRect()
    const side = r.left > window.innerWidth * 0.4
    return side ? { right: window.innerWidth - r.left + 6, bottom: 0 } : { right: 0, bottom: window.innerHeight - r.top + 6 }
  }
}
