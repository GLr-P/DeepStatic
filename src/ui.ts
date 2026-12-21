import { fmt, fmtTime, money } from './format'
import * as G from './game'

// The HTML overlay: crisp full-resolution text over the pixelated scene.

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

export class Hud {
  private money = $('money')
  private rate = $('rate')
  private depth = $('depth')
  private stratum = $('stratum')
  private ability = $<HTMLButtonElement>('ability')
  private abilityFill = this.ability.querySelector('.fill') as HTMLElement
  private abilitySub = this.ability.querySelector('.sub') as HTMLElement
  private floaters = $('floaters')
  private toastEl = $('toast')
  private cards = new Map<G.UpgradeId, { el: HTMLButtonElement; lvl: HTMLElement; eff: HTMLElement; cost: HTMLElement }>()
  private toastTimer = 0

  constructor(onBuy: (id: G.UpgradeId) => void, onAbility: () => void) {
    const list = $('upgrades')
    for (const u of G.UPGRADES) {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'upg'
      el.style.setProperty('--c', u.color)
      el.innerHTML = `<span class="name">${u.name}<em class="lvl"></em></span><span class="eff"></span><span class="cost"></span>`
      el.addEventListener('click', () => onBuy(u.id))
      list.append(el)
      this.cards.set(u.id, { el, lvl: el.querySelector('.lvl')!, eff: el.querySelector('.eff')!, cost: el.querySelector('.cost')! })
    }
    this.ability.addEventListener('click', onAbility)
  }

  update(s: G.State, now: number) {
    this.money.textContent = money(s.money)
    this.rate.textContent = `+${money(G.income(s, now))}/s`
    this.depth.textContent = `${fmt(s.depth)} m`
    this.stratum.textContent = G.stratumName(G.stratumOf(s.depth))
    for (const u of G.UPGRADES) {
      const c = this.cards.get(u.id)!
      const lvl = s.levels[u.id]
      const isMax = G.maxed(s, u.id)
      const price = G.cost(u.id, lvl)
      c.lvl.textContent = `Lv ${lvl}`
      c.eff.textContent = isMax ? u.effect(lvl) : `${u.effect(lvl)}  →  ${u.effect(lvl + 1)}`
      c.cost.textContent = isMax ? 'MAX' : money(price)
      c.el.disabled = isMax || s.money < price
    }
    const on = G.isOverclocked(s, now)
    const ready = now >= s.overclockReadyAt
    this.ability.classList.toggle('active', on)
    this.ability.classList.toggle('ready', ready)
    let frac: number
    if (on) {
      frac = (s.overclockUntil - now) / G.OVERCLOCK_MS
      this.abilitySub.textContent = `${Math.ceil((s.overclockUntil - now) / 1000)}s left`
    } else if (!ready) {
      const cd = G.overclockCooldownMs(s)
      frac = 1 - (s.overclockReadyAt - now) / cd
      this.abilitySub.textContent = `Ready in ${fmtTime((s.overclockReadyAt - now) / 1000 + 1)}`
    } else {
      frac = 1
      this.abilitySub.textContent = `Drill x${G.OVERCLOCK_MULT} for ${G.OVERCLOCK_MS / 1000}s`
    }
    this.abilityFill.style.transform = `scaleX(${Math.max(0, Math.min(1, frac))})`
  }

  float(text: string, x: number, y: number, color: string, big = false) {
    const el = document.createElement('div')
    el.className = big ? 'floater big' : 'floater'
    el.textContent = text
    el.style.left = `${x}px`
    el.style.top = `${y}px`
    el.style.color = color
    this.floaters.append(el)
    if (this.floaters.childElementCount > 40) this.floaters.firstElementChild?.remove()
    el.addEventListener('animationend', () => el.remove())
  }

  toast(title: string, sub: string, color: string) {
    this.toastEl.innerHTML = `<b></b><small></small>`
    ;(this.toastEl.firstElementChild as HTMLElement).textContent = title
    ;(this.toastEl.lastElementChild as HTMLElement).textContent = sub
    this.toastEl.style.setProperty('--c', color)
    this.toastEl.classList.add('show')
    clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), 2200)
  }

  away(r: { seconds: number; money: number; meters: number }, onClose: () => void) {
    $('away').innerHTML = `Your drill ran for <b>${fmtTime(r.seconds)}</b><br>and dug <b>${fmt(r.meters)} m</b> for <b>${money(r.money)}</b>.`
    const modal = $('modal')
    modal.hidden = false
    $('modal-ok').onclick = () => { modal.hidden = true; onClose() }
  }

  /** Space the panel covers (right column on wide screens, bottom block on phones), so the scene can centre the drill in what's left. */
  panelInsets(): { right: number; bottom: number } {
    const r = $('panel').getBoundingClientRect()
    const side = r.left > window.innerWidth * 0.4
    return side ? { right: window.innerWidth - r.left + 6, bottom: 0 } : { right: 0, bottom: window.innerHeight - r.top + 6 }
  }
}
