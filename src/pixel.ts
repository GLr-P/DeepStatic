// Pixel art made in code: UI icons (ASCII maps), and procedural sprites for the scene (trees, workers, enemies).
// Everything is drawn to small canvases and shown with hard pixels.

type Pal = Record<string, string>

/** Draw an ASCII map ('.' = clear) to a canvas. */
export function drawMap(rows: string[], pal: Pal, scale = 1): HTMLCanvasElement {
  const h = rows.length
  const w = Math.max(...rows.map((r) => r.length))
  const c = document.createElement('canvas')
  c.width = w * scale
  c.height = h * scale
  const x = c.getContext('2d')!
  for (let j = 0; j < h; j++) for (let i = 0; i < rows[j].length; i++) {
    const col = pal[rows[j][i]]
    if (!col) continue
    x.fillStyle = col
    x.fillRect(i * scale, j * scale, scale, scale)
  }
  return c
}

// ------------------------------------------------------------------ UI icons (12x12)

const K = '#0d0e10' // outline
const ICONS: Record<string, { rows: string[]; pal: Pal }> = {
  coin: { pal: { k: K, y: '#ffd23a', l: '#fff1a8', d: '#b8860b' }, rows: [
    '...kkkkk....', '..kyyyyyk...', '.kyllyyyyk..', 'kyly.dd.yyk.', 'kyy.dyyd.yk.', 'kyy.dyy..yk.',
    'kyy..ddy.yk.', 'kyy.dyyd.yk.', 'kyyy.dd.ydk.', '.kyyyyyyddk.', '..kdddddk...', '...kkkkk....'] },
  ore: { pal: { k: K, g: '#6b6e75', l: '#9a9da4', y: '#ffd23a', w: '#fff1a8' }, rows: [
    '....kkkk....', '..kkggggk...', '.kgglgygkk..', '.kglyygggk..', 'kgggywggggk.', 'kggggggylgk.',
    'kgyggggyygk.', 'kgyyglggggk.', '.kgggggggk..', '..kkgggkk...', '....kkk.....', '............'] },
  wood: { pal: { k: K, b: '#6a4a2e', l: '#9b7448', r: '#c9a26b', g: '#5cff7a' }, rows: [
    '.......gg...', '......ggk...', '..kkkkkkkkk.', '.kbbbbbbbbrk', 'kllllllllkrk', 'kbbbbbbbbkrk',
    'kllllllllkrk', 'kbbbbbbbbkrk', 'kllllllllkk.', '.kkkkkkkkk..', '............', '............'] },
  bars: { pal: { k: K, o: '#ff8a2a', l: '#ffc27a', d: '#a8521a' }, rows: [
    '............', '............', '...kkkkkkk..', '..kllllllok.', '.kooooooook.', 'kddddddddk..',
    '.kkkkkkkkk..', '..kkkkkkkk..', '.kllllllok..', 'koooooooodk.', 'kdddddddddk.', '.kkkkkkkkk..'] },
  parts: { pal: { k: K, c: '#38e8ff', l: '#b8f6ff', d: '#1d7f99' }, rows: [
    '....kkkk....', '..k.kclk.k..', '.kckkcckkck.', '..kcccccck..', 'kkccdkkdcckk', 'kcccd..dcclk',
    'kcccd..dccck', 'kkccdkkdcckk', '..kcccccck..', '.kckkcckkck.', '..k.kddk.k..', '....kkkk....'] },
  shard: { pal: { k: K, v: '#a27bff', l: '#e2d4ff', d: '#5a3fb0' }, rows: [
    '.....kk.....', '....kvlk....', '...kvvllk...', '...kvvvlk...', '..kvvvvvlk..', '..kdvvvvvk..',
    '.kddvvvvvvk.', '.kddvvvvvvk.', '..kddvvvvk..', '...kddvvk...', '....kddk....', '.....kk.....'] },
  core: { pal: { k: K, c: '#38e8ff', m: '#ff4fd8', y: '#ffd23a', w: '#ffffff' }, rows: [
    '.....kk.....', '....kcck....', '...kccwck...', '..kcmmmcck..', '.kcmmwmmcck.', 'kccmwyymmcck',
    'kccmmyymmcck', '.kcmmmmmcck.', '..kcmmmcck..', '...kccccck..', '....kcck....', '.....kk.....'] },
  raid: { pal: { k: K, r: '#ff4060', w: '#ffd0d8', d: '#8a1028' }, rows: [
    '..kkkkkkkk..', '.krrrrrrrrk.', 'krrrrrrrrrrk', 'krkkkrrkkkrk', 'krkwkrrkwkrk', 'krkkkrrkkkrk',
    'krrrrkkrrrrk', '.krrrrrrrrk.', '..kdrdrdrk..', '..kdkdkdkk..', '...kkkkkk...', '............'] },
  base: { pal: { k: K, g: '#9a9da4', l: '#d8dade', y: '#ffd23a' }, rows: [
    '.....kk.....', '....kyyk....', '...kyyyyk...', '..kkkkkkkk..', '..kggggggk..', '..kglgglgk..',
    '..kggggggk..', 'kkkkkkkkkkkk', 'kgggglgggglk', 'kglggggglggk', 'kggggggggggk', 'kkkkkkkkkkkk'] },
  mine: { pal: { k: K, g: '#9a9da4', b: '#6a4a2e', y: '#ffd23a' }, rows: [
    '..kkkkkkk...', '.kgggggggk..', 'kggkkkkkggk.', 'kgk....kbkgk', '.k....kbk.k.', '.....kbk....',
    '....kbk.....', '...kbk......', '..kbk.......', '.kbk.yy.....', 'kbk..yyy....', 'kk...........'] },
  drill: { pal: { k: K, g: '#9a9da4', l: '#d8dade', y: '#ffd23a' }, rows: [
    '...kkkkkk...', '...kyyyyk...', '...kyyyyk...', '..kkkkkkkk..', '..kgggggglk.', '...kgglgk...',
    '...kglggk...', '....kggk....', '....kglk....', '.....kk.....', '.....kk.....', '............'] },
  forestry: { pal: { k: K, g: '#2f8f4a', l: '#5cff7a', b: '#6a4a2e' }, rows: [
    '.....kk.....', '....kllk....', '...kllgk....', '...klggk....', '..kllgggk...', '..klgggggk..',
    '.klggggggk..', '.kgggggggk..', 'kkkkkbbkkkk.', '.....kbk....', '.....kbk....', '....kkkkk...'] },
  smelter: { pal: { k: K, o: '#ff8a2a', y: '#ffd23a', r: '#ff4040', g: '#6b6e75' }, rows: [
    '.....k......', '....kyk.....', '...kyoyk.k..', '..kyoroykyk.', '..koorrookk.', '.kkoorrookk.',
    'kgggggggggk.', 'kgkkkkkkkgk.', 'kgkoooooook.', 'kgkkkkkkkgk.', 'kgggggggggk.', 'kkkkkkkkkkk.'] },
  workshop: { pal: { k: K, c: '#38e8ff', g: '#9a9da4', l: '#d8dade' }, rows: [
    '....kkkk....', '.kk.kggk.kk.', '.kgkkggkkgk.', '..kgggggk...', 'kkggkkkggkk.', 'kgggk..kgggk',
    'kgggk..kgggk', 'kkggkkkggkk.', '..kgggggk...', '.kgkkggkkgk.', '.kk.kggk.kk.', '....kkkk....'] },
  market: { pal: { k: K, v: '#a27bff', l: '#e2d4ff', y: '#ffd23a' }, rows: [
    'kkkkkkkkkkkk', 'kvlvlvlvlvlk', 'kvvvvvvvvvvk', 'kkkkkkkkkkkk', '.k........k.', '.k..kyyk..k.',
    '.k.kyykyk.k.', '.k..kyyk..k.', '.k.kykyyk.k.', '.k..kyyk..k.', '.kkkkkkkkkk.', '............'] },
  ops: { pal: { k: K, s: '#e8c39e', y: '#ffd23a', o: '#ff8a2a', d: '#2a2c30' }, rows: [
    '....kkkk....', '...kyyyyk...', '..kyyyyyyk..', '..kkssssk...', '...kskksk...', '...kssssk...',
    '..kkoookkk..', '.kooodooook.', '.koookoooook', '.kookkkkook.', '.kkk....kkk.', '............'] },
}

