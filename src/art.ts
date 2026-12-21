// Pixel art drawn in code: the sprite sheet (rig, props, gems) and the three skyline layers.

export interface Spr { x: number; y: number; w: number; h: number }
type RGB = [number, number, number]

function rng(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  return { c, g: c.getContext('2d', { willReadFrequently: true })! }
}
const css = (c: RGB, k = 1, a = 1) => `rgba(${c.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join()},${a})`

/** Drawing helpers in sprite-local pixels. Alpha 0.8 marks a pixel as glowing (see SPRITE_FS). */
class Pen {
  constructor(private g: CanvasRenderingContext2D, private ox: number, private oy: number, private r: () => number) {}
  px(x: number, y: number, w: number, h: number, c: RGB, k = 1) { this.g.fillStyle = css(c, k); this.g.fillRect(this.ox + x, this.oy + y, w, h) }
  glow(x: number, y: number, w: number, h: number, c: RGB) { this.clear(x, y, w, h); this.g.fillStyle = css(c, 1, 0.8); this.g.fillRect(this.ox + x, this.oy + y, w, h) }
  clear(x: number, y: number, w: number, h: number) { this.g.clearRect(this.ox + x, this.oy + y, w, h) }
  /** A cast block: outline, lit top and left, shaded right and foot, pour lines, pits and stains. */
  block(x: number, y: number, w: number, h: number, c: RGB = CONC, seam = 12) {
    this.px(x, y, w, h, INK)
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
      let k = 0.9 + this.r() * 0.09 - (j / h) * 0.16
      if (j === 1) k *= 1.32
      else if (i === 1) k *= 1.14
      else if (i >= w - 2 - Math.floor(w / 14)) k *= 0.68
      if (j === h - 2) k *= 0.72
      if (seam && j % seam === 0) k *= 0.76
      if (seam && j % seam === 1 && j > 1) k *= 1.08
      if (seam && j % seam === seam >> 1 && i % 9 === 4) k *= 0.55
      this.px(x + i, y + j, 1, 1, c, k)
    }
    for (let n = 0; n < (w * h) / 260; n++) {
      const i = 2 + Math.floor(this.r() * (w - 4)), l = 2 + Math.floor(this.r() * h * 0.35)
      for (let j = 1; j < Math.min(l, h - 1); j++) if (this.r() > 0.25) { this.g.fillStyle = 'rgba(20,18,20,.22)'; this.g.fillRect(this.ox + x + i, this.oy + y + j, 1, 1) }
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB, k = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
    for (let i = 0; i <= n; i++) this.px(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), t, t, c, k)
  }
  hazard(x: number, y: number, w: number, h: number) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, 1, 1, (i + j) % 6 < 3 ? YEL : INK, j === 0 ? 1.15 : 0.85)
  }
}
type Coat = { coat: RGB; legs: RGB; skin: RGB; hair: RGB; hat?: RGB; long?: boolean; apron?: RGB }
const SKIN: RGB[] = [[224, 176, 142], [168, 112, 78], [112, 74, 54], [236, 196, 168]]
const INK: RGB = [20, 20, 25]
const CONC: RGB = [150, 147, 144]
const STEEL: RGB = [104, 108, 118]
const DARK: RGB = [62, 64, 73]
const RUST: RGB = [130, 76, 50]
const YEL: RGB = [232, 178, 44]
const GOLD: RGB = [255, 200, 74]
const CYAN: RGB = [110, 236, 255]

/** Gem colours: cyan, magenta, green, violet. Used for the sprite, its light and its sparks. */
export const GEM_RGB: RGB[] = [[74, 226, 255], [255, 84, 206], [96, 255, 140], [168, 112, 255]]

