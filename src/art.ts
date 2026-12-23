// Pixel art drawn in code: the sprite sheet (rig, props, gems) and the three skyline layers.

import { raidArt } from './art-raid'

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
export class Pen {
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
  const { c, g } = canvas(512, 2048)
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

  // Neon for the signs.
  const VIR: RGB = [80, 255, 170], VIO: RGB = [150, 104, 255]
  const neon = (p: Pen, c: RGB, ...pts: number[]) => { for (let k = 0; k + 3 < pts.length; k += 2) { const [x0, y0, x1, y1] = pts.slice(k), n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) p.glow(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1, c) } }
  // Wall materials, so no two buildings are made of the same stuff.
  const bricks = (p: Pen, x: number, y: number, w: number, h: number, c: RGB) => {
    p.px(x, y, w, h, INK)
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
      const row = Math.floor((j - 1) / 4), joint = (j - 1) % 4 === 3 || (i + (row % 2) * 4) % 8 === 0
      p.px(x + i, y + j, 1, 1, c, joint ? 0.5 : (0.84 + r() * 0.16) * (i === 1 ? 1.15 : i >= w - 3 ? 0.72 : 1) * ((j - 1) % 4 === 0 ? 1.12 : 1))
    }
  }
  const planks = (p: Pen, x: number, y: number, w: number, h: number, c: RGB) => {
    p.px(x, y, w, h, INK)
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
      const board = Math.floor((j - 1) / 3), seam = (j - 1) % 3 === 2, end = (i + board * 7) % 23 === 0
      p.px(x + i, y + j, 1, 1, c, seam || end ? 0.55 : (0.86 + r() * 0.14) * (i >= w - 3 ? 0.75 : 1) * ((j - 1) % 3 === 0 ? 1.1 : 1))
    }
  }
  const BRICK: RGB = [112, 64, 56]
  // Forge: a low brick furnace room with a stepped coping and the tall chimney, beside a taller brick hall under a sawtooth roof.
  add('forge', 78, 134, (q) => {
    const g = q.down(133)
    for (let i = 0; i < 3; i++) {
      const x0 = 29 + i * 16
      for (let c = 0; c < 16; c++) { const top = -76 + Math.round(c * 0.85); g.px(x0 + c, top - 1, 1, 1, INK); for (let y = top; y < -60; y++) g.px(x0 + c, y, 1, 1, [96, 60, 50], (c < 3 ? 1.3 : 1) * ((x0 + c) % 3 === 0 ? 0.6 : 1.05)) }
      g.px(x0, -78, 4, 18, INK); for (let y = -77; y < -61; y++) if (y !== -70) g.px(x0 + 1, y, 2, 1, [150, 84, 46], 1 - (y + 77) * 0.02)
    }
    g.px(77, -64, 1, 4, INK)
    bricks(g, 29, -61, 49, 62, [118, 68, 58])
    bricks(g, 2, -52, 28, 53, BRICK); g.block(0, -56, 31, 5, [110, 104, 104], 0)
    for (const x of [5, 18]) { g.px(x, -47, 7, 9, INK); g.px(x + 1, -46, 5, 7, [60, 40, 36]); g.px(x + 1, -46, 5, 1, [150, 84, 46]) }
    bricks(g, 7, -128, 17, 73, [100, 58, 52]); g.block(4, -133, 23, 6, [96, 98, 108], 0); g.px(6, -128, 19, 1, INK)
    for (const y of [-103, -80]) { g.px(6, y, 19, 3, INK); g.px(7, y + 1, 17, 1, STEEL, 1.25) }
    g.hazard(8, -119, 15, 2)
    for (let y = -125; y < -57; y += 3) g.px(25, y, 3, 1, STEEL, 1.2); g.px(24, -126, 1, 70, INK); g.px(28, -126, 1, 70, INK)
    g.px(28, -37, 46, 3, INK); g.px(29, -36, 44, 1, STEEL, 1.3)
    g.px(30, -34, 42, 35, INK); g.px(31, -33, 40, 34, [48, 42, 44]); for (let j = 0; j < 33; j += 5) g.px(31, -33 + j, 40, 1, [48, 42, 44], 0.7)
    for (let j = 0; j < 24; j++) { const w = 18 - Math.max(0, 5 - j); g.px(34 + ((18 - w) >> 1), -23 + j, w, 1, [112, 82, 74], j % 4 === 0 ? 0.55 : 0.95) }
    g.px(37, -16, 12, 13, INK); g.px(38, -17, 10, 1, INK)
    g.block(8, -25, 14, 9, DARK, 0); g.glow(10, -23, 10, 4, [255, 150, 60]); g.px(13, -24, 1, 6, INK); g.px(17, -24, 1, 6, INK)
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
  // Jeweler: a tall stone boutique, an awning over the shop window, a slate mansard with dormers and a rose window cut like a gem.
  add('jeweler', 88, 130, (q) => {
    const g = q.down(129)
    q.px(11, 14, 67, 1, INK); for (let x = 12; x < 78; x += 4) q.px(x, 14, 1, 6, INK)
    for (let y = 20; y < 69; y++) {
      const ins = Math.round(((68 - y) * 10) / 48), x0 = 2 + ins, x1 = 86 - ins
      q.px(x0, y, x1 - x0, 1, INK)
      for (let x = x0 + 1; x < x1 - 1; x++) q.px(x, y, 1, 1, [92, 78, 112], (x + (Math.floor(y / 3) % 2) * 2) % 4 === 0 || y % 3 === 0 ? 0.68 : (0.95 + r() * 0.1) * (x < x0 + 3 ? 1.2 : 1))
    }
    q.px(10, 19, 68, 2, INK); q.px(11, 19, 66, 1, [176, 168, 180])
    for (const x of [34, 47]) {
      q.px(x, 33, 9, 20, INK); q.px(x + 1, 36, 7, 16, [150, 118, 100], 0.9); q.px(x + 4, 36, 1, 16, INK); q.px(x + 1, 44, 7, 1, INK)
      for (let i = 0; i < 9; i++) q.px(x + i, 33 - Math.round(3 * Math.sin((Math.PI * i) / 8)), 1, 3, INK)
      q.px(x + 2, 33, 5, 2, [150, 118, 100], 0.9); q.px(x - 1, 53, 11, 2, [176, 166, 184])
    }
    for (const x of [13, 65]) { q.px(x, 54, 11, 14, INK); q.px(x + 1, 58, 9, 10, [150, 118, 100]); q.px(x + 5, 58, 1, 10, INK); for (let j = 0; j < 5; j++) q.px(x + 5 - j, 50 + j, j * 2 + 1, 1, INK) }
    q.px(50, 14, 3, 7, INK); q.px(36, 14, 3, 7, INK)
    const L = (x0: number, y0: number, x1: number, y1: number, c: RGB) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) q.glow(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1, c) }
    for (let j = 0; j < 17; j++) { const w = j < 6 ? 14 + j * 2 : 26 - (j - 5) * 2.2; q.px(Math.round(44 - w / 2), j, Math.round(w), 1, INK) }
    const M: RGB = [255, 96, 210]
    L(38, 1, 50, 1, M); L(38, 1, 33, 6, M); L(50, 1, 55, 6, M); L(33, 6, 55, 6, M); L(33, 6, 44, 16, M); L(55, 6, 44, 16, M); L(41, 6, 44, 15, CYAN); L(47, 6, 44, 15, CYAN); L(41, 6, 44, 1, CYAN); L(47, 6, 44, 1, CYAN)
    g.block(6, -58, 78, 59, [146, 136, 158], 0)
    for (const x of [6, 80]) { g.px(x, -57, 5, 58, INK); g.px(x + 1, -57, 3, 58, [178, 168, 186]); g.px(x + 1, -57, 1, 58, [178, 168, 186], 1.2) }
    g.block(0, -61, 88, 4, [176, 168, 182], 0); for (let x = 2; x < 86; x += 3) { g.px(x, -57, 2, 2, INK); g.px(x, -57, 2, 1, [150, 140, 158]) }
    g.px(13, -54, 14, 15, INK); g.px(14, -53, 12, 13, [150, 118, 100], 0.9); g.px(19, -53, 2, 13, INK); for (let i = 0; i < 14; i++) g.px(13 + i, -56 + Math.round(Math.abs(i - 6.5) * 0.3), 1, 2, INK)
    g.px(32, -33, 46, 22, INK); g.px(33, -32, 44, 21, [84, 70, 82]); for (let i = 0; i < 44; i += 6) g.px(33 + i, -32, 1, 21, [84, 70, 82], 0.7)
    for (let i = 0; i < 50; i++) { const c: RGB = Math.floor(i / 4) % 2 ? [134, 70, 146] : [62, 44, 72]; g.px(30 + i, -37, 1, 3, INK); g.px(30 + i, -37, 1, 2, c, 1.1); if (i % 4 < 2) g.px(30 + i, -35, 1, 1, c, 0.9) }
    g.px(34, -28, 12, 1, INK); g.px(64, -28, 12, 1, INK)
    for (const [x, k] of [[35, 0], [39, 2], [43, 1], [66, 3], [70, 0], [74, 1]]) g.glow(x, -30, 1, 2, GEM_RGB[k])
    g.px(12, -27, 13, 28, INK); g.px(13, -26, 11, 27, [80, 62, 92]); g.px(13, -26, 11, 1, [80, 62, 92], 1.6); g.glow(15, -22, 7, 6, [255, 214, 150]); g.px(18, -22, 1, 6, INK); g.glow(22, -11, 1, 2, GOLD)
    for (let i = 0; i < 13; i++) { const a = Math.round(3 * Math.sin((Math.PI * i) / 12)); g.px(12 + i, -30 - a, 1, 3 + a, INK) } g.px(14, -30, 9, 2, [200, 168, 120], 0.8)
  })
  add('counter', 50, 14, (p) => { p.block(0, 2, 50, 12, [120, 116, 124], 0); p.px(0, 0, 50, 3, INK); p.px(1, 0, 48, 2, [176, 150, 120]); p.hazard(3, 11, 44, 1) })
  add('crucible', 8, 7, (p) => { p.px(0, 0, 8, 7, INK); p.px(1, 1, 6, 5, STEEL, 0.8); p.glow(1, 0, 6, 2, [255, 190, 80]) })
  // Weaponsmith: a fortress whose armour-plated walls lean in as they rise, battlements on top and a keep behind the blade sign.
  add('armory', 104, 112, (q) => {
    const g = q.down(111)
    for (let y = -90; y <= -74; y++) {
      const ins = 6 + Math.round(((-74 - y) * 18) / 16), x0 = ins, x1 = 97 - ins + 6
      g.px(x0, y, x1 - x0 + 1, 1, INK)
      for (let x = x0 + 1; x < x1; x++) g.px(x, y, 1, 1, [96, 102, 112], (y + 90) % 4 === 0 ? 0.68 : (y + 90) % 4 === 1 ? 1.2 : (x < x0 + 3 ? 1.15 : x > x1 - 4 ? 0.75 : 0.95) * (x % 12 === 0 && (y + 90) % 4 === 2 ? 0.4 : 1))
    }
    g.px(24, -91, 57, 2, INK); g.px(25, -91, 55, 1, [150, 156, 166])
    for (const x of [30, 48, 66]) { g.px(x, -86, 10, 8, INK); for (let j = 0; j < 3; j++) g.px(x + 1, -85 + j * 2, 8, 1, [70, 74, 82], 1.2) }
    for (let y = -74; y <= 0; y++) {
      const ins = Math.round((6 * -y) / 74), x0 = ins, x1 = 103 - ins
      g.px(x0, y, x1 - x0 + 1, 1, INK)
      for (let x = x0 + 1; x < x1; x++) g.px(x, y, 1, 1, [112, 118, 128], (y + 74) % 13 === 0 || (x - x0) % 17 === 0 ? 0.62 : (y + 74) % 13 === 2 && x % 8 === 0 ? 0.3 : (0.9 + r() * 0.08) * (x < x0 + 3 ? 1.18 : x > x1 - 4 ? 0.72 : 1) * (y === -73 ? 1.3 : 1))
    }
    g.px(8, -46, 50, 26, INK); g.px(9, -45, 48, 24, [46, 50, 62]); for (let i = 0; i < 48; i += 8) g.px(9 + i, -45, 1, 24, [46, 50, 62], 0.7)
    g.px(9, -43, 48, 1, STEEL, 0.7); g.px(7, -21, 52, 3, INK); g.px(8, -21, 50, 1, STEEL, 1.4)
    g.hazard(9, -5, 48, 2); for (const x of [12, 28, 44]) { g.px(x, -14, 9, 5, INK); g.px(x + 1, -13, 7, 3, DARK) }
    g.px(63, -46, 34, 47, INK); g.px(64, -45, 32, 46, [38, 42, 50]); for (let j = 0; j < 46; j += 6) g.px(64, -45 + j, 32, 1, [38, 42, 50], 0.65)
    for (let j = 0; j < 5; j++) g.px(64, -45 + j, 32, 1, [92, 98, 110], j % 2 ? 0.7 : 1.1)
    for (const x of [38, 68]) g.px(x, -98, 3, 8, INK)
    g.px(17, -104, 14, 7, INK); g.px(27, -109, 7, 17, INK); for (let j = 0; j < 9; j++) g.px(33, -105 + j, 62 - Math.round(Math.abs(j - 4) * 3.6), 1, INK)
    neon(g, VIR, 34, -104, 79, -104, 92, -101, 79, -98, 34, -98); neon(g, VIO, 40, -101, 64, -101); neon(g, VIO, 30, -108, 28, -105, 28, -97, 30, -94); neon(g, VIO, 32, -106, 32, -96); neon(g, VIR, 18, -102, 26, -102); neon(g, VIR, 18, -100, 26, -100)
  })
  add('crate', 29, 10, (p) => {
    p.px(0, 0, 29, 10, INK); for (const y of [1, 5]) { p.px(1, y, 27, 3, [112, 104, 100], 0.95); p.px(1, y, 27, 1, [112, 104, 100], 1.35) }
    for (const x of [0, 26]) { p.px(x, 0, 3, 10, INK); p.px(x + (x ? 0 : 1), 0, 2, 9, STEEL, 1.2) }
    p.hazard(9, 5, 11, 3)
  })
  add('tray', 13, 5, (p) => { p.px(0, 0, 13, 5, INK); p.px(1, 1, 11, 3, [112, 104, 100]); p.px(1, 1, 11, 1, [112, 104, 100], 1.4); p.px(4, 2, 5, 1, INK) })
  add('plinth', 17, 7, (p) => { p.px(0, 0, 17, 4, INK); p.px(1, 0, 15, 2, STEEL, 1.2); p.glow(3, 2, 11, 1, VIR); p.px(4, 4, 9, 3, INK); p.px(5, 4, 7, 2, STEEL, 0.7) })
  // Neon signs on frames: each tube gets a dark backing a pixel wider, so it reads against any wall or sky.
  const sign = (p: Pen, tubes: [RGB, number[]][], posts: [number, number, number][] = []) => {
    for (const [x, y, l] of posts) p.px(x, y, 2, l, INK)
    for (const [, pts] of tubes) for (let k = 0; k + 3 < pts.length; k += 2) {
      const [x0, y0, x1, y1] = pts.slice(k), n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0))
      for (let i = 0; i <= n; i++) p.px(Math.round(x0 + ((x1 - x0) * i) / n) - 1, Math.round(y0 + ((y1 - y0) * i) / n) - 1, 3, 3, INK)
    }
    for (const [c, pts] of tubes) neon(p, c, ...pts)
  }
  // forge: a hammer over an anvil, standing on the hall roof
  add('neonforge', 34, 26, (p) => sign(p, [
    [[255, 120, 40], [3, 12, 30, 12, 30, 15, 24, 15, 21, 18, 25, 21, 9, 21, 13, 18, 10, 15, 6, 15, 3, 12]],
    [[255, 200, 80], [18, 2, 27, 2, 27, 7, 18, 7, 18, 2]],
    [[255, 200, 80], [5, 5, 17, 5]],
  ], [[10, 22, 4], [23, 22, 4]]))
  // farm: a glowing mushroom, the farm's first crop, on the silo
  add('neonfarm', 18, 22, (p) => { p.px(0, 0, 18, 22, INK); p.px(1, 1, 16, 20, [30, 30, 40]) }); add('neonfarmt', 18, 22, (p) => sign(p, [
    [[120, 150, 255], [2, 10, 4, 5, 9, 2, 14, 5, 16, 10, 2, 10]],
    [[200, 248, 255], [7, 11, 7, 19, 11, 19, 11, 11]],
    [[200, 248, 255], [6, 6, 6, 6]], [[200, 248, 255], [11, 5, 11, 5]],
  ]))
  // drill: a drill bit, on the drill house roof
  // drill: a board bolted onto the roof of the tower's machine house, a drill bit lit on it pointing down the shaft
  add('neondrill', 26, 24, (p) => {
    p.px(0, 0, 26, 24, INK); p.px(1, 1, 24, 22, [34, 40, 48]); p.px(1, 1, 24, 1, [70, 80, 92])
    for (const [x, y] of [[2, 2], [22, 2], [2, 20], [22, 20]]) p.px(x, y, 2, 2, [110, 118, 130])
    p.px(4, 23, 3, 1, [70, 80, 92]); p.px(19, 23, 3, 1, [70, 80, 92])
    neon(p, [70, 220, 255], 10, 3, 15, 3, 15, 7, 10, 7, 10, 3)
    neon(p, [70, 220, 255], 7, 9, 18, 9, 13, 20, 12, 20, 7, 9)
    for (const [x0, y0, x1, y1] of [[9, 11, 15, 13], [10, 14, 15, 16], [11, 17, 14, 18]]) neon(p, [200, 248, 255], x0, y0, x1, y1)
  })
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
  add('chute', 40, 16, (p) => { p.line(0, 2, 33, 8, 6, INK); p.line(1, 3, 33, 9, 3, STEEL, 0.8); p.line(1, 3, 33, 9, 1, STEEL, 1.4) })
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
    // the same character lit, for a building's display: white, tinted when drawn
    add('led' + n, w, rows.length, (p) => { for (let y = 0; y < rows.length; y++) for (let x = 0; x < w; x++) if (on(x, y)) p.glow(x, y, 1, 1, [255, 255, 255]) })
  }
  // The way into a building's menu: a shallow plate with three dots.
  // Each building's sign for its gauge, lamps and count, made of what the building is made of. 40 x 20: gauge slot at (2,3), lamps at (25,3) and (32,3), count at (3,11), menu plate at (26,12).
  const slot = (p: Pen, c: RGB) => { p.px(2, 3, 20, 5, INK); p.px(3, 4, 18, 3, [22, 22, 26]); p.px(2, 8, 20, 1, c, 1.3); p.px(2, 10, 23, 9, INK); p.px(3, 11, 21, 7, [16, 16, 20]) }
  const socket = (p: Pen, x: number, c: RGB) => { p.px(x - 1, 2, 7, 7, INK); p.px(x, 3, 5, 5, c, 0.55) }
  const rivet = (p: Pen, x: number, y: number) => { p.px(x, y, 2, 2, INK); p.px(x, y, 1, 1, [190, 190, 196]) }
  add('panelforge', 40, 20, (p) => { // a cast-iron plate with a raised rim
    p.px(0, 0, 40, 20, INK); p.px(1, 1, 38, 18, [64, 62, 66]); p.px(2, 2, 36, 16, [50, 48, 52])
    p.px(1, 1, 38, 1, [104, 100, 104]); p.px(1, 1, 1, 18, [92, 88, 92]); p.px(38, 2, 1, 17, [36, 34, 38]); p.px(2, 18, 37, 1, [36, 34, 38])
    for (let i = 0; i < 24; i++) p.px(3 + Math.floor(r() * 34), 10 + Math.floor(r() * 7), 1, 1, [70, 50, 44])
    slot(p, [150, 84, 46]); socket(p, 25, [104, 100, 104]); socket(p, 32, [104, 100, 104]); for (const [x, y] of [[2, 16], [36, 16]]) rivet(p, x, y)
  })
  add('paneljeweler', 40, 20, (p) => { // violet enamel in a brass frame with clipped corners
    p.px(1, 0, 38, 20, INK); p.px(0, 1, 40, 18, INK); p.px(1, 1, 38, 18, [176, 140, 80]); p.px(1, 1, 38, 1, [224, 190, 120]); p.px(1, 18, 38, 1, [120, 90, 50])
    p.px(3, 2, 34, 16, [56, 36, 70]); p.px(3, 2, 34, 1, [86, 60, 104])
    slot(p, [176, 140, 80]); socket(p, 25, [176, 140, 80]); socket(p, 32, [176, 140, 80])
    for (const x of [1, 38]) for (const y of [1, 18]) p.px(x, y, 1, 1, [224, 190, 120])
  })
  add('panelarmory', 40, 20, (p) => { // a bolted steel plate, hazard stripes along the foot
    p.px(0, 0, 40, 20, INK); p.px(1, 1, 38, 18, [96, 102, 112]); p.px(1, 1, 38, 1, [150, 156, 166]); p.px(38, 1, 1, 18, [70, 74, 82])
    p.hazard(1, 17, 38, 2); p.px(2, 10, 22, 6, [70, 76, 86])
    slot(p, [80, 255, 170].map((v) => v * 0.5) as RGB); socket(p, 25, [70, 74, 82]); socket(p, 32, [70, 74, 82]); for (const x of [2, 36]) rivet(p, x, 1)
  })
  add('panelforester', 40, 20, (p) => { // three planks nailed to two battens
    p.px(0, 0, 40, 20, INK)
    for (let j = 0; j < 3; j++) { const y = 1 + j * 6; p.px(1, y, 38, 5, [128, 100, 82], 0.9 + j * 0.06); p.px(1, y, 38, 1, [128, 100, 82], 1.25); p.px(1, y + 5, 38, 1, INK, 1) }
    for (let i = 0; i < 18; i++) p.px(2 + Math.floor(r() * 36), 2 + Math.floor(r() * 16), 2, 1, [96, 74, 62])
    slot(p, [190, 255, 90].map((v) => v * 0.45) as RGB); socket(p, 25, [96, 74, 62]); socket(p, 32, [96, 74, 62])
    for (const [x, y] of [[2, 2], [37, 2], [2, 14], [37, 14]]) p.px(x, y, 1, 1, [190, 190, 196])
  })
  add('panelfarm', 40, 20, (p) => { // a chalkboard in a wooden frame, a little chalk dust
    p.px(0, 0, 40, 20, INK); p.px(1, 1, 38, 18, [120, 96, 80]); p.px(1, 1, 38, 1, [150, 122, 100]); p.px(3, 2, 34, 15, [40, 54, 50])
    for (let i = 0; i < 20; i++) p.px(4 + Math.floor(r() * 32), 9 + Math.floor(r() * 7), 1, 1, [70, 86, 82])
    p.px(4, 17, 8, 1, [220, 220, 210])
    slot(p, [120, 150, 255].map((v) => v * 0.5) as RGB); socket(p, 25, [120, 96, 80]); socket(p, 32, [120, 96, 80])
  })
  add('panelbutcher', 40, 20, (p) => { // white enamel with a red rim, chipped at a corner, frost on top
    p.px(0, 0, 40, 20, INK); p.px(1, 1, 38, 18, [176, 60, 66]); p.px(2, 2, 36, 16, [206, 210, 214]); p.px(2, 2, 36, 1, [236, 240, 244])
    p.px(34, 14, 3, 3, [60, 60, 66]); for (let x = 1; x < 39; x++) if (r() < 0.6) p.px(x, 0, 1, 1, [226, 238, 246])
    slot(p, [176, 60, 66]); socket(p, 25, [150, 156, 166]); socket(p, 32, [150, 156, 166])
  })
  for (const lit of [false, true]) add(lit ? 'morelit' : 'more', 13, 7, (p) => {
    p.px(0, 0, 13, 7, [96, 92, 96]); p.px(1, 1, 12, 6, [196, 192, 188]); p.px(1, 1, 11, 5, lit ? [52, 54, 58] : [134, 130, 130])
    for (const x of [2, 5, 8]) if (lit) p.glow(x, 3, 2, 1, [58, 150, 88]); else p.px(x, 3, 2, 1, [58, 54, 58])
  })
  // ---- the land left of the drill
  const SAP: RGB = [190, 255, 90], BLU: RGB = [120, 150, 255], RED: RGB = [255, 70, 84], BARK: RGB = [94, 80, 92], WOODY: RGB = [150, 116, 96]
  // Forester: an A-frame lodge, its roof coming down to a low plank wall, and a watchtower on stilts beside it.
  add('forester', 96, 124, (q) => {
    const g = q.down(123)
    for (const x of [63, 88]) { g.px(x, -100, 3, 101, INK); g.px(x + 1, -100, 1, 101, BARK, 1.2) }
    for (let y = -96; y < -8; y += 16) { g.line(65, y, 89, y + 14, 1, BARK, 0.85); g.line(89, y, 65, y + 14, 1, BARK, 0.85) }
    g.px(72, -98, 1, 98, INK); g.px(81, -98, 1, 98, INK); for (let y = -96; y < 0; y += 4) g.px(73, y, 8, 1, BARK, 1.1)
    g.px(58, -99, 36, 2, INK); g.px(59, -99, 34, 1, BARK, 1.3)
    g.block(60, -112, 32, 13, [124, 116, 112], 0); g.px(65, -109, 22, 6, INK); g.glow(66, -108, 20, 4, [255, 196, 120]); g.px(76, -108, 1, 4, INK)
    for (let j = 0; j < 10; j++) { g.px(76 - j * 2 - 1, -122 + j, j * 4 + 2, 1, INK); if (j) g.px(76 - j * 2, -122 + j, j * 4, 1, [110, 92, 96], 1.1 - j * 0.04) }
    planks(g, 4, -30, 53, 31, [122, 98, 86])
    for (let y = -86; y <= -29; y++) {
      const h = (31 * (y + 86)) / 57, x0 = Math.max(0, Math.round(30 - h)), x1 = Math.min(61, Math.round(30 + h))
      g.px(Math.max(0, x0 - 1), y, Math.min(62, x1 + 1) - Math.max(0, x0 - 1) + 1, 1, INK)
      for (let x = x0; x <= x1; x++) g.px(x, y, 1, 1, [100, 82, 86], (y % 3 === 0 ? 0.62 : 1) * ((x + Math.floor(y / 3) * 2) % 5 === 0 ? 0.75 : 1) * (x < 30 ? 1.15 : 0.85))
    }
    g.px(29, -88, 3, 3, INK); g.px(30, -87, 1, 1, BARK, 1.4)
    g.px(8, -28, 27, 29, INK); g.px(9, -27, 25, 28, [44, 46, 46]); for (let j = 0; j < 28; j += 6) g.px(9, -27 + j, 25, 1, [44, 46, 46], 0.65); g.px(8, -28, 27, 2, BARK, 1.2)
    g.px(40, -24, 14, 11, INK); g.px(41, -23, 12, 9, [62, 60, 52]); g.glow(42, -22, 4, 4, [255, 196, 120]); g.glow(48, -22, 4, 4, [255, 196, 120]); g.px(46, -23, 2, 9, INK)
    g.hazard(38, -6, 17, 2)
    for (const [ay, by, hw] of [[-62, -54, 7], [-57, -48, 10], [-52, -42, 13]]) neon(g, SAP, 30 - hw, by, 30, ay, 30 + hw, by, 30 - hw, by)
    neon(g, WOODY, 30, -41, 30, -36); neon(g, WOODY, 27, -36, 33, -36)
  })
  // Farm: a glass hoop house rising straight from a stone kneewall, a stone porch for the stand, the domed silo and a windmill on the ridge.
  add('farm', 92, 106, (q) => {
    const g = q.down(105)
    for (let x = 72; x <= 90; x++) g.px(x, -92, 1, 93, x === 72 || x === 90 ? INK : [134, 136, 146], 0.6 + 0.55 * Math.sin((Math.PI * (x - 72)) / 18))
    for (const y of [-80, -64, -24]) g.px(72, y, 19, 1, INK)
    for (let j = 0; j < 9; j++) { const w = Math.round(19 * Math.sqrt(1 - ((8 - j) / 9) ** 2)); g.px(81 - (w >> 1), -101 + j, w + 1, 1, INK); if (j) g.px(82 - (w >> 1), -101 + j, w - 1, 1, CONC, 1.25 - j * 0.04) }
    g.glow(81, -102, 1, 1, BLU)
    g.px(75, -53, 13, 16, INK); g.px(76, -52, 11, 14, [40, 44, 58])
    g.px(34, -98, 3, 27, INK); g.px(35, -98, 1, 27, STEEL, 1.15); g.px(32, -101, 7, 5, INK); g.px(33, -100, 5, 3, DARK)
    const eave = -40, roofAt = (x: number) => { const d = Math.abs(x - 35); return d > 23 ? eave - ((36 - d) * 20) / 13 : -72 + (d * 12) / 23 }
    for (let x = 0; x <= 70; x++) {
      const top = Math.round(roofAt(x))
      for (let y = eave + 1; y <= 0; y++) g.px(x, y, 1, 1, x === 0 || x === 70 ? INK : [118, 66, 60], (x % 4 === 0 ? 0.62 : 0.95 + (x % 4 === 1 ? 0.12 : 0)) * (x > 66 ? 0.75 : 1))
      g.px(x, top - 1, 1, 1, INK)
      for (let y = top; y <= eave; y++) g.px(x, y, 1, 1, [70, 62, 70], (y % 3 === 0 ? 0.7 : 1) * (x < 35 ? 1.12 : 0.85))
      g.px(x, eave + 1, 1, 1, [200, 196, 188], 0.9)
    }
    g.px(29, -67, 13, 12, INK); g.px(30, -66, 11, 10, [70, 52, 40]); g.glow(31, -65, 9, 8, [180, 120, 60]); g.line(30, -66, 40, -57, 1, [200, 196, 188], 0.9); g.line(40, -66, 30, -57, 1, [200, 196, 188], 0.9)
    g.px(39, -30, 29, 31, INK); g.px(40, -29, 27, 29, [96, 54, 50]); g.px(53, -29, 1, 29, INK)
    for (const x0 of [40, 54]) { g.line(x0, -29, x0 + 12, -1, 1, [200, 196, 188], 0.85); g.line(x0 + 12, -29, x0, -1, 1, [200, 196, 188], 0.85); g.px(x0, -29, 13, 1, [200, 196, 188], 0.85); g.px(x0, -1, 13, 1, [200, 196, 188], 0.85) }
    g.block(1, -30, 36, 3, [124, 120, 114], 0); for (const x of [1, 34]) g.block(x, -28, 3, 14, [124, 120, 114], 0)
    g.px(5, -27, 27, 14, INK); g.px(6, -26, 25, 13, [48, 50, 64]); g.glow(6, -27, 25, 1, [200, 214, 255])
    g.block(3, -14, 31, 15, [116, 116, 126], 0); g.px(3, -16, 31, 3, INK); g.px(4, -16, 29, 2, [168, 160, 156]); g.hazard(5, -4, 27, 2)
  })
  // Slaughterer: a corrugated cold store under a sloping roof, frost on the eaves, a condenser up top and a tall insulated tank beside it.
  add('butcher', 104, 112, (q) => {
    const g = q.down(111), roof = (x: number) => Math.round(-80 + ((x - 2) * 22) / 84)
    for (let x = 86; x <= 103; x++) {
      const k = 0.55 + 0.6 * Math.sin((Math.PI * (x - 86)) / 17), top = -110 + Math.round(4 - 4 * Math.sqrt(Math.max(0, 1 - ((x - 94.5) / 9) ** 2)))
      g.px(x, top, 1, 1, INK); g.px(x, top + 1, 1, -top, x === 86 || x === 103 ? INK : [150, 170, 186], k)
    }
    for (const y of [-80, -40]) { g.px(86, y, 18, 2, INK); g.px(87, y, 16, 1, STEEL, 1.2) }
    g.px(98, -100, 2, 60, INK); g.px(98, -70, 2, 30, [90, 200, 230], 0.6)
    for (let i = 0; i < 16; i++) g.px(87 + Math.floor(r() * 16), -22 + Math.floor(r() * 21), 1, 1, [220, 236, 244])
    for (let x = 2; x <= 86; x++) {
      const top = roof(x)
      g.px(x, top, 1, 1, INK); g.px(x, top + 1, 1, 2, [160, 168, 178], 1.1)
      for (let y = top + 3; y <= 0; y++) g.px(x, y, 1, 1, x === 2 ? INK : [118, 126, 138], [1.22, 1, 0.72, 0.9][x % 4] * (x >= 83 ? 0.72 : 1) * (1 - ((y - top) / 90) * 0.15))
      if (r() < 0.5) g.px(x, top + 3, 1, 1, [220, 236, 244]); if (r() < 0.1) g.px(x, top + 4, 1, 1 + Math.floor(r() * 3), [200, 224, 240])
    }
    g.block(4, -91, 18, 13, [120, 126, 136], 0); g.px(18, -79, 2, 4, INK)
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (Math.abs(Math.hypot(i, j) - 4) < 0.6) g.px(13 + i, -85 + j, 1, 1, INK)
    g.px(7, -38, 27, 21, INK); g.px(8, -37, 25, 20, [54, 48, 62]); g.glow(8, -37, 25, 1, [255, 214, 222]); g.px(8, -33, 25, 1, STEEL)
    g.block(5, -17, 31, 18, [118, 112, 118], 0); g.px(5, -19, 31, 3, INK); g.px(6, -19, 29, 2, [176, 168, 176]); g.hazard(7, -3, 27, 2)
    g.px(55, -40, 28, 41, INK); g.px(56, -39, 26, 40, [48, 40, 46]); for (let j = 0; j < 40; j += 6) g.px(56, -39 + j, 26, 1, [48, 40, 46], 0.65)
    g.px(56, -35, 26, 1, STEEL, 0.9); for (const x of [60, 68, 76]) g.px(x, -34, 1, 3, STEEL)
    for (let j = 0; j < 4; j++) g.px(56, -39 + j, 26, 1, [200, 220, 236], 0.35 - j * 0.07)
    g.px(48, -78, 3, roof(49) + 79, INK); g.px(66, -78, 3, roof(67) + 79, INK)
    for (let j = 0; j < 15; j++) g.px(43, j - 91, 33 - (j > 10 ? (j - 10) * 2 : 0), 1, INK); g.px(29, -90, 15, 6, INK)
    neon(g, RED, 44, -90, 74, -90, 74, -82, 70, -78, 44, -78, 44, -90); neon(g, BLU, 48, -81, 68, -81); neon(g, RED, 30, -89, 42, -89); neon(g, RED, 30, -86, 42, -86); g.glow(70, -87, 2, 2, [255, 190, 196])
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
      const R = 6.5 * T, inside = (x: number, y: number) => tips.reduce((b, [X, Y]) => Math.min(b, ((x - X) / (R * 1.2)) ** 2 + ((y - Y + R * 0.15) / (R * 0.78)) ** 2), 9)
      const leaf = (x: number, y: number) => inside(x, y) < 1 + (Math.sin(x * 2.1) * Math.cos(y * 1.7)) * 0.18
      const LF: RGB = [62, 96, 68]
      for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) if (leaf(x, y)) {
        const top = !leaf(x, y - 1), bottom = !leaf(x, y + 1), d = inside(x, y)
        dot(x, y, LF, top ? 1.55 : bottom ? 0.5 : (d < 0.35 ? 1.12 : 0.95 - d * 0.25) * ((x + y * 2) % 5 === 0 ? 0.82 : 1))
      }
      if (a === 2) tips.forEach(([x, y, k], i) => { if (i % 2) return; const X = Math.round(Math.max(3, Math.min(w - 4, x + (k - 0.5) * R))), Y = Math.round(y + R * 0.62); dot(X, Y, [70, 62, 66], 1); dot(X, Y + 1, null); dot(X, Y + 2, null) })
    })
    outline(n)
  })
  add('stump', 14, 8, (p) => { p.block(3, 2, 8, 6, BARK, 0); p.px(4, 2, 6, 2, WOODY, 1.2); p.glow(6, 2, 2, 1, SAP); p.px(1, 6, 12, 2, INK); p.px(2, 6, 10, 1, BARK) })
  // Crops: a trough, then three kinds in three ages.
  add('bed', 20, 7, (p) => { p.block(0, 1, 20, 6, [124, 122, 126], 0); p.px(2, 0, 16, 3, INK); p.px(2, 1, 16, 1, [84, 62, 56]); for (const x of [4, 9, 14]) p.px(x, 0, 2, 1, [96, 72, 62]) })
  const STEM: RGB = [92, 122, 96], ORB = (p: Pen, x: number, y: number, R: number, c: RGB) => { for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (Math.hypot(i, j) < R + 0.4) { if (i + j < 0 && Math.hypot(i, j) > R - 1.2) p.glow(x + i, y + j, 1, 1, c); else p.px(x + i, y + j, 1, 1, c, i + j > 1 ? 0.42 : 0.7) } }
  for (let a = 0; a < 3; a++) {
    add('crop0' + a, 18, 22, (p) => { // capped glowers
      for (const [x, h, w] of ([[[8, 4, 1]], [[5, 6, 2], [11, 8, 2]], [[5, 7, 2], [12, 8, 2], [9, 11, 3]]] as [number, number, number][][])[a]) { p.px(x, 21 - h, 1, h, [196, 204, 210], 0.9); for (let j = 0; j < w; j++) p.glow(x - j - (a ? 1 : 0), 20 - h - w + j + 1, j * 2 + (a ? 3 : 1), 1, j ? GEM_RGB[0] : [200, 248, 255]) }
    })
    add('crop1' + a, 18, 22, (p) => { // bent stalks with a lantern each
      for (const [x, h, d] of ([[[8, 5, 1]], [[6, 10, -1], [11, 9, 1]], [[8, 13, -1], [10, 11, 1]]] as [number, number, number][][])[a]) { p.px(x, 21 - h, 1, h, STEM); for (let i = 1; i < 2 + a * 1.5; i++) p.px(x + d * i, 21 - h, 1, 1, STEM, 1.3); if (a) { const X = x + d * (a === 2 ? 4 : 2), Y = 22 - h; ORB(p, X, Y + a + 1, a, [255, 128, 96]) } p.px(x - d, 24 - h, 1, 1, STEM, 1.5) }
    })
    add('crop2' + a, 18, 22, (p) => { // a striped void melon resting among its leaves
      const LEAF: RGB = [80, 118, 94]
      const leaf = (x: number, y: number, d: number) => { p.px(x, y, 4, 2, LEAF, 1.1); p.px(x + (d > 0 ? 1 : -1), y + 2, 3, 1, LEAF, 0.8) }
      if (a === 0) { p.px(8, 16, 1, 5, STEM); leaf(4, 15, -1); leaf(10, 14, 1); return }
      const cx = 9, cy = a === 1 ? 18.5 : 17.5, rx = a === 1 ? 3.5 : 5.2, ry = a === 1 ? 2.4 : 3.6
      leaf(2, a === 1 ? 16 : 13, -1); leaf(12, a === 1 ? 15 : 12, 1)
      for (let j = 0; j < 22; j++) for (let i = 0; i < 18; i++) {
        const dy = (j - cy) / ry, d = ((i - cx) / rx) ** 2 + dy ** 2
        if (d >= 1) continue
        const u = (i - cx) / (rx * Math.sqrt(Math.max(0.05, 1 - dy * dy))), stripe = Math.abs(u * 2.5 - Math.round(u * 2.5)) < 0.16
        if (stripe && a === 2) p.glow(i, j, 1, 1, [150, 104, 230])
        else p.px(i, j, 1, 1, [86, 58, 134], (stripe ? 1.3 : 1) * (i + j < cx + cy - 2 ? 1.2 : d > 0.6 && i + j > cx + cy ? 0.65 : 0.92))
      }
      p.px(cx, Math.round(cy - ry) - 1, 1, 2, STEM); p.line(cx + 1, Math.round(cy - ry) - 2, cx + 3, Math.round(cy - ry) - 3, 1, STEM, 1.2)
    })
    for (const k of [0, 1, 2]) outline(`crop${k}${a}`)
  }
  // things you hold: seen in the menus and carried about
  const ICONS: Record<string, (p: Pen) => void> = {
    log: (p) => { p.line(3, 10, 9, 4, 4, BARK); p.line(3, 10, 9, 4, 1, BARK, 1.5); for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (Math.hypot(i - 2, j - 2) < 2.6) p.px(9 + i, 3 + j, 1, 1, WOODY, 1.15); p.glow(11, 5, 1, 1, SAP); p.glow(5, 9, 1, 1, SAP) },
    icrop0: (p) => { p.px(7, 8, 2, 6, [196, 204, 210]); for (let j = 0; j < 5; j++) p.glow(7 - j, 3 + j, 2 + j * 2, 1, j ? GEM_RGB[0] : [200, 248, 255]) },
    icrop1: (p) => { p.px(8, 2, 1, 3, STEM); p.px(9, 2, 3, 1, STEM, 1.3); ORB(p, 8, 9, 4, [255, 128, 96]); p.glow(7, 8, 2, 3, [255, 214, 170]) },
    icrop2: (p) => { for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const dy = (j - 9) / 5, d = ((i - 8) / 6.5) ** 2 + dy * dy; if (d >= 1) continue; const u = (i - 8) / (6.5 * Math.sqrt(Math.max(0.05, 1 - dy * dy))); if (Math.abs(u * 2.5 - Math.round(u * 2.5)) < 0.16) p.glow(i, j, 1, 1, [150, 104, 230]); else p.px(i, j, 1, 1, [86, 58, 134], i + j < 15 ? 1.2 : 0.8) } p.px(8, 2, 1, 3, STEM); p.px(9, 2, 3, 1, [80, 118, 94], 1.2) },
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
  // ---- the training yard: two stacked containers (a gym below, a lookout above), a weapon rack, a sand yard with a
  // rope fence, and a floodlight mast carrying the neon target. 120 x 100; the dummy and target are drawn on their own.
  add('yard', 120, 100, (q) => {
    const g = q.down(99), TEAL: RGB = [66, 96, 104], OX: RGB = [132, 82, 60]
    const box = (x0: number, y0: number, w: number, h: number, c: RGB) => {
      g.px(x0, y0, w, h, INK)
      for (let x = x0 + 1; x < x0 + w - 1; x++) for (let y = y0 + 1; y < y0 + h - 1; y++) g.px(x, y, 1, 1, c, ((x - x0) % 3 === 0 ? 0.7 : (x - x0) % 3 === 1 ? 1.12 : 0.95) * (y < y0 + 3 ? 1.1 : 1) * (0.96 + r() * 0.06))
      g.px(x0 + 1, y0 + 1, w - 2, 2, c, 0.62); g.px(x0 + 1, y0 + h - 3, w - 2, 2, c, 0.6)
      for (const x of [x0 + 1, x0 + w - 4]) g.px(x, y0 + 1, 3, h - 2, c, 0.55)
    }
    // sand and rope fence behind the yard
    for (let x = 62; x < 120; x++) { g.px(x, -1, 1, 2, [150, 132, 104], 0.75 + r() * 0.25); if (r() < 0.3) g.px(x, -2, 1, 1, [150, 132, 104], 0.6) }
    for (const x of [80, 98]) { g.px(x, -16, 2, 16, INK); g.px(x, -16, 1, 16, WOODY, 0.9) }
    for (const y of [-14, -8]) for (let x = 81; x < 116; x++) g.px(x, y + Math.round(Math.sin(((x - 81) / 17) * Math.PI) * 1.2), 1, 1, [176, 150, 110], 0.8)
    // the lower container: the gym
    box(0, -30, 64, 31, TEAL)
    g.px(4, -25, 15, 26, INK)
    for (let y = -24; y < -11; y++) g.px(5, y, 13, 1, [96, 104, 110], y % 2 ? 0.85 : 1.15)
    g.px(5, -11, 13, 11, [40, 30, 26]); g.glow(6, -6, 11, 1, [255, 170, 80]); g.px(5, -11, 13, 1, [150, 156, 166])
    g.hazard(20, -4, 42, 3)
    // the upper container: a lookout with a lit window, a railing and a ladder up the side
    box(10, -57, 46, 27, OX)
    g.px(38, -51, 14, 10, INK); g.px(39, -50, 12, 8, [70, 52, 40]); g.glow(40, -49, 10, 6, [255, 196, 120]); g.px(44, -50, 1, 8, INK)
    for (let x = 10; x <= 55; x += 5) g.px(x, -63, 1, 6, INK)
    g.px(10, -64, 46, 2, INK); g.px(10, -64, 46, 1, STEEL, 1.1)
    for (const x of [5, 9]) g.px(x, -57, 1, 27, INK)
    for (let y = -55; y < -30; y += 4) g.px(5, y, 5, 1, STEEL)
    // the weapon rack beside the gym
    for (const x of [66, 76]) { g.px(x, -22, 2, 22, INK); g.px(x, -22, 1, 22, WOODY) }
    for (const y of [-20, -10]) g.px(66, y, 12, 2, INK)
    g.line(69, -2, 69, -27, 1, STEEL, 1.3); g.px(68, -27, 3, 2, STEEL, 1.5); g.line(72, -2, 72, -19, 1, STEEL, 1.1); g.px(71, -20, 3, 1, INK); g.line(75, -2, 74, -24, 1, WOODY, 1.1)
    // the floodlight mast with the neon target
    g.px(115, -96, 3, 96, INK); g.px(116, -96, 1, 96, STEEL, 1.15)
    for (let y = -90; y < 0; y += 10) { g.line(113, y, 118, y + 6, 1, INK); g.px(114, y, 5, 1, STEEL, 0.8) }
    g.px(102, -100, 16, 6, INK); g.px(103, -99, 14, 4, [70, 74, 82]); g.px(103, -95, 14, 1, [255, 240, 210], 1.6)
    g.px(104, -66, 12, 2, INK)
    const ring = (cx: number, cy: number, R: number) => { const pts: number[] = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI * 2; pts.push(Math.round(cx + Math.cos(a) * R), Math.round(cy + Math.sin(a) * R)) } return pts }
    sign(g, [[[255, 180, 60], ring(103, -76, 9)], [[255, 220, 140], ring(103, -76, 5)], [[255, 120, 60], [103, -76, 103, -76]]])
  })
  add('dummy', 16, 30, (p) => {
    p.px(7, 12, 2, 18, INK); p.px(7, 12, 1, 18, WOODY)
    p.px(0, 11, 16, 3, INK); p.px(1, 12, 14, 1, WOODY, 1.1)
    for (let y = 8; y < 26; y++) { const hw = Math.round(5 * Math.sqrt(1 - ((y - 17) / 9.5) ** 2)); p.px(8 - hw, y, hw * 2, 1, [150, 120, 84], (y % 3 ? 0.95 : 0.8) * (y > 21 ? 0.85 : 1)) }
    for (let y = 1; y < 9; y++) { const hw = Math.round(4 * Math.sqrt(1 - ((y - 4.5) / 4) ** 2)); p.px(8 - hw, y, hw * 2, 1, [160, 130, 92], 1) }
    p.line(5, 3, 7, 5, 1, INK); p.line(7, 3, 5, 5, 1, INK); p.line(9, 3, 11, 5, 1, INK); p.line(11, 3, 9, 5, 1, INK)
    for (let y = 10; y < 25; y += 2) p.px(8, y, 1, 1, INK)
    p.glow(6, 15, 4, 1, [120, 240, 255]); p.glow(7, 14, 2, 3, [120, 240, 255])
  })
  outline('dummy')
  add('target', 14, 40, (p) => {
    p.line(7, 12, 2, 39, 1, WOODY); p.line(7, 12, 12, 39, 1, WOODY); p.line(7, 12, 7, 39, 1, WOODY, 0.8)
    for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) { const d = Math.hypot(i - 6.5, j - 6.5); if (d < 6.6) p.px(i, j, 1, 1, d < 1.6 ? [255, 160, 70] : Math.floor(d / 1.7) % 2 ? [210, 200, 184] : [120, 60, 56], d < 1.6 ? 1.4 : 1) }
    p.glow(6, 6, 2, 2, [255, 170, 80])
  })
  outline('target')
  // ---- the hero: 26 x 24 frames, body at (6, 5); idle, wind-up, strike. Gear layers line up on the same frames.
  const HAND = [[16, 16], [16, 10], [18, 13]]
  for (let f = 0; f < 3; f++) {
    const lean = [0, -1, 1][f]
    add('hero' + f, 26, 24, (p) => {
      const X = 6 + lean
      p.px(X + 3, 18, 2, 5, [64, 66, 76]); p.px(X + 7 - lean, 18, 2, 5, [64, 66, 76]); p.px(X + 2, 22, 3, 1, [44, 44, 52]); p.px(X + 7 - lean, 22, 3, 1, [44, 44, 52])
      for (let y = 11; y < 19; y++) p.px(X + 2, y, 8, 1, [92, 96, 112], y === 11 ? 1.2 : y > 16 ? 0.8 : 1)
      p.px(X + 2, 11, 1, 7, [92, 96, 112], 1.3); p.px(X + 2, 17, 8, 1, [60, 62, 72])
      for (let y = 5; y < 12; y++) { const hw = y < 7 ? 2 + (y - 5) : 3; p.px(X + 6 - hw, y, hw * 2, 1, [72, 74, 88], y === 5 ? 1.25 : 1) }
      p.glow(X + 4, 8, 4, 1, [120, 240, 255])
      const [hx, hy] = HAND[f]
      p.line(X + 9, 12, hx, hy, 2, [84, 88, 104])
      p.px(hx - 1, hy - 1, 2, 2, [110, 114, 130])
    })
    outline('hero' + f)
    // weapons: a blade, a bow, a staff
    add('hwmelee' + f, 26, 24, (p) => {
      const [hx, hy] = HAND[f], to = [[21, 22], [11, 1], [25, 10]][f]
      p.line(hx, hy, to[0], to[1], 3, INK); p.line(hx, hy, to[0], to[1], 2, [200, 206, 216], 1.15); p.line(hx, hy, to[0], to[1], 1, [235, 240, 250], 1.4)
      p.px(hx - 1, hy - 1, 3, 3, INK); p.px(hx, hy, 1, 1, WOODY)
    })
    add('hwranged' + f, 26, 24, (p) => {
      const [hx, hy] = HAND[f], top = hy - 8, bot = hy + 8, pull = f === 1 ? -5 : 0
      for (let y = top; y <= bot; y++) { const k = (y - hy) / 8; p.px(hx + 2 + Math.round(2 * (1 - k * k)), y, 1, 1, WOODY, 1.1) }
      p.line(hx + 2, top, hx + 2 + pull, hy, 1, [220, 214, 200], 0.9); p.line(hx + 2 + pull, hy, hx + 2, bot, 1, [220, 214, 200], 0.9)
      if (f === 1) { p.line(hx - 3, hy, hx + 8, hy, 1, STEEL, 1.2); p.px(hx + 8, hy, 1, 1, [255, 220, 140], 1.5) }
    })
    add('hwmagic' + f, 26, 24, (p) => {
      const [hx, hy] = HAND[f], a = f === 2 ? [hx - 4, hy + 4, hx + 6, hy - 4] : [hx, hy + 8 - f * 2, hx, hy - 10 - f * 2]
      p.line(a[0], a[1], a[2], a[3], 2, INK); p.line(a[0], a[1], a[2], a[3], 1, WOODY, 1.1)
      ORB(p, a[2], a[3], 2, [176, 120, 255]); p.glow(a[2], a[3], 1, 1, [230, 210, 255])
    })
    add('hgloves' + f, 26, 24, (p) => { const [hx, hy] = HAND[f]; p.px(hx - 1, hy - 1, 3, 3, INK); p.px(hx - 1, hy - 1, 2, 2, HIDE, 1.15) })
    add('hring' + f, 26, 24, (p) => { const [hx, hy] = HAND[f]; p.glow(hx, hy + 1, 1, 1, [255, 220, 120]) })
  }
  // armour layers, drawn over the idle body (they lean with the body by one pixel when drawn)
  add('hhelmet', 26, 24, (p) => { for (let y = 7; y < 12; y++) p.px(y < 11 ? 9 : 10, y, y < 11 ? 7 : 5, 1, [196, 188, 172], y === 7 ? 1.15 : 0.95); p.px(10, 8, 2, 1, INK); p.px(13, 8, 2, 1, INK); p.glow(10, 8, 1, 1, [120, 240, 255]); p.glow(13, 8, 1, 1, [120, 240, 255]); for (const x of [10, 12, 14]) p.px(x, 11, 1, 1, INK); p.px(8, 6, 2, 2, [196, 188, 172], 0.85); p.px(15, 6, 2, 2, [196, 188, 172], 0.85) })
  add('hchest', 26, 24, (p) => { p.px(8, 11, 8, 6, HIDE); p.px(8, 11, 8, 1, HIDE, 1.3); for (const x of [9, 12, 14]) p.px(x, 13, 1, 1, BONE); p.px(8, 16, 8, 1, INK) })
  add('hlegs', 26, 24, (p) => { for (const x of [9, 13]) { p.px(x, 18, 2, 3, BONE, 0.9); p.px(x, 18, 2, 1, BONE, 1.2) } })
  add('hboots', 26, 24, (p) => { for (const x of [8, 12]) { p.px(x + 1, 20, 2, 2, HIDE); p.px(x, 22, 4, 1, [40, 32, 36]) } })
  add('hcape', 26, 24, (p) => { for (let y = 10; y < 21; y++) { const w = 2 + Math.floor((y - 10) / 3); p.px(8 - w, y, w + 1, 1, [62, 96, 68], 0.9 + (y % 2) * 0.1) } p.glow(4, 20, 4, 1, SAP) })
  add('htrinket', 26, 24, (p) => { p.px(12, 11, 1, 2, [200, 196, 188]); p.glow(12, 13, 1, 2, [255, 200, 100]) })
  add('haccessory', 26, 24, (p) => { p.px(9, 15, 2, 4, STEEL); p.glow(9, 18, 1, 1, [120, 240, 255]) })
  add('slotempty', 20, 20, (p) => { for (let i = 2; i < 18; i += 3) { p.px(i, 1, 2, 1, [120, 120, 130], 0.7); p.px(i, 18, 2, 1, [120, 120, 130], 0.7); p.px(1, i, 1, 2, [120, 120, 130], 0.7); p.px(18, i, 1, 2, [120, 120, 130], 0.7) } })
  // icons for the gear that fills the other slots: gloves, charm, greaves, ring, cloak, bow
  const more: ((p: Pen) => void)[] = [
    (p) => { for (const o of [0, 9]) { shape(p, HIDE, (x, y) => x > 1 + o && x < 8 + o && y > 4 && y < 16 && !(y < 8 && (x - o) % 2 === 1), 19, 19); p.px(2 + o, 13, 6, 1, BONE) } },
    (p) => { p.line(4, 2, 10, 8, 1, [200, 196, 188]); p.line(16, 2, 10, 8, 1, [200, 196, 188]); shape(p, BONE, (x, y) => y > 7 && y < 18 && Math.abs(x - 10) < 3 - (y - 7) * 0.2, 19, 19); p.glow(10, 10, 1, 2, [255, 200, 100]) },
    (p) => { for (const o of [0, 8]) { shape(p, BONE, (x, y) => x > 2 + o && x < 8 + o && y > 2 && y < 18, 19, 19); for (const y of [6, 10, 14]) p.px(3 + o, y, 5, 1, INK) } },
    (p) => { arc(p, 10, 11, 5.5, 0, 360, 2, [200, 176, 110], null); shape(p, BONE, (x, y) => Math.hypot(x - 10, y - 4.5) < 2.6, 19, 19); p.glow(10, 4, 1, 1, [176, 120, 255]) },
    (p) => { shape(p, [62, 96, 68], (x, y) => y > 2 && y < 18 && Math.abs(x - 10) < 3 + y * 0.32, 19, 19); p.px(7, 3, 6, 2, HIDE); for (let x = 4; x < 17; x += 3) p.glow(x, 17, 1, 1, SAP) },
    (p) => { arc(p, 4, 10, 9, -70, 70, 2, WOODY, null); p.line(7, 2, 7, 18, 1, [220, 214, 200], 0.9); p.line(3, 10, 18, 10, 1, STEEL, 1.2); p.px(17, 9, 2, 3, [255, 220, 140], 1.3) },
  ]
  more.forEach((draw, k) => { add('gear' + (9 + k), 20, 20, draw); outline('gear' + (9 + k)) })
  // gear the Static drop: salvaged parts and broken signal, each with a hot or cold light in it
  const HM: RGB = [255, 70, 200], CC: RGB = [90, 240, 255], CASE: RGB = [66, 58, 84], CORD: RGB = [44, 40, 56]
  const drops: ((p: Pen) => void)[] = [
    // hum cleaver: a wide slab of a blade on a taped grip, its edge humming hot
    (p) => { p.line(2, 17, 6, 13, 2, GRIP); p.line(3, 16, 4, 15, 1, IRO); diag(p, (a, c) => (a > -3.5 && a < 11 && c > -3 && c < 4.2 - (a > 8.5 ? (a - 8.5) * 1.6 : 0) ? CASE : null), (_a, c) => (c < -2 ? 1.6 : c > 2 ? 0.8 : 1.15)); for (let i = 0; i < 9; i++) p.glow(9 + i, 14 - i, 1, 1, HM); p.px(12, 5, 2, 2, INK) },
    // signal bow: two bent aerials on a grip, the string a line of light
    (p) => { arc(p, 3, 10, 10, -72, 72, 2.4, IRO, null); p.px(11, 8, 3, 5, GRIP); p.line(6, 1, 6, 18, 1, CORD); for (let y = 2; y < 18; y += 2) p.glow(6, y, 1, 1, CC); p.glow(5, 1, 2, 1, HM); p.glow(5, 18, 2, 1, HM); p.line(4, 10, 17, 10, 1, STEEL, 1.4); p.glow(17, 9, 1, 3, CC) },
    // dead antenna: a rooftop aerial, pole and crossbars, one end still live
    (p) => { p.line(3, 18, 15, 4, 1, IRO, 1.2); p.line(4, 18, 16, 4, 1, IRO, 0.7); for (const [x, y, l] of [[8, 12, 3], [11, 9, 4], [14, 5, 5]]) p.line(x - l + 1, y - l + 1, x + l - 1, y + l - 1, 1, STEEL, 1.5); p.glow(17, 1, 2, 2, HM); p.glow(16, 2, 1, 1, HM); p.glow(18, 3, 1, 1, [255, 200, 240]) },
    // spare cell: a battery with a charge window
    (p) => { p.px(7, 1, 6, 3, INK); p.px(8, 2, 4, 2, IRO, 1.3); p.px(4, 4, 12, 15, INK); p.px(5, 5, 10, 13, CASE); p.px(5, 5, 2, 13, CASE, 1.5); p.px(13, 5, 2, 13, CASE, 0.7); p.px(7, 7, 6, 9, INK); p.glow(8, 13, 4, 2, CC); p.glow(8, 10, 4, 2, CC); p.px(8, 8, 4, 1, CORD, 1.6); p.px(5, 17, 10, 1, YEL, 0.9) },
    // screen mask: a small cracked monitor worn over the face
    (p) => { p.line(1, 9, 4, 9, 1, CORD, 1.5); p.line(16, 9, 18, 9, 1, CORD, 1.5); p.px(3, 3, 14, 13, INK); p.px(4, 4, 12, 11, CASE, 1.2); p.px(4, 4, 12, 1, CASE, 1.8); p.px(5, 6, 10, 7, [18, 10, 26]); for (let y = 6; y < 13; y++) for (let x = 5; x < 15; x++) if ((y < 7 || y > 10) && r() < 0.35) p.glow(x, y, 1, 1, r() < 0.5 ? HM : CC); p.glow(6, 8, 2, 2, [240, 236, 255]); p.glow(12, 8, 2, 2, [240, 236, 255]); p.px(6, 16, 2, 2, INK); p.px(12, 16, 2, 2, INK) },
    // cable mail: a vest woven from thick cables
    (p) => { shape(p, CASE, (x, y) => { const a = Math.abs(x - 9.5); return (y > 2 && y < 18 && a < 5.8 - (y > 13 ? (y - 13) * 0.3 : 0)) || (y > 1 && y < 7 && a < 8.4 && a > 3) }, 19, 19); p.px(8, 1, 4, 4, INK); for (let y = 6; y < 17; y += 3) for (let x = 5; x < 15; x++) p.px(x, y + (x % 2), 1, 1, x % 4 < 2 ? IRO : CORD, 1.3); p.glow(6, 10, 1, 1, CC); p.glow(12, 13, 1, 1, HM); p.glow(9, 7, 1, 1, CC); p.px(2, 3, 3, 2, IRO, 1.1); p.px(15, 3, 3, 2, IRO, 0.8) },
    // wire greaves: shin plates wrapped in coils
    (p) => { for (const o of [0, 8]) { shape(p, CASE, (x, y) => x > 2 + o && x < 8 + o && y > 2 && y < 18 - (x === 3 + o ? 1 : 0), 19, 19); for (let y = 5; y < 16; y += 2) p.px(3 + o, y, 5, 1, y % 4 === 1 ? [196, 120, 70] : [150, 88, 52], 1.1); p.glow(5 + o, 3, 1, 1, CC) } },
    // noise veil: a cape torn into falling static at the hem
    (p) => { shape(p, [84, 62, 110], (x, y) => y > 1 && y < 14 && Math.abs(x - 10) < 2.6 + y * 0.36, 19, 19); p.px(7, 2, 6, 2, IRO, 1.1); p.glow(9, 2, 2, 1, CC); for (let x = 4; x < 17; x++) for (let y = 12; y < 19; y++) if (r() > (y - 10) / 9) { if (r() < 0.3) p.glow(x, y, 1, 1, r() < 0.6 ? HM : CC); else p.px(x, y, 1, 1, [84, 62, 110], 0.8) } },
    // tread boots: soles cut from a tracked machine
    (p) => { for (const o of [0, 8]) { shape(p, CASE, (x, y) => (x > 2 + o && x < 7 + o && y > 2 && y < 14) || (x > 2 + o && x < 10 + o && y > 9 && y < 14), 19, 18); p.px(3 + o, 4, 4, 1, IRO, 1.2); p.px(2 + o, 14, 9, 3, INK); for (let x = 0; x < 4; x++) p.px(3 + o + x * 2, 15, 1, 2, STEEL, 1.3); p.glow(5 + o, 7, 1, 1, HM) } },
    // grip coils: gauntlets ringed with copper coils
    (p) => { for (const o of [0, 9]) { shape(p, CASE, (x, y) => x > 1 + o && x < 8 + o && y > 3 && y < 17 && !(y < 7 && (x - o) % 2 === 1), 19, 19); for (const y of [11, 13, 15]) p.px(2 + o, y, 6, 1, [206, 128, 74], 1.1); p.glow(4 + o, 8, 2, 1, CC) } },
    // feedback loop: a ring that closes on a spark
    (p) => { arc(p, 10, 11, 7, 0, 360, 2.6, CASE, CC); p.px(8, 2, 4, 4, INK); p.glow(9, 3, 2, 2, [255, 200, 240]); p.glow(8, 4, 1, 1, HM); p.glow(11, 3, 1, 1, HM) },
    // broken dial: a gauge with a stuck needle, on a cord
    (p) => { p.line(5, 1, 10, 5, 1, CORD, 1.7); p.line(15, 1, 10, 5, 1, CORD, 1.7); for (let y = 4; y < 19; y++) for (let x = 2; x < 18; x++) { const d = Math.hypot(x - 9.5, y - 11.5); if (d < 7) p.px(x, y, 1, 1, d > 5.6 ? IRO : [206, 200, 184], d > 5.6 ? (y < 9 ? 1.3 : 0.8) : 1) } for (const [x, y] of [[5, 11], [6, 8], [9, 7], [13, 8], [14, 11]]) p.px(x, y, 1, 1, INK); p.line(10, 12, 13, 9, 1, [200, 40, 50], 1.2); p.px(9, 11, 2, 2, INK); p.glow(8, 14, 3, 1, HM) },
  ]
  add('scrap', 16, 16, (p) => { for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; p.px(Math.round(5 + Math.cos(a) * 4.2), Math.round(9 + Math.sin(a) * 4.2), 2, 2, STEEL, 1.2) } p.px(3, 7, 6, 6, STEEL, 0.9); p.px(5, 9, 2, 2, INK); p.line(9, 13, 14, 8, 2, RUST, 1.1); p.line(9, 3, 13, 5, 2, IRO, 1.1); p.px(12, 12, 3, 2, IRO, 0.8) }); outline('scrap')
  add('core', 16, 16, (p) => { for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) { const e = Math.abs(x - 7.5) + Math.abs(y - 7.5); if (e < 7) p.px(x, y, 1, 1, CASE, e > 5.4 ? 0.7 : y < 6 ? 1.6 : 1.1) } p.glow(6, 6, 4, 4, HM); p.glow(7, 7, 2, 2, [255, 230, 250]); for (const [x, y] of [[7, 2], [8, 12], [2, 8], [12, 7]]) p.glow(x, y, 1, 1, HM) }); outline('core')
  drops.forEach((draw, k) => { add('drop' + k, 20, 20, draw); outline('drop' + k) })
  // the same clothes and weapons as the Static make them: dark violet casing, hot and cold lights
  for (const name of Object.keys(s).filter((n) => /^h(helmet|chest|legs|boots|cape|trinket|accessory|gloves|ring|wmelee|wranged|wmagic)\d?$/.test(n))) {
    const q = s[name], im = g.getImageData(q.x, q.y, q.w, q.h)
    add('x' + name, q.w, q.h, (p) => {
      for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) {
        const i = (y * q.w + x) * 4, a = im.data[i + 3], l = (im.data[i] * 0.4 + im.data[i + 1] * 0.45 + im.data[i + 2] * 0.15) / 110
        if (!a) continue
        if (a < 255) p.glow(x, y, 1, 1, (x + y) % 3 ? HM : CC)
        else if (l < 0.3) p.px(x, y, 1, 1, INK)
        else p.px(x, y, 1, 1, [92, 76, 124], 0.45 + l * 0.7)
      }
    })
  }
  // ------------------------------------------------ the town below
  /** Cut a room out of the rock: a ragged rim, then a lining. The inside runs from (5,5) to (w-6, h-7); the floor is at h-6. */
  const carve = (p: Pen, w: number, h: number, lining: RGB, back: (x: number, y: number) => [RGB, number]) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const e = Math.min(x, y, w - 1 - x, h - 1 - y), corner = Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y)
      if (e === 0 && (r() < 0.55 || corner < 4)) continue
      if (e < 2 || corner < 5) p.px(x, y, 1, 1, [38, 33, 36], 0.7 + r() * 0.5)
      else if (e < 5 || y >= h - 6) p.px(x, y, 1, 1, lining, (y < 5 ? 0.62 : y === h - 6 ? 1.45 : y > h - 6 ? 0.8 : x < 5 ? 1.05 : 0.7) * (0.92 + r() * 0.14))
      else { const [c, k] = back(x, y); p.px(x, y, 1, 1, c, k * (0.94 + r() * 0.12) * (y < 9 ? 0.7 : 1)) }
    }
  }
  /** A doorway out to the lift, through the right wall (or the left). */
  const door = (p: Pen, x: number, floor: number, k: RGB) => { p.px(x, floor - 26, 5, 26, INK); p.px(x, floor - 24, 5, 24, k, 0.55); p.px(x, floor - 26, 5, 2, STEEL, 1.1); p.px(x, floor, 5, 1, STEEL, 1.4) }
  // crew quarters: plank walls, two bunks, a stove with its pipe through the ceiling, a table under the lamp
  add('crew', 124, 56, (p) => {
    carve(p, 124, 56, [112, 104, 98], (x, y) => [[104, 80, 60], x % 9 === 0 ? 0.5 : (y * 3 + x) % 31 === 0 ? 0.6 : 0.8])
    for (const [x, a, b] of [[9, [70, 116, 122], [150, 74, 66]], [50, [112, 96, 60], [84, 88, 132]]] as [number, RGB, RGB][]) {
      for (const q of [x, x + 33]) { p.px(q, 12, 3, 38, INK); p.px(q, 13, 2, 37, [138, 104, 70]) }
      ;[[24, a], [41, b]].forEach(([y, c]) => { p.px(x + 2, (y as number) + 3, 32, 3, INK); p.px(x + 2, (y as number) + 3, 32, 2, [138, 104, 70], 0.8); p.px(x + 3, y as number, 30, 3, [196, 190, 176]); p.px(x + 11, (y as number) - 1, 22, 4, c as RGB); p.px(x + 11, (y as number) - 1, 22, 1, c as RGB, 1.4); p.px(x + 4, (y as number) - 2, 6, 3, [220, 214, 200]) })
      p.line(x + 38, 24, x + 38, 49, 1, [138, 104, 70], 0.9); for (let y = 27; y < 49; y += 5) p.px(x + 36, y, 3, 1, [138, 104, 70], 1.1)
    }
    // someone is asleep in the lower left bunk
    p.px(24, 37, 9, 4, CONC, 0.9); p.px(24, 37, 9, 1, CONC, 1.2); p.px(15, 37, 6, 4, CONC, 1.05); p.px(16, 39, 2, 1, INK); p.px(19, 39, 1, 1, INK)
    // boots by the bunk, a notice on the wall
    p.px(45, 46, 2, 4, INK); p.px(45, 48, 4, 2, INK); p.px(37, 14, 9, 8, [206, 198, 176], 0.85); for (const y of [16, 18, 20]) p.px(38, y, y === 20 ? 4 : 7, 1, [90, 84, 78])
    // table, mug, cards
    p.px(92, 41, 14, 2, [150, 112, 76], 1.2); p.px(92, 43, 14, 1, INK); p.px(94, 43, 2, 7, [120, 90, 62]); p.px(102, 43, 2, 7, [120, 90, 62], 0.8); p.px(95, 38, 3, 3, [180, 70, 60]); p.px(98, 39, 1, 1, [180, 70, 60]); p.px(101, 40, 3, 1, [230, 226, 214])
    door(p, 119, 50, [84, 66, 52])
    // stove and pipe
    p.px(111, 5, 3, 29, INK); p.px(111, 5, 2, 29, STEEL, 0.9); p.px(107, 34, 11, 14, INK); p.px(108, 35, 9, 12, [74, 70, 78], 1.1); p.px(108, 35, 9, 1, STEEL, 1.4); p.px(109, 39, 7, 5, INK); p.glow(110, 40, 5, 3, [255, 140, 50]); p.px(112, 39, 1, 5, INK); p.px(108, 48, 2, 2, INK); p.px(115, 48, 2, 2, INK)
    // the lamp over the table
    p.px(99, 5, 1, 8, INK); p.px(96, 13, 7, 2, [80, 110, 96]); p.px(95, 15, 9, 1, [80, 110, 96], 1.3); p.glow(97, 16, 5, 1, [255, 224, 150])
  })
  // research lab: pale tiles, a tank for a caught mote, a wide screen over a bench, shelves of flasks, a rack of lights
  add('lab', 130, 64, (p) => {
    carve(p, 130, 64, [126, 132, 140], (x, y) => [[92, 104, 116], x % 8 === 0 || y % 8 === 0 ? 0.55 : 0.78])
    p.px(5, 8, 120, 2, STEEL, 0.9); p.px(5, 10, 120, 1, INK); for (const x of [20, 58, 96]) p.px(x, 7, 3, 5, INK)
    door(p, 0, 58, [80, 90, 100])
    // tank: drawn hollow, the mote inside is alive
    p.px(17, 13, 22, 6, INK); p.px(18, 14, 20, 4, STEEL, 1.1); p.px(18, 14, 20, 1, STEEL, 1.6); p.px(17, 50, 22, 8, INK); p.px(18, 51, 20, 6, STEEL, 0.9); p.px(18, 51, 20, 1, STEEL, 1.5); p.glow(21, 54, 2, 1, [110, 255, 150]); p.glow(25, 54, 2, 1, CYAN)
    p.px(19, 19, 18, 31, [24, 52, 64]); p.px(19, 19, 1, 31, [130, 190, 200]); p.px(36, 19, 1, 31, [80, 130, 142]); p.px(21, 21, 1, 26, [70, 120, 134])
    p.line(28, 9, 28, 13, 2, STEEL)
    // screen on the wall, bench under it
    p.px(48, 16, 34, 20, INK); p.px(49, 17, 32, 18, DARK, 1.2); p.px(51, 19, 28, 14, [8, 26, 30]); for (let x = 55; x < 79; x += 6) p.px(x, 19, 1, 14, [14, 44, 48]); for (const y of [23, 28]) p.px(51, y, 28, 1, [14, 44, 48])
    p.px(46, 45, 40, 3, [180, 184, 188], 1.1); p.px(46, 48, 40, 1, INK); for (const x of [48, 82]) p.px(x, 48, 2, 10, STEEL)
    p.px(52, 42, 14, 3, INK); for (let x = 53; x < 65; x += 2) p.glow(x, 43, 1, 1, x % 4 === 1 ? CYAN : [150, 170, 180])
    p.px(72, 38, 2, 7, INK); p.px(70, 37, 5, 2, STEEL, 1.3); p.px(75, 39, 2, 4, STEEL); p.px(70, 44, 9, 1, INK) // microscope
    p.px(56, 50, 20, 8, DARK, 1.1); p.px(56, 53, 20, 1, INK); p.px(65, 51, 3, 1, STEEL, 1.6); p.px(65, 55, 3, 1, STEEL, 1.6)
    // shelves
    for (const y of [24, 36]) { p.px(90, y, 18, 2, [150, 154, 160]); p.px(90, y + 2, 18, 1, INK) }
    const flask = (x: number, y: number, c: RGB) => { p.px(x + 1, y, 2, 2, [180, 200, 208]); p.px(x, y + 2, 4, 4, [70, 96, 108]); p.glow(x, y + 4, 4, 2, c) }
    flask(91, 18, [255, 90, 190]); flask(97, 18, [110, 255, 150]); flask(103, 18, [90, 220, 255]); flask(92, 30, [255, 200, 80]); p.px(99, 29, 7, 7, [122, 86, 70]); p.px(101, 29, 1, 7, INK); p.px(103, 29, 1, 7, [170, 130, 80])
    p.px(92, 46, 14, 12, [122, 96, 72]); p.px(92, 46, 14, 1, [122, 96, 72], 1.4); p.px(92, 52, 14, 1, INK); p.px(98, 48, 3, 1, INK)
    // rack
    p.px(112, 18, 12, 40, INK); p.px(113, 19, 10, 38, DARK, 0.95); for (let y = 21; y < 55; y += 5) { p.px(114, y, 8, 3, INK); p.px(114, y, 8, 1, STEEL, 0.8) }
  })
  // flooded cave: wet rock, a plank jetty on the left with a ladder up, deep water on the right
  add('pool', 150, 72, (p) => {
    carve(p, 150, 72, [74, 82, 88], (x, y) => [[54, 66, 76], 0.5 + 0.16 * Math.sin(x * 0.17 + Math.sin(y * 0.27) * 2.2) + ((x * 5 + y * 11) % 23 === 0 ? 0.18 : 0)])
    // water, darker as it goes down, and a bed of stones
    for (let y = 42; y < 66; y++) for (let x = 46; x < 146; x++) { const k = 1 - (y - 42) / 30; p.px(x, y, 1, 1, [28, 74, 88], (0.55 + 0.5 * k) * (0.95 + r() * 0.08)) }
    for (let x = 46; x < 146; x++) { const q = 2 + Math.round(1.6 + 1.4 * Math.sin(x * 0.31) + Math.sin(x * 0.83)); p.px(x, 66 - q, 1, q, [44, 58, 62], 0.7 + r() * 0.25) }
    for (const [x, q, c] of [[84, 7, [90, 230, 200]], [90, 5, [90, 230, 200]], [122, 9, [110, 200, 255]], [128, 6, [110, 200, 255]], [140, 7, [90, 230, 200]]] as [number, number, RGB][]) { p.line(x, 65, x + 1, 65 - q, 1, [40, 96, 92]); p.glow(x + 1, 64 - q, 1, 2, c) }
    // stone that drips
    for (const [x, q] of [[62, 7], [66, 4], [88, 10], [93, 6], [112, 5], [131, 9], [135, 5]]) for (let j = 0; j < q; j++) p.px(x + (j > q * 0.6 ? 1 : 0), 5 + j, j > q * 0.6 ? 1 : 3, 1, [92, 104, 110], 0.8 - j * 0.03)
    // rock shelf and jetty
    for (let y = 42; y < 66; y++) for (let x = 5; x < 30 - Math.floor((y - 42) / 5); x++) p.px(x, y, 1, 1, [74, 82, 88], (y === 42 ? 1.3 : 0.72) * (0.92 + r() * 0.14))
    for (const x of [33, 45]) { p.px(x, 42, 4, 24, INK); p.px(x + 1, 42, 2, 23, [112, 84, 60], 0.75) }
    p.px(5, 39, 47, 4, INK); for (let x = 5; x < 51; x++) p.px(x, 39, 1, 2, [140, 106, 74], x % 8 === 0 ? 0.5 : 1.1); p.px(5, 41, 46, 1, [140, 106, 74], 0.65)
    // ladder, tackle box and bucket, a lantern on a post
    p.px(10, 4, 1, 35, STEEL, 1.1); p.px(19, 4, 1, 35, STEEL, 0.8); for (let y = 7; y < 39; y += 4) p.px(11, y, 8, 1, STEEL, 1.2)
    p.px(22, 34, 6, 5, INK); p.px(23, 35, 4, 4, [150, 156, 164], 0.9); p.px(23, 34, 4, 1, [60, 130, 146])
    p.px(29, 12, 1, 27, [112, 84, 60], 0.9); p.px(27, 12, 4, 1, [112, 84, 60], 1.2); p.px(26, 14, 4, 6, INK); p.glow(27, 15, 2, 4, [255, 206, 120])
  })
  add('ladder', 12, 8, (p) => { p.px(0, 0, 12, 8, INK); p.px(1, 0, 10, 8, [40, 40, 48]); p.px(1, 0, 1, 8, STEEL, 1); p.px(10, 0, 1, 8, STEEL, 0.75); for (const y of [1, 5]) p.px(2, y, 8, 1, STEEL, 1.1) })
  add('hatch', 18, 6, (p) => { p.px(0, 1, 18, 5, INK); p.px(1, 2, 16, 3, CONC, 0.9); p.px(1, 2, 16, 1, CONC, 1.3); p.hazard(2, 4, 14, 1); p.px(7, 0, 4, 2, STEEL, 1.2) })
  // the angler: a round, patient thing under a wide hat, legs over the edge
  add('angler', 17, 24, (p) => {
    p.px(9, 17, 2, 6, INK); p.px(12, 17, 2, 6, INK); p.px(9, 18, 1, 5, STEEL); p.px(12, 18, 1, 5, STEEL, 0.8)
    shape(p, [92, 116, 104], (x, y) => y > 6 && y < 18 && Math.hypot((x - 7) * 1.05, (y - 13) * 0.95) < 5.6)
    p.px(6, 9, 6, 3, INK); p.glow(8, 10, 1, 1, [255, 224, 140]); p.glow(10, 10, 1, 1, [255, 224, 140])
    p.px(1, 6, 13, 2, INK); p.px(1, 5, 13, 2, [176, 146, 92], 1.1); p.px(4, 2, 7, 4, [176, 146, 92], 0.95); p.px(4, 5, 7, 1, [130, 60, 60]); p.px(4, 2, 7, 1, [176, 146, 92], 1.35)
    p.line(9, 13, 14, 11, 2, [92, 116, 104], 1.25)
  })
  outline('angler')
  // fish: long and thin or deep and round, a tail, a fin and one bright eye each
  const FISH_ART: { l: number; d: number; c: RGB; belly: RGB; eye: RGB; tail: number; spots?: RGB; fin?: number; whisk?: boolean }[] = [
    { l: 12, d: 6, c: [122, 104, 78], belly: [176, 156, 118], eye: [255, 224, 140], tail: 4, whisk: true }, { l: 19, d: 3, c: [70, 92, 70], belly: [120, 140, 96], eye: [255, 200, 90], tail: 2, spots: [255, 200, 90] },
    { l: 14, d: 9, c: [112, 122, 134], belly: [164, 172, 180], eye: [240, 240, 220], tail: 4, fin: 2 }, { l: 13, d: 7, c: [96, 122, 66], belly: [150, 150, 90], eye: [190, 255, 110], tail: 4, spots: [150, 220, 90], fin: 1 },
    { l: 17, d: 5, c: [178, 106, 66], belly: [224, 164, 112], eye: [120, 230, 255], tail: 4, fin: 2 }, { l: 15, d: 9, c: [150, 62, 46], belly: [220, 120, 70], eye: [255, 220, 120], tail: 5, spots: [255, 140, 60] },
    { l: 14, d: 7, c: [186, 200, 212], belly: [230, 238, 244], eye: [130, 210, 255], tail: 4, fin: 3 }, { l: 18, d: 7, c: [96, 92, 106], belly: [150, 146, 156], eye: [200, 200, 206], tail: 4, fin: 2, whisk: true },
    { l: 19, d: 4, c: [92, 130, 150], belly: [170, 200, 210], eye: [255, 90, 120], tail: 3, fin: 1 }, { l: 14, d: 8, c: [210, 206, 220], belly: [244, 240, 250], eye: [255, 90, 206], tail: 6, spots: [255, 90, 206], fin: 2 },
    { l: 17, d: 11, c: [86, 98, 72], belly: [134, 138, 96], eye: [255, 180, 80], tail: 4, fin: 3, whisk: true }, { l: 15, d: 9, c: [136, 112, 150], belly: [200, 180, 206], eye: [255, 240, 180], tail: 7, spots: [255, 220, 150], fin: 4 },
    { l: 20, d: 4, c: [48, 56, 84], belly: [90, 110, 150], eye: [120, 240, 255], tail: 3, spots: [120, 240, 255], fin: 3 },
  ]
  FISH_ART.forEach((f, k) => {
    add('fish' + k, 26, 16, (p) => {
      const mid = 8, x1 = 24, x0 = x1 - f.l, thick = (x: number) => { const u = (x - x0) / f.l; return u < 0 || u > 1 ? -1 : (f.d / 2) * Math.min(1, Math.sqrt(Math.max(0, 1 - (2 * u - 1.1) ** 2)) + 0.12) }
      for (let j = 0; j <= f.tail; j++) { const X = x0 - j, w = 1 + Math.round(j * 0.9); if (X > 0) p.px(X, mid - Math.min(6, w), 1, Math.min(13, w * 2 + 1), f.c, j === f.tail ? 1.25 : 0.85) }
      for (let j = 0; j < (f.fin ?? 0); j++) p.px(x0 + Math.round(f.l * 0.35) + j, Math.max(1, mid - Math.round(f.d / 2) - 1 - (f.fin! - j > 2 ? 1 : 0)), Math.max(2, 6 - j), 1, f.c, 1.2)
      for (let x = x0; x <= x1; x++) { const q = Math.round(thick(x)); for (let y = -q; y <= q; y++) p.px(x, mid + y, 1, 1, y > q * 0.3 ? f.belly : f.c, y === -q ? 1.35 : y === q ? 0.75 : 0.95 + r() * 0.1) }
      if (f.spots) for (let j = 0; j < 4; j++) p.glow(x0 + 3 + j * Math.floor(f.l / 5), mid - (j % 2 && f.d > 5 ? 2 : 0), 1, 1, f.spots)
      p.px(x1 - 4, mid + 1, 1, 2, f.c, 0.5); p.px(x1 - 3, mid - 1, 2, 2, INK); p.glow(x1 - 2, mid - 1, 1, 1, f.eye)
      if (f.whisk) { p.px(x1 - 1, mid + 2, 1, 3, f.belly, 0.8); p.px(x1 - 3, mid + 3, 1, 2, f.belly, 0.7) }
    })
    outline('fish' + k)
  })
  add('fishchest', 18, 15, (p) => { p.px(1, 2, 16, 12, INK); p.px(2, 3, 14, 4, [122, 86, 56], 1.2); p.px(2, 8, 14, 5, [122, 86, 56], 0.95); for (const x of [4, 12]) p.px(x, 3, 2, 10, GOLD, 0.8); p.glow(8, 7, 2, 3, GOLD); p.px(2, 12, 4, 1, [70, 120, 90]); p.px(9, 3, 3, 1, [70, 120, 90]) })
  // deep traders: bare rock, timber props, a cloth roof, a counter with scales, wares all round
  add('trade', 132, 62, (p) => {
    carve(p, 132, 62, [70, 60, 68], (x, y) => [[72, 60, 74], (0.62 + 0.2 * Math.sin(x * 0.21 + Math.sin(y * 0.33) * 2) + ((x * 7 + y * 13) % 17 === 0 ? 0.22 : 0))])
    const wood: RGB = [122, 90, 62], cloth: RGB[] = [[150, 52, 116], [204, 170, 120]]
    for (const x of [7, 121]) { p.px(x, 6, 5, 50, INK); p.px(x + 1, 6, 3, 50, wood); p.px(x + 1, 6, 1, 50, wood, 1.35) }
    p.px(5, 5, 122, 4, INK); p.px(5, 5, 122, 3, wood, 1.1)
    for (let x = 34; x < 98; x++) { const k = Math.floor((x - 34) / 8), d = 9 + Math.round(5 * Math.sin(((x - 34) / 64) * Math.PI)) + ((x - 34) % 8 > 1 && (x - 34) % 8 < 6 ? 2 : 0); p.px(x, 9, 1, d, cloth[k % 2], 0.95); p.px(x, 9 + d - 1, 1, 1, cloth[k % 2], 0.55); p.px(x, 9, 1, 1, cloth[k % 2], 1.3) }
    // counter
    p.px(44, 43, 44, 13, INK); p.px(45, 44, 42, 12, wood, 0.8); for (let x = 45; x < 87; x += 7) p.px(x, 46, 1, 10, INK); p.px(43, 42, 46, 3, INK); p.px(43, 42, 46, 2, wood, 1.4)
    // scales on it
    p.px(77, 33, 1, 9, [214, 176, 90]); p.px(74, 41, 7, 1, [214, 176, 90]); p.px(71, 33, 13, 1, [214, 176, 90], 1.2); for (const x of [70, 81]) { p.px(x + 1, 34, 1, 4, [150, 124, 70]); p.px(x - 1, 38, 5, 1, [214, 176, 90]) } p.glow(81, 37, 2, 1, [255, 90, 200])
    door(p, 127, 56, [60, 50, 62])
    // crates and a barrel on the left, shelves of curios on the right
    p.block(14, 44, 13, 12, wood, 0); p.line(15, 45, 25, 54, 1, wood, 0.6); p.block(17, 33, 11, 11, wood, 0); p.line(18, 34, 26, 42, 1, wood, 0.6)
    p.px(31, 43, 10, 13, INK); p.px(32, 43, 8, 13, wood, 0.95); p.px(31, 46, 10, 1, STEEL); p.px(31, 52, 10, 1, STEEL); p.px(32, 43, 8, 1, wood, 1.4)
    for (const y of [26, 38, 50]) { p.px(97, y, 22, 2, wood, 1.2); p.px(97, y + 2, 22, 1, INK) }
    p.px(98, 21, 4, 5, BONE); p.px(99, 23, 1, 1, INK); p.px(101, 23, 1, 1, INK); p.glow(106, 21, 3, 5, [90, 230, 255]); p.px(112, 20, 5, 6, [120, 60, 60]); p.px(112, 22, 5, 1, [214, 176, 90])
    p.px(98, 32, 6, 6, [80, 74, 96]); p.glow(100, 34, 2, 2, [255, 90, 200]); p.px(108, 34, 9, 4, [150, 156, 170]); p.px(109, 33, 7, 1, [190, 196, 208]); p.px(99, 45, 5, 5, [96, 130, 90]); p.px(107, 44, 3, 6, [180, 120, 70]); p.px(112, 43, 4, 7, [70, 96, 140]); p.px(113, 42, 2, 1, INK)
    // glowing mushrooms in the corners
    for (const [x, h, c] of [[29, 3, [90, 230, 255]], [91, 4, [255, 100, 210]], [119, 3, [255, 100, 210]]] as [number, number, RGB][]) { p.px(x, 56 - h, 1, h, [200, 190, 200]); p.glow(x - 1, 55 - h, 3, 1, c) }
    // rug
    p.px(46, 56, 40, 1, [150, 52, 116]); for (let x = 46; x < 86; x += 4) p.px(x, 56, 1, 1, [230, 196, 130])
  })
  // tunnel between the lift and the lab, behind the drill's casing
  add('tunnel', 54, 26, (p) => { for (let y = 0; y < 26; y++) for (let x = 0; x < 54; x++) { const e = Math.min(y, 25 - y); if (e === 0 && r() < 0.5) continue; p.px(x, y, 1, 1, e < 2 ? [38, 33, 36] : e < 4 || y > 20 ? [104, 102, 104] : [58, 56, 62], (y === 21 ? 1.4 : y < 4 ? 0.7 : 0.9) * (x % 18 < 2 && e > 3 ? 1.5 : 1) * (0.92 + r() * 0.14)) } p.px(26, 4, 2, 3, INK); p.glow(25, 7, 4, 1, [255, 214, 130]) })
  add('liftshaft', 16, 16, (p) => { p.px(0, 0, 16, 16, INK); p.px(1, 0, 14, 16, [40, 40, 48]); for (const x of [2, 12]) { p.px(x, 0, 2, 16, STEEL, 0.75); p.px(x, 0, 1, 16, STEEL, 1.1) } p.px(1, 7, 14, 1, STEEL, 0.6); p.px(1, 8, 14, 1, INK) })
  add('liftcab', 14, 20, (p) => { p.px(0, 0, 14, 20, INK); p.px(1, 1, 12, 18, [52, 50, 58]); p.hazard(1, 17, 12, 2); p.px(1, 1, 12, 1, STEEL, 1.5); p.px(1, 2, 1, 15, STEEL, 1.1); p.px(12, 2, 1, 15, STEEL, 0.8); p.glow(5, 3, 4, 1, [255, 226, 160]); for (let y = 6; y < 16; y += 3) p.px(2, y, 10, 1, [38, 36, 44]) })
  // the researcher: a tall coat with one big lens; the trader: a hood with three eyes
  creature('sage', (p, d, up) => {
    leg(p, STEEL, 7, 18, d); leg(p, STEEL, 9, 18, -d)
    shape(p, [198, 204, 208], (x, y) => { const v = y + up; return v > 8 && v < 20 && Math.abs(x - 8) < 2.2 + (v - 8) * 0.16 })
    shape(p, [88, 96, 112], (x, y) => Math.hypot(x - 8.5, y + up - 5) < 4)
    p.glow(9, 4 - up, 3, 3, [150, 250, 255]); p.px(10, 5 - up, 1, 1, INK); p.px(8, 12 - up, 1, 5, [120, 126, 134]); p.px(11, 13 - up, 2, 2, [240, 230, 200])
  })
  creature('trader', (p, _d, up) => {
    shape(p, [92, 56, 112], (x, y) => { const v = y + up; return v > 1 && v < 23 && Math.abs(x - 8) < 1 + (v - 1) * 0.36 && Math.abs(x - 8) < 7 })
    p.px(5, 8 - up, 7, 5, INK); p.glow(6, 9 - up, 1, 1, [255, 190, 90]); p.glow(8, 11 - up, 1, 1, [255, 190, 90]); p.glow(10, 9 - up, 1, 1, [255, 190, 90])
    p.px(4, 17 - up, 9, 1, [214, 176, 90]); p.px(8, 18 - up, 1, 2, [214, 176, 90])
  })
  // the Static beacon: a gantry over a borehole, a great plumb of dark glass hanging in it, pointing down
  add('beacon', 72, 150, (p) => {
    const leg2 = (x0: number, y0: number, x1: number, y1: number, k: number) => { p.line(x0 - 1, y0, x1 - 1, y1, 5, INK); p.line(x0, y0, x1, y1, 3, CONC, k); p.line(x0, y0, x1, y1, 1, CONC, k * 1.3) }
    // back braces
    for (const [y0, y1, a, b] of [[34, 66, 14, 11], [66, 100, 11, 7]]) { p.line(36 - 25 + (14 - a), y0, 36 + 24 - (14 - b), y1, 1, STEEL, 0.8); p.line(36 + 24 - (14 - a), y0, 36 - 25 + (14 - b), y1, 1, STEEL, 0.8) }
    leg2(21, 24, 6, 138, 1); leg2(48, 24, 63, 138, 0.75)
    for (const [y, w] of [[62, 46], [100, 56]]) { p.px(36 - (w >> 1), y, w, 4, INK); p.px(37 - (w >> 1), y, w - 2, 2, STEEL, 1.2) }
    // head: winch house with a dish and a lamp
    p.block(16, 12, 40, 14, CONC, 0); p.hazard(17, 23, 38, 2); p.px(22, 15, 10, 5, INK); p.glow(23, 16, 8, 3, [255, 90, 200]); p.px(38, 15, 12, 1, INK); p.px(38, 17, 12, 1, INK); p.px(38, 19, 12, 1, INK)
    p.px(35, 0, 2, 12, INK); p.px(35, 1, 1, 11, STEEL, 1.3); p.px(31, 5, 10, 1, STEEL); p.px(33, 8, 6, 1, STEEL)
    for (let j = 0; j < 9; j++) { const w = Math.round(6 * Math.sqrt(1 - ((j - 4) / 5) ** 2)); p.px(50 + (j >> 2), 2 + j, Math.max(1, w), 1, CONC, 1.15 - j * 0.06) } p.px(52, 10, 2, 3, INK); p.px(56, 5, 3, 1, INK); p.glow(59, 5, 1, 1, [255, 90, 80])
    // foot: a ringed wall round the hole
    p.block(0, 136, 72, 14, CONC, 0); p.hazard(2, 138, 68, 2); p.px(22, 134, 28, 16, INK); p.px(24, 136, 24, 14, [10, 6, 14]); p.px(20, 133, 32, 3, INK); p.px(21, 133, 30, 2, STEEL, 1.3)
    p.px(4, 142, 9, 5, INK); p.glow(5, 143, 3, 1, [110, 255, 150]); p.glow(5, 145, 5, 1, [255, 90, 200]); p.px(56, 141, 4, 9, INK); p.px(62, 141, 4, 9, INK)
  })
  add('plumb', 21, 46, (p) => { // hangs from the winch: collar, then a long dark point with light caught in it
    p.px(7, 0, 7, 4, INK); p.px(8, 1, 5, 2, STEEL, 1.4)
    for (let y = 4; y < 46; y++) { const w = y < 14 ? 3 + (y - 4) * 0.65 : 9.5 * (1 - (y - 14) / 32); for (let x = -Math.floor(w); x <= Math.floor(w); x++) { const e = Math.abs(x) > w - 1.2; p.px(10 + x, y, 1, 1, e ? INK : x < -w * 0.3 ? [88, 62, 118] : x > w * 0.35 ? [40, 26, 58] : [62, 42, 88], 0.9 + r() * 0.2) } }
    p.glow(10, 12, 1, 26, [255, 110, 214]); p.glow(9, 16, 3, 10, [255, 110, 214]); p.glow(10, 18, 1, 6, [255, 230, 250])
  })
  add('panelyard', 40, 20, (p) => { // stencilled container steel
    p.px(0, 0, 40, 20, INK); p.px(1, 1, 38, 18, [80, 110, 118]); p.px(1, 1, 38, 1, [120, 150, 158])
    for (let x = 1; x < 39; x += 3) p.px(x, 1, 1, 18, [60, 86, 94])
    slot(p, [255, 180, 60].map((v) => v * 0.5) as RGB); socket(p, 25, [60, 86, 94]); socket(p, 32, [60, 86, 94]); for (const x of [2, 36]) rivet(p, x, 16)
  })
  // ---- the Static: creatures of broken signal. Dark bodies, glowing cores; the renderer adds noise and glitches.
  const VOID: RGB = [40, 22, 56], HOT: RGB = [255, 70, 200], CY: RGB = [90, 240, 255], WH: RGB = [240, 236, 255]
  // mote: a ragged blob of static around a hot core, quick and weak
  for (let f = 0; f < 2; f++) {
    add('mote' + f, 11, 11, (p) => {
      for (let y = 1; y < 10; y++) for (let x = 1; x < 10; x++) { const d = Math.hypot(x - 5, y - 5.5) + (r() - 0.5) * 1.6; if (d < 4.2) p.px(x, y, 1, 1, VOID, d < 2 ? 1.6 : 1 + r() * 0.25) }
      for (let i = 0; i < 4; i++) p.clear(1 + Math.floor(r() * 9), 1 + Math.floor(r() * 9), 1, 1)
      p.glow(4, 4 + f, 3, 2, HOT); p.glow(5, 4 + f, 1, 1, WH)
    })
    outline('mote' + f)
  }
  // shard: a crawling cluster of broken crystal with glowing cracks, on thin legs
  for (let f = 0; f < 2; f++) {
    add('shard' + f, 19, 13, (p) => {
      for (const [i, x] of [3, 7, 11, 15].entries()) p.line(x, 8, x + (f === i % 2 ? -2 : 2), 12, 1, [70, 50, 90])
      shape(p, VOID, (x, y) => y > 2 + Math.abs(x - 9) * 0.55 - (x === 6 || x === 12 ? 2 : 0) && y < 10 && x > 1 && x < 17, 19, 13)
      for (const [x0, y0, x1, y1] of [[6, 2, 7, 8], [12, 3, 10, 8], [3, 7, 9, 6]]) p.line(x0, y0, x1, y1, 1, CY, 1.2)
      p.glow(9, 5, 1, 2, CY); p.glow(6, 3, 1, 1, WH)
    })
    outline('shard' + f)
  }
  // wisp: a floating ring with an eye of light, trailing broken signal; it shoots from a distance
  for (let f = 0; f < 2; f++) {
    add('wisp' + f, 13, 17, (p) => {
      arc(p, 6, 6, 4.6, 0, 360, 2, VOID, null)
      p.glow(5, 5, 3, 3, CY); p.glow(6, 6, 1, 1, WH)
      for (let k = 0; k < 4; k++) p.px(6 + (k % 2 ? (f ? 1 : -1) : 0), 11 + k * 1.5, 1, 1, HOT, 1.4 - k * 0.25)
      p.glow(2, 2, 1, 1, HOT); p.glow(10, 9, 1, 1, HOT)
    })
    outline('wisp' + f)
  }
  // The Murmur: a hulking slab whose face is a screen of static, with two dragging arms. Frame 2 winds up: arms high, cracks white hot.
  for (let f = 0; f < 3; f++) {
    add('murmur' + f, 50, 46, (p) => {
      const up = f === 2, sway = f === 1 ? 1 : 0
      // arms: from the shoulders down to the floor, or raised for the big hit
      for (const side of [-1, 1]) {
        const sx = 25 + side * 15, ex = up ? 25 + side * 22 : 25 + side * (20 + sway), ey = up ? 2 : 43
        p.line(sx, 14, ex, ey, 4, INK); p.line(sx, 14, ex, ey, 3, [74, 44, 98], 1.2); p.line(sx, 14, ex, ey, 1, [120, 76, 150])
        p.px(ex - 2, ey - (up ? 0 : 2), 5, 3, VOID, 1.5); p.glow(ex, ey - (up ? -1 : 1), 1, 1, up ? WH : HOT)
      }
      // body: a rounded slab, wider at the base
      shape(p, [62, 38, 84], (x, y) => { const w = 12 + y * 0.22; return y > 4 && y < 45 && Math.abs(x - 25) < w && !(y < 9 && Math.abs(x - 25) > w - (9 - y) * 1.5) }, 50, 46)
      // the screen: a sunken face where the static plays (the renderer draws the noise)
      p.px(13, 11, 24, 18, INK); p.px(14, 12, 22, 16, [18, 10, 26])
      for (let x = 14; x < 36; x += 2) p.px(x, 12, 1, 1, [70, 40, 90])
      // cracks down the body
      for (const [x0, y0, x1, y1] of [[17, 31, 13, 43], [31, 31, 35, 40], [25, 32, 24, 44]]) p.line(x0, y0, x1, y1, 1, up ? WH : HOT, up ? 1.5 : 1)
      if (up) { p.glow(16, 33, 1, 1, WH); p.glow(33, 34, 1, 1, WH) }
      // antenna stubs on the crown
      p.line(19, 6, 16, 0, 1, [80, 60, 100]); p.line(31, 6, 35, 1, 1, [80, 60, 100]); p.glow(16, 0, 1, 1, HOT); p.glow(35, 1, 1, 1, CY)
    })
    outline('murmur' + f)
  }
  // tick: a small quick bug with a green light, six legs
  for (let f = 0; f < 2; f++) {
    add('tick' + f, 13, 9, (p) => {
      for (const [i, x] of [3, 6, 9].entries()) { p.px(x + (f === i % 2 ? -1 : 1), 7, 1, 1, [80, 60, 100]); p.px(x, 6, 1, 1, [80, 60, 100]) }
      shape(p, [54, 34, 70], (x, y) => y > 1 && y < 7 && ((x - 7) / 4.6) ** 2 + ((y - 4.5) / 2.6) ** 2 < 1, 13, 9)
      p.glow(3, 4, 2, 1, [150, 255, 90]); p.glow(7, 3, 1, 1, [150, 255, 90]); p.px(1, 2, 2, 1, [90, 70, 110]); p.px(2, 3, 1, 1, [90, 70, 110])
    })
    outline('tick' + f)
  }
  // husk: an old worker shell grown over with rust, dragging one heavy arm; the light inside is orange
  for (let f = 0; f < 2; f++) {
    add('husk' + f, 27, 28, (p) => {
      const R1: RGB = [126, 74, 52], R2: RGB = [84, 52, 48]
      p.line(11, 20, 10 - f * 2, 26, 2, R2); p.line(17, 20, 18 + f, 26, 2, R2, 0.8)
      shape(p, R1, (x, y) => y > 3 && y < 22 && Math.abs(x - 14) < 7.4 - (y < 7 ? (7 - y) * 1.3 : 0) && !(x > 17 && y > 17), 27, 28)
      p.px(9, 8, 8, 4, INK); p.glow(10, 9, 3, 2, [255, 150, 50]); p.glow(15, 10, 1, 1, [255, 150, 50])
      for (const [x, y] of [[12, 15], [17, 13], [9, 18], [18, 6]]) p.px(x, y, 2, 2, R2, 0.7)
      p.line(16, 15, 19, 20, 1, [255, 150, 50], 0.9); p.line(12, 5, 12, 7, 1, R2)
      p.line(8, 13, 3, 17 + f, 3, R2, 1.1); p.px(0, 17 + f, 7, 8, INK); p.px(1, 18 + f, 5, 6, R1, 0.9); p.px(1, 18 + f, 5, 1, R1, 1.4) // the arm: a block for a fist
    })
    outline('husk' + f)
  }
  // flick: a thin pale figure cut into slices that never quite line up
  for (let f = 0; f < 2; f++) {
    add('flick' + f, 15, 25, (p) => {
      const P1: RGB = [214, 216, 228], slip = [0, 1, -1, 0, 2, -1, 0, 1]
      for (let y = 1; y < 24; y++) { const k = slip[(Math.floor(y / 3) + f * 3) % 8], w = y < 7 ? 2.4 : y < 16 ? 1.9 : 1.2; for (let x = 0; x < 15; x++) { const dx = x - 7 - k; if (y > 15 ? Math.abs(Math.abs(dx) - 1.8) < 0.9 : Math.abs(dx) < w) p.px(x, y, 1, 1, P1, y % 3 === 0 ? 0.55 : dx < 0 ? 1.1 : 0.85) } }
      p.px(5, 3, 5, 2, INK); p.glow(5, 3, 2, 1, HOT); p.line(5, 9, 1, 13 + f, 1, P1, 0.8); p.line(10, 9, 12, 14 - f, 1, P1, 0.7)
    })
    outline('flick' + f)
  }
  // The Choir: three pale faces in one long robe that drags on the ground. 0, 1 rest; 2 winds up; 3 sings, mouths wide
  for (let f = 0; f < 4; f++) {
    add('choir' + f, 56, 50, (p) => {
      const ROBE: RGB = [38, 62, 84], FACE: RGB = [206, 214, 214], up = f === 2, sing = f === 3
      shape(p, ROBE, (x, y) => { const w = 15 + (y - 16) * 0.36 + (y > 42 ? Math.sin(x * 1.3 + f) * 1.6 : 0); return y > 13 && y < 49 - (x % 5 === f % 5 ? 2 : 0) && Math.abs(x - 28) < w }, 56, 50)
      for (const x of [16, 22, 28, 34, 40]) p.line(28 + (x - 28) * 0.7, 26, x, 47, 1, ROBE, 0.55)
      for (const [i, [x, y]] of ([[14, 12], [28, 8], [42, 12]] as [number, number][]).entries()) {
        const dy = y + (f === 1 ? (i % 2 ? 1 : -1) : 0) - (up ? 2 : 0)
        shape(p, ROBE, (a, b) => Math.hypot((a - x) / 1.05, b - dy - 1) < 8, 56, 50)
        for (let b = -5; b < 7; b++) for (let a = -4; a < 5; a++) if ((a / 4.4) ** 2 + (b / 6) ** 2 < 1) p.px(x + a, dy + b + 1, 1, 1, FACE, a < -1 ? 1.12 : a > 2 ? 0.75 : 0.95)
        p.px(x - 3, dy - 1, 2, 2, INK); p.px(x + 2, dy - 1, 2, 2, INK)
        if (sing) { p.px(x - 2, dy + 2, 5, 5, INK); p.glow(x - 1, dy + 3, 3, 3, CY) } else if (up) { p.px(x - 2, dy + 3, 5, 3, INK); p.glow(x - 1, dy + 4, 3, 1, WH); p.glow(x - 3, dy - 1, 1, 1, WH); p.glow(x + 3, dy - 1, 1, 1, WH) } else p.px(x - 1, dy + 4, 3, 1, INK)
      }
      p.glow(28, 24, 1, 5, CY); p.glow(26, 26, 5, 1, CY) // a sign on the breast
      for (const s of [-1, 1]) { const y = up ? 20 : 33; p.line(28 + s * 14, 27, 28 + s * 22, y, 3, ROBE, 1.25); p.px(28 + s * 22 - 1, y - 2, 3, 4, FACE) }
    })
    outline('choir' + f)
  }
  // The Lattice: a walking cage of bent struts round a furnace heart. Its plates (the shell) are a sprite of their own
  for (let f = 0; f < 3; f++) {
    add('lattice' + f, 50, 48, (p) => {
      const S1: RGB = [146, 92, 62], up = f === 2
      for (const [x, d] of [[14, f === 1 ? -2 : 0], [21, f === 1 ? 1 : -1], [30, f === 1 ? -1 : 1], [37, f === 1 ? 2 : 0]]) { p.line(x, 32, x + d, 46, 3, INK); p.line(x, 32, x + d, 45, 1, S1, 0.9); p.px(x + d - 2, 45, 5, 2, S1, 0.7) }
      for (const [x0, y0, x1, y1] of [[12, 8, 38, 8], [8, 20, 42, 20], [12, 34, 38, 34], [12, 8, 8, 20], [38, 8, 42, 20], [8, 20, 12, 34], [42, 20, 38, 34], [12, 8, 42, 20], [38, 8, 8, 20], [8, 20, 38, 34], [42, 20, 12, 34]]) { p.line(x0, y0, x1, y1, 3, INK); p.line(x0, y0, x1, y1, 1, S1, 1.15) }
      for (let y = 13; y < 30; y++) for (let x = 16; x < 35; x++) { const d = Math.hypot(x - 25, y - 21.5); if (d < 6.5) { if (d < 5) p.glow(x, y, 1, 1, d < 2.4 || up ? [255, 236, 170] : [255, 140, 40]); else p.px(x, y, 1, 1, INK) } }
      for (const [x, y] of [[12, 8], [38, 8], [8, 20], [42, 20], [12, 34], [38, 34]]) { p.px(x - 2, y - 2, 5, 5, INK); p.px(x - 1, y - 1, 3, 3, STEEL, 1.2) }
      const ay = up ? 2 : 38; p.line(8, 20, 2, up ? 10 : 30, 3, S1); p.line(2, up ? 10 : 30, up ? 6 : 1, ay, 3, S1, 0.8); p.line(42, 20, 47, up ? 10 : 30, 3, S1); p.line(47, up ? 10 : 30, up ? 43 : 48, ay, 3, S1, 0.8)
    })
    outline('lattice' + f)
  }
  add('shellplate', 50, 48, (p) => {
    const Q: RGB = [118, 96, 92]
    for (const [cx, cy, w, h] of [[17, 14, 11, 11], [32, 14, 13, 11], [13, 27, 10, 12], [25, 27, 10, 12], [37, 27, 9, 12]]) { p.px(cx - (w >> 1) - 1, cy - (h >> 1) - 1, w + 2, h + 2, INK); p.px(cx - (w >> 1), cy - (h >> 1), w, h, Q, 0.9 + r() * 0.2); p.px(cx - (w >> 1), cy - (h >> 1), w, 1, Q, 1.5); p.px(cx - (w >> 1), cy + (h >> 1), w, 1, Q, 0.6); p.px(cx - (w >> 1) + 1, cy - (h >> 1) + 2, 1, 1, INK); p.px(cx + (w >> 1) - 1, cy + (h >> 1) - 2, 1, 1, INK) }
    p.hazard(27, 17, 11, 2)
  })
  // The Signal: a tall white shape with no face, a broken ring turning behind its head; bars where a body should be
  for (let f = 0; f < 3; f++) {
    add('signal' + f, 46, 62, (p) => {
      const W1: RGB = [226, 228, 238], up = f === 2
      for (let a = 0; a < 360; a += 4) { if ((a + f * 40) % 120 < 24) continue; const q = (a * Math.PI) / 180, x = 23 + Math.cos(q) * 12, y = 14 + Math.sin(q) * 12; p.glow(Math.round(x), Math.round(y), 1, 1, up ? WH : HOT) }
      for (let y = 6; y < 23; y++) for (let x = 16; x < 31; x++) { const d = ((x - 23) / 5) ** 2 + ((y - 14) / 7.5) ** 2; if (d < 1) p.px(x, y, 1, 1, W1, x < 22 ? 1.08 : x > 25 ? 0.72 : 0.94) }
      for (let k = 0; k < 11; k++) { const y = 24 + k * 3, w = Math.round(8 + 5 * Math.sin(k * 0.9 + 1) - k * 0.25), o = f === 1 ? (k % 3) - 1 : 0; p.px(23 - w + o - 1, y - 1, w * 2 + 2, 4, INK); p.px(23 - w + o, y, w * 2, 2, W1, 1 - k * 0.035); p.px(23 - w + o, y, w, 1, W1, 1.15) }
      p.glow(23, 24, 1, 33, up ? WH : HOT)
      for (const s of [-1, 1]) { const ex = 23 + s * (up ? 20 : 16), ey = up ? 8 : 48; p.line(23 + s * 9, 26, 23 + s * 17, up ? 22 : 38, 2, W1, 0.9); p.line(23 + s * 17, up ? 22 : 38, ex, ey, 2, W1, 0.8); for (const d of [-2, 0, 2]) p.px(ex + d, ey + (up ? -3 : 1), 1, 3, W1) }
      p.px(20, 57, 2, 4, W1, 0.8); p.px(25, 57, 2, 4, W1, 0.7)
      if (up) { p.glow(19, 13, 9, 1, HOT); p.glow(21, 15, 5, 1, HOT) }
    })
    outline('signal' + f)
  }
  // ---- what stands in the deeper parts of the cave
  add('rack', 18, 38, (p) => { p.px(0, 0, 18, 38, INK); p.px(1, 1, 16, 35, [48, 62, 70]); p.px(1, 1, 16, 1, STEEL, 1.3); p.px(1, 1, 1, 35, STEEL); for (let y = 4; y < 32; y += 5) { p.px(3, y, 12, 4, INK); p.px(3, y, 12, 1, [70, 86, 94]); p.px(5, y + 2, 5, 1, [70, 86, 94]) } p.px(1, 28, 16, 8, [58, 86, 76], 0.7); for (let x = 2; x < 16; x += 3) p.px(x, 26 + (x % 4), 2, 4, [66, 110, 92], 0.8) })
  add('dish', 46, 46, (p) => { p.line(23, 24, 14, 45, 3, INK); p.line(23, 24, 32, 45, 3, INK); p.line(23, 24, 14, 45, 1, STEEL); p.line(23, 24, 32, 45, 1, STEEL, 0.8); p.line(18, 36, 28, 36, 1, STEEL, 0.8); shape(p, [92, 112, 118], (x, y) => { const a = (x + y - 40) / 1.41, b = (y - x) / 1.41; return a < 1 && a > -9 + (b * b) / 26 && Math.abs(b) < 17 }, 46, 46); p.line(16, 16, 7, 9, 1, STEEL, 1.2); p.px(5, 7, 4, 4, INK); p.glow(6, 8, 2, 2, [80, 255, 220]); })
  outline('dish')
  add('bigcog', 58, 30, (p) => { for (let y = 0; y < 30; y++) for (let x = 0; x < 58; x++) { const dx = x - 29, dy = y - 30, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx), R = 24 + (Math.sin(a * 14) > 0 ? 4.4 : 0); if (d > R || d < 9) continue; const rim = d > 17 || d < 13, spoke = Math.abs(Math.sin(a * 3)) < 0.32; if (!rim && !spoke) continue; p.px(x, y, 1, 1, d > R - 1.2 || (d > 16.6 && d < 17.8 && !spoke) ? INK : [140, 84, 54], (d > 17 ? 1 : 0.8) * (dx + dy < -10 ? 1.25 : 0.9) + (r() - 0.5) * 0.24) } })
  add('smelter', 40, 52, (p) => { p.px(4, 0, 12, 30, INK); p.px(5, 1, 10, 29, [122, 74, 54]); p.px(5, 1, 3, 29, [122, 74, 54], 1.3); p.hazard(5, 6, 10, 2); p.px(0, 22, 40, 30, INK); p.px(1, 23, 38, 28, [98, 66, 56]); p.px(1, 23, 38, 1, [98, 66, 56], 1.5); for (const x of [2, 36]) for (const y of [26, 36, 46]) p.px(x, y, 2, 2, [160, 110, 80]); p.px(9, 32, 22, 20, INK); p.px(11, 34, 18, 18, [60, 20, 10]); for (let x = 11; x < 29; x++) { const h = 5 + Math.round(3 * Math.sin(x * 1.1)); p.glow(x, 52 - h, 1, h, x % 3 ? [255, 130, 40] : [255, 210, 110]) } for (const x of [14, 19, 24]) p.px(x, 33, 1, 19, INK) })
  add('pillar', 16, 74, (p) => { p.px(0, 0, 16, 74, INK); p.px(1, 0, 14, 74, [196, 200, 212]); p.px(1, 0, 3, 74, [228, 230, 240]); p.px(11, 0, 4, 74, [150, 154, 172]); for (let y = 8; y < 74; y += 9) p.px(1, y, 14, 1, [128, 132, 150]); p.px(0, 68, 16, 6, INK); p.px(0, 69, 16, 4, [176, 180, 194]) })
  add('whitedoor', 26, 42, (p) => { p.px(0, 0, 26, 42, INK); p.px(1, 1, 24, 41, [206, 208, 220]); p.px(4, 4, 18, 38, INK); p.px(5, 5, 16, 37, [168, 172, 190]); p.px(7, 8, 12, 12, [186, 190, 206]); p.px(7, 23, 12, 14, [186, 190, 206]); p.glow(18, 22, 2, 2, HOT); p.glow(5, 41, 16, 1, [255, 170, 235]) })
  add('strip', 30, 6, (p) => { p.px(0, 0, 30, 5, INK); p.px(1, 1, 28, 2, [170, 174, 190]); p.glow(2, 3, 26, 2, [236, 240, 255]) })
  // ---- the cave town: each house its own shape
  const TB: RGB = [126, 92, 62], ST: RGB = [104, 104, 122], WARM: RGB = [255, 196, 110]
  add('foot', 4, 60, (p) => { for (let y = 0; y < 60; y++) for (let x = 0; x < 4; x++) p.px(x, y, 1, 1, ST, (y % 6 === 5 ? 0.45 : x === ((y / 6) | 0) % 4 ? 0.7 : 0.85) + r() * 0.12) })
  add('square', 62, 44, (p) => { // well, lamp post, a board with the town's name
    p.px(0, 40, 62, 4, INK); for (let x = 0; x < 62; x += 6) p.px(x + 1, 40, 5, 3, ST, 0.9 + r() * 0.25)
    p.px(33, 28, 20, 12, INK); for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) p.px(34 + x * 6, 29 + y * 6, 5, 5, ST, 1 + r() * 0.3); p.px(32, 26, 22, 3, ST, 1.4); p.px(35, 14, 2, 13, TB); p.px(49, 14, 2, 13, TB, 0.8); for (let k = 0; k < 6; k++) p.px(32 + k * 2, 14 - k, 22 - k * 4, 1, [110, 60, 90], 1.2 - k * 0.08); p.px(36, 17, 14, 1, TB, 1.3); p.px(42, 18, 1, 7, [180, 170, 150]); p.px(40, 23, 5, 4, INK); p.px(41, 24, 3, 2, TB, 1.3)
    p.px(18, 8, 2, 32, INK); p.px(18, 8, 1, 32, STEEL); p.px(14, 5, 10, 2, INK); p.px(15, 0, 8, 6, INK); p.glow(16, 1, 6, 4, WARM); p.px(16, 38, 6, 2, STEEL, 0.8)
    p.px(3, 24, 2, 16, TB); p.px(0, 18, 13, 8, INK); p.px(1, 19, 11, 6, TB, 1.25); p.px(2, 21, 8, 1, INK); p.px(2, 23, 6, 1, INK); p.px(9, 26, 2, 14, TB, 0.8)
  })
  add('house0', 58, 54, (p) => { // the mushroom inn
    for (let y = 1; y < 28; y++) for (let x = 0; x < 58; x++) { const k = ((x - 29) / 28.5) ** 2 + ((y - 27) / 26) ** 2; if (k < 1) p.px(x, y, 1, 1, k > 0.92 ? INK : [150, 64, 108], y > 25 ? 0.55 : 1.25 - y * 0.018 + (r() - 0.5) * 0.1) }
    for (const [x, y, q] of [[17, 13, 3], [33, 7, 4], [44, 17, 3], [26, 20, 2], [9, 21, 2]]) for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) if (i * i + j * j < q * q) p.glow(x + i, y + j, 1, 1, [255, 176, 224])
    shape(p, [198, 180, 160], (x, y) => y > 27 && y < 54 && Math.abs(x - 29) < 15 + Math.max(0, y - 46) * 0.7, 58, 54)
    p.px(24, 38, 11, 16, INK); p.px(25, 39, 9, 15, TB); p.px(29, 39, 1, 15, TB, 0.6); p.glow(32, 46, 1, 1, WARM)
    for (const x of [16, 38]) { p.px(x, 33, 6, 7, INK); p.glow(x + 1, 34, 4, 5, WARM); p.px(x + 3, 34, 1, 5, INK) }
    p.px(39, 43, 9, 6, INK); p.px(40, 44, 7, 4, TB, 1.3); p.px(42, 45, 2, 2, [240, 220, 170]) // sign with a mug
  })
  add('house1', 32, 74, (p) => { // the bell tower: open arch at the top (the bell is hung by the renderer)
    for (let k = 0; k < 12; k++) p.px(16 - k - 2, 2 + k, k * 2 + 4, 1, [84, 88, 128], 1.3 - k * 0.05); p.px(15, 0, 2, 3, WARM)
    p.px(2, 14, 28, 60, INK); for (let y = 15; y < 74; y += 5) for (let x = 3; x < 29; x += 6) p.px(x + (y % 2 ? 0 : -2) + (x > 3 ? 0 : 2), y, x > 20 ? 5 : 5, 4, ST, (x < 9 ? 1.25 : x > 20 ? 0.8 : 1) + r() * 0.12)
    p.clear(8, 18, 16, 16); p.px(7, 17, 18, 1, INK); p.px(7, 18, 1, 16, INK); p.px(24, 18, 1, 16, INK); p.px(5, 34, 22, 2, ST, 1.5)
    p.px(13, 42, 6, 9, INK); p.glow(14, 43, 4, 7, WARM); p.px(11, 60, 10, 14, INK); p.px(12, 61, 8, 13, TB)
  })
  add('bell', 11, 11, (p) => { p.px(5, 0, 1, 2, INK); shape(p, [214, 168, 80], (x, y) => y > 1 && y < 9 && Math.abs(x - 5) < 2.2 + y * 0.32, 11, 11); p.px(0, 8, 11, 2, [214, 168, 80], 1.2); p.px(5, 10, 1, 1, INK) })
  add('house2', 62, 42, (p) => { // the tinker's yard: a cut-open tank, an awning, a crane
    shape(p, [92, 124, 120], (x, y) => y > 11 && y < 42 && x > 2 && x < 36 && Math.hypot(Math.max(0, 13 - x, x - 26) / 1, Math.max(0, 22 - y)) < 11, 62, 42)
    for (const x of [13, 25]) p.px(x, 13, 1, 28, INK); for (let y = 16; y < 40; y += 6) { p.px(5, y + 6 > 22 ? y : 23, 1, 1, INK); p.px(33, y + 6 > 22 ? y : 23, 1, 1, INK) }
    p.px(15, 25, 9, 17, INK); p.px(16, 26, 7, 16, [60, 44, 40]); p.glow(17, 28, 5, 8, WARM); p.px(28, 20, 5, 5, INK); p.glow(29, 21, 3, 3, WARM)
    p.px(36, 22, 22, 3, INK); for (let x = 36; x < 58; x++) p.px(x, 22, 1, 2 + (x % 4 < 2 ? 1 : 0), x % 8 < 4 ? [196, 98, 60] : [220, 206, 180]); p.px(56, 24, 2, 18, TB); p.px(38, 34, 17, 2, TB, 1.3); p.px(39, 36, 2, 6, TB); p.px(52, 36, 2, 6, TB)
    p.px(41, 30, 5, 4, STEEL, 1.2); p.px(47, 31, 6, 3, [196, 98, 60]); p.glow(43, 31, 1, 1, CY)
    p.line(20, 11, 20, 3, 2, STEEL); p.line(20, 3, 42, 6, 2, STEEL, 1.2); p.px(42, 6, 1, 11, INK); p.px(40, 16, 5, 3, STEEL, 0.9); p.px(18, 1, 5, 4, INK); p.glow(20, 2, 1, 1, [255, 90, 80])
  })
  add('house3', 60, 40, (p) => { // the glass garden: a dome with plants pressing on the panes
    for (let y = 1; y < 34; y++) for (let x = 0; x < 60; x++) { const k = ((x - 30) / 29) ** 2 + ((y - 34) / 32) ** 2; if (k < 1) p.px(x, y, 1, 1, k > 0.93 ? [150, 170, 170] : [26, 58, 54], k > 0.93 ? 1 : 0.9 + (r() - 0.5) * 0.2) }
    for (const [x, h, c] of [[11, 10, [70, 160, 80]], [19, 18, [96, 190, 90]], [28, 23, [60, 150, 96]], [37, 20, [110, 190, 80]], [46, 13, [70, 160, 80]], [51, 8, [96, 190, 90]]] as [number, number, RGB][]) { p.px(x, 34 - h, 1, h, c, 0.7); for (let j = 0; j < h - 2; j += 3) { p.px(x - 3, 34 - h + j + 2, 3, 2, c, 1.1); p.px(x + 1, 34 - h + j + 3, 3, 2, c, 0.85) } p.glow(x - 1, 33 - h, 3, 2, (x % 2 ? [255, 150, 210] : [255, 220, 120])) }
    for (const a of [-0.72, -0.36, 0, 0.36, 0.72]) for (let q = 0; q <= 32; q++) { const y = 34 - q, w = 29 * Math.sqrt(Math.max(0, 1 - (q / 32) ** 2)); p.px(Math.round(30 + a * w), y, 1, 1, [150, 170, 170], 0.9) } p.px(4, 20, 52, 1, [150, 170, 170], 0.9)
    p.line(10, 22, 16, 11, 1, [200, 235, 230]); p.line(13, 22, 18, 13, 1, [200, 235, 230], 0.7)
    p.px(0, 33, 60, 7, INK); for (let x = 0; x < 60; x += 7) p.px(x + 1, 34, 6, 5, ST, 0.95 + r() * 0.25); p.px(26, 26, 9, 14, INK); p.px(27, 27, 7, 13, [150, 170, 170], 0.7); p.glow(28, 28, 5, 6, [170, 255, 170])
  })
  add('house4', 34, 60, (p) => { // the listening stone: a carved slab in a ring of small ones; the renderer lights the marks
    shape(p, [84, 78, 104], (x, y) => y > 1 && y < 56 && Math.abs(x - 17) < 5.5 + y * 0.07 && !(y < 5 && x < 17 + (5 - y)), 34, 60)
    for (const [x, h] of [[2, 9], [7, 6], [27, 7], [31, 10]]) { p.px(x - 2, 57 - h, 5, h + 1, INK); p.px(x - 1, 58 - h, 3, h - 1, [84, 78, 104], 1.15) }
    p.px(0, 55, 34, 5, INK); for (let x = 0; x < 34; x += 6) p.px(x + 1, 56, 5, 3, ST, 0.9 + r() * 0.2)
  })
  add('house5', 92, 46, (p) => { // the long house: a great timber hall with a turf roof
    for (let y = 4; y < 24; y++) { const w = 26 + (y - 4) * 1.05; p.px(Math.round(46 - w) - 1, y, Math.round(w * 2) + 2, 1, INK); for (let x = Math.round(46 - w); x < 46 + w; x++) p.px(x, y, 1, 1, [72, 120, 86], (y < 6 ? 1.4 : 1.05 - (y % 5 === 0 ? 0.3 : 0)) + (r() - 0.5) * 0.25) }
    p.px(4, 23, 84, 23, INK); for (let x = 5; x < 87; x++) p.px(x, 24, 1, 21, TB, (x % 6 === 4 ? 0.5 : 0.95) * (x < 10 ? 1.2 : 1) + r() * 0.08); p.px(4, 23, 84, 2, TB, 1.4)
    for (const x of [13, 25, 61, 73]) { p.px(x, 28, 8, 8, INK); p.glow(x + 1, 29, 6, 6, WARM); p.px(x + 4, 29, 1, 6, INK); p.px(x + 1, 31, 6, 1, INK) }
    p.px(39, 27, 16, 19, INK); p.px(40, 28, 14, 18, [150, 70, 60]); p.px(46, 28, 2, 18, INK); p.glow(44, 37, 1, 1, WARM); p.glow(49, 37, 1, 1, WARM)
    p.line(20, 4, 12, 0, 2, TB, 1.3); p.line(72, 4, 80, 0, 2, TB, 1.1); p.px(56, 0, 7, 6, INK); p.px(57, 1, 5, 5, ST) // carved gable ends, a chimney
    p.px(4, 44, 84, 2, ST, 0.9)
  })
  // ---- trophies, and the six legendaries
  add('trophy0', 16, 16, (p) => { p.px(1, 2, 14, 11, INK); p.px(2, 3, 12, 9, [74, 44, 98]); p.px(3, 4, 10, 7, [18, 10, 26]); for (let i = 0; i < 14; i++) p.glow(3 + Math.floor(r() * 10), 4 + Math.floor(r() * 7), 1, 1, i % 2 ? HOT : [150, 130, 170]); p.line(9, 4, 6, 10, 1, WH); p.px(5, 13, 6, 2, INK) })
  add('trophy1', 16, 16, (p) => { p.px(2, 2, 12, 5, INK); p.px(3, 3, 10, 3, [150, 70, 90]); shape(p, [206, 214, 226], (x, y) => y > 4 && y < 15 && Math.abs(x - 8) < 4.4 - Math.max(0, y - 10) * 0.8, 16, 16); p.px(8, 6, 1, 6, [130, 140, 160]); p.glow(6, 7, 1, 2, CY); p.px(3, 3, 1, 3, WH); p.px(12, 3, 1, 3, WH); p.px(7, 3, 2, 1, WH) })
  add('trophy2', 16, 16, (p) => { p.line(2, 14, 7, 8, 3, INK); p.line(7, 8, 13, 3, 3, INK); p.line(2, 13, 7, 7, 2, [160, 100, 66], 1.2); p.line(7, 7, 13, 2, 2, [160, 100, 66]); p.px(6, 6, 4, 4, INK); p.glow(7, 7, 2, 2, [255, 150, 50]); p.px(12, 1, 3, 3, STEEL, 1.3); p.px(1, 12, 3, 3, STEEL) })
  add('trophy3', 16, 16, (p) => { for (let k = 0; k < 6; k++) { const w = [3, 6, 4, 7, 5, 2][k]; p.px(8 - w - 1, 1 + k * 2 + (k > 2 ? 1 : 0), w * 2 + 2, 3, INK); p.px(8 - w, 2 + k * 2 + (k > 2 ? 1 : 0), w * 2, 1, WH, k % 2 ? 0.8 : 1) } p.glow(8, 2, 1, 12, HOT) })
  const legends: ((p: Pen) => void)[] = [
    (p) => { p.line(2, 17, 11, 8, 3, INK); p.line(2, 17, 11, 8, 2, [150, 100, 60], 1.2); shape(p, [120, 170, 90], (x, y) => { const d = Math.hypot(x - 9, y - 10); return d > 4.5 && d < 11 && x - y > 1 && x > 8 && y < 13 }, 20, 20); p.glow(13, 5, 2, 3, [190, 255, 120]); p.glow(15, 8, 2, 1, [190, 255, 120]); p.px(3, 13, 2, 2, [96, 200, 90]); p.px(5, 15, 2, 1, [96, 200, 90]); p.px(9, 9, 2, 2, GOLD) }, // axe still in leaf
    (p) => { p.px(5, 6, 11, 9, INK); p.px(6, 7, 9, 7, [84, 104, 116], 1.2); p.px(6, 7, 9, 1, GOLD); p.px(8, 9, 6, 4, INK); p.glow(9, 10, 4, 2, CY); p.glow(10, 10, 1, 1, WH); p.line(5, 7, 1, 3, 1, STEEL); p.line(15, 7, 18, 3, 1, STEEL); p.px(0, 2, 5, 1, GOLD); p.px(15, 2, 5, 1, GOLD); p.px(13, 14, 5, 2, STEEL, 1.3); p.line(8, 15, 6, 18, 1, STEEL); p.line(12, 15, 13, 18, 1, STEEL) }, // eye with rotors
    (p) => { p.line(3, 18, 11, 8, 3, INK); p.line(3, 18, 11, 8, 1, GOLD); for (const [x, y] of [[9, 4], [13, 2], [16, 6]]) { p.px(x - 2, y - 2 < 0 ? 0 : y - 2, 5, 6, INK); p.px(x - 1, y - 1, 3, 4, [190, 230, 236]); p.px(x - 1, y, 1, 1, INK); p.px(x + 1, y, 1, 1, INK); p.glow(x, y + 2, 1, 1, CY) } p.line(11, 8, 14, 6, 1, GOLD) }, // three small glass faces
    (p) => { shape(p, [58, 132, 84], (x, y) => y > 2 && y < 19 && Math.abs(x - 10) < 4 + y * 0.28 && !(y > 15 && x % 4 === 0), 20, 20); for (const [x, y] of [[6, 8], [12, 7], [9, 12], [14, 13], [5, 15], [10, 16]]) { p.px(x, y, 3, 1, [120, 210, 110]); p.px(x + 1, y - 1, 1, 3, [120, 210, 110]) } p.px(6, 2, 9, 3, INK); p.px(7, 3, 7, 1, GOLD); p.glow(10, 3, 1, 1, [255, 150, 200]); p.glow(13, 10, 1, 1, [255, 150, 200]); p.glow(7, 14, 1, 1, [255, 150, 200]) }, // mantle of leaves in flower
    (p) => { shape(p, [128, 98, 88], (x, y) => y > 2 && y < 18 && Math.abs(x - 10) < (y < 7 ? 8 : 6.4 - Math.max(0, y - 13) * 0.4) && !(y < 6 && Math.abs(x - 10) < 3), 20, 20); for (const [a, b, c, d] of [[5, 8, 15, 14], [15, 8, 5, 14], [5, 14, 15, 14]]) p.line(a, b, c, d, 1, GOLD); p.px(8, 9, 5, 5, INK); p.glow(9, 10, 3, 3, [255, 150, 50]); p.glow(10, 11, 1, 1, [255, 240, 190]) }, // cage plate with a furnace heart
    (p) => { p.line(4, 2, 12, 4, 2, [216, 218, 232]); p.line(12, 4, 16, 9, 3, [216, 218, 232]); p.line(16, 9, 18, 17, 2, [216, 218, 232], 0.9); p.line(4, 2, 18, 17, 1, [255, 120, 210]); p.px(13, 5, 3, 3, INK); p.glow(14, 6, 1, 1, HOT); p.line(3, 17, 13, 7, 1, GOLD); p.px(2, 16, 3, 3, GOLD, 0.8); p.glow(12, 7, 2, 1, WH) }, // white bow, arrow drawn
  ]
  legends.forEach((draw, k) => { add('legend' + k, 20, 20, draw); outline('legend' + k) })
  raidArt({ add, outline, shape, arc, diag, r: rng(23) })
  // the tech path's turret: a small tripod with a glowing barrel
  add('turret', 12, 11, (p) => {
    p.line(3, 6, 1, 10, 1, STEEL); p.line(8, 6, 10, 10, 1, STEEL); p.line(6, 6, 6, 10, 1, STEEL, 0.8)
    p.px(2, 2, 7, 5, INK); p.px(3, 3, 5, 3, STEEL, 1.1); p.px(8, 3, 4, 2, DARK); p.glow(11, 3, 1, 1, CY); p.glow(4, 3, 1, 1, CY)
  })
  outline('turret')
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
  if (cy + row > 2048) throw new Error('sprite sheet is full: ' + (cy + row))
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
