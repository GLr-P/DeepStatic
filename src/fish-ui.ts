// Fishing on screen: the float, the line and the one button while you fish, and the page with the catch, meals and rods.
import * as M from './core/mine'
import { fmt } from './format'
import { nameOf } from './hero-ui'
import { priceText } from './rooms-ui'

export interface FishDeps {
  m: M.Mine; url: (name: string, size: number) => string; tip: (t: string) => void; changed: () => void
  /** Fishing starts or stops: the camera, the rest of the HUD. */
  enter: () => void; leave: (toPage: boolean) => void
  effect: (e: M.CastEvent, c: M.Cast) => void
}
const kilos = (n: number) => `${n < 10 ? n.toFixed(1) : Math.round(n)} kg`
const pc = (n: number) => `${Math.round(n * 100)}%`
export function mealText(e: M.Meal): string {
  return [e.hp ? `${pc(e.hp)} more health` : '', e.atk ? `${pc(e.atk)} more attack` : '', e.def ? `${pc(e.def)} more defence` : '', e.ward ? `+${e.ward[1]} ${M.WARD_NAME[e.ward[0]].toLowerCase()} ward` : '',
    ...Object.entries(e.fx ?? {}).map(([f, n]) => { const t = M.fxText(f as M.FxId, n!); return t[0].toLowerCase() + t.slice(1) })].filter(Boolean).join(', ')
}