const iconCache: Record<string, string> = {}
/** Data URL of a 12x12 icon drawn at 4x (crisp when CSS scales it with pixelated rendering). */
export function icon(name: string): string {
  if (!iconCache[name]) {
    const d = ICONS[name] ?? ICONS.core
    iconCache[name] = drawMap(d.rows, d.pal, 4).toDataURL()
  }
  return iconCache[name]
}
export const ICON_NAMES = Object.keys(ICONS)

// ------------------------------------------------------------------ procedural sprites

function rnd(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return { c, x: c.getContext('2d')! }
}

/** A symmetric glitch creature (white body: tinted by the scene), size x size pixels, with an outline. */
export function creature(seed: number, size: number): HTMLCanvasElement {
  const r = rnd(seed)
  const half = Math.ceil(size / 2)
  const grid: number[][] = []
  for (let j = 0; j < size; j++) {
    grid.push([])
    for (let i = 0; i < half; i++) {
      const edge = Math.min(j, size - 1 - j, i) / size
      grid[j].push(r() < 0.35 + edge * 1.6 ? 1 : 0)
    }
  }
  const { c, x } = canvas(size + 2, size + 2)
  const on = (i: number, j: number) => {
    if (j < 0 || j >= size || i < 0 || i >= size) return false
    return grid[j][i < half ? i : size - 1 - i] === 1
  }
  for (let j = -1; j <= size; j++) for (let i = -1; i <= size; i++) {
    if (on(i, j)) { x.fillStyle = (i + j) % 3 === 0 ? '#d8d8d8' : '#ffffff'; x.fillRect(i + 1, j + 1, 1, 1) }
    else if (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) { x.fillStyle = '#101012'; x.fillRect(i + 1, j + 1, 1, 1) }
  }
  // eyes
  const ey = Math.floor(size * 0.38) + 1
  const ex = Math.max(1, Math.floor(size * 0.22))
  x.fillStyle = '#101012'
  x.fillRect(1 + ex, ey, 1, 2)
  x.fillRect(size - ex, ey, 1, 2)
  return c
}