export function buildAtlas() {
  const { c, g } = canvas(512, 512)
  const r = rng(7)
  const s: Record<string, Spr> = {}
  let cx = 1, cy = 1, row = 0
  const add = (name: string, w: number, h: number, draw: (p: Pen) => void) => {
    if (cx + w + 1 > 512) { cx = 1; cy += row + 1; row = 0 }
    draw(new Pen(g, cx, cy, r))
    s[name] = { x: cx, y: cy, w, h }
    cx += w + 1; row = Math.max(row, h)
  }

  /** Dark outline around whatever a sprite drew. */
  const outline = (name: string) => {
    const q = s[name], im = g.getImageData(q.x, q.y, q.w, q.h), a = (x: number, y: number) => (x < 0 || y < 0 || x >= q.w || y >= q.h ? 0 : im.data[(y * q.w + x) * 4 + 3])
    g.fillStyle = css(INK)
    for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) if (!a(x, y) && (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1))) g.fillRect(q.x + x, q.y + y, 1, 1)
  }
  /** A person, facing right: frame 0 stands, 1 to 4 walk. */
  const person = (name: string, o: Coat) => {
    const step = [[0, 0], [-2, 2], [-1, 1], [2, -2], [1, -1]]
    step.forEach(([l, b], f) => {
      add(name + f, 13, 20, (p) => {
        const up = f === 2 || f === 4 ? 1 : 0, y = 1 + (up ? 0 : 1)
        const leg = (d: number, k: number) => { p.px(5 + Math.round(d / 2), 13, 2, 3, o.legs, k); p.px(5 + d, 15, 2, 3, o.legs, k); p.px(5 + d, 18, 3, 1, [44, 40, 42], k) }
        leg(b, 0.65); leg(l, 1)
        const h = o.long ? 9 : 7
        p.px(4, y + 6, 5, h, o.coat); p.px(4, y + 6, 1, h, o.coat, 1.35); p.px(8, y + 6, 1, h, o.coat, 0.65); p.px(4, y + 6, 5, 1, o.coat, 1.3)
        if (o.apron) p.px(6, y + 8, 3, h - 1, o.apron)
        p.px(5 + Math.round(b / 2), y + 7, 2, 4, o.coat, 0.75); p.px(5 + Math.round(b / 2), y + 11, 2, 1, o.skin)
        p.px(4, y + 1, 5, 5, o.skin); p.px(4, y + 1, 1, 5, o.hair); p.px(4, y, 5, 2, o.hair); p.px(7, y + 3, 1, 1, INK)
        if (o.hat) { p.px(4, y - 1, 5, 2, o.hat, 1.15); p.px(4, y + 1, 6, 1, o.hat, 0.75) }
      })
      outline(name + f)
    })
  }
  person('runner', { coat: [92, 98, 116], legs: [60, 58, 66], skin: SKIN[0], hair: [60, 44, 36], hat: YEL, apron: [122, 84, 58] })
  person('smith', { coat: [120, 62, 50], legs: [56, 52, 58], skin: SKIN[1], hair: [32, 28, 30], apron: [84, 66, 56] })
  person('gemmer', { coat: [66, 58, 96], legs: [50, 48, 60], skin: SKIN[3], hair: [212, 210, 214], apron: [200, 196, 190] })
  person('cust0', { coat: [150, 58, 62], legs: [58, 60, 74], skin: SKIN[2], hair: [30, 26, 28], long: true })
  person('cust1', { coat: [72, 110, 118], legs: [72, 62, 56], skin: SKIN[0], hair: [170, 98, 48] })
  person('cust2', { coat: [168, 150, 112], legs: [54, 54, 62], skin: SKIN[3], hair: [80, 72, 70], hat: [70, 62, 60], long: true })
  person('cust3', { coat: [104, 82, 128], legs: [44, 46, 58], skin: SKIN[1], hair: [222, 190, 110] })
  person('cust4', { coat: [84, 100, 72], legs: [66, 60, 58], skin: SKIN[0], hair: [44, 36, 34], hat: [150, 74, 60] })

  // Forge: a bunker with an open hearth and a tall stack.
  add('forge', 78, 78, (p) => {
    p.block(8, 0, 15, 50, [128, 122, 120], 9); p.block(5, 0, 21, 6, CONC, 0); p.hazard(9, 9, 13, 2)
    p.block(2, 34, 74, 44); p.block(0, 30, 78, 9, [168, 164, 160], 0)
    p.px(30, 44, 42, 34, INK); p.px(31, 45, 40, 33, [48, 42, 44]); for (let j = 0; j < 33; j += 5) p.px(31, 45 + j, 40, 1, [48, 42, 44], 0.7)
    p.px(30, 43, 42, 2, STEEL, 1.1)
    for (let j = 0; j < 24; j++) { const w = 18 - Math.max(0, 5 - j); p.px(34 + ((18 - w) >> 1), 54 + j, w, 1, [112, 82, 74], j % 4 === 0 ? 0.55 : 0.95) }
    p.px(37, 61, 12, 13, INK); p.px(38, 60, 10, 1, INK)
    p.block(8, 52, 14, 9, DARK, 0); p.glow(10, 54, 10, 4, [255, 150, 60]); p.px(13, 53, 1, 6, INK); p.px(17, 53, 1, 6, INK)
    for (let i = 0; i < 4; i++) { p.px(8, 65 + i * 3, 14, 1, INK) }
    p.px(33, 32, 12, 5, INK); p.glow(34, 33, 10, 3, [255, 158, 54])
  })
  for (let f = 0; f < 3; f++) add('fire' + f, 10, 11, (p) => { for (let i = 0; i < 10; i++) { const h = Math.round(5 + 3 * Math.sin(i * 1.3 + f * 2.1) + r() * 2); for (let j = 0; j < h; j++) p.glow(i, 10 - j, 1, 1, j < 3 ? [255, 236, 160] : j < 6 ? [255, 170, 60] : [240, 92, 36]) } })
  add('anvil', 13, 8, (p) => { p.px(0, 0, 13, 3, INK); p.px(1, 0, 12, 2, STEEL, 1.3); p.px(4, 3, 5, 2, STEEL, 0.7); p.px(2, 5, 9, 3, INK); p.px(3, 5, 7, 2, STEEL, 0.8) })
  add('hammer', 8, 7, (p) => { p.px(0, 3, 5, 1, RUST); p.px(4, 1, 4, 5, INK); p.px(5, 2, 2, 3, STEEL, 1.5) })
  // Jeweler: a cantilevered kiosk, wide lit counter, a cut-stone sign on the roof.
  add('jeweler', 88, 70, (p) => {
    p.block(6, 28, 78, 42); p.block(0, 20, 88, 11, [168, 164, 164], 0); p.px(4, 31, 80, 2, INK)
    p.px(32, 35, 46, 23, INK); p.px(33, 36, 44, 22, [84, 70, 82]); for (let i = 0; i < 44; i += 6) p.px(33 + i, 36, 1, 22, [84, 70, 82], 0.7)
    p.px(34, 41, 12, 1, INK); p.px(64, 41, 12, 1, INK)
    for (const [x, k] of [[35, 0], [39, 2], [43, 1], [66, 3], [70, 0], [74, 1]]) p.glow(x, 39, 1, 2, GEM_RGB[k])
    p.glow(33, 35, 44, 1, [255, 226, 170])
    p.px(12, 42, 13, 28, INK); p.px(13, 43, 11, 27, [80, 62, 92]); p.px(13, 43, 11, 1, [80, 62, 92], 1.6); p.glow(15, 47, 7, 6, [255, 214, 150]); p.px(18, 47, 1, 6, INK); p.glow(22, 58, 1, 2, GOLD)
    // sign: big outline gem in neon
    p.px(52, 14, 3, 7, INK); p.px(38, 14, 3, 7, INK)
    const L = (x0: number, y0: number, x1: number, y1: number, c: RGB) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) p.glow(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1, c) }
    for (let j = 0; j < 17; j++) { const w = j < 6 ? 14 + j * 2 : 26 - (j - 5) * 2.2; p.px(Math.round(46 - w / 2), j, Math.round(w), 1, INK) }
    const M: RGB = [255, 96, 210]
    L(40, 1, 52, 1, M); L(40, 1, 35, 6, M); L(52, 1, 57, 6, M); L(35, 6, 57, 6, M); L(35, 6, 46, 16, M); L(57, 6, 46, 16, M); L(43, 6, 46, 15, CYAN); L(49, 6, 46, 15, CYAN); L(43, 6, 46, 1, CYAN); L(49, 6, 46, 1, CYAN)
    p.glow(6, 25, 20, 1, CYAN); p.glow(66, 25, 16, 1, CYAN)
  })
  add('counter', 50, 14, (p) => { p.block(0, 2, 50, 12, [120, 116, 124], 0); p.px(0, 0, 50, 3, INK); p.px(1, 0, 48, 2, [176, 150, 120]); p.hazard(3, 11, 44, 1) })
  add('crucible', 8, 7, (p) => { p.px(0, 0, 8, 7, INK); p.px(1, 1, 6, 5, STEEL, 0.8); p.glow(1, 0, 6, 2, [255, 190, 80]) })
  const bar = (p: Pen, hot: boolean) => { p.px(0, 0, 10, 5, INK); if (hot) { p.glow(1, 1, 8, 3, [255, 150, 50]); p.glow(2, 1, 6, 1, [255, 226, 140]) } else { p.px(1, 1, 8, 3, GOLD, 0.85); p.px(2, 1, 6, 1, [255, 236, 170]) } }
  add('barhot', 10, 5, (p) => bar(p, true)); add('bar', 10, 5, (p) => bar(p, false))
  GEM_RGB.forEach((col, k) => add('ring' + k, 11, 13, (p) => {
    for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { const d = Math.hypot(i - 4, j - 4); if (d > 2.5 && d < 4.4) p.px(1 + i, 4 + j, 1, 1, GOLD, i + j < 7 ? 1.1 : 0.72) }
    p.glow(3, 1, 5, 2, col); p.glow(4, 0, 3, 1, col.map((v) => (v + 510) / 3) as RGB); p.glow(4, 3, 3, 1, col); p.glow(5, 4, 1, 1, col); p.glow(4, 1, 1, 1, [255, 255, 255])
  }))
  GEM_RGB.forEach((col, k) => add('mini' + k, 7, 9, (p) => {
    p.px(1, 3, 5, 1, GOLD, 1.1); p.px(0, 4, 1, 3, GOLD, 1.1); p.px(6, 4, 1, 3, GOLD, 0.75); p.px(1, 7, 5, 1, GOLD, 0.8)
    p.glow(2, 0, 3, 3, col); p.glow(1, 1, 5, 1, col); p.glow(3, 0, 1, 1, [255, 255, 255])
  }))
  add('bubble', 19, 22, (p) => { p.px(1, 0, 17, 18, INK); p.px(0, 1, 19, 16, INK); p.px(7, 18, 5, 2, INK); p.px(8, 20, 3, 1, INK); p.px(2, 1, 15, 16, [236, 232, 224]); p.px(1, 2, 17, 14, [236, 232, 224]); p.px(2, 15, 15, 1, [190, 184, 178]); p.px(8, 17, 3, 2, [236, 232, 224]); p.px(9, 19, 1, 1, [236, 232, 224]) })
  add('coin', 14, 14, (p) => { for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) { const d = Math.hypot(i - 6.5, j - 6.5); if (d < 7) p.px(i, j, 1, 1, [120, 224, 130], d > 6 ? 0.15 : d > 4.8 ? (i + j < 13 ? 1.2 : 0.75) : 0.62) } p.px(6, 3, 2, 8, [214, 255, 214]); p.px(4, 4, 6, 1, [214, 255, 214]); p.px(4, 4, 1, 3, [214, 255, 214]); p.px(4, 6, 6, 1, [214, 255, 214]); p.px(9, 7, 1, 3, [214, 255, 214]); p.px(4, 9, 6, 1, [214, 255, 214]) })
  // Boulders for the surface.
  ;[[16, 11], [27, 18], [40, 25]].forEach(([w, h], k) => add('rock' + k, w, h, (p) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = (i / (w - 1)) * 2 - 1, v = 1 - j / (h - 1), a = Math.atan2(v, u), R = 0.9 + 0.07 * Math.sin(a * 5 + k * 2) + 0.05 * Math.sin(a * 9 + k), d = Math.hypot(u, v)
      if (d > R) continue
      const facet = Math.floor((v * 0.75 - u * 0.5 + 0.12 * Math.sin(i * 0.9 + j * 0.5)) * 4) / 4
      p.px(i, j, 1, 1, [122, 120, 124], d > R - 1.6 / w * 1.2 ? 0.18 : (0.62 + facet * 0.42) * (0.94 + r() * 0.1) * (Math.abs(Math.sin(i * 0.33 + j * 0.7 + k)) < 0.07 ? 0.5 : 1))
    }
  }))

  // The tower: two battered concrete piers, steel bracing, a heavy crown.
  add('tower', 76, 128, (p) => {
    for (let k = 0; k < 4; k++) {
      const y0 = 24 + k * 22, a = 19 - k * 2.6, b = 56 + k * 2.6
      p.line(a, y0 + 20, b, y0, 2, INK); p.line(a, y0, b, y0 + 20, 2, INK)
      p.line(a, y0 + 19, b, y0 - 1, 1, STEEL, 0.95); p.line(a, y0 - 1, b, y0 + 19, 1, STEEL, 1.15)
      p.px(Math.round(a), y0 + 20, Math.round(b - a), 3, INK); p.px(Math.round(a), y0 + 20, Math.round(b - a), 1, STEEL, 1.2)
    }
    for (let j = 0; j < 104; j++) {
      const o = Math.round((103 - j) * 0.115), w = 9 + Math.round(j * 0.035)
      for (const side of [0, 1]) {
        const x = side ? 76 - o - w : o
        for (let i = 0; i < w; i++) {
          let k = 0.92 + r() * 0.08
          if (i === 0 || i === w - 1) k = 0.14
          else if (i === 1) k *= 1.25
          else if (i >= w - 3) k *= 0.66
          if (j % 13 === 0) k *= 0.62; else if (j % 13 === 1) k *= 1.14
          if (j % 13 === 6 && i === w >> 1) k *= 0.4
          p.px(x + i, 24 + j, 1, 1, CONC, k)
        }
      }
    }
    p.block(8, 10, 60, 16, CONC, 0); p.block(14, 3, 48, 9, [128, 126, 126], 0)
    p.px(24, 14, 28, 8, INK); for (let i = 0; i < 6; i++) p.px(26 + i * 4, 15, 2, 6, STEEL, 0.8)
    p.hazard(10, 23, 13, 2); p.hazard(53, 23, 13, 2)
    p.glow(11, 16, 9, 2, CYAN); p.glow(56, 16, 9, 2, CYAN)
    p.px(37, 0, 2, 4, INK)
  })
  add('base', 116, 16, (p) => {
    p.block(8, 0, 100, 9, CONC, 0); p.block(0, 6, 116, 10, [128, 125, 123], 0)
    p.hazard(42, 1, 32, 3); p.px(49, 4, 18, 12, INK)
    for (const x of [14, 28, 82, 96]) p.glow(x, 10, 5, 1, GOLD)
  })
  // Machine house, stencilled, one long strip window.
  add('house', 62, 50, (p) => {
    p.px(44, 0, 8, 14, INK); p.px(45, 1, 6, 12, DARK, 1.2); p.px(45, 1, 2, 12, DARK, 1.7); p.px(43, 3, 10, 2, INK)
    p.block(4, 10, 54, 40); p.block(0, 8, 62, 7, [168, 164, 160], 0)
    p.px(9, 20, 32, 7, INK); p.glow(10, 21, 30, 5, GOLD)
    for (const x of [16, 23, 30]) p.px(x, 20, 2, 7, INK)
    p.px(45, 30, 10, 20, INK); p.px(46, 31, 8, 19, DARK); p.px(46, 31, 8, 1, STEEL, 1.4); p.glow(52, 40, 1, 2, CYAN)
    for (let i = 0; i < 4; i++) { p.px(9, 33 + i * 3, 13, 2, INK); p.px(9, 33 + i * 3, 13, 1, STEEL, 0.7) }
    const D = ['110', '101', '101', '101', '110'], S = ['111', '100', '111', '001', '111']
    for (const [ox, L] of [[27, D], [32, S]] as const) L.forEach((l, j) => [...l].forEach((v, i) => { if (v === '1') p.px(ox + i, 36 + j, 1, 1, YEL, 0.85) }))
  })
  add('hopper', 50, 42, (p) => {
    for (const x of [8, 38]) { p.px(x, 20, 5, 22, INK); p.px(x + 1, 20, 2, 22, STEEL, 1.1); p.px(x + 3, 20, 1, 22, STEEL, 0.6) }
    p.line(11, 40, 38, 24, 2, INK); p.line(11, 40, 38, 24, 1, STEEL)
    for (let j = 0; j < 22; j++) {
      const q = j < 11 ? 0 : (j - 11) * 1.7
      const x = Math.round(q), w = 50 - 2 * x
      for (let i = 0; i < w; i++) p.px(x + i, 6 + j, 1, 1, CONC, i === 0 || i === w - 1 || j === 21 ? 0.14 : (j === 0 ? 1.25 : 0.95 - j * 0.014) * (i > w - 6 ? 0.68 : i < 3 ? 1.12 : 1) * (0.95 + r() * 0.08))
    }
    p.hazard(3, 13, 44, 3); p.px(5, 5, 40, 2, INK)
    for (let i = 0; i < 38; i++) { const h = Math.round(2 + 3 * Math.sin((i / 37) * Math.PI) + r() * 1.4); for (let j = 0; j < h; j++) p.px(6 + i, 6 - j, 1, 1, r() > 0.62 ? GOLD : [92, 88, 88], 0.75 + r() * 0.4) }
    p.glow(24, 18, 2, 2, CYAN)
  })
  add('chute', 34, 26, (p) => { p.line(0, 2, 30, 18, 6, INK); p.line(1, 3, 30, 19, 3, STEEL, 0.8); p.line(1, 3, 30, 19, 1, STEEL, 1.4) })
  add('block', 20, 15, (p) => { p.block(1, 3, 18, 9, YEL, 0); p.px(4, 6, 12, 3, INK); p.glow(9, 7, 2, 1, CYAN); p.px(8, 0, 4, 4, INK); p.px(7, 11, 6, 4, INK); p.px(8, 11, 2, 3, STEEL, 1.4) })
  // Auger: 16 px repeat, scrolled to look like it turns.
  add('auger', 13, 48, (p) => {
    p.px(4, 0, 5, 48, INK); p.px(5, 0, 3, 48, STEEL, 0.9); p.px(5, 0, 1, 48, STEEL, 1.4)
    for (let j = 0; j < 48; j++) for (let i = 0; i < 13; i++) {
      // each blade sweeps down across the front: lit rim, body, shaded underside, outline
      const q = (((j - i * 0.62) % 16) + 16) % 16, e = i === 0 || i === 12
      if (q < 6) p.px(i, j, 1, 1, [142, 136, 132], q < 1 ? 1.45 : q < 3 ? (e ? 0.6 : 1.02 - i * 0.02) : q < 5 ? 0.6 : 0.16)
    }
  })
  for (let f = 0; f < 4; f++) add('bit' + f, 30, 22, (p) => {
    for (let j = 0; j < 22; j++) {
      const w = j < 5 ? 11 : Math.round(26 * Math.pow(1 - (j - 5) / 17.5, 0.72)) + 2
      const x = 15 - (w >> 1)
      for (let i = 0; i < w; i++) {
        const u = (i / w - 0.5) * 2
        let k = 1.25 - Math.abs(u + 0.25) * 0.75
        if ((i + j * 2 + f * 2 + 40) % 8 < 2) k *= 0.42; else if ((i + j * 2 + f * 2 + 40) % 8 === 2) k *= 1.5
        if (i === 0 || i === w - 1) k = 0.2
        p.px(x + i, j, 1, 1, j < 5 ? DARK : [168, 150, 120], k)
      }
      if (j > 13 && w > 3) for (let i = 1; i < w - 1; i++) if ((i + j * 2 + f * 2 + 40) % 8 > 4) p.glow(x + i, j, 1, 1, j > 18 ? [255, 236, 170] : [255, 158, 54])
    }
  })
  add('lamp', 15, 46, (p) => { p.block(3, 40, 7, 6, CONC, 0); p.px(5, 4, 3, 37, INK); p.px(5, 4, 1, 37, STEEL, 1.1); p.px(5, 2, 10, 3, INK); p.px(6, 2, 8, 1, STEEL, 1.2); p.glow(10, 5, 4, 2, CYAN) })
  add('wall', 5, 7, (p) => { p.px(0, 0, 5, 7, INK); p.glow(1, 2, 3, 3, GOLD) })
  for (let k = 0; k < 4; k++) add('tree' + k, 46, 60, (p) => {
    const q = rng(40 + k * 9)
    const C: RGB = [74, 68, 70]
    const br = (x: number, y: number, a: number, l: number, t: number) => {
      for (let i = 0; i < l; i++) { x += Math.cos(a); y += Math.sin(a); a += (q() - 0.5) * 0.28; const w = Math.max(1, Math.round(t * (1 - (i / l) * 0.5))); p.px(Math.round(x), Math.round(y), w, 1, C, 0.75); p.px(Math.round(x), Math.round(y), 1, 1, C, 1.35) }
      if (l > 5) { const n = 2 + (q() > 0.6 ? 1 : 0); for (let i = 0; i < n; i++) br(x, y, a + (i - (n - 1) / 2) * 0.85 + (q() - 0.5) * 0.4, l * (0.55 + q() * 0.18), t * 0.6) }
    }
    br(21, 60, -Math.PI / 2 + (q() - 0.5) * 0.2, 16 + q() * 6, 4)
  })
  // Leftovers of the city standing in the ash.
  add('ruin0', 58, 44, (p) => {
    p.block(0, 8, 14, 36); p.block(44, 18, 14, 26); p.block(0, 2, 40, 9, CONC, 0); p.clear(34, 2, 6, 3); p.clear(37, 5, 3, 2)
    p.line(40, 7, 47, 10, 1, RUST); p.line(40, 9, 45, 15, 1, RUST); p.line(48, 18, 46, 11, 1, RUST); p.line(53, 18, 55, 12, 1, RUST)
  })
  add('ruin1', 34, 58, (p) => {
    p.block(0, 0, 34, 58, [138, 136, 138]); for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { p.px(5 + i * 9, 7 + j * 12, 6, 7, INK); p.px(5 + i * 9, 13 + j * 12, 6, 1, CONC, 1.2) }
    for (let i = 0; i < 34; i++) p.clear(i, 0, 1, Math.max(0, Math.round(i * 0.45 - 4 + r() * 4)))
    p.line(28, 12, 30, 3, 1, RUST); p.line(22, 9, 21, 2, 1, RUST); p.glow(14, 31, 6, 7, [255, 170, 70])
  })
  add('slab', 40, 20, (p) => { for (let i = 0; i < 36; i++) { const y = Math.round(12 - i * 0.3); p.px(i, y, 1, 8, INK); p.px(i, y + 1, 1, 6, CONC, 0.8 + r() * 0.1); p.px(i, y, 1, 1, CONC, 1.3) } p.line(35, 4, 39, 1, 1, RUST); p.line(35, 7, 39, 7, 1, RUST) })
  add('sign', 20, 24, (p) => { p.px(9, 10, 2, 14, INK); p.px(9, 10, 1, 14, STEEL); p.px(0, 0, 20, 12, INK); p.px(1, 1, 18, 10, YEL, 0.85); p.px(1, 1, 18, 1, YEL, 1.1); p.px(9, 3, 2, 4, INK); p.px(9, 8, 2, 1, INK); p.px(14, 7, 4, 4, INK) })
  for (let k = 0; k < 3; k++) add('grass' + k, 9, 7, (p) => { for (let i = 0; i < 6; i++) { const x = 1 + Math.floor(r() * 7), h = 2 + Math.floor(r() * 5); p.px(x, 7 - h, 1, h, [116, 120, 106], 0.6 + r() * 0.6) } })
  for (let k = 0; k < 3; k++) add('ore' + k, 5, 5, (p) => { p.px(1, 0, 3, 5, INK); p.px(0, 1, 5, 3, INK); p.px(1, 1, 3, 3, [120, 112, 108]); p.px(1, 1, 1, 1, [180, 170, 160]); p.glow(1 + k % 3, 1 + ((k * 2) % 3), 1, 1, GOLD); p.glow(2, 2, 2, 1, GOLD) })
  GEM_RGB.forEach((col, k) => add('gem' + k, 13, 15, (p) => {
    const W = [3, 7, 9, 11, 11, 11, 9, 9, 7, 5, 5, 3, 1]
    W.forEach((w, j) => {
      const x = 6 - (w >> 1)
      p.px(x - 1, j + 1, w + 2, 1, INK)
      for (let i = 0; i < w; i++) {
        const u = i / Math.max(1, w - 1)
        let q = j < 4 ? (u < 0.3 ? 0.85 : u < 0.7 ? 1.05 : 0.62) : u < 0.34 ? 0.66 : u < 0.66 ? 0.95 : 0.42
        if (j === 4) q = 1.2
        const white = (j < 3 && u > 0.25 && u < 0.5) || (j > 4 && j < 8 && i === (w >> 1) - 1) ? 0.6 : q > 1 ? 0.25 : 0
        p.glow(x + i, j + 1, 1, 1, col.map((v) => Math.min(255, v * q + (255 - v * q) * white)) as RGB)
      }
    })
    p.px(5, 0, 3, 1, INK); p.px(6, 14, 1, 1, INK)
  }))
  add('socket', 27, 27, (p) => {
    for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283 + r() * 0.4; let x = 13, y = 13; const l = 9 + r() * 5; for (let i = 0; i < l; i++) { x += Math.cos(a) + (r() - 0.5) * 0.9; y += Math.sin(a) + (r() - 0.5) * 0.9; p.px(Math.round(x), Math.round(y), i < 7 ? 2 : 1, 1, INK, 0.8) } }
    for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) if (Math.hypot(i, j) < 8 + r()) p.px(13 + i, 13 + j, 1, 1, INK, 0.7)
  })
  add('oreicon', 14, 13, (p) => {
    const W = [5, 9, 11, 13, 14, 14, 14, 13, 13, 11, 9, 6]
    W.forEach((w, j) => { const x = (14 - w) >> 1; for (let i = 0; i < w; i++) p.px(x + i, j, 1, 1, [128, 122, 120], i === 0 || i === w - 1 || j === 0 || j === 11 ? 0.15 : 1.35 - (i / w) * 0.5 - (j / 12) * 0.5) })
    for (const [x, y, w, h] of [[4, 2, 3, 3], [9, 5, 3, 2], [3, 7, 2, 2], [6, 8, 4, 2]]) { p.px(x, y, w, h, GOLD, 0.85); p.px(x, y, w - 1, 1, [255, 232, 150]) }
  })
  add('dot', 1, 1, (p) => p.px(0, 0, 1, 1, [255, 255, 255]))
  for (let k = 0; k < 3; k++) add('puff' + k, 9 + k * 3, 9 + k * 3, (p) => { const q = 4 + k * 1.5; for (let j = 0; j < 9 + k * 3; j++) for (let i = 0; i < 9 + k * 3; i++) if (Math.hypot(i - q, j - q) < q - r() * 1.6) p.px(i, j, 1, 1, [150, 148, 154], j < q ? 1 : 0.78) })
  return { canvas: c, s }
}