export function fishing(d: FishDeps) {
  const { m } = d, $ = (id: string) => document.getElementById(id)!
  const box = $('fish'), go = $('f-go') as HTMLButtonElement, page = $('p-pool'), baits = $('f-baits')
  let on = false, cast: M.Cast | null = null, key = '', pageKey = '', bar = ''

  function open() { on = true; cast = null; key = ''; box.hidden = false; d.enter(); draw() }
  function close(toPage = false) { on = false; cast = null; box.hidden = true; d.leave(toPage); d.changed() }
  const over = () => !cast || cast.phase === 'landed' || cast.phase === 'lost'
  /** When the last cast ended: a finger still hammering the button shouldn't throw away the result or the next bait. */
  let ended = 0
  function press() {
    if (!on) return
    if (over()) {
      if (performance.now() - ended < 500) return
      cast = M.castLine(m); draw(); d.changed(); return
    }
    const e = M.pull(cast!)
    if (e) event(e)
    draw()
  }
  function release() { if (cast) cast.hold = false }
  function event(e: M.CastEvent) {
    d.effect(e, cast!)
    if (e !== 'landed' && e !== 'lost') return
    ended = performance.now()
    d.changed()
  }
  function step(dt: number) {
    if (!on || !cast) return
    for (let left = Math.min(dt, 0.5); left > 0 && !over(); left -= 0.05) for (const e of M.stepCast(m, cast, Math.min(0.05, left))) event(e)
    draw()
  }
  function result(c: M.Cast): string {
    if (c.phase === 'lost') return `<div><b>It got away</b><small>${c.why}</small></div>`
    const p = c.prize!
    if (p.kind < 0) return `<img alt="" src="${d.url('fishchest', 24)}"><div><b>A chest</b><small>${p.gems} gems${p.item ? ` and ${nameOf(p.item)}` : ''}</small></div>`
    const f = M.FISH[p.kind]
    return `<img alt="" src="${d.url(`fish${p.kind}`, 24)}"><div><b>${f.name}, ${kilos(p.kg)}</b><small>${f.old ? `For good: ${Object.entries(f.old).map(([q, n]) => M.fxText(q as M.FxId, n!)).join('. ')}` : p.first ? `New fish. Meal: ${mealText(f.meal)}` : p.best ? 'Your biggest yet' : `Meal: ${mealText(f.meal)}`}</small></div>`
  }
  function draw() {
    const lv = M.fishLevel(m), c = cast, ph = c?.phase ?? 'idle'
    const now = [ph, lv, m.fish.xp, m.fish.bait, m.fish.rod, ...M.BAITS.map((_, k) => (k ? Math.floor(M.baitHeld(m, k)) : 0))].join()
    if (now !== key) {
      key = now
      $('f-lv').textContent = `Level ${lv}`
      $('f-xp').style.width = `${(M.fishProgress(m) * 100).toFixed(1)}%`
      $('f-out').innerHTML = c && over() ? result(c) : ''
      baits.hidden = !over()
      baits.innerHTML = M.BAITS.map((b, k) => { const n = Math.floor(M.baitHeld(m, k)); return `<button type="button" class="up sell" data-bait="${k}" aria-pressed="${m.fish.bait === k}" ${k && n < 1 ? 'disabled' : ''}><b>${b.name}${k ? ` <i>${fmt(n)}</i>` : ''}</b><small>${b.text}</small></button>` }).join('')
      $('f-gauge').hidden = ph !== 'fight'
      go.className = `r-act ${ph === 'bite' ? 'bite' : ph === 'wait' ? '' : 'ready'}`
      go.querySelector('b')!.textContent = ph === 'wait' ? 'Wait' : ph === 'bite' ? 'Hook it!' : ph === 'fight' ? 'Hold to reel' : ph === 'idle' ? 'Cast' : 'Cast again'
      go.querySelector('small')!.textContent = ph === 'wait' ? 'Tap when the float goes under' : ph === 'fight' ? 'Let go when it runs' : ''
    }
    if (c && ph === 'fight') {
      const run = c.surge > 0, state = c.tension > M.TIGHT[1] ? 'hot' : c.tension >= M.TIGHT[0] ? 'good' : ''
      $('f-tension').style.width = pc(Math.min(1, c.tension)); $('f-dist').style.left = pc(1 - Math.min(1, c.dist))
      const say = run ? 'It runs! Let go' : state === 'good' ? 'Just right' : state === 'hot' ? 'Too tight' : 'Reel it in'
      if (bar !== state + say) { bar = state + say; $('f-gauge').className = `pill ${state}${run ? ' run' : ''}`; $('f-say').textContent = say }
    }
  }
  go.addEventListener('pointerdown', (e) => { e.preventDefault(); go.setPointerCapture(e.pointerId); press() })
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) go.addEventListener(t, release)
  go.addEventListener('contextmenu', (e) => e.preventDefault())
  // for a keyboard or a screen reader, where a press is only a click
  window.addEventListener('keydown', (e) => { if (on && (e.key === ' ' || e.key === 'Enter') && !e.repeat && !(e.target as HTMLElement).closest?.('#f-baits, #f-side')) { e.preventDefault(); press() } else if (on && e.key === ' ') e.preventDefault() })
  window.addEventListener('keyup', (e) => { if (on && (e.key === ' ' || e.key === 'Enter')) release() })
  window.addEventListener('blur', release)
  $('f-leave').addEventListener('click', () => close())
  $('f-catch').addEventListener('click', () => close(true))
  baits.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-bait]')
    if (b && !b.disabled) { m.fish.bait = +b.dataset.bait!; draw() }
  })

  // ---------------------------------------------------------------- the page
  function updatePage() {
    const f = m.fish, now = JSON.stringify([f, M.canRod(m), priceText(m, M.RODS[f.rod + 1]?.cost ?? {})])
    if (now === pageKey) return
    pageKey = now
    const lv = M.fishLevel(m), rod = M.RODS[f.rod + 1], open = M.FISH.map((_, k) => k).filter((k) => !M.isOld(k) && M.FISH[k].lv <= lv), next = M.FISH.find((q) => !q.old && q.lv > lv), old = M.FISH.map((_, k) => k).filter(M.isOld)
    page.innerHTML = `<button type="button" class="price" data-do="go"><b>Go fishing</b></button>
      <h3>Catch</h3>${open.map((k) => { const q = M.FISH[k], n = f.held[k]; return `<div class="fishrow${f.best[k] ? '' : ' unseen'}"><img alt="" src="${d.url(`fish${k}`, 24)}"><div><b>${f.best[k] ? q.name : 'Not caught yet'}${n ? ` <i>${n}</i>` : ''}</b><small>${f.best[k] ? `${mealText(q.meal)}. Biggest ${kilos(f.best[k])}` : ''}</small></div>${n ? `<button type="button" class="up" data-meal="${k}" aria-pressed="${f.meal === k}"><b>${f.meal === k ? 'Packed' : 'Pack'}</b></button><button type="button" class="up sell" data-sell="${k}"><b>$${fmt(n * q.price)}</b></button>` : ''}</div>` }).join('')}
      <p class="how">A packed fish is eaten when the next raid starts.${next ? ` ${next.name} bites from level ${next.lv}.` : ''}</p>
      <h3>Rod: ${M.RODS[f.rod].name}</h3>${rod ? `<button type="button" class="up proj" data-do="rod" ${M.canRod(m) ? '' : 'disabled'}><b>${rod.name}</b><em class="price">Buy</em><small>The line takes ${pc(rod.line / M.RODS[f.rod].line - 1)} more</small><small class="cost">${priceText(m, rod.cost)}</small></button>` : '<p class="how">The best there is.</p>'}
      <h3>The old ones</h3>${old.map((k) => { const q = M.FISH[k], got = f.best[k] > 0; return `<div class="fishrow${got ? '' : ' unseen'}"><img alt="" src="${d.url(`fish${k}`, 24)}"><div><b>${q.name}</b><small>${got ? Object.entries(q.old!).map(([x, n]) => M.fxText(x as M.FxId, n!)).join('. ') : `Only takes static ore, from level ${q.lv}`}</small></div></div>` }).join('')}`
  }
  page.addEventListener('click', (e) => {
    const q = (e.target as HTMLElement).closest('button')?.dataset
    if (!q) return
    if (q.do === 'go') { open(); return }
    if (q.do === 'rod') { if (M.buyRod(m)) d.tip(`${M.RODS[m.fish.rod].name} is yours`) }
    else if (q.meal) m.fish.meal = m.fish.meal === +q.meal ? -1 : +q.meal
    else if (q.sell) d.tip(`+$${fmt(M.sellFish(m, +q.sell))}`)
    d.changed()
  })
  return { open, close, step, press, release, updatePage, get on() { return on }, get cast() { return cast } }
}