/** A pixel pine tree with a neon tip: dark body, 16x24. */
export function tree(seed: number): HTMLCanvasElement {
  const r = rnd(seed)
  const { c, x } = canvas(16, 24)
  const layers = 3 + Math.floor(r() * 2)
  x.fillStyle = '#3a2a1c'
  x.fillRect(7, 18, 2, 6)
  for (let L = 0; L < layers; L++) {
    const top = 2 + L * 4
    const w = 3 + L * 2 + Math.floor(r() * 2)
    for (let j = 0; j < 7; j++) {
      const half = Math.min(w, Math.floor((j + 1) * w / 6))
      for (let i = -half; i < half; i++) {
        const xx = 8 + i
        const yy = top + j
        if (yy > 19) continue
        const lit = i < -half + 2 ? '#2c4a34' : i > half - 3 ? '#16261b' : '#20372a'
        x.fillStyle = j === 0 || i === -half || i === half - 1 ? '#0d140f' : lit
        x.fillRect(xx, yy, 1, 1)
      }
    }
  }
  x.fillStyle = '#5cff7a'
  x.fillRect(7, 1, 2, 2)
  x.fillStyle = '#b8ffc8'
  x.fillRect(7, 1, 1, 1)
  for (let k = 0; k < 3; k++) { x.fillStyle = '#5cff7a'; x.fillRect(4 + Math.floor(r() * 8), 8 + Math.floor(r() * 10), 1, 1) }
  return c
}

/** A tiny worker with a hard hat carrying a crate of `crate` colour. Two walk frames, 10x14. */
export function worker(crate: string, frame: number): HTMLCanvasElement {
  const legs = frame === 0
    ? ['...kddk...', '...kd.dk..', '..kd..kd..', '..kk..kk..']
    : ['...kddk...', '...kddk...', '...kddk...', '...kkkk...']
  const rows = [
    '..kkkkkk..', '..kccccck.', '..kccccck.', '..kkkkkk..',
    '...kyyk...', '..kyyyyk..', '..kssssk..', '..kskksk..',
    '.kkoooookk', '.ksoooosk.', '..kooook..', ...legs,
  ]
  return drawMap(rows, { k: '#0d0e10', c: crate, y: '#ffd23a', s: '#c9a07c', o: '#e86a1a', d: '#3a3d44' })
}

