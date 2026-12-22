// Pixel art drawn in code: the sprite sheet (rig, props, gems) and the three skyline layers.

export interface Spr { x: number; y: number; w: number; h: number }
export type RGB = [number, number, number]

export function rng(seed: number) {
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
  /** The same pen, moved down by dy. */
  down(dy: number) { return new Pen(this.g, this.ox, this.oy + dy, this.r) }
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
export const INK: RGB = [20, 20, 25]
export const CONC: RGB = [150, 147, 144]
export const STEEL: RGB = [104, 108, 118]
export const DARK: RGB = [62, 64, 73]
const RUST: RGB = [130, 76, 50]
export const YEL: RGB = [232, 178, 44]
const GOLD: RGB = [255, 200, 74]
export const CYAN: RGB = [110, 236, 255]

/** Gem colours: cyan, magenta, green, violet. Used for the sprite, its light and its sparks. */
export const GEM_RGB: RGB[] = [[74, 226, 255], [255, 84, 206], [96, 255, 140], [168, 112, 255]]

/** The four metals: gold, iron, viridium, umbrite. */
export const METAL_RGB: RGB[] = [[255, 200, 74], [150, 192, 232], [70, 232, 146], [172, 104, 255]]

/** Gem colour of each ring design. */
export const RING_RGB: RGB[] = [GEM_RGB[0], GEM_RGB[1], GEM_RGB[2], GEM_RGB[3], [255, 150, 90], [224, 240, 255]]

export function buildAtlas() {
  const { c, g } = canvas(512, 1024)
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
  /** A creature, facing right, 17 x 24 with its feet on row 22: frame 0 rests, 1 to 4 move. */
  const creature = (name: string, draw: (p: Pen, step: number, up: number) => void) => {
    [0, -2, -1, 2, 1].forEach((step, f) => { add(name + f, 17, 24, (p) => draw(p, step, f === 2 || f === 4 ? 1 : 0)); outline(name + f) })
  }
  /** A solid shape, lit from the top left. */
  const shape = (p: Pen, c: RGB, has: (x: number, y: number) => boolean, w = 16, h = 23) => {
    for (let y = 1; y < h; y++) for (let x = 1; x < w; x++) if (has(x, y))
      p.px(x, y, 1, 1, c, !has(x, y - 1) || !has(x - 1, y) ? 1.4 : !has(x, y + 1) || !has(x + 1, y) ? 0.6 : 0.95 + r() * 0.1)
  }
  const leg = (p: Pen, c: RGB, x: number, top: number, d: number, k = 1) => p.line(x, top, x + d, 22, 1, c, k)
  // carries ingots: a walking block of concrete on four thin legs
  creature('runner', (p, d, up) => {
    for (const [x, k] of [[5, -1], [11, 1]] as const) { leg(p, STEEL, x, 15, d * k, 1.1); leg(p, STEEL, x + 2, 15, -d * k, 0.7) }
    shape(p, CONC, (x, y) => x > 2 && x < 15 && y > 8 - up && y < 16 - up)
    p.hazard(3, 14 - up, 12, 2); p.glow(11, 11 - up, 2, 2, CYAN)
  })
  // works the forge: a little iron stove on stubby legs, fire behind its grate
  creature('smith', (p, d, up) => {
    const iron: RGB = [96, 106, 132]
    p.px(5 + Math.sign(d), 19, 2, 4, iron, 0.8); p.px(11 - Math.sign(d), 19, 2, 4, iron, 0.6)
    shape(p, iron, (x, y) => { const v = y + up; return (v > 7 && v < 20 && x > 2 && x < 15 && !((v === 8 || v === 19) && (x === 3 || x === 14))) || (v > 5 && v < 9 && x > 4 && x < 13) || (v > 1 && v < 8 && x > 4 && x < 8) || (v === 2 && x > 3 && x < 9) })
    p.px(3, 12 - up, 12, 1, INK, 1.4)
    p.glow(9, 9 - up, 1, 2, [255, 214, 120]); p.glow(12, 9 - up, 1, 2, [255, 214, 120])
    p.px(6, 14 - up, 8, 4, INK)
    for (const x of [7, 9, 11, 13]) if (x < 13) { p.glow(x, 15 - up, 1, 1, [255, 190, 80]); p.glow(x, 16 - up, 1, 1, [255, 116, 36]) }
    p.glow(5, 1 + (up ? 0 : 1), 1, 1, [255, 150, 60])
  })
  // makes the rings: a floating crystal with one wide eye and two shards circling it
  creature('gemmer', (p, d, up) => {
    shape(p, [122, 92, 172], (x, y) => Math.abs(x - 8) / 5.4 + Math.abs(y + up - 11) / 8.6 < 1)
    p.px(6, 10 - up, 6, 3, INK); p.glow(8, 10 - up, 3, 3, [255, 150, 232]); p.px(9, 11 - up, 1, 1, INK)
    p.glow(2, 7 + up + d, 1, 2, [196, 140, 255]); p.glow(14, 14 - up - d, 1, 2, [196, 140, 255])
  })
  // makes tools and weapons: a hovering obelisk with a slit of light and three loose blades around it
  creature('armorer', (p, d, up) => {
    shape(p, [70, 84, 98], (x, y) => { const v = y + up; return v > 1 && v < 20 && Math.abs(x - 8) < (v < 8 ? 1.2 + (v - 1) * 0.45 : 4.4 - (v - 8) * 0.28) })
    p.glow(8, 6 - up, 1, 7, [90, 255, 176]); p.glow(7, 8 - up, 3, 1, [90, 255, 176])
    const q = Math.sign(d)
    p.line(2, 6 + q, 2, 11 + q, 1, STEEL, 1.5); p.line(14, 9 - q, 14, 14 - q, 1, STEEL, 1.5); p.line(3, 16 - q, 5, 19 - q, 1, STEEL, 1.2)
  })
  // buys the ore: a ray that glides in with a crate slung below
  ;[0, 1].forEach((f) => {
    add('hauler' + f, 35, 26, (p) => {
      p.line(12, 10, 10, 18, 1, STEEL); p.line(22, 10, 24, 18, 1, STEEL)
      shape(p, [86, 100, 134], (x, y) => { const a = Math.abs(x - 17); return (a / 10) ** 2 + ((y - 9) / 5.2) ** 2 < 1 || (a > 7 && a < 17 && Math.abs(y - (8 + (f ? 1 : -1) * (a - 7) * 0.45)) < 2.4 - (a - 7) * 0.12) }, 34, 25)
      p.block(9, 17, 17, 8, CONC, 0); p.hazard(10, 20, 15, 2)
      p.glow(21, 7, 3, 2, CYAN); p.glow(15, 11, 1, 1, GEM_RGB[3]); p.glow(12, 10, 1, 1, GEM_RGB[3])
    })
    outline('hauler' + f)
  })
  // customers
  creature('cust0', (p, d, up) => { // a leaning slab with a slit of light
    leg(p, STEEL, 6, 17, d); leg(p, STEEL, 10, 17, -d)
    shape(p, [122, 74, 92], (x, y) => { const v = y + up, o = Math.floor((18 - v) / 7); return v > 1 && v < 18 && x > 4 + o && x < 11 + o })
    p.glow(10, 5 - up, 1, 6, GEM_RGB[1])
  })
  creature('cust1', (p, d, up) => { // an eye on three legs
    leg(p, [72, 118, 130], 5, 14, d - 1); leg(p, [72, 118, 130], 8, 15, -d, 0.7); leg(p, [72, 118, 130], 11, 14, d + 1)
    shape(p, [72, 118, 130], (x, y) => (x - 8) ** 2 + (y + up - 10) ** 2 < 31)
    p.px(8, 8 - up, 5, 5, [226, 232, 232]); p.glow(10, 9 - up, 3, 3, GEM_RGB[0]); p.px(11, 10 - up, 1, 1, INK)
  })
  creature('cust2', (p, d, up) => { // a drifting pyramid trailing threads
    for (const [x, l] of [[5, 5], [8, 7], [11, 4]]) p.line(x, 15 - up, x - d / 2, 14 + l - up, 1, [96, 150, 110], 0.8)
    shape(p, [92, 128, 98], (x, y) => { const v = y + up; return v > 3 && v < 16 && Math.abs(x - 8) < (v - 2) * 0.5 })
    p.px(7, 10 - up, 5, 3, INK); p.glow(9, 10 - up, 2, 3, GEM_RGB[2])
  })
  creature('cust3', (p, d, up) => { // three stones that keep each other company
    const q = Math.sign(d)
    shape(p, [150, 140, 122], (x, y) => ((x - 8) / 5.6) ** 2 + ((y - 19) / 3.6) ** 2 < 1)
    shape(p, [124, 116, 134], (x, y) => ((x - 8 - q) / 4.4) ** 2 + ((y + up - 12) / 2.9) ** 2 < 1)
    shape(p, [164, 128, 96], (x, y) => ((x - 8 + q) / 3.4) ** 2 + ((y + up * 2 - 6) / 2.7) ** 2 < 1)
    p.glow(8 - q, 6 - up * 2, 1, 1, YEL); p.glow(10 - q, 6 - up * 2, 1, 1, YEL)
  })
  creature('cust4', (p, d, up) => { // a bell that swims through the air
    for (let i = 0; i < 4; i++) for (let j = 0; j < 7 - (i % 2) * 2; j++) p.px(4 + i * 3 + Math.round(Math.sin(j * 0.9 + d + i) * 0.9), 13 + j - up, 1, 1, [142, 108, 196], 1.1 - j * 0.09)
    shape(p, [104, 80, 150], (x, y) => { const v = y + up; return v < 13 && ((x - 8) / 6.8) ** 2 + ((v - 12) / 8.6) ** 2 < 1 })
    for (const x of [4, 7, 10, 13]) p.glow(x, 11 - up, 1, 1, GEM_RGB[3])
    p.glow(9, 7 - up, 1, 2, GEM_RGB[0]); p.glow(12, 7 - up, 1, 2, GEM_RGB[0])
  })

  // Forge: a bunker with an open hearth and a tall stack.
  add('forge', 78, 112, (q) => {
    const p = q.down(34)
    q.block(61, 18, 7, 48, STEEL, 6); q.block(57, 13, 15, 6, DARK, 0); q.px(59, 18, 11, 1, INK); q.glow(60, 17, 9, 1, [255, 120, 50])
    for (const y of [30, 44]) q.px(60, y, 9, 2, INK)
    q.block(9, 3, 13, 34, [122, 116, 116], 7); q.block(6, 0, 19, 5, CONC, 0); q.hazard(10, 12, 11, 2); q.hazard(10, 26, 11, 2)
    for (let y = 6; y < 36; y += 3) q.px(23, y, 3, 1, STEEL, 1.2); q.px(22, 5, 1, 32, INK); q.px(26, 5, 1, 32, INK)
    p.block(8, 0, 15, 50, [128, 122, 120], 9); p.block(5, 0, 21, 6, CONC, 0); p.hazard(9, 9, 13, 2)
    p.block(2, 34, 74, 44); p.block(0, 30, 78, 9, [168, 164, 160], 0)
    p.px(30, 44, 42, 34, INK); p.px(31, 45, 40, 33, [48, 42, 44]); for (let j = 0; j < 33; j += 5) p.px(31, 45 + j, 40, 1, [48, 42, 44], 0.7)
    p.px(30, 43, 42, 2, STEEL, 1.1)
    for (let j = 0; j < 24; j++) { const w = 18 - Math.max(0, 5 - j); p.px(34 + ((18 - w) >> 1), 54 + j, w, 1, [112, 82, 74], j % 4 === 0 ? 0.55 : 0.95) }
    p.px(37, 61, 12, 13, INK); p.px(38, 60, 10, 1, INK)
    p.block(8, 52, 14, 9, DARK, 0); p.glow(10, 54, 10, 4, [255, 150, 60]); p.px(13, 53, 1, 6, INK); p.px(17, 53, 1, 6, INK)
    p.px(33, 32, 24, 5, INK); p.px(34, 33, 22, 3, [58, 40, 34])
  })
  for (let f = 0; f < 3; f++) add('fire' + f, 10, 11, (p) => { for (let i = 0; i < 10; i++) { const h = Math.round(5 + 3 * Math.sin(i * 1.3 + f * 2.1) + r() * 2); for (let j = 0; j < h; j++) p.glow(i, 10 - j, 1, 1, j < 3 ? [255, 236, 160] : j < 6 ? [255, 170, 60] : [240, 92, 36]) } })
  add('anvil', 13, 8, (p) => { p.px(0, 0, 13, 3, INK); p.px(1, 0, 12, 2, STEEL, 1.3); p.px(4, 3, 5, 2, STEEL, 0.7); p.px(2, 5, 9, 3, INK); p.px(3, 5, 7, 2, STEEL, 0.8) })
  // The smith's reach: loose pieces of his own iron that float in line, ending in a mould that presses the ingot into shape.
  const IRON: RGB = [96, 106, 132]
  add('link', 4, 4, (p) => { p.px(1, 0, 2, 4, INK); p.px(0, 1, 4, 2, INK); p.px(1, 1, 2, 2, IRON, 1.3); p.glow(2, 2, 1, 1, [255, 140, 50]) })
  add('mould', 11, 6, (p) => {
    p.px(2, 0, 7, 6, INK); p.px(1, 1, 9, 5, INK); p.px(0, 3, 11, 3, INK)
    p.px(3, 1, 5, 1, IRON, 1.5); p.px(2, 2, 7, 1, IRON, 1.1); p.px(1, 3, 9, 2, IRON, 0.75)
    p.clear(2, 5, 7, 1); p.glow(2, 4, 7, 1, [255, 170, 70]); p.glow(5, 1, 1, 1, [255, 214, 120])
  })
  // the ingot before it has its shape: a molten lump, then a rough slab
  add('lump0', 9, 5, (p) => { p.px(3, 0, 4, 5, INK); p.px(1, 1, 7, 4, INK); p.glow(3, 1, 3, 1, [255, 236, 160]); p.glow(2, 2, 5, 1, [255, 186, 84]); p.glow(2, 3, 5, 1, [240, 110, 36]) })
  add('lump1', 9, 5, (p) => { p.px(2, 0, 4, 5, INK); p.px(1, 1, 7, 4, INK); p.px(0, 3, 9, 2, INK); p.glow(2, 1, 4, 1, [255, 240, 176]); p.glow(2, 2, 5, 1, [255, 182, 78]); p.glow(1, 3, 6, 1, [234, 100, 34]) })
  // Jeweler: a cantilevered kiosk, wide lit counter, a cut-stone sign on the roof.
  add('jeweler', 88, 118, (q) => {
    const p = q.down(48)
    q.block(8, 16, 10, 54, [138, 130, 148], 9); q.px(7, 30, 12, 2, INK); q.px(7, 48, 12, 2, INK)
    for (const y of [22, 38, 56]) q.glow(12, y, 2, 3, [255, 150, 232])
    q.px(6, 13, 14, 4, INK); q.px(7, 14, 12, 2, [176, 168, 180])
    for (let j = 0; j < 13; j++) { const w = j < 5 ? 3 + j * 2 : 13 - (j - 5) * 1.6; q.px(Math.round(13 - w / 2), j, Math.round(w), 1, INK) }
    for (let j = 1; j < 12; j++) { const w = j < 5 ? 1 + j * 2 : 11 - (j - 5) * 1.6; if (w > 0) q.px(Math.round(13 - w / 2), j, Math.round(w), 1, [120, 90, 160], j < 5 ? 1.2 : 0.8) }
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
    p.px(3, 23, 17, 5, INK); p.px(4, 24, 15, 3, [48, 36, 52]);
  })
  add('counter', 50, 14, (p) => { p.block(0, 2, 50, 12, [120, 116, 124], 0); p.px(0, 0, 50, 3, INK); p.px(1, 0, 48, 2, [176, 150, 120]); p.hazard(3, 11, 44, 1) })
  add('crucible', 8, 7, (p) => { p.px(0, 0, 8, 7, INK); p.px(1, 1, 6, 5, STEEL, 0.8); p.glow(1, 0, 6, 2, [255, 190, 80]) })
  // Weaponsmith: a low vault, a window for the rack on the left, the workshop open on the right, a neon blade on the roof.
  const VIR: RGB = [80, 255, 170], VIO: RGB = [150, 104, 255]
  const neon = (p: Pen, c: RGB, ...pts: number[]) => { for (let k = 0; k + 3 < pts.length; k += 2) { const [x0, y0, x1, y1] = pts.slice(k), n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) p.glow(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1, c) } }
  add('armory', 104, 104, (q) => {
    const p = q.down(24)
    q.px(3, 0, 4, 44, INK); q.px(4, 0, 2, 43, STEEL, 1.2); for (let y = 3; y < 42; y += 4) q.px(4, y, 2, 1, INK)
    q.px(3, 0, 66, 3, INK); q.px(4, 1, 64, 1, STEEL, 1.3); for (let x = 8; x < 66; x += 6) q.px(x, 2, 1, 1, INK)
    q.px(0, 2, 4, 4, INK); q.px(1, 3, 2, 2, DARK)
    p.block(4, 27, 96, 53, [132, 134, 140]); p.block(0, 18, 104, 11, [166, 166, 168], 0); p.px(4, 29, 96, 2, INK)
    p.px(8, 33, 50, 26, INK); p.px(9, 34, 48, 24, [46, 50, 62]); for (let i = 0; i < 48; i += 8) p.px(9 + i, 34, 1, 24, [46, 50, 62], 0.7)
    p.px(9, 36, 48, 1, STEEL, 0.7); p.px(7, 58, 52, 3, INK); p.px(8, 58, 50, 1, STEEL, 1.4)
    p.hazard(9, 74, 48, 2); for (const x of [12, 28, 44]) { p.px(x, 65, 9, 5, INK); p.px(x + 1, 66, 7, 3, DARK) }
    p.px(63, 33, 34, 47, INK); p.px(64, 34, 32, 46, [38, 42, 50]); for (let j = 0; j < 46; j += 6) p.px(64, 34 + j, 32, 1, [38, 42, 50], 0.65)
    p.px(3, 20, 21, 6, INK); p.px(4, 21, 19, 4, [34, 44, 42])
    for (const x of [38, 68]) p.px(x, 11, 3, 8, INK)
    p.px(17, 5, 14, 7, INK); p.px(27, 0, 7, 17, INK); for (let j = 0; j < 9; j++) p.px(33, 4 + j, 62 - Math.round(Math.abs(j - 4) * 3.6), 1, INK)
    neon(p, VIR, 34, 5, 79, 5, 92, 8, 79, 11, 34, 11); neon(p, VIO, 40, 8, 64, 8); neon(p, VIO, 30, 1, 28, 4, 28, 12, 30, 15); neon(p, VIO, 32, 3, 32, 13); neon(p, VIR, 18, 7, 26, 7); neon(p, VIR, 18, 9, 26, 9)
  })
  add('crate', 29, 10, (p) => {
    p.px(0, 0, 29, 10, INK); for (const y of [1, 5]) { p.px(1, y, 27, 3, [112, 104, 100], 0.95); p.px(1, y, 27, 1, [112, 104, 100], 1.35) }
    for (const x of [0, 26]) { p.px(x, 0, 3, 10, INK); p.px(x + (x ? 0 : 1), 0, 2, 9, STEEL, 1.2) }
    p.hazard(9, 5, 11, 3)
  })
  add('tray', 13, 5, (p) => { p.px(0, 0, 13, 5, INK); p.px(1, 1, 11, 3, [112, 104, 100]); p.px(1, 1, 11, 1, [112, 104, 100], 1.4); p.px(4, 2, 5, 1, INK) })
  add('plinth', 17, 7, (p) => { p.px(0, 0, 17, 4, INK); p.px(1, 0, 15, 2, STEEL, 1.2); p.glow(3, 2, 11, 1, VIR); p.px(4, 4, 9, 3, INK); p.px(5, 4, 7, 2, STEEL, 0.7) })
  add('neonflame', 9, 12, (p) => { neon(p, [255, 120, 40], 4, 0, 5, 3, 8, 6, 7, 10, 5, 11, 3, 11, 1, 10, 0, 7, 2, 4, 4, 0); neon(p, [255, 200, 90], 4, 6, 5, 8, 4, 9, 3, 8, 4, 6) })
  // Tools and weapons, handle low left, head high right.
  const IRO: RGB = [150, 172, 200], GRIP: RGB = [74, 66, 78], UMB: RGB = [84, 66, 124]
  const arc = (p: Pen, cx: number, cy: number, R: number, a0: number, a1: number, t: number, c: RGB, lit: RGB | null) => {
    for (let y = 1; y < 19; y++) for (let x = 1; x < 19; x++) {
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), a = ((Math.atan2(dy, dx) * 180) / Math.PI + 720 - a0) % 360, q = a / (a1 - a0)
      if (q > 1 || d > R) continue
      const w = t * Math.sin(Math.min(1, Math.min(q, 1 - q) * 3.2 + 0.15) * 1.57)
      if (d > R - w) { if (lit && d > R - 1.1) p.glow(x, y, 1, 1, lit); else p.px(x, y, 1, 1, c, d > R - w / 2 ? 1.25 : 0.75) }
    }
  }
  const draws: ((p: Pen) => void)[] = [
    (p) => { p.line(3, 17, 12, 8, 2, GRIP); p.line(3, 17, 6, 14, 1, IRO); arc(p, 7, 13, 11.5, 268, 362, 3.4, IRO, null); p.glow(12, 7, 2, 2, CYAN); p.glow(9, 11, 1, 1, CYAN); p.glow(7, 13, 1, 1, CYAN) },
    (p) => { p.line(2, 17, 5, 14, 2, GRIP); p.line(4, 10, 9, 15, 2, IRO, 0.8); p.line(7, 11, 16, 2, 1, IRO, 1.4); p.line(7, 12, 17, 2, 1, CYAN); for (let i = 0; i < 10; i++) p.glow(8 + i, 12 - i, 1, 1, CYAN); p.line(9, 13, 17, 5, 1, IRO, 1.1); p.line(10, 13, 17, 6, 1, IRO, 0.7) },
    (p) => { p.line(3, 17, 8, 12, 2, GRIP); p.px(8, 10, 3, 3, IRO, 1.2); arc(p, 11, 8, 7.6, 190, 420, 3.2, [44, 130, 92], VIR); p.glow(9, 11, 1, 1, VIR) },
    (p) => { for (const a of [100, 220, 340]) arc(p, 9.5, 9.5, 9, a, a + 104, 3.4, GOLD, GEM_RGB[1]); p.px(8, 9, 4, 2, IRO, 1.1); p.px(9, 8, 2, 4, IRO, 1.1); p.glow(9, 9, 2, 2, [255, 170, 232]) },
    (p) => { p.line(1, 18, 9, 10, 1, GRIP, 1.4); p.line(2, 18, 9, 11, 1, GRIP, 0.8); p.line(8, 8, 11, 11, 1, IRO, 1.3); p.line(10, 9, 12, 7, 2, UMB, 1.2); p.line(14, 5, 15, 4, 2, UMB, 1.5); p.px(18, 1, 1, 1, UMB, 2); for (const [x, y] of [[11, 9], [12, 8], [13, 7], [15, 5], [16, 4], [17, 2]]) p.glow(x, y, 1, 1, VIO) },
    (p) => { p.line(3, 17, 10, 10, 2, GRIP); for (let y = 2; y < 15; y++) for (let x = 4; x < 19; x++) { const u = (x + y - 18) / 1.41, v = (x - y - 4) / 1.41; if (Math.abs(u) < 5.4 && Math.abs(v) < 3.6) { if (Math.abs(u) > 3.6 && r() < 0.75) p.glow(x, y, 1, 1, [224, 240, 255]); else p.px(x, y, 1, 1, UMB, v < -2 ? 1.5 : v > 2 ? 0.6 : 0.95 + r() * 0.2) } } p.glow(10, 8, 2, 2, VIR) },
  ]
  // goods for the shop: plainer, but each with one lit part. a runs up toward the head, c across it.
  const diag = (p: Pen, has: (a: number, c: number) => RGB | null, k = (_a: number, c: number): number => (c < -1 ? 1.35 : c > 2 ? 0.65 : 1)) => { for (let y = 1; y < 19; y++) for (let x = 1; x < 19; x++) { const a = (x - y) / 1.41, c = (x + y - 20) / 1.41, q = has(a, c); if (q) p.px(x, y, 1, 1, q, k(a, c)) } }
  const wares: ((p: Pen) => void)[] = [
    (p) => { p.line(4, 16, 12, 8, 2, GRIP); diag(p, (a, c) => (Math.abs(a - 5) < 2.4 && Math.abs(c) < 5.6 ? STEEL : null)); p.glow(8, 3, 2, 2, YEL); p.glow(15, 10, 2, 2, YEL) },
    (p) => { p.line(2, 17, 6, 13, 2, GRIP); diag(p, (a, c) => (a > -3 && a < 9.5 && c > -2 && c < 4.6 ? IRO : null), (_a, c) => (c > 3.4 ? 1.5 : c < -1 ? 0.7 : 0.95)); p.px(13, 5, 2, 2, INK); p.glow(8, 10, 1, 1, GEM_RGB[1]); p.glow(10, 8, 1, 1, GEM_RGB[1]) },
    (p) => { p.line(2, 17, 9, 10, 2, GRIP); for (let y = 1; y < 19; y++) for (let x = 1; x < 19; x++) { const d = Math.hypot(x - 12, y - 7), a = Math.atan2(y - 7, x - 12); if (d < 5 + (Math.floor(a * 3.2 + 20) % 2) * 1.4) { if (d > 2.2 && d < 3.3) p.glow(x, y, 1, 1, [255, 170, 60]); else p.px(x, y, 1, 1, d < 2.2 ? GOLD : IRO, d > 4 ? 1.3 : 0.8) } } },
    (p) => { p.line(3, 17, 6, 14, 2, GRIP); p.line(5, 11, 9, 15, 1, STEEL, 1.4); diag(p, (a, c) => (a > -4 && Math.abs(c) < (10.5 - a) * 0.24 ? [52, 160, 108] : null)); for (let i = 0; i < 8; i++) p.glow(8 + i, 11 - i, 1, 1, [150, 255, 200]) },
    (p) => { p.line(1, 18, 12, 7, 1, GRIP, 1.4); diag(p, (a, c) => (a > 4 && a < 11.5 && Math.abs(c) < (11.5 - a) * 0.42 ? [52, 160, 108] : null)); p.line(9, 6, 11, 8, 1, IRO, 1.3); p.line(12, 9, 14, 11, 1, IRO, 1.1); p.glow(13, 6, 1, 1, VIR); p.glow(14, 5, 1, 1, VIR); p.glow(15, 4, 1, 1, VIR) },
    (p) => { p.line(3, 17, 14, 6, 2, GRIP); arc(p, 9, 11, 9.4, 255, 335, 5.4, UMB, VIO); arc(p, 12, 8, 6, 60, 120, 3, UMB, null); p.px(12, 6, 3, 3, IRO, 1.2) },
  ]
  wares.forEach((draw, k) => { add('ware' + k, 20, 20, draw); outline('ware' + k) })
  // rings as seen in the jeweler's menu
  const stone = (p: Pen, x: number, y: number, R: number, c: RGB) => { for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (Math.abs(i) + Math.abs(j) <= R) p.glow(x + i, y + j, 1, 1, (i + j < -R / 2 ? c.map((v) => v + (255 - v) * 0.6) : i + j > R / 2 ? c.map((v) => v * 0.6) : c) as RGB) }
  const band = (p: Pen, x: number, y: number, R: number, t: number, c: RGB) => { for (let j = 1; j < 19; j++) for (let i = 1; i < 19; i++) { const d = Math.hypot(i - x, j - y); if (d <= R && d > R - t) p.px(i, j, 1, 1, c, (i - x) + (j - y) < -2 ? 1.25 : (i - x) + (j - y) > 4 ? 0.62 : 0.92) } }
  const [AU, FE, VI, UM] = METAL_RGB
  const bigRings: ((p: Pen) => void)[] = [
    (p) => { band(p, 9.5, 12, 6.4, 2, AU); stone(p, 10, 4, 3, RING_RGB[0]) },
    (p) => { band(p, 9.5, 12, 6.4, 2.4, FE); p.px(5, 2, 10, 7, INK); p.px(6, 3, 8, 5, FE, 0.8); p.px(6, 3, 8, 1, FE, 1.3); p.glow(8, 4, 4, 1, RING_RGB[1]); p.glow(8, 6, 4, 1, RING_RGB[1]); p.glow(8, 5, 1, 1, RING_RGB[1]) },
    (p) => { arc(p, 9.5, 11, 7.6, 300, 560, 2.8, VI, null); arc(p, 9.5, 11, 5.2, 130, 380, 2.4, VI, null); stone(p, 13, 4, 2, RING_RGB[2]); stone(p, 6, 17, 1, RING_RGB[2]) },
    (p) => { band(p, 9.5, 12.5, 6, 2.2, UM); for (let j = -3; j <= 3; j++) { const w = 6 - Math.abs(j) * 1.7; p.px(Math.round(10 - w), 4 + j, Math.round(w * 2), 1, [226, 224, 236]) } stone(p, 10, 4, 2, RING_RGB[3]); p.px(10, 3, 1, 3, INK) },
    (p) => { band(p, 7, 12.5, 5.4, 1.9, AU); band(p, 12.5, 11, 5.4, 1.9, FE); stone(p, 6, 5, 2, RING_RGB[4]); stone(p, 14, 4, 2, RING_RGB[0]) },
    (p) => { band(p, 9.5, 13, 5.8, 2.2, UM); p.px(4, 8, 12, 2, AU, 1.1); for (const [x, h] of [[4, 4], [7, 6], [10, 7], [13, 6], [15, 4]]) { p.px(x, 9 - h, 1, h, AU, 0.9); p.glow(x, 8 - h, 1, 2, RING_RGB[5]) } },
  ]
  bigRings.forEach((draw, k) => { add('bigring' + k, 20, 20, draw); outline('bigring' + k) })
  // the gem worm: a blunt boring head, then plated segments with a lit seam
  add('wormhead', 13, 13, (p) => { shape(p, [128, 92, 116], (x, y) => Math.hypot(x - 6, y - 6) < 5.4, 12, 12); p.px(4, 4, 5, 5, INK); p.glow(5, 5, 3, 3, GEM_RGB[0]); p.glow(6, 6, 1, 1, [255, 255, 255]) }); outline('wormhead')
  ;[5, 4.4, 3.4, 2.4].forEach((R, k) => { add('worm' + k, 13, 13, (p) => { shape(p, k % 2 ? [104, 74, 98] : [128, 92, 116], (x, y) => Math.hypot(x - 6, y - 6) < R, 12, 12); p.glow(6, 6, 1, 1, k % 2 ? GEM_RGB[1] : GEM_RGB[0]) }); outline('worm' + k) })
  draws.forEach((draw, k) => { add('gear' + k, 20, 20, draw); outline('gear' + k) })
  // An ingot: bright top face, darker sloped front, a glint on the corner.
  ;[-1, 0, 1, 2, 3].forEach((k) => add(k < 0 ? 'barhot' : 'bar' + k, 9, 5, (p) => {
    const hot = k < 0, tone = (q: number, w = 0) => METAL_RGB[Math.max(0, k)].map((v) => Math.min(255, v * q + 255 * w)) as RGB
    const put = (x: number, y: number, w: number, c: RGB) => (hot ? p.glow(x, y, w, 1, c) : p.px(x, y, w, 1, c))
    const [top, edge, front]: RGB[] = hot ? [[255, 240, 180], [255, 176, 74], [226, 92, 30]] : [tone(0.8, 0.26), tone(0.86), tone(0.56)]
    p.px(2, 0, 5, 1, INK); p.px(1, 1, 7, 2, INK); p.px(0, 2, 9, 3, INK)
    put(2, 1, 5, top); put(2, 2, 5, edge); put(1, 3, 7, front)
    if (!hot) p.px(2, 1, 1, 1, [255, 255, 240])
  }))
  RING_RGB.forEach((col, k) => add('ring' + k, 5, 6, (p) => {
    const GOLD = METAL_RGB[[0, 1, 2, 3, 0, 3][k]]
    p.px(1, 2, 3, 1, GOLD, 1.1); p.px(0, 3, 1, 2, GOLD, 1.1); p.px(4, 3, 1, 2, GOLD, 0.75); p.px(1, 5, 3, 1, GOLD, 0.8)
    p.glow(1, 0, 3, 2, col); p.glow(2, 0, 1, 1, [255, 255, 255])
  }))
  // Warning lamps set into the walls.
  for (const [n, c] of [['off', null], ['red', [190, 44, 38]], ['amber', [186, 124, 44]]] as [string, RGB | null][]) add('lamp' + n, 5, 5, (p) => {
    p.px(0, 0, 5, 5, INK); if (c) { p.glow(1, 1, 3, 3, c); } else { p.px(1, 1, 3, 3, [74, 50, 52]); p.px(1, 1, 1, 1, [122, 98, 100]) }
  })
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
  METAL_RGB.forEach((GOLD, n) => { for (let k = 0; k < 3; k++) add('ore' + n + k, 5, 5, (p) => { p.px(1, 0, 3, 5, INK); p.px(0, 1, 5, 3, INK); p.px(1, 1, 3, 3, [120, 112, 108]); p.px(1, 1, 1, 1, [180, 170, 160]); p.glow(1 + k % 3, 1 + ((k * 2) % 3), 1, 1, GOLD); p.glow(2, 2, 2, 1, GOLD) }) })
  // Counts scraped into the walls: a dark groove with a lit lower edge. Names: 'cut' + the character.
  const CUTS: Record<string, string> = {
    0: '.##.|#..#|#..#|#..#|#..#|#..#|.##.', 1: '..#|.##|#.#|..#|..#|..#|..#', 2: '.##.|#..#|...#|..#.|.#..|#...|####',
    3: '###.|...#|...#|.##.|...#|...#|###.', 4: '#..#|#..#|#..#|####|...#|...#|...#', 5: '####|#...|#...|###.|...#|...#|###.',
    6: '..#.|.#..|#...|###.|#..#|#..#|.##.', 7: '####|...#|...#|..#.|..#.|.#..|.#..', 8: '.##.|#..#|#..#|.##.|#..#|#..#|.##.',
    9: '.##.|#..#|#..#|.###|...#|..#.|.#..', '.': '.|.|.|.|.|.|#', K: '#..#|#..#|#.#.|##..|#.#.|#..#|#..#', M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#',
    B: '###.|#..#|#..#|###.|#..#|#..#|###.', T: '#####|..#..|..#..|..#..|..#..|..#..|..#..',
    ore: '...###...|.##...##.|#...#...#|#..#....#|#...##..#|.#.....#.|..#####..', bar: '........|..#####.|.#.....#|.#######|#.......#|#.......#|#########',
    wood: '.######.|#..#...#|#..#...#|#..#...#|.######.', crop: '...#...|.#.#.#.|..###..|...#...|...#...|...#...|.#####.', meat: '.##.....|###.....|.###....|...#....|....###.|.....###|.....##.',
    gem: '.#####.|#.#.#.#|#######|.#.#.#.|.#.#.#.|..###..|...#...', gear: '.......#|......##|.....##.|#...##..|##.##...|.###....|.####...|##..#...', static: '#..#..#|.#.#.#.|..###..|#######|..###..|.#.#.#.|#..#..#',
  }
  for (const [n, art] of Object.entries(CUTS)) {
    const rows = art.split('|'), w = Math.max(...rows.map((q) => q.length)), on = (x: number, y: number) => rows[y]?.[x] === '#'
    add('cut' + n, w + 1, rows.length + 1, (p) => {
      for (let y = 0; y <= rows.length; y++) for (let x = 0; x <= w; x++) {
        if (on(x, y)) p.px(x, y, 1, 1, [44, 40, 44], 0.8 + r() * 0.5)
        else if (on(x - 1, y - 1)) p.px(x, y, 1, 1, [226, 222, 214], 0.85 + r() * 0.2)
      }
    })
  }
  // The way into a building's menu: a shallow plate with three dots.
  for (const lit of [false, true]) add(lit ? 'morelit' : 'more', 13, 7, (p) => {
    p.px(0, 0, 13, 7, [96, 92, 96]); p.px(1, 1, 12, 6, [196, 192, 188]); p.px(1, 1, 11, 5, lit ? [52, 54, 58] : [134, 130, 130])
    for (const x of [2, 5, 8]) if (lit) p.glow(x, 3, 2, 1, [58, 150, 88]); else p.px(x, 3, 2, 1, [58, 54, 58])
  })
  // ---- the land left of the drill
  const SAP: RGB = [190, 255, 90], BLU: RGB = [120, 150, 255], RED: RGB = [255, 70, 84], BARK: RGB = [94, 80, 92], WOODY: RGB = [150, 116, 96]
  // Forester: a leaning concrete lodge, open at the front for the logs, a neon tree on the roof.
  add('forester', 64, 120, (q) => {
    const p = q.down(50)
    for (const x of [4, 19]) { q.px(x, 18, 3, 54, INK); q.px(x + 1, 18, 1, 54, BARK, 1.2) }
    for (let y = 26; y < 70; y += 14) { q.line(5, y, 20, y + 12, 1, BARK, 0.9); q.line(20, y, 5, y + 12, 1, BARK, 0.9) }
    q.block(1, 7, 24, 13, [124, 116, 112], 0); q.px(5, 10, 16, 6, INK); q.glow(6, 11, 14, 4, [255, 196, 120]); q.px(12, 11, 1, 4, INK)
    for (let j = 0; j < 7; j++) q.px(13 - j * 2 - 1, j + 1, (j * 2 + 1) * 2, 1, INK)
    for (let j = 1; j < 7; j++) q.px(14 - j * 2, j + 1, j * 4 - 2, 1, [110, 92, 96], 1.1 - j * 0.05)
    q.px(0, 19, 26, 2, INK); q.px(1, 19, 24, 1, BARK, 1.3)
    p.block(4, 30, 56, 40, [126, 126, 118]); p.block(0, 21, 64, 11, [164, 166, 158], 0); p.px(4, 32, 56, 2, INK)
    p.px(8, 39, 27, 31, INK); p.px(9, 40, 25, 30, [44, 46, 46]); for (let j = 0; j < 30; j += 6) p.px(9, 40 + j, 25, 1, [44, 46, 46], 0.65)
    p.px(8, 38, 27, 2, STEEL, 1.1); p.hazard(40, 63, 17, 2)
    p.px(3, 23, 21, 6, INK); p.px(4, 24, 19, 4, [40, 48, 36])
    p.px(43, 17, 3, 5, INK)
    for (const [x, y, w, h] of [[42, 6, 5, 14], [34, 0, 21, 5], [31, 4, 27, 6], [36, 9, 17, 4]]) p.px(x, y, w, h, INK)
    neon(p, WOODY, 44, 18, 44, 8); neon(p, WOODY, 44, 13, 39, 9); neon(p, WOODY, 44, 11, 50, 7)
    neon(p, SAP, 39, 10, 33, 8, 34, 3, 41, 1, 48, 1, 55, 3, 56, 8, 50, 10); neon(p, SAP, 39, 5, 42, 5); neon(p, SAP, 47, 4, 50, 4)
  })
  // Farm: a glasshouse with lit panes and a silo, the stand on the left.
  add('farm', 72, 104, (q) => {
    const p = q.down(40)
    q.block(54, 8, 17, 40, [134, 136, 146], 8); for (const y of [16, 26, 36]) q.px(53, y, 19, 1, INK)
    for (let j = 0; j < 8; j++) { const w = Math.round(17 * Math.sqrt(1 - ((7 - j) / 8) ** 2)); q.px(62 - (w >> 1), j + 1, w + 1, 1, INK); if (j) q.px(63 - (w >> 1), j + 1, w - 1, 1, CONC, 1.25 - j * 0.04) }
    q.glow(62, 0, 1, 1, BLU)
    q.px(11, 16, 3, 50, INK); q.px(12, 16, 1, 50, STEEL, 1.15); q.px(9, 13, 7, 5, INK); q.px(10, 14, 5, 3, DARK)
    p.block(54, 6, 17, 58, [134, 136, 146], 8); p.block(51, 2, 21, 7, CONC, 0); p.px(57, 13, 11, 14, INK); p.glow(58, 14, 9, 1, BLU)
    p.block(2, 30, 54, 34, [130, 132, 140]); p.block(0, 25, 58, 8, [164, 166, 172], 0)
    // glass roof
    for (let j = 0; j < 14; j++) { const w = 26 + j * 2; p.px(29 - (w >> 1), 11 + j, w, 1, INK); if (j) p.px(30 - (w >> 1), 11 + j, w - 2, 1, [56, 74, 96], 0.8 + j * 0.03) }
    for (const x of [15, 22, 29, 36, 43]) p.line(29 + Math.round((x - 29) * 0.62), 12, x, 24, 1, STEEL, 0.9)
    neon(p, BLU, 17, 11, 41, 11); for (const [x, c] of [[19, 0], [26, 2], [33, 0], [40, 2]] as const) p.glow(x, 20, 2, 2, GEM_RGB[c])
    p.px(5, 37, 27, 14, INK); p.px(6, 38, 25, 13, [48, 50, 64]); p.glow(6, 37, 25, 1, [200, 214, 255])
    p.block(3, 50, 31, 14, [116, 116, 126], 0); p.px(3, 48, 31, 3, INK); p.px(4, 48, 29, 2, [168, 160, 156]); p.hazard(5, 60, 27, 2)
    p.px(3, 26, 21, 6, INK); p.px(4, 27, 19, 4, [38, 42, 54])
  })
  // Slaughterer: a windowless block with a cold counter on the left and the work room on the right.
  add('butcher', 88, 96, (q) => {
    const p = q.down(22)
    q.block(10, 2, 9, 28, [118, 112, 118], 6); q.px(8, 0, 13, 3, INK); q.px(9, 1, 11, 1, STEEL, 1.2); q.px(9, 12, 11, 2, INK)
    q.block(22, 32, 18, 10, [128, 128, 136], 0); for (let x = 25; x < 38; x += 3) q.px(x, 34, 1, 6, INK)
    p.block(4, 27, 80, 47, [128, 122, 126]); p.block(0, 18, 88, 11, [164, 158, 160], 0); p.px(4, 29, 80, 2, INK)
    p.block(8, 6, 13, 13, [120, 116, 120], 0); p.px(10, 9, 9, 1, INK); p.px(10, 12, 9, 1, INK)
    p.px(7, 35, 27, 21, INK); p.px(8, 36, 25, 20, [54, 48, 62]); p.glow(8, 36, 25, 1, [255, 214, 222]); p.px(8, 40, 25, 1, STEEL)
    p.block(5, 56, 31, 18, [118, 112, 118], 0); p.px(5, 54, 31, 3, INK); p.px(6, 54, 29, 2, [176, 168, 176]); p.hazard(7, 70, 27, 2)
    p.px(55, 33, 28, 41, INK); p.px(56, 34, 26, 40, [48, 40, 46]); for (let j = 0; j < 40; j += 6) p.px(56, 34 + j, 26, 1, [48, 40, 46], 0.65)
    p.px(56, 38, 26, 1, STEEL, 0.9); for (const x of [60, 68, 76]) p.px(x, 39, 1, 3, STEEL)
    p.px(3, 20, 21, 6, INK); p.px(4, 21, 19, 4, [54, 36, 42])
    // sign: a broad blade
    for (const x of [48, 66]) p.px(x, 13, 3, 6, INK)
    for (let j = 0; j < 15; j++) p.px(43, j, 33 - (j > 10 ? (j - 10) * 2 : 0), 1, INK); p.px(29, 1, 15, 6, INK)
    neon(p, RED, 44, 1, 74, 1, 74, 9, 70, 13, 44, 13, 44, 1); neon(p, BLU, 48, 10, 68, 10); neon(p, RED, 30, 2, 42, 2); neon(p, RED, 30, 5, 42, 5); p.glow(70, 4, 2, 2, [255, 190, 196])
  })
  // sap trees: three shapes in three ages, twisted trunks with lit sap in the bark and lanterns at the tips
  for (let v = 0; v < 3; v++) [[16, 22], [28, 40], [42, 66]].forEach(([w, h], a) => {
    const n = `sap${v}${a}`
    add(n, w, h, (p) => {
      const q = rng(71 + v * 17), tips: [number, number, number][] = [], T = w / 42
      const dot = (x: number, y: number, c: RGB | null, k = 1) => { x = Math.round(x); y = Math.round(y); if (x < 1 || y < 1 || x > w - 2 || y > h - 1) return; if (c) p.px(x, y, 1, 1, c, k); else p.glow(x, y, 1, 1, SAP) }
      // a branch heads for its own direction and wobbles around it, so it never curls back
      const br = (x: number, y: number, an: number, l: number, t: number, deep: number) => {
        const ph = q() * 6
        for (let i = 0; i < l; i++) {
          const A = an + Math.sin(i * 0.22 / T + ph) * (deep ? 0.35 : 0.22)
          x += Math.cos(A); y += Math.sin(A)
          const W = Math.max(1, Math.round(t * (1 - (i / l) * 0.45)))
          for (let j = 0; j < W; j++) dot(x - W / 2 + j, y, BARK, j === 0 ? 1.45 : j === W - 1 && W > 2 ? 0.62 : 0.9)
          if (W > 2 && i % 6 < 3) dot(x, y, null)
        }
        if (deep < 2) { const n = deep ? 2 : 3; for (let i = 0; i < n; i++) br(x, y, -1.57 + (i - (n - 1) / 2) * (deep ? 0.8 : 0.95) + (an + 1.57) * 0.6, l * (deep ? 0.62 : 0.5), t * 0.55, deep + 1) }
        else tips.push([x, y, q()])
      }
      br(w / 2, h, -1.57 + (v - 1) * 0.1, h * 0.42, 5.6 * T, 0)
      // flat clouds of leaves over the tips, with sap dripping underneath
      const R = 6.5 * T, leaf = (x: number, y: number) => tips.some(([X, Y]) => ((x - X) / (R * 1.25)) ** 2 + ((y - Y) / (R * 0.62)) ** 2 < 1 + Math.sin(x * 1.7 + y) * 0.2)
      for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) if (leaf(x, y)) dot(x, y, [62, 92, 66], !leaf(x, y - 1) ? 1.6 : !leaf(x, y + 1) ? 0.55 : 0.85 + r() * 0.3)
      if (a) for (const [x, y, k] of tips) { const X = Math.max(3, Math.min(w - 4, x + (k - 0.5) * R)); for (let j = 0; j < 1 + a; j++) dot(X, y + R * 0.6 + j, null); if (k > 0.4) dot(X - 3, y - 1, null) }
    })
    outline(n)
  })
  add('stump', 14, 8, (p) => { p.block(3, 2, 8, 6, BARK, 0); p.px(4, 2, 6, 2, WOODY, 1.2); p.glow(6, 2, 2, 1, SAP); p.px(1, 6, 12, 2, INK); p.px(2, 6, 10, 1, BARK) })
  // Crops: a trough, then three kinds in three ages.
  add('bed', 20, 7, (p) => { p.block(0, 1, 20, 6, [124, 122, 126], 0); p.px(2, 0, 16, 3, INK); p.px(2, 1, 16, 1, [84, 62, 56]); for (const x of [4, 9, 14]) p.px(x, 0, 2, 1, [96, 72, 62]) })
  const STEM: RGB = [92, 122, 96], ORB = (p: Pen, x: number, y: number, R: number, c: RGB) => { for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (Math.hypot(i, j) < R + 0.4) { if (i + j < 0 && Math.hypot(i, j) > R - 1.2) p.glow(x + i, y + j, 1, 1, c); else p.px(x + i, y + j, 1, 1, c, i + j > 1 ? 0.42 : 0.7) } }
  for (let a = 0; a < 3; a++) {
    add('crop0' + a, 18, 22, (p) => { // capped glowers
      for (const [x, h, w] of ([[[8, 4, 1]], [[5, 6, 2], [11, 8, 2]], [[4, 9, 3], [13, 11, 3], [9, 15, 4]]] as [number, number, number][][])[a]) { p.px(x, 21 - h, 1, h, [196, 204, 210], 0.9); for (let j = 0; j < w; j++) p.glow(x - j - (a ? 1 : 0), 20 - h - w + j + 1, j * 2 + (a ? 3 : 1), 1, j ? GEM_RGB[0] : [200, 248, 255]) }
    })
    add('crop1' + a, 18, 22, (p) => { // bent stalks with a lantern each
      for (const [x, h, d] of ([[[8, 5, 1]], [[6, 10, -1], [11, 9, 1]], [[8, 18, -1], [10, 15, 1]]] as [number, number, number][][])[a]) { p.px(x, 21 - h, 1, h, STEM); for (let i = 1; i < 2 + a * 1.5; i++) p.px(x + d * i, 21 - h, 1, 1, STEM, 1.3); if (a) { const X = x + d * (a === 2 ? 4 : 2), Y = 22 - h; ORB(p, X, Y + a + 1, a, [255, 128, 96]) } p.px(x - d, 24 - h, 1, 1, STEM, 1.5) }
    })
    add('crop2' + a, 18, 22, (p) => { // a dark melon floating on tendrils
      const R = [1, 3, 5][a], y = [16, 13, 8][a]
      for (const d of [-1, 1]) for (let j = y + R; j < 21; j++) p.px(Math.round(8 + d * (1 + Math.sin((j - y) * 0.6 + d) * (1 + a))), j, 1, 1, [104, 88, 128], 1.1)
      ORB(p, 8, y, R, GEM_RGB[3]); if (a === 2) { p.glow(5, 8, 7, 1, [214, 184, 255]); p.glow(8, 5, 1, 7, [214, 184, 255]) }
    })
    for (const k of [0, 1, 2]) outline(`crop${k}${a}`)
  }
  // things you hold: seen in the menus and carried about
  const ICONS: Record<string, (p: Pen) => void> = {
    log: (p) => { p.line(3, 10, 9, 4, 4, BARK); p.line(3, 10, 9, 4, 1, BARK, 1.5); for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (Math.hypot(i - 2, j - 2) < 2.6) p.px(9 + i, 3 + j, 1, 1, WOODY, 1.15); p.glow(11, 5, 1, 1, SAP); p.glow(5, 9, 1, 1, SAP) },
    icrop0: (p) => { p.px(7, 8, 2, 6, [196, 204, 210]); for (let j = 0; j < 5; j++) p.glow(7 - j, 3 + j, 2 + j * 2, 1, j ? GEM_RGB[0] : [200, 248, 255]) },
    icrop1: (p) => { p.px(8, 2, 1, 3, STEM); p.px(9, 2, 3, 1, STEM, 1.3); ORB(p, 8, 9, 4, [255, 128, 96]); p.glow(7, 8, 2, 3, [255, 214, 170]) },
    icrop2: (p) => { ORB(p, 8, 8, 5, GEM_RGB[3]); p.glow(5, 8, 7, 1, [214, 184, 255]); p.glow(8, 5, 1, 7, [214, 184, 255]) },
    meat: (p) => { shape(p, [176, 74, 96], (x, y) => Math.abs(x - 8) < 6 - Math.abs(y - 8) * 0.4 && Math.abs(y - 8) < 4.6, 16, 15); p.px(4, 8, 8, 1, [236, 176, 186]); p.px(5, 6, 5, 1, [236, 176, 186]); p.glow(11, 9, 1, 2, RED) },
    hide: (p) => { shape(p, [150, 124, 142], (x, y) => (Math.abs(x - 8) < 4.2 && y > 2 && y < 14) || (Math.abs(x - 8) < 6.6 && (Math.abs(y - 4) < 1.6 || Math.abs(y - 12) < 1.6)), 16, 15); p.glow(8, 5, 1, 1, RED); p.glow(8, 8, 1, 1, RED); p.glow(8, 11, 1, 1, RED) },
    bone: (p) => { p.line(5, 10, 10, 5, 2, [226, 222, 210]); for (const [x, y] of [[3, 9], [5, 12], [9, 3], [12, 5]]) { p.px(x, y, 3, 3, [226, 222, 210], 1.05); p.px(x + 2, y + 2, 1, 1, [226, 222, 210], 0.7) } },
  }
  for (const [n, draw] of Object.entries(ICONS)) { add(n, 16, 16, draw); outline(n) }
  add('billet', 9, 4, (p) => { p.px(0, 0, 9, 4, INK); p.px(1, 1, 6, 2, BARK); p.px(1, 1, 6, 1, BARK, 1.4); p.px(7, 1, 1, 2, WOODY, 1.3) })
  add('cube', 7, 6, (p) => { p.px(0, 0, 7, 6, INK); p.px(1, 1, 5, 4, [176, 74, 96]); p.px(1, 1, 5, 1, [236, 160, 176]); p.px(2, 3, 3, 1, [220, 130, 148]) })
  // cuts wood: a tall tripod with a saw disc for a head
  creature('cutter', (p, d, up) => {
    leg(p, [112, 118, 96], 8, 12, d - 2); leg(p, [112, 118, 96], 8, 12, 3 - d); leg(p, [112, 118, 96], 8, 13, -d, 0.7)
    shape(p, [112, 118, 96], (x, y) => Math.abs(x - 8) + Math.abs(y + up - 12) < 4.4)
    for (let y = 0; y < 13; y++) for (let x = 5; x < 17; x++) { const D = Math.hypot(x - 11, y + up - 6), A = Math.atan2(y + up - 6, x - 11); if (D < 4.2 + (Math.floor(A * 2.6 + d + 20) % 2)) p.px(x, y, 1, 1, STEEL, D > 3.4 ? 1.7 : 1.1) }
    p.glow(10, 5 - up, 2, 2, SAP)
  })
  // tends the plots: a floating pot with long thin arms
  creature('farmer', (p, d, up) => {
    const c: RGB = [98, 112, 168]
    p.line(4, 12 - up, 2, 19 + Math.sign(d), 1, c, 0.8); p.line(13, 12 - up, 15, 19 - Math.sign(d), 1, c, 1.2)
    shape(p, c, (x, y) => { const v = y + up; return (v > 7 && v < 17 && Math.abs(x - 8) < 5.6 - Math.max(0, v - 12) * 0.8) || (v === 7 && Math.abs(x - 8) < 6.4) })
    p.px(8, 3 - up, 1, 4, STEM); p.px(6, 4 - up, 2, 1, STEM, 1.4); p.px(9, 3 - up, 2, 1, STEM, 1.4); p.glow(8, 2 - up, 1, 1, BLU)
    p.glow(6, 11 - up, 2, 2, [210, 222, 255]); p.glow(11, 11 - up, 2, 2, [210, 222, 255])
  })
  // works at the block: a tall split slab, two loose blades hanging beside it
  creature('carver', (p, d, up) => {
    shape(p, [104, 72, 88], (x, y) => { const v = y + up; return v > 2 && v < 21 && ((x > 3 && x < 8 && v > 4) || (x > 8 && x < 13)) })
    p.glow(8, 6 - up, 1, 11, RED); p.glow(10, 7 - up, 1, 3, [255, 190, 196])
    const q = Math.sign(d); p.px(14, 8 + q - up, 2, 7, STEEL, 1.5); p.px(1, 11 - q - up, 2, 6, STEEL, 1.3)
  })
  // the beasts: a shaggy dome on many short legs, a row of lights along its back
  for (const [n, w, h] of [['calf', 15, 11], ['beast', 25, 18]] as const) for (let f = 0; f < 2; f++) {
    add(n + f, w, h, (p) => {
      const cx = (w - 1) / 2, H = h - 5
      for (let i = 0; i < 5; i++) { const x = 3 + Math.round((i * (w - 7)) / 4); p.px(x + ((i + f) % 2), H, 1, h - H - 1, [96, 74, 92], i % 2 ? 0.8 : 1.2) }
      shape(p, [132, 100, 122], (x, y) => ((x - cx) / (cx - 1)) ** 2 + ((y - H) / (H - 1.5)) ** 2 < 1 + Math.sin(x * 2.1) * 0.12 && y <= H + (x % 3 ? 1 : 0), w - 1, h - 1)
      p.px(w - 6, H - 3, 4, 3, INK); p.glow(w - 5, H - 2, 1, 1, [255, 214, 170]); p.glow(w - 3, H - 2, 1, 1, [255, 214, 170])
      for (let i = 0; i < (n === 'beast' ? 4 : 2); i++) p.glow(Math.round(4 + i * 3.6), Math.round(H * (0.62 - Math.sin((i + 1) * 0.7) * 0.3)), 1, 1, RED)
    })
    outline(n + f)
  }
  add('slabtable', 21, 9, (p) => { p.px(0, 0, 21, 4, INK); p.px(1, 0, 19, 2, [176, 168, 176]); p.glow(3, 3, 15, 1, RED); p.px(3, 4, 4, 5, INK); p.px(14, 4, 4, 5, INK); p.px(4, 4, 2, 5, STEEL, 0.8); p.px(15, 4, 2, 5, STEEL, 0.8) })
  add('fence', 20, 14, (p) => { p.block(0, 1, 4, 13, CONC, 0); p.px(4, 4, 16, 2, INK); p.px(4, 4, 16, 1, STEEL, 1.1); p.px(4, 9, 16, 2, INK); p.px(4, 9, 16, 1, STEEL, 0.9) })
  // goods from wood, and armour from hide and bone
  const wooden: ((p: Pen) => void)[] = [
    (p) => { diag(p, (a, c) => (a > -11 && Math.abs(c) < 1 + Math.max(0, a + 2) * 0.32 && a < 9.5 ? WOODY : null)); for (const [x, y] of [[9, 6], [13, 3], [12, 11], [16, 8], [15, 5]]) p.px(x, y, 2, 1, [226, 222, 210], 1.05); p.glow(12, 7, 2, 1, SAP); p.glow(10, 9, 1, 1, SAP) },
    (p) => { arc(p, 5, 14, 12.5, 262, 368, 3, WOODY, null); for (let i = 0; i < 13; i++) p.glow(4 + i, 2 + i, 1, 1, SAP); p.line(3, 16, 13, 6, 1, STEEL, 1.4); p.px(13, 5, 2, 2, STEEL, 1.7) },
    (p) => { p.line(2, 18, 11, 9, 2, BARK); p.line(2, 18, 11, 9, 1, BARK, 1.5); arc(p, 13, 6, 5.6, 120, 420, 2.4, WOODY, null); ORB(p, 13, 6, 2, GEM_RGB[2]); p.glow(7, 13, 1, 1, SAP) },
  ]
  wooden.forEach((draw, k) => { add('ware' + (6 + k), 20, 20, draw); outline('ware' + (6 + k)) })
  const BONE: RGB = [220, 214, 200], HIDE: RGB = [126, 96, 116]
  const armour: ((p: Pen) => void)[] = [
    (p) => { shape(p, BONE, (x, y) => { const a = Math.abs(x - 9.5); return (y > 3 && y < 12 && a < 6.6) || (y >= 12 && y < 18 && a < 6.6 - (y - 11) * 0.8) || (y < 8 && a > 4.4 && a < 7.4 - (7 - y) * 0.3 && y > 0) }, 19, 19); p.px(5, 8, 4, 3, INK); p.px(11, 8, 4, 3, INK); p.glow(6, 9, 2, 1, RED); p.glow(12, 9, 2, 1, RED); p.px(9, 12, 2, 3, BONE, 0.45) },
    (p) => { shape(p, HIDE, (x, y) => { const a = Math.abs(x - 9.5); return (y > 2 && y < 18 && a < 4.6 + (y > 12 ? (y - 12) * 0.35 : 0)) || (y > 2 && y < 11 && a < 8.4 - (y - 3) * 0.1 && a > 5.2) }, 19, 19); p.px(8, 2, 4, 3, INK); for (const y of [6, 9, 12]) { p.px(6, y, 3, 1, BONE); p.px(11, y, 3, 1, BONE) } p.glow(9, 5, 2, 11, GEM_RGB[2]); p.px(2, 3, 4, 2, BONE, 0.95); p.px(14, 3, 4, 2, BONE, 0.8) },
    (p) => { for (const o of [0, 8]) { shape(p, HIDE, (x, y) => (x > 2 + o && x < 7 + o && y > 3 && y < 17) || (x > 2 + o && x < 10 + o && y > 12 && y < 17), 19, 18); p.px(3 + o, 6, 4, 1, BONE); p.px(3 + o, 9, 4, 1, BONE); p.glow(3 + o, 16, 6, 1, YEL) } },
  ]
  armour.forEach((draw, k) => { add('gear' + (6 + k), 20, 20, draw); outline('gear' + (6 + k)) })
  const PALE: RGB = [232, 244, 255]
  add('static', 9, 9, (p) => { for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { const d = Math.abs(x - 4) + Math.abs(y - 4) * 0.9; if (d < 3.4) { if (r() < 0.72) p.glow(x, y, 1, 1, PALE); else p.px(x, y, 1, 1, [70, 76, 98]) } else if (d < 4.6) p.px(x, y, 1, 1, INK) } })
  add('staticicon', 14, 13, (p) => {
    const W = [3, 5, 9, 11, 13, 14, 14, 13, 13, 11, 9, 5]
    W.forEach((w, j) => { const x = (14 - w) >> 1; for (let i = 0; i < w; i++) { const e = i === 0 || i === w - 1 || j === 0 || j === 11; p.px(x + i, j, 1, 1, e ? INK : r() < 0.6 ? PALE : [96, 106, 138], e ? 1 : 1.05 - (j / 12) * 0.25) } })
  })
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
  METAL_RGB.forEach((GOLD, n) => add('nug' + n, 14, 13, (p) => {
    const W = [5, 9, 11, 13, 14, 14, 14, 13, 13, 11, 9, 6]
    W.forEach((w, j) => { const x = (14 - w) >> 1; for (let i = 0; i < w; i++) p.px(x + i, j, 1, 1, [128, 122, 120], i === 0 || i === w - 1 || j === 0 || j === 11 ? 0.15 : 1.35 - (i / w) * 0.5 - (j / 12) * 0.5) })
    for (const [x, y, w, h] of [[4, 2, 3, 3], [9, 5, 3, 2], [3, 7, 2, 2], [6, 8, 4, 2]]) { p.px(x, y, w, h, GOLD, 0.85); p.px(x, y, w - 1, 1, GOLD, 1.35) }
  }))
  add('dot', 1, 1, (p) => p.px(0, 0, 1, 1, [255, 255, 255]))
  // ---- street doodads
  add('barrel', 9, 12, (p) => { p.px(0, 0, 9, 12, INK); p.px(1, 1, 7, 10, RUST, 1.05); p.px(1, 1, 2, 10, RUST, 1.35); p.px(6, 1, 2, 10, RUST, 0.7); for (const y of [3, 8]) p.px(1, y, 7, 1, DARK); p.px(2, 0, 5, 1, STEEL) })
  add('crates', 20, 17, (p) => {
    const box = (x: number, y: number, w: number, h: number, k: number) => { p.px(x, y, w, h, INK); p.px(x + 1, y + 1, w - 2, h - 2, [112, 104, 100], k); p.px(x + 1, y + 1, w - 2, 1, [112, 104, 100], k * 1.35); p.line(x + 1, y + 1, x + w - 2, y + h - 2, 1, [80, 74, 72], k) }
    box(0, 7, 11, 10, 1); box(10, 9, 10, 8, 0.85); box(3, 0, 9, 8, 1.1); p.hazard(12, 14, 7, 1)
  })
  add('vending', 13, 24, (p) => { p.block(0, 0, 13, 24, [96, 98, 110], 0); p.px(2, 2, 9, 12, INK); for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) p.glow(3 + i * 3, 3 + j * 3, 2, 2, GEM_RGB[(i + j) % 4].map((v) => v * 0.7) as RGB); p.px(3, 16, 7, 3, INK); p.glow(4, 17, 2, 1, CYAN); p.px(2, 21, 9, 1, INK) })
  add('bench', 18, 8, (p) => { p.px(0, 2, 18, 3, INK); p.px(1, 2, 16, 1, CONC, 1.25); p.px(1, 3, 16, 1, CONC, 0.85); p.px(0, 0, 18, 1, STEEL, 0.9); for (const x of [2, 13]) { p.px(x, 5, 3, 3, INK); p.px(x + 1, 5, 1, 3, STEEL) } })
  add('pole', 21, 64, (p) => { p.px(9, 4, 3, 60, INK); p.px(10, 4, 1, 60, BARK, 1.2); p.px(0, 6, 21, 3, INK); p.px(1, 7, 19, 1, BARK, 1.1); for (const x of [1, 9, 18]) { p.px(x, 3, 2, 4, INK); p.px(x, 4, 2, 2, [120, 150, 140]) } p.block(12, 18, 6, 8, DARK, 0) })
  add('dumpster', 26, 14, (p) => { p.block(0, 3, 26, 11, [70, 92, 86], 0); p.px(0, 0, 26, 4, INK); p.px(1, 1, 24, 2, [86, 110, 102]); p.px(3, 6, 20, 1, INK); p.hazard(2, 10, 6, 2); p.px(2, 13, 3, 1, INK); p.px(21, 13, 3, 1, INK) })
  add('vent', 12, 5, (p) => { p.px(0, 1, 12, 4, INK); p.px(1, 1, 10, 2, STEEL, 1.1); for (let x = 2; x < 11; x += 2) p.px(x, 2, 1, 2, INK) })
  add('cone', 7, 8, (p) => { for (let j = 0; j < 6; j++) { p.px(3 - (j >> 1), j, 1 + (j >> 1) * 2, 1, INK); p.px(3 - (j >> 1), j, 1 + (j >> 1) * 2, 1, j === 3 ? [230, 230, 230] : [230, 110, 50], j === 3 ? 0.8 : 1) } p.px(0, 6, 7, 2, INK) })
  add('pipes', 34, 9, (p) => { for (const [y, k] of [[1, 1], [5, 0.8]]) { p.px(0, y, 34, 4, INK); p.px(0, y + 1, 34, 1, STEEL, k * 1.3); p.px(0, y + 2, 34, 1, STEEL, k * 0.8) } for (const x of [6, 26]) p.px(x, 0, 3, 9, INK); p.glow(17, 2, 2, 1, YEL) })
  add('dish', 14, 15, (p) => { p.px(6, 8, 2, 7, INK); for (let j = 0; j < 9; j++) { const w = Math.round(12 * Math.sqrt(1 - ((j - 4) / 5) ** 2)); p.px(1 + (j >> 2), j, Math.max(1, w >> 1), 1, CONC, 1.2 - j * 0.05) } p.px(8, 3, 4, 1, INK); p.glow(12, 3, 1, 1, [255, 90, 80]); p.px(3, 14, 8, 1, INK) })
  // shopping bags, one look per shop: rings, goods, crops, meat
  ;[[255, 96, 210], [80, 255, 170], [120, 150, 255], [255, 70, 84]].forEach((c, k) => add('bag' + k, 8, 11, (p) => {
    p.px(2, 0, 4, 1, INK); p.px(1, 1, 1, 3, INK); p.px(6, 1, 1, 3, INK)
    p.px(0, 3, 8, 8, INK); p.px(1, 4, 6, 6, k === 3 ? [190, 176, 170] : [176, 150, 116], 1); p.px(1, 4, 2, 6, [176, 150, 116], 1.2)
    p.glow(1, 6, 6, 1, c as RGB)
  }))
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

/** Skyline layer, 1024 wide (repeats; the far one 2048). Red = light and shade, green > 0.5 = a window, blue = its colour. */
export function buildCity(k: 0 | 1 | 2) {
  const W = k === 0 ? 2048 : 1024, H = 360 // the far layer spans the whole world, so its ring shows once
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
