// The skill tree page: the web drawn on its own canvas as mycelium threads and buds, to drag and zoom, and a card for
// the node picked. Low resolution, scaled up in whole pixels like the game itself.
import * as M from './core/mine'
import { fmt } from './format'
import { GLYPHS } from './font'

type C3 = [number, number, number]
const PATH_C: Record<M.Attr, C3> = { might: [255, 104, 84], arcana: [192, 128, 255], tech: [90, 226, 255], precision: [255, 212, 84], vigour: [110, 238, 134], guard: [122, 162, 255] }
const TOWN_C: C3 = [255, 176, 102]
const css = (c: C3, k = 1, a = 1) => `rgba(${c.map((v) => Math.min(255, Math.round(v * k))).join(',')},${a})`
const colour = (n: M.TreeNode): C3 => {
  if (n.town) return TOWN_C
  if (n.path) return PATH_C[n.path]
  const [a, b] = M.mixOf(n).map((p) => PATH_C[p])
  return [0, 1, 2].map((i) => (a[i] + b[i]) / 2) as C3
}
/** Icons, 9 x 9. */
const ICON: Record<string, string> = {
  sword: '.......##|......###|.....###.|....###..|#..###...|.####....|..##.....|.#.##....|#...#....', shield: '#########|#...#...#|#...#...#|#...#...#|#########|#...#...#|.#..#..#.|..#.#.#..|...###...',
  heart: '.##...##.|####.####|#########|#########|#########|.#######.|..#####..|...###...|....#....', star: '....#....|....#....|...###...|#########|.#######.|..#####..|..#####..|.##...##.|.#.....#.',
  eye: '.........|..#####..|.#.....#.|#...#...#|#..###..#|#...#...#|.#.....#.|..#####..|.........', gear: '...#.#...|.#######.|.##...##.|##.....##|.#.....#.|##.....##|.##...##.|.#######.|...#.#...',
  coin: '..#####..|.##.#.##.|##.####.#|##.#....#|##.###..#|##...#..#|##.###..#|.##.#.##.|..#####..', bolt: '....####.|...###...|..###....|.######..|....##...|...##....|..##.....|.##......|.#.......',
  leaf: '......###|...######|..####.##|.####.###|.###.###.|.##.####.|.#.####..|.#.......|#........', clock: '..#####..|.#..#..#.|#...#...#|#...#...#|#...###.#|#.......#|#.......#|.#.....#.|..#####..',
  drop: '....#....|...###...|...###...|..#####..|.###.###.|.##.####.|.##.####.|.#######.|..#####..', flame: '...#.....|...##....|..###..#.|.####.##.|.#######.|####.####|###...###|.##...##.|..##.##..',
  gem: '..#####..|.#.#.#.#.|#########|#..#.#..#|.#.#.#.#.|..#.#.#..|..#.#.#..|...###...|....#....', hammer: '.######..|########.|########.|.######..|...##....|...##....|...##....|...##....|...##....',
  arrow: '....#####|......###|.....#.##|....#...#|...#....#|..#......|##.......|##.#.....|..##.....', skull: '..#####..|.#######.|#..###..#|#..###..#|####.####|.###.###.|..#####..|..#.#.#..|..#.#.#..',
  boot: '..####...|..####...|..####...|..####...|..#####..|..#######|..#######|.........|..#######', house: '....#....|...###...|..#####..|.#######.|#########|.##...##.|.##.#.##.|.##.#.##.|.##.#.##.',
  axe: '..##.....|.####.##.|.#######.|.#######.|..##.##..|.....##..|......##.|......##.|.......##', drill: '#########|.#######.|.##..###.|..#####..|..###.#..|...###...|...#.#...|....#....|....#....',
  turret: '......###|..#######|..#####..|...###...|...###...|..#####..|.##.#.##.|##..#..##|#...#...#', ring: '...###...|..#####..|...###...|..#####..|.#.....#.|#.......#|#.......#|.#.....#.|..#####..',
  up: '....#....|...###...|..##.##..|.##...##.|....#....|...###...|..##.##..|.##...##.|.........', meat: '.######..|#######..|#######..|#.#####..|#######..|......#..|......##.|.......##|........#',
  spikes: '#...#...#|#...#...#|##.###.##|##.###.##|#########|#########|.#######.|..#####..|...###...', tree: '...###...|.#######.|#########|####.####|.###.###.|...###...|....#....|...###...|..#####..',
  snow: '....#....|.#..#..#.|..#.#.#..|...###...|#########|...###...|..#.#.#..|.#..#..#.|....#....', chain: '.####....|##..##...|#....#...|##..####.|.####..##|...#....#|...##..##|....####.|.........',
  leap: '...###...|..#####..|.##...##.|.#.....#.|.........|....#....|#...#...#|##.###.##|#########', comet: '......###|.....####|....#####|...#.###.|..#.#.#..|.#.#.#...|#.#.#....|.#.#.....|#.#......', bomb: '......#.#|.....#...|...##..#.|..#####..|.#######.|.#######.|.#######.|..#####..|...###...',
  cloud: '.........|..###....|.#####.#.|#########|#########|.#######.|..#...#..|#...#...#|..#...#..', rain: '#..#..#..|#..#..#..|##.##.##.|.#..#..#.|.........|..#..#..#|..#..#..#|.##.##.##|..#..#..#', hand: '..#.#.#..|..#.#.#..|..#.#.#.#|..#####.#|#.#######|########.|.#######.|..#####..|..#####..',
  anvil: '#########|.########|..#######|...####..|....##...|....##...|...####..|.########|.########',
}
const FX_ICON: Partial<Record<M.FxId, string>> = {
  might: 'axe', arcana: 'gem', tech: 'gear', precision: 'eye', vigour: 'leaf', guard: 'shield', atk: 'sword', def: 'shield', hp: 'heart', hpp: 'heart', crush: 'hammer', leech: 'drop', find: 'star', swift: 'sword',
  execute: 'skull', haste: 'bolt', burn: 'flame', echo: 'up', gems: 'gem', static: 'bolt', dodge: 'boot', foreman: 'clock', sentry: 'turret', crit: 'eye', cruel: 'skull', bane: 'skull', feast: 'meat', luck: 'star', opener: 'arrow',
  regen: 'heart', xp: 'up', offline: 'clock', overheal: 'heart', block: 'shield', thorns: 'spikes', ward: 'shield', bulk: 'shield', crew: 'house', price: 'coin', arc: 'bolt', over: 'up', ricochet: 'arrow', bark: 'tree', counter: 'spikes',
  spree: 'skull', primed: 'bolt', calm: 'eye', sturdy: 'shield', stay: 'flame', blaze: 'flame', tap: 'drill', store: 'house', sale: 'coin', lab: 'star', smith: 'anvil', scrap: 'gear', slots: 'house', greed: 'coin', soft: 'shield',
  combo: 'chain', rage: 'flame', soul: 'skull', rend: 'axe', chill: 'snow', tempo: 'clock', ready: 'bolt', bounty: 'star', hands: 'hand', 'w-rot': 'leaf', 'w-shock': 'bolt', 'w-heat': 'flame', 'w-cold': 'snow',
  'a-leap': 'leap', 'a-meteor': 'comet', 'a-bash': 'shield', 'a-cloud': 'cloud', 'a-rain': 'rain', 'a-mine': 'bomb',
  'at-forester': 'tree', 'at-jeweler': 'ring', 'at-drill': 'drill', 'at-butcher': 'meat', 'at-farm': 'leaf', 'at-forge': 'anvil', 'at-armory': 'hammer',
}
const R: Record<M.NodeKind, number> = { core: 13, small: 8, notable: 11, hybrid: 11, key: 15 }
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }

