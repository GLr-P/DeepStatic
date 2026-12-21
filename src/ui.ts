import { fmt, fmtTime, money } from './format'
import * as C from './core/content'
import * as M from './core/meta'
import * as R from './core/run'
import { stratumName, stratumOf } from './core/world'

// The HTML overlay: crisp full-resolution text over the pixelated scene.

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const h = (tag: string, cls = '', html = '') => {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (html) el.innerHTML = html
  return el
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const tagChip = (t: C.Tag, extra = '') => `<span class="chip" style="--c:${C.TAGS[t].css}">${C.TAGS[t].name}${extra}</span>`

export interface Handlers {
  buy: (id: C.UpgradeId) => void
  ability: () => void
  openPick: () => void
  choose: (i: number) => void
  reroll: () => void
  closePick: () => void
  closeOver: () => void
  start: () => void
  buyNode: (id: string) => void
  selectRig: (id: string) => void
}

export class Hud {
  private cards = new Map<C.UpgradeId, { el: HTMLButtonElement; lvl: HTMLElement; eff: HTMLElement; cost: HTMLElement }>()
  private toastTimer = 0
  private buildKey = ''
  private ability = $<HTMLButtonElement>('ability')

  constructor(private on: Handlers) {
    const list = $('upgrades')
    for (const u of C.UPGRADES) {
      const el = h('button', 'upg') as HTMLButtonElement
      el.type = 'button'
      el.style.setProperty('--c', u.css)
      el.innerHTML = `<span class="name">${u.name}<em class="lvl"></em></span><span class="eff"></span><span class="cost"></span>`
      el.addEventListener('click', () => on.buy(u.id))
      list.append(el)
      this.cards.set(u.id, { el, lvl: el.querySelector('.lvl')!, eff: el.querySelector('.eff')!, cost: el.querySelector('.cost')! })
    }
    this.ability.addEventListener('click', on.ability)
    $('pickbtn').addEventListener('click', on.openPick)
    $('reroll').addEventListener('click', on.reroll)
    $('pick-later').addEventListener('click', on.closePick)
    $('over-ok').addEventListener('click', on.closeOver)
    $('start').addEventListener('click', on.start)
    for (const b of document.querySelectorAll<HTMLButtonElement>('.tabs button')) {
      b.addEventListener('click', () => {
        for (const o of document.querySelectorAll('.tabs button')) o.classList.toggle('on', o === b)
        $('tab-upg').hidden = b.dataset.tab !== 'upg'
        $('tab-build').hidden = b.dataset.tab !== 'build'
      })
    }
  }

  update(r: R.Run, s: C.Stats) {
    $('money').textContent = money(r.money)
    $('rate').textContent = `+${money(R.incomePerSec(r, s))}/s`
    $('depth').textContent = `${fmt(r.depth)} m`
    const st = stratumOf(r.depth)
    $('stratum').textContent = `${st}. ${stratumName(st)}`
    const hp = Math.max(0, r.hull / s.hullMax)
    $('hullfill').style.transform = `scaleX(${hp})`
    $('hullfill').parentElement!.classList.toggle('low', hp < 0.3)
    $('hulltext').textContent = `Hull ${fmt(Math.max(0, r.hull))} / ${fmt(s.hullMax)}`
    const pr = R.pressure(r)
    $('pressfill').style.transform = `scaleX(${Math.min(1, (pr - 1) / 3)})`
    $('presstext').textContent = r.bossStratum ? 'Seal fight' : `Static ${pr.toFixed(1)}x`
    $('vignette').style.opacity = String(r.hurtT > 0 ? 0.45 : hp < 0.3 ? 0.3 : 0)

    const seal = r.enemies.find((e) => e.boss)
    $('bossbar').hidden = !seal
    if (seal) $('bossfill').style.transform = `scaleX(${Math.max(0, seal.hp / seal.max)})`

    for (const u of C.UPGRADES) {
      const c = this.cards.get(u.id)!
      const lvl = r.levels[u.id]
      const isMax = R.upgradeMaxed(r, u.id)
      const price = C.upgradeCost(u.id, lvl)
      c.lvl.textContent = `Lv ${lvl}`
      c.eff.textContent = u.show(s)
      c.cost.textContent = isMax ? 'MAX' : money(price)
      c.el.disabled = isMax || r.money < price
    }

    const oc = R.isOverclocked(r)
    const ready = r.time >= r.ocReady
    this.ability.classList.toggle('active', oc)
    this.ability.classList.toggle('ready', ready && !oc)
    const sub = this.ability.querySelector('.sub') as HTMLElement
    let frac = 1
    if (oc) { frac = (r.ocUntil - r.time) / s.ocDur; sub.textContent = `${Math.ceil(r.ocUntil - r.time)}s` }
    else if (!ready) { frac = 1 - (r.ocReady - r.time) / s.ocCd; sub.textContent = fmtTime(r.ocReady - r.time + 1) }
    else sub.textContent = s.autoOverclock ? 'Auto' : 'Ready'
    ;(this.ability.querySelector('.fill') as HTMLElement).style.transform = `scaleX(${Math.max(0, Math.min(1, frac))})`

    const pending = r.pendingCore + r.pendingRelic
    $('pickbtn').hidden = pending === 0
    $('pickcount').textContent = String(pending)
    $('pickbtn').querySelector('.label')!.textContent = r.pendingRelic ? 'Choose Relic' : 'Choose Core'
    $('pickbtn').classList.toggle('relic', r.pendingRelic > 0)
    $('buildcount').textContent = String(r.cores.length + r.relics.length)

    const key = r.cores.join() + '|' + r.relics.join()
    if (key !== this.buildKey) { this.buildKey = key; this.renderBuild(r) }
  }

  private renderBuild(r: R.Run) {
    const el = $('tab-build')
    el.innerHTML = ''
    const counts = R.tagCounts(r.cores)
    const tags = C.TAG_LIST.filter((t) => counts[t] > 0)
    if (!tags.length) el.append(h('p', 'empty', 'No Cores yet. You get a pick every 100 m.'))
    for (const t of tags) {
      const row = h('div', 'tagrow')
      row.style.setProperty('--c', C.TAGS[t].css)
      const syn = C.SYNERGY[t].map((x) => `<li class="${counts[t] >= x.at ? 'on' : ''}"><b>${x.at}</b> ${esc(x.text)}</li>`).join('')
      row.innerHTML = `<div class="tagname">${C.TAGS[t].name}<span>${counts[t]}</span></div><ul>${syn}</ul>`
      el.append(row)
    }
    const owned = new Map<string, number>()
    for (const id of r.cores) owned.set(id, (owned.get(id) ?? 0) + 1)
    const list = h('div', 'owned')
    for (const [id, n] of owned) {
      const c = C.coreDef(id)!
      const item = h('div', 'core-mini', `<b>${esc(c.name)}${n > 1 ? ` x${n}` : ''}</b><small>${esc(c.text)}</small>`)
      item.style.setProperty('--c', C.TAGS[c.tags[0]].css)
      list.append(item)
    }
    for (const id of r.relics) {
      const rl = C.relicDef(id)!
      const item = h('div', 'core-mini relic', `<b>${esc(rl.name)}</b><small>${esc(rl.text)}</small>`)
      list.append(item)
    }
    el.append(list)
  }

  showPick(r: R.Run, s: C.Stats, offer: R.Offer) {
    const relic = offer.kind === 'relic'
    $('pick-title').textContent = relic ? 'Seal destroyed: choose a Relic' : `Stratum ${stratumOf(r.depth)}: choose a Core`
    $('pick-sub').textContent = relic ? 'Relics are rare, run-defining effects.' : 'Stack colours to unlock synergies.'
    const box = $('pick-cards')
    box.innerHTML = ''
    const counts = R.tagCounts(r.cores)
    offer.ids.forEach((id, i) => {
      const card = h('button', 'card') as HTMLButtonElement
      card.type = 'button'
      if (relic) {
        const rl = C.relicDef(id)!
        card.classList.add('relic')
        card.innerHTML = `<span class="rar" style="color:${C.RARITY.relic.css}">Relic</span><b>${esc(rl.name)}</b><p>${esc(rl.text)}</p>`
      } else {
        const c = C.coreDef(id)!
        card.style.setProperty('--c', C.TAGS[c.tags[0]].css)
        card.classList.add(c.rarity)
        const owned = r.cores.filter((x) => x === id).length
        const next = c.tags
          .map((t) => {
            const syn = C.SYNERGY[t].find((x) => x.at === counts[t] + 1)
            return syn ? `<div class="unlock" style="--c:${C.TAGS[t].css}">${C.TAGS[t].name} ${counts[t] + 1}: ${esc(syn.text)}</div>` : ''
          })
          .join('')
        card.innerHTML = `<span class="rar" style="color:${C.RARITY[c.rarity].css}">${C.RARITY[c.rarity].name}${owned ? ` · have ${owned}` : ''}</span>
          <b>${esc(c.name)}</b><div class="chips">${c.tags.map((t) => tagChip(t)).join('')}</div><p>${esc(c.text)}</p>${next}`
      }
      card.addEventListener('click', () => this.on.choose(i))
      box.append(card)
    })
    const left = s.rerolls - r.rerollsUsed
    const rr = $<HTMLButtonElement>('reroll')
    rr.textContent = `Reroll (${left})`
    rr.disabled = left <= 0
    $('pick').hidden = false
  }

  hidePick() {
    $('pick').hidden = true
  }

  get pickOpen() {
    return !$('pick').hidden
  }

  showOver(r: R.Run, bp: number, best: boolean) {
    const counts = R.tagCounts(r.cores)
    $('over-stats').innerHTML = [
      ['Depth', `${fmt(r.depth)} m${best ? ' (best!)' : ''}`],
      ['Stratum', String(stratumOf(r.depth))],
      ['Seals', String(r.bossesBeaten)],
      ['Kills', fmt(r.kills)],
      ['Time', fmtTime(r.time)],
      ['Cores', String(r.cores.length)],
    ].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')
    $('over-build').innerHTML = C.TAG_LIST.filter((t) => counts[t]).map((t) => tagChip(t, ` ${counts[t]}`)).join('')
    $('over-bp').textContent = `+${bp}`
    $('over').hidden = false
  }

  hideOver() {
    $('over').hidden = true
  }

  showBase(m: M.Meta) {
    $('bp').textContent = fmt(m.blueprints)
    $('best').textContent = `${fmt(m.bestDepth)} m`
    $('runs').textContent = String(m.runs)
    const rigs = $('rigs')
    rigs.innerHTML = ''
    for (const rig of C.RIGS) {
      const open = M.rigUnlocked(m, rig.id)
      const el = h('button', `rig${m.rig === rig.id ? ' on' : ''}${open ? '' : ' locked'}`) as HTMLButtonElement
      el.type = 'button'
      el.style.setProperty('--c', C.TAGS[rig.tag].css)
      const lock = rig.unlock ? C.META.find((n) => n.id === rig.unlock)?.name : ''
      el.innerHTML = `<b>${rig.name}</b>${tagChip(rig.tag)}<small>${open ? esc(rig.text) : `Locked: ${esc(lock ?? '')}`}</small>`
      el.disabled = !open
      el.addEventListener('click', () => this.on.selectRig(rig.id))
      rigs.append(el)
    }
    const nodes = $('nodes')
    nodes.innerHTML = ''
    for (const n of C.META) {
      const lvl = M.lvl(m, n.id)
      const cost = M.nodeCost(m, n.id)
      const el = h('button', `node${cost === null ? ' done' : ''}`) as HTMLButtonElement
      el.type = 'button'
      el.innerHTML = `<b>${esc(n.name)}${n.max > 1 ? ` <em>${lvl}/${n.max}</em>` : ''}</b><small>${esc(n.text)}</small><span class="cost">${cost === null ? (n.max > 1 ? 'MAX' : 'Owned') : `${cost} BP`}</span>`
      el.disabled = cost === null || m.blueprints < cost
      el.addEventListener('click', () => this.on.buyNode(n.id))
      nodes.append(el)
    }
    $('base').hidden = false
  }

  hideBase() {
    $('base').hidden = true
  }

  float(text: string, x: number, y: number, color: string, big = false) {
    const el = h('div', big ? 'floater big' : 'floater')
    el.textContent = text
    el.style.left = `${x}px`
    el.style.top = `${y}px`
    el.style.color = color
    const f = $('floaters')
    f.append(el)
    if (f.childElementCount > 40) f.firstElementChild?.remove()
    el.addEventListener('animationend', () => el.remove())
  }

  toast(title: string, sub: string, color: string) {
    const t = $('toast')
    t.innerHTML = `<b></b><small></small>`
    ;(t.firstElementChild as HTMLElement).textContent = title
    ;(t.lastElementChild as HTMLElement).textContent = sub
    t.style.setProperty('--c', color)
    t.classList.add('show')
    clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 2200)
  }

  away(seconds: number, earned: number, onClose: () => void) {
    $('away-text').innerHTML = `Your rig held position for <b>${fmtTime(seconds)}</b> and refined <b>${money(earned)}</b>.`
    $('away').hidden = false
    $('away-ok').onclick = () => { $('away').hidden = true; onClose() }
  }

  /** Space the panel covers (right column on wide screens, bottom block on phones). */
  panelInsets(): { right: number; bottom: number } {
    const r = $('panel').getBoundingClientRect()
    const side = r.left > window.innerWidth * 0.4
    return side ? { right: window.innerWidth - r.left + 6, bottom: 0 } : { right: 0, bottom: window.innerHeight - r.top + 6 }
  }

  setPlaying(on: boolean) {
    $('top').hidden = !on
    $('panel').hidden = !on
  }
}