/** One sprite as an image for the page (counters, flying gems). */
export function spriteUrl(atlas: HTMLCanvasElement, s: Spr, size = 16) {
  const { c, g } = canvas(size, size)
  g.drawImage(atlas, s.x, s.y, s.w, s.h, (size - s.w) >> 1, (size - s.h) >> 1, s.w, s.h)
  const d = g.getImageData(0, 0, size, size)
  for (let i = 3; i < d.data.length; i += 4) if (d.data[i]) d.data[i] = 255
  g.putImageData(d, 0, 0)
  return c.toDataURL()
}

/** Skyline layer, 1024 wide (repeats). Red = light and shade, green > 0.5 = a window, blue = its colour. */
export function buildCity(k: 0 | 1 | 2) {
  const W = 1024, H = 360
  const { c, g } = canvas(W, H)
  const r = rng(100 + k * 17)
  const fill = (x: number, y: number, w: number, h: number, v: number) => {
    g.fillStyle = `rgb(${Math.round(v * 255)},0,0)`
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    g.fillRect(x, y, w, h)
    if (x + w > W) g.fillRect(x - W, y, w, h)
    if (x < 0) g.fillRect(x + W, y, w, h)
  }
  const win = (x: number, y: number, w: number, h: number) => {
    const t = r()
    g.fillStyle = `rgb(120,${140 + Math.floor(r() * 110)},${t < 0.62 ? 40 : t < 0.88 ? 115 : 220})`
    g.fillRect(((Math.round(x) % W) + W) % W, Math.round(y), w, h)
  }
  /** A slab from the ground up to `top`, shaded on one side, with ribs or floors. */
  const slab = (x: number, top: number, w: number, bottom = H) => {
    const h = bottom - top, base = 0.36 + r() * 0.12
    fill(x, top, w, h, base)
    fill(x, top, w, 2, base + 0.3)
    fill(x, top, Math.max(1, w * 0.1), h, base + 0.13)
    fill(x + w * 0.68, top + 2, w * 0.32, h, base - 0.17)
    const style = r()
    if (style < 0.4) for (let i = 4; i < w - 2; i += 5) fill(x + i, top + 6, 1, h, base - 0.12)
    else if (style < 0.8) for (let j = 8; j < h; j += 8) fill(x + 2, top + j, w - 4, 2, base - 0.14)
    else for (let j = 8; j < h; j += 14) for (let i = 4; i < w - 8; i += 10) fill(x + i, top + j, 6, 8, base - 0.16)
    const lit = k === 0 ? 0.012 : k === 1 ? 0.03 : 0.035
    for (let j = 9; j < h - 40; j += 8) for (let i = 4; i < w - 4; i += 5) if (r() < lit) win(x + i, top + j, k === 2 ? 3 : 2, k === 0 ? 1 : 2)
    return base
  }
  const tower = (x: number, h: number, w: number) => {
    const top = H - h, t = r()
    if (t < 0.28) { slab(x, top, w); slab(x + w * 0.55, top + h * 0.28, w * 0.8) } // stepped pair
    else if (t < 0.5) { // heavy head on a thin stem
      slab(x + w * 0.24, top + h * 0.2, w * 0.52)
      slab(x - w * 0.14, top, w * 1.28, top + h * 0.3); fill(x - w * 0.14, top + h * 0.3 - 2, w * 1.28, 2, 0.08)
    } else if (t < 0.66) { // upside-down ziggurat
      for (let i = 5; i >= 0; i--) { const q = w * (0.5 + (5 - i) * 0.13); slab(x + w / 2 - q / 2, top + (i * h) / 6, q, i === 5 ? H : top + ((i + 1) * h) / 6) }
    } else if (t < 0.82) { // twin slabs joined by bridges
      slab(x, top, w * 0.36); slab(x + w * 0.64, top + h * 0.09, w * 0.36)
      for (let j = 0.18; j < 0.8; j += 0.21) { fill(x + w * 0.3, top + h * j, w * 0.4, 8, 0.36); fill(x + w * 0.3, top + h * j, w * 0.4, 1, 0.65) }
    } else { // snapped off
      slab(x, top, w)
      for (let i = 0; i < w; i++) { const cut = Math.abs(Math.sin(i * 0.35 + x)) * 9 + i * 0.5 + r() * 3; g.clearRect((Math.round(x) + i + W) % W, top - 1, 1, cut) }
    }
    if (r() < 0.5) { const a = 14 + r() * 26, ax = x + w * (0.25 + r() * 0.3); if (t < 0.5) { fill(ax, top - a, 1, a, 0.3); if (r() < 0.6) { g.fillStyle = 'rgb(120,200,220)'; g.fillRect(((Math.round(ax) % W) + W) % W, Math.round(top - a), 1, 1) } } }
  }
  const [lo, hi, step] = ([[60, 170, 52], [50, 150, 62], [18, 82, 80]] as const)[k]
  fill(0, H - (k === 2 ? 8 : 26), W, 60, 0.3)
  if (k === 0) { // the great broken ring
    const cx = 330, cy = H - 120, R = 128
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const d = Math.hypot(x, y), a = Math.atan2(y, x)
      if (d < R && d > R - 22 && !(a > -1.35 && a < -0.72 + Math.sin(d) * 0.05)) fill(cx + x, cy + y, 1, 1, (d > R - 3 ? 0.62 : d < R - 19 ? 0.2 : 0.4) - (Math.floor(a * 22) % 4 === 0 ? 0.12 : 0) - (x > 0 ? 0.08 : 0))
    }
    slab(cx - 24, H - 34, 48)
  }
  for (let x = 0; x < W; ) {
    const w = (k === 0 ? 24 : k === 1 ? 26 : 30) + r() * (k === 2 ? 44 : 34)
    // keep the nearest layer low behind the drill so the tower reads clearly
    const mid = k === 2 && x > 380 && x < 640 ? 0.35 : 1
    tower(x, (lo + Math.pow(r(), 1.6) * (hi - lo)) * mid, w)
    x += w * 0.7 + r() * step
  }
  return c
}