interface Deps { m: M.Mine; changed: () => void; tip: (t: string) => void; close: () => void }
export function treePage(d: Deps) {
  const { m } = d, box = document.getElementById('tree')!
  box.innerHTML = `<canvas></canvas><div class="pill thead"><div><b>Skill tree</b><small></small></div><button type="button" class="up tzoom" data-z="1" aria-label="Zoom in">+</button><button type="button" class="up tzoom" data-z="-1" aria-label="Zoom out">−</button><button type="button" class="up tzoom" data-x="1" aria-label="Close">×</button></div><div class="tcard" hidden></div>`
  const cv = box.querySelector('canvas')!, g = cv.getContext('2d')!, info = box.querySelector<HTMLElement>('.thead small')!, card = box.querySelector<HTMLElement>('.tcard')!
  // ---------------------------------------------------------------- threads: wobbly like roots, square in the circuit
  interface Thread { a: M.TreeNode; b: M.TreeNode; pts: [number, number][] }
  const threads: Thread[] = []
  M.NODES.forEach((a, i) => a.links.forEach((l) => {
    const j = M.NODES.findIndex((n) => n.id === l), b = M.NODES[j]
    if (j < i) return
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), pts: [number, number][] = [], seed = i * 31 + j, straight = a.path === 'tech' && b.path === 'tech'
    const bend = straight ? 0 : (hash(seed) - 0.5) * len * 0.3
    for (let k = 0, n = Math.ceil(len * 1.1); k <= n; k++) {
      const t = k / n, w = Math.sin(t * Math.PI), o = bend * w + (straight ? 0 : Math.sin(t * 9 + seed) * 1.4 * w), x = Math.round(a.x + dx * t - (dy / len) * o), y = Math.round(a.y + dy * t + (dx / len) * o), last = pts[pts.length - 1]
      if (!last || last[0] !== x || last[1] !== y) pts.push([x, y])
    }
    threads.push({ a, b, pts })
  }))
  // ---------------------------------------------------------------- the still part: rock, hairs, threads, buds
  const HALF = 385, still = document.createElement('canvas'), sg = still.getContext('2d')!, rock = document.createElement('canvas'), rg = rock.getContext('2d')!
  still.width = still.height = rock.width = rock.height = HALF * 2
  {
    const im = rg.createImageData(HALF * 2, HALF * 2)
    for (let y = 0; y < HALF * 2; y++) for (let x = 0; x < HALF * 2; x++) {
      const wx = x - HALF, wy = y - HALF, r = Math.hypot(wx, wy), i = (y * HALF * 2 + x) * 4
      // a haze in each path's colour behind its part, dithered like the cave
      let turn = (Math.atan2(wy, wx) * 180) / Math.PI + 90
      turn = ((turn % 360) + 360) % 360
      const k = Math.round(turn / 60) % 6, off = Math.abs(((turn + 30) % 60) - 30) / 30, c = PATH_C[M.RING[k]]
      const lit = Math.max(0, 1 - Math.abs(r - 200) / 200) * (1 - off * 0.75) * 0.17, bay = ((x & 1) * 2 + (y & 1) * 3 - (x & 1) * (y & 1) * 4) / 4 - 0.5
      const q = Math.max(0, Math.round((lit * 60 + bay * 0.9)) / 60), grain = 0.9 + hash(Math.floor(x / 3) * 57 + Math.floor(y / 2) * 131) * 0.2, edge = Math.max(0, Math.min(1, (HALF - r) / 50))
      im.data[i] = (17 + c[0] * q) * grain; im.data[i + 1] = (15 + c[1] * q) * grain; im.data[i + 2] = (24 + c[2] * q) * grain; im.data[i + 3] = 255
      if (edge < 1 && hash(x * 13 + y * 7) > edge) { im.data[i] = 17; im.data[i + 1] = 15; im.data[i + 2] = 24 }
    }
    rg.putImageData(im, 0, 0)
  }
  function text(to: CanvasRenderingContext2D, s: string, cx: number, y: number, c: string) {
    const rows = [...s].map((ch) => (GLYPHS[ch] ?? '..').split('|')), w = rows.reduce((a, q) => a + q[0].length + 1, -1)
    let x = Math.round(cx - w / 2)
    for (const q of rows) {
      for (const [shift, f] of [[1, '#0b0910'], [0, c]] as const) { to.fillStyle = f; q.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') to.fillRect(x + i + shift, y + j + shift, 1, 1) }) }
      x += q[0].length + 1
    }
  }
  /** Is this point inside a node's shape, at radius r? Round buds, square town plates, eight-sided notables, diamond keystones. */
  function inside(n: M.TreeNode, x: number, y: number, r: number): boolean {
    const a = Math.abs(x), b = Math.abs(y)
    if (n.kind === 'key') return a + b <= r * 1.15 && a <= r && b <= r
    if (n.town && n.kind !== 'core') return a <= r - 1 && b <= r - 1 && a + b < (r - 1) * 2 - 1
    if (n.kind === 'hybrid') return a <= r && b <= r && a + b / 2 <= r && b <= r - 1
    if (n.kind === 'notable') return a <= r && b <= r && a + b <= r * 1.42
    return Math.hypot(x, y) <= r + 0.3
  }
  function bud(to: CanvasRenderingContext2D, n: M.TreeNode, X: number, Y: number, have: boolean, near: boolean) {
    const r = R[n.kind], c = colour(n), big = n.kind !== 'small'
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      if (!inside(n, x, y, r)) continue
      const rim = !inside(n, x, y, r - 1), ring = big && !rim && inside(n, x, y, r - 2) && !inside(n, x, y, r - 3), up = x + y < 0
      to.fillStyle = rim ? '#0b0910' : !inside(n, x, y, r - 2) ? (have ? css(c, up ? 1.1 : 0.75) : near ? css(c, up ? 0.62 : 0.42) : up ? '#5a5664' : '#3e3b48')
        : ring && have ? css(c, 0.5) : have ? css(c, up ? 0.34 : 0.24) : near ? css(c, up ? 0.17 : 0.13) : '#211e29'
      to.fillRect(X + x, Y + y, 1, 1)
    }
    const rows = ICON[n.kind === 'core' ? 'drill' : FX_ICON[Object.keys(n.fx)[0] as M.FxId] ?? 'star'].split('|')
    to.fillStyle = have ? '#fff8ea' : near ? css(c, 0.95) : '#6f6b7a'
    rows.forEach((row, j) => { for (let i = 0; i < 9; i++) if (row[i] === '#') to.fillRect(X + i - 4, Y + j - 4, 1, 1) })
  }
  function redraw() {
    sg.drawImage(rock, 0, 0)
    // fine hairs growing off the threads
    for (const [i, t] of threads.entries()) for (let k = 0; k < 5; k++) {
      const p = t.pts[Math.floor(hash(i * 9 + k) * t.pts.length)], a = hash(i * 7 + k * 3) * 6.283
      sg.fillStyle = 'rgba(120,108,140,.25)'
      if (!(t.a.path === 'tech' && t.b.path === 'tech')) for (let s = 1, n = 5 + hash(i + k) * 9; s < n; s++) sg.fillRect(HALF + Math.round(p[0] + Math.cos(a + s * 0.09) * s), HALF + Math.round(p[1] + Math.sin(a + s * 0.09) * s), 1, 1)
    }
    for (const t of threads) {
      const A = M.learned(m, t.a.id), B = M.learned(m, t.b.id), far = t.b.id === 'core' ? t.a : t.b, c = colour(A && !B ? t.b : B && !A ? t.a : far.town && t.a.path ? t.a : far)
      for (const [x, y] of t.pts) {
        const X = HALF + x, Y = HALF + y
        if (A && B) { sg.fillStyle = css(c, 1, 0.22); sg.fillRect(X - 1, Y - 1, 3, 3) } else { sg.fillStyle = '#0b0910'; sg.fillRect(X, Y, 2, 2) }
      }
      for (const [x, y] of t.pts) { sg.fillStyle = A && B ? css(c, 0.95) : A || B ? css(c, 0.45) : '#4b4658'; sg.fillRect(HALF + x, HALF + y, 1, 1) }
    }
    for (const n of M.NODES) {
      const have = M.learned(m, n.id), near = !have && M.reachable(m, n.id), X = HALF + n.x, Y = HALF + n.y
      if (have) { const r = R[n.kind] + 9, h = sg.createRadialGradient(X, Y, 4, X, Y, r); h.addColorStop(0, css(colour(n), 1, 0.5)); h.addColorStop(1, css(colour(n), 1, 0)); sg.fillStyle = h; sg.fillRect(X - r, Y - r, r * 2, r * 2) }
      bud(sg, n, X, Y, have, near)
    }
    M.RING.forEach((p, k) => { const a = ((k * 60 - 90) * Math.PI) / 180, r = k % 3 === 0 ? 347 : 352; text(sg, M.ATTR[p].name, HALF + Math.cos(a) * r, HALF + Math.sin(a) * r - 4 + (k === 1 || k === 5 ? -10 : k === 2 || k === 4 ? 10 : 0), css(PATH_C[p], 0.9)) })
  }
  // ---------------------------------------------------------------- the view
  let px = 2, cam = { x: 0, y: 0 }, pick: string | null = null, on = false, key = '', burst: { n: M.TreeNode; t: number } | null = null
  const W = () => cv.width, H = () => cv.height
  function size() { cv.width = Math.ceil(box.clientWidth / px); cv.height = Math.ceil(box.clientHeight / px); cv.style.width = `${cv.width * px}px`; cv.style.height = `${cv.height * px}px` }
  const clamp = () => { cam.x = Math.max(-340, Math.min(340, cam.x)); cam.y = Math.max(-340, Math.min(340, cam.y)) }
  function zoom(to: number, cx = box.clientWidth / 2, cy = box.clientHeight / 2) {
    to = Math.max(1, Math.min(4, to))
    if (to === px) return
    cam.x += (cx - box.clientWidth / 2) * (1 / px - 1 / to); cam.y += (cy - box.clientHeight / 2) * (1 / px - 1 / to)
    px = to; clamp(); size()
  }
  function frame(now: number) {
    if (!on) return
    requestAnimationFrame(frame)
    const ox = Math.round(W() / 2 - cam.x), oy = Math.round(H() / 2 - cam.y), t = now / 1000
    g.fillStyle = '#110f18'; g.fillRect(0, 0, W(), H())
    g.drawImage(still, ox - HALF, oy - HALF)
    // signals run outward along what is learned
    threads.forEach((q, i) => {
      if (!M.learned(m, q.a.id) || !M.learned(m, q.b.id)) return
      const out = Math.hypot(q.a.x, q.a.y) < Math.hypot(q.b.x, q.b.y), n = q.pts.length, s = Math.floor((t * 26 + i * 17) % (n + 40))
      for (let k = 0; k < 5; k++) { const p = q.pts[out ? s - k : n - 1 - s + k]; if (p) { g.fillStyle = `rgba(255,250,240,${0.9 - k * 0.18})`; g.fillRect(ox + p[0], oy + p[1], 1, 1) } }
    })
    // what can be learned right now breathes
    for (const n of M.NODES) {
      if (M.nodeState(m, n.id) !== 'ok') continue
      const r = R[n.kind], a = 0.35 + 0.35 * Math.sin(t * 3 + n.x)
      g.fillStyle = css(colour(n), 1.1, a)
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (inside(n, x, y, r - 1) && !inside(n, x, y, r - 2)) g.fillRect(ox + n.x + x, oy + n.y + y, 1, 1)
    }
    if (burst) {
      const q = burst, age = (now - q.t) / 700
      if (age >= 1) burst = null
      else for (let k = 0; k < 40; k++) { const a = hash(k) * 6.283, r = R[q.n.kind] + age * (14 + hash(k + 50) * 34); g.fillStyle = css(colour(q.n), 1.2, 1 - age); g.fillRect(ox + Math.round(q.n.x + Math.cos(a) * r), oy + Math.round(q.n.y + Math.sin(a) * r + age * age * 14), 1, 1) }
    }
    const p = pick && M.nodeOf(pick)
    if (p) {
      const r = R[p.kind] + 3
      g.fillStyle = '#ffffff'
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const x = ox + p.x + sx * r, y = oy + p.y + sy * r; g.fillRect(Math.min(x, x - sx * 3), y, 4, 1); g.fillRect(x, Math.min(y, y - sy * 3), 1, 4) }
    }
  }
  // ---------------------------------------------------------------- the card
  function show() {
    const n = pick ? M.nodeOf(pick)! : null
    card.hidden = !n
    const left = M.pointsLeft(m)
    info.textContent = left > 0 ? `${left} point${left === 1 ? '' : 's'} to spend` : `Next point in ${M.toNextPoint(m)} level${M.toNextPoint(m) === 1 ? '' : 's'}`
    info.classList.toggle('some', left > 0)
    if (!n) return
    card.style.setProperty('--t', css(colour(n)))
    const c = M.NODE_COST[n.kind], st = M.nodeState(m, n.id), fs = M.forgetState(m, n.id)
    const where = n.kind === 'core' ? '' : n.kind === 'hybrid' ? M.mixOf(n).map((p) => M.ATTR[p].name).join(' and ') : n.path ? M.ATTR[n.path].name : 'Town'
    if (n.kind === 'core') {
      card.innerHTML = `<b>${n.name}</b><p>Everything grows from here. Every ${M.LEVELS_PER_TREE_POINT} skill levels, all buildings together, give a point. A boss beaten for the first time gives ${M.BOSS_POINTS}, and every ${M.FLOORS_PER_POINT} floors of the descent give one more.</p><dl><dt>Points</dt><dd>${left} of ${M.treePoints(m)} left</dd><dt>Static ore</dt><dd>${fmt(m.rare)}</dd><dt>Boss cores</dt><dd>${fmt(m.raid.cores)}</dd></dl>${m.tree.length ? `<button type="button" class="up sell" data-do="all" ${m.money < M.forgetAllCost(m) ? 'disabled' : ''}><b>Forget everything</b><small>$${fmt(M.forgetAllCost(m))}, gives back all points, ore and cores</small></button>` : ''}`
      return
    }
    const bit = (n: number, have: number, one: string, many = one) => (n ? `<i class="${st !== 'have' && have < n ? 'short' : ''}">${n} ${n === 1 ? one : many}</i>` : '')
    const cost = [bit(c.pts, left, 'point', 'points'), bit(c.rare, m.rare, 'static ore'), bit(c.cores, m.raid.cores, 'boss core', 'boss cores')].filter(Boolean).join(', ')
    card.innerHTML = `<b>${n.name}</b><small>${where}${n.kind === 'key' ? ', keystone' : n.town && n.path ? ', for the town' : ''}</small><ul>${Object.entries(n.fx).map(([f, v]) => `<li>${M.fxText(f as M.FxId, v)}</li>`).join('')}</ul>${st === 'have'
      ? `<button type="button" class="up sell" data-do="forget" ${fs === 'ok' ? '' : 'disabled'}><b>Forget</b><small>${fs === 'holds' ? 'Other nodes hang on this one' : `$${fmt(c.undo)}, gives back ${cost}`}</small></button>`
      : `<button type="button" class="up" data-do="learn" ${st === 'ok' ? '' : 'disabled'}><b>Learn</b><small>${st === 'far' ? `Learn a node next to it first. ${cost}` : cost}</small></button>`}`
  }
  function refresh() {
    const now = JSON.stringify([m.tree, M.treePoints(m), M.toNextPoint(m), m.rare, m.raid.cores, pick, pick === 'core' ? m.money >= M.forgetAllCost(m) : pick && M.forgetState(m, pick)])
    if (now === key) return
    key = now
    redraw(); show()
  }
  box.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button')
    if (!b || b.disabled) return
    if (b.dataset.x) { d.close(); return }
    if (b.dataset.z) { zoom(px + +b.dataset.z); return }
    const n = pick ? M.nodeOf(pick)! : null
    if (b.dataset.do === 'learn' && n && M.learn(m, n.id)) burst = { n, t: performance.now() }
    else if (b.dataset.do === 'forget' && n) M.forget(m, n.id)
    else if (b.dataset.do === 'all') M.forgetAll(m)
    d.changed()
    refresh()
  })
  // drag, pinch, wheel, tap
  const touch = new Map<number, { x: number; y: number }>()
  let moved = 0, span = 0
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touch.size === 1) moved = 0; span = 0 })
  cv.addEventListener('pointermove', (e) => {
    const p = touch.get(e.pointerId)
    if (!p) return
    const dx = e.clientX - p.x, dy = e.clientY - p.y
    p.x = e.clientX; p.y = e.clientY
    moved += Math.abs(dx) + Math.abs(dy)
    if (touch.size === 2) {
      const [a, b] = [...touch.values()], q = Math.hypot(a.x - b.x, a.y - b.y)
      moved = 99
      if (!span) span = q
      else if (q > span * 1.35) { zoom(px + 1, (a.x + b.x) / 2, (a.y + b.y) / 2); span = q } else if (q < span / 1.35) { zoom(px - 1, (a.x + b.x) / 2, (a.y + b.y) / 2); span = q }
    }
    if (moved > 5) { cam.x -= dx / px / touch.size; cam.y -= dy / px / touch.size; clamp() }
  })
  const up = (e: PointerEvent) => {
    if (!touch.delete(e.pointerId) || e.type === 'pointercancel' || moved > 5) return
    const r = box.getBoundingClientRect(), x = (e.clientX - r.left) / px - W() / 2 + cam.x, y = (e.clientY - r.top) / px - H() / 2 + cam.y
    const near = M.NODES.map((n) => ({ n, d: Math.hypot(n.x - x, n.y - y) - R[n.kind] })).sort((a, b) => a.d - b.d)[0]
    pick = near.d < 6 ? near.n.id : null
    refresh()
  }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up)
  let wheel = 0
  cv.addEventListener('wheel', (e) => { e.preventDefault(); wheel += e.deltaY; if (Math.abs(wheel) > 60) { zoom(px - Math.sign(wheel), e.clientX, e.clientY); wheel = 0 } }, { passive: false })
  window.addEventListener('resize', () => { if (on) size() })
  return {
    open() { on = true; box.hidden = false; document.body.classList.add('treed'); cam = { x: 0, y: 0 }; pick = null; key = ''; px = box.clientWidth < 720 ? 2 : box.clientHeight > 1100 ? 3 : 2; size(); refresh(); requestAnimationFrame(frame) },
    close() { on = false; box.hidden = true; document.body.classList.remove('treed') },
    update() { if (on) refresh() },
    due: () => M.pointsLeft(m) > 0 && M.NODES.some((n) => M.nodeState(m, n.id) === 'ok'),
    pick(id: string) { pick = id; refresh() },
  }
}