/** Tileable concrete texture for the ground (64x64), slight noise, seams and cracks. */
export function concrete(seed: number, base = 58): HTMLCanvasElement {
  const r = rnd(seed)
  const { c, x } = canvas(64, 64)
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
    const v = base + Math.floor((r() - 0.5) * 8) + ((i % 32 === 0 || j % 32 === 0) ? -14 : 0)
    x.fillStyle = `rgb(${v},${v},${v + 3})`
    x.fillRect(i, j, 1, 1)
  }
  for (let k = 0; k < 3; k++) {
    let cx = Math.floor(r() * 64)
    let cy = Math.floor(r() * 64)
    for (let s = 0; s < 10; s++) {
      x.fillStyle = `rgb(${base - 18},${base - 18},${base - 16})`
      x.fillRect(cx & 63, cy & 63, 1, 1)
      cx += Math.floor(r() * 3) - 1
      cy += 1
    }
  }
  for (let k = 0; k < 6; k++) { const v = base + 10; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.floor(r() * 64), Math.floor(r() * 64), 2, 1) }
  return c
}

/** Cliff side of the plateau: rock strata bands with neon ore flecks (32x64, tiles horizontally). */
export function strata(seed: number): HTMLCanvasElement {
  const r = rnd(seed)
  const { c, x } = canvas(32, 64)
  const bands = [42, 36, 46, 30, 38, 26, 34, 22]
  for (let j = 0; j < 64; j++) {
    const b = bands[Math.floor(j / 8) % bands.length]
    for (let i = 0; i < 32; i++) {
      const v = b + Math.floor((r() - 0.5) * 7) - (j % 8 === 0 ? 8 : 0)
      x.fillStyle = `rgb(${v},${v},${v + 4})`
      x.fillRect(i, j, 1, 1)
    }
  }
  const flecks = ['#ffd23a', '#38e8ff', '#ff8a2a']
  for (let k = 0; k < 7; k++) { x.fillStyle = flecks[k % 3]; x.fillRect(Math.floor(r() * 32), 8 + Math.floor(r() * 56), 1, 1) }
  return c
}

/** Soft dark ellipse used as a blob shadow under sprites. */
export function blob(): HTMLCanvasElement {
  const { c, x } = canvas(16, 16)
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
    const d = Math.hypot((i - 7.5) / 7.5, (j - 7.5) / 7.5)
    if (d < 1) { x.fillStyle = `rgba(0,0,0,${d < 0.6 ? 0.55 : 0.3})`; x.fillRect(i, j, 1, 1) }
  }
  return c
}

/** Vertical dusk gradient for the sky. */
export function sky(): HTMLCanvasElement {
  const { c, x } = canvas(4, 128)
  const g = x.createLinearGradient(0, 0, 0, 128)
  g.addColorStop(0, '#07080c')
  g.addColorStop(0.55, '#14161f')
  g.addColorStop(0.85, '#241a2a')
  g.addColorStop(1, '#2a1c26')
  x.fillStyle = g
  x.fillRect(0, 0, 4, 128)
  return c
}

/** Brutalist concrete panel (32x32, one tile = 4 m): seams, form-tie holes, rain streaks. Bright: tinted by the material. */
export function panel(seed: number): HTMLCanvasElement {
  const r = rnd(seed)
  const { c, x } = canvas(32, 32)
  for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
    let v = 196 + Math.floor((r() - 0.5) * 14)
    if (i === 0 || j === 0) v = 120
    else if (i === 31 || j === 31) v = 220
    x.fillStyle = `rgb(${v},${v},${v + 2})`
    x.fillRect(i, j, 1, 1)
  }
  for (const [i, j] of [[8, 8], [24, 8], [8, 24], [24, 24], [16, 16]]) { x.fillStyle = 'rgb(110,110,112)'; x.fillRect(i, j, 2, 2); x.fillStyle = 'rgb(225,225,226)'; x.fillRect(i, j + 2, 2, 1) }
  for (let k = 0; k < 4; k++) {
    const i = 2 + Math.floor(r() * 28)
    const len = 6 + Math.floor(r() * 18)
    for (let j = 1; j < len; j++) { const v = 165 + j; x.fillStyle = `rgba(${v},${v},${v},0.6)`; x.fillRect(i, j, 1, 1) }
  }
  return c
}
