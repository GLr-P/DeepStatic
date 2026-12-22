// The game's pixel font: glyphs drawn as text, turned into a TrueType font in memory.
// Capitals are 7 pixels tall and 8 pixels make one em, so 16px text has 2px pixels.

const x = (row: string, n: number) => Array(n).fill(row).join('|')
/** Rows from the top of a capital down; rows 8 and 9 hang below the line. */
export const GLYPHS: Record<string, string> = {
  A: `.##.|#..#|#..#|####|${x('#..#', 3)}`, B: '###.|#..#|#..#|###.|#..#|#..#|###.', C: '.##.|#..#|#...|#...|#...|#..#|.##.',
  D: `###.|${x('#..#', 5)}|###.`, E: '####|#...|#...|###.|#...|#...|####', F: '####|#...|#...|###.|#...|#...|#...',
  G: '.###|#...|#...|#.##|#..#|#..#|.###', H: `${x('#..#', 3)}|####|${x('#..#', 3)}`, I: `###|${x('.#.', 5)}|###`,
  J: `..##|${x('...#', 4)}|#..#|.##.`, K: '#..#|#..#|#.#.|##..|#.#.|#..#|#..#', L: `${x('#...', 6)}|####`,
  M: `#...#|##.##|#.#.#|#.#.#|${x('#...#', 3)}`, N: '#...#|##..#|##..#|#.#.#|#..##|#..##|#...#', O: `.##.|${x('#..#', 5)}|.##.`,
  P: `###.|#..#|#..#|###.|${x('#...', 3)}`, Q: `.##.|${x('#..#', 4)}|#.#.|.#.#`, R: '###.|#..#|#..#|###.|#.#.|#..#|#..#',
  S: '.###|#...|#...|.##.|...#|...#|###.', T: `#####|${x('..#..', 6)}`, U: `${x('#..#', 6)}|.##.`,
  V: `${x('#...#', 4)}|.#.#.|.#.#.|..#..`, W: `${x('#...#', 3)}|#.#.#|#.#.#|##.##|#...#`, X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
  Y: `#...#|#...#|.#.#.|${x('..#..', 4)}`, Z: '####|...#|...#|..#.|.#..|#...|####',
  a: '....|....|.##.|...#|.###|#..#|.###', b: '#...|#...|###.|#..#|#..#|#..#|###.', c: '...|...|.##|#..|#..|#..|.##',
  d: '...#|...#|.###|#..#|#..#|#..#|.###', e: '....|....|.##.|#..#|####|#...|.###', f: '..#|.#.|###|.#.|.#.|.#.|.#.',
  g: '....|....|.###|#..#|#..#|#..#|.###|...#|.##.', h: `#...|#...|###.|${x('#..#', 4)}`, i: '#|.|#|#|#|#|#',
  j: `.#|..|${x('.#', 6)}|#.`, k: '#...|#...|#..#|#.#.|##..|#.#.|#..#', l: `${x('#.', 6)}|.#`,
  m: `.....|.....|####.|${x('#.#.#', 4)}`, n: `....|....|###.|${x('#..#', 4)}`, o: `....|....|.##.|${x('#..#', 3)}|.##.`,
  p: '....|....|###.|#..#|#..#|#..#|###.|#...|#...', q: '....|....|.###|#..#|#..#|#..#|.###|...#|...#', r: '...|...|#.#|##.|#..|#..|#..',
  s: '....|....|.###|#...|.##.|...#|###.', t: '.#.|.#.|###|.#.|.#.|.#.|..#', u: `....|....|${x('#..#', 4)}|.###`,
  v: '.....|.....|#...#|#...#|.#.#.|.#.#.|..#..', w: '.....|.....|#...#|#.#.#|#.#.#|#.#.#|.#.#.', x: '...|...|#.#|#.#|.#.|#.#|#.#',
  y: `....|....|${x('#..#', 4)}|.###|...#|.##.`, z: '....|....|####|...#|.##.|#...|####',
  0: `.##.|${x('#..#', 5)}|.##.`, 1: `..#.|.##.|${x('..#.', 4)}|.###`, 2: '.##.|#..#|...#|..#.|.#..|#...|####', 3: '###.|...#|...#|.##.|...#|...#|###.',
  4: `${x('#..#', 3)}|####|${x('...#', 3)}`, 5: '####|#...|###.|...#|...#|#..#|.##.', 6: '.##.|#...|#...|###.|#..#|#..#|.##.',
  7: '####|...#|...#|..#.|..#.|.#..|.#..', 8: '.##.|#..#|#..#|.##.|#..#|#..#|.##.', 9: '.##.|#..#|#..#|.###|...#|...#|.##.',
  ' ': '..', '$': '..#..|.####|#.#..|.###.|..#.#|####.|..#..', '.': '.|.|.|.|.|.|#', ',': '..|..|..|..|..|..|.#|#.', '/': '...#|...#|..#.|..#.|.#..|#...|#...',
  '+': '.....|..#..|..#..|#####|..#..|..#..', '-': '...|...|...|###', '−': '.....|.....|.....|#####', "'": '#|#', '’': '#|#',
  '!': '#|#|#|#|#|.|#', '?': '.##.|#..#|...#|..#.|.#..|....|.#..', ':': '.|.|#|.|.|#', '(': '.#|#.|#.|#.|#.|#.|.#', ')': '#.|.#|.#|.#|.#|.#|#.',
  '%': '#..#|#..#|..#.|..#.|.#..|#..#|#..#', '&': '.##..|#..#.|#.#..|.#...|#.#.#|#..#.|.##.#',
  '_': '....|....|....|....|....|....|....|####', '•': '...|...|###|###|###', '●': '...|...|###|###|###',
  '→': '......|...#..|....#.|######|....#.|...#..', '↑': '..#..|.###.|#####|..#..|..#..|..#..|..#..',
  '×': '.....|#...#|.#.#.|..#..|.#.#.|#...#', '⌖': '...#...|...#...|.......|##.#.##|.......|...#...|...#...',
}

const PX = 128
const EM = 8 * PX

class Out {
  a: number[] = []
  u8(...v: number[]) { for (const n of v) this.a.push(n & 255); return this }
  u16(...v: number[]) { for (const n of v) this.a.push((n >> 8) & 255, n & 255); return this }
  u32(...v: number[]) { for (const n of v) this.a.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255); return this }
  pad() { while (this.a.length % 4) this.a.push(0); return this }
}
/** TrueType checksum: the sum of all 32-bit words. */
export function checksum(a: ArrayLike<number>) {
  let s = 0
  for (let i = 0; i < a.length; i += 4) s = (s + (((a[i] ?? 0) << 24) | ((a[i + 1] ?? 0) << 16) | ((a[i + 2] ?? 0) << 8) | (a[i + 3] ?? 0))) >>> 0
  return s
}

export function buildFont(): Uint8Array<ArrayBuffer> {
  const chars = Object.keys(GLYPHS).sort((a, b) => a.charCodeAt(0) - b.charCodeAt(0))
  // glyph 0 is the box shown for anything missing
  const art = ['####|#..#|#..#|#..#|#..#|#..#|####', ...chars.map((c) => GLYPHS[c])].map((g) => g.split('|'))
  const glyf = new Out(), loca = new Out(), hmtx = new Out()
  let maxC = 0
  for (const rows of art) {
    loca.u32(glyf.a.length)
    const boxes: [number, number, number, number][] = [] // left, bottom, right, top
    rows.forEach((row, j) => { for (const r of row.matchAll(/#+/g)) boxes.push([r.index * PX, (6 - j) * PX, (r.index + r[0].length) * PX, (7 - j) * PX]) })
    const left = boxes.length ? Math.min(...boxes.map((b) => b[0])) : 0
    hmtx.u16((rows[0].length + 1) * PX, left)
    if (!boxes.length) continue
    maxC = Math.max(maxC, boxes.length)
    glyf.u16(boxes.length, left, Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3])))
    boxes.forEach((_, i) => glyf.u16(i * 4 + 3))
    glyf.u16(0)
    boxes.forEach(() => glyf.u8(1, 1, 1, 1))
    let px = 0, py = 0
    for (const [l, , r] of boxes) for (const v of [l, l, r, r]) { glyf.u16(v - px); px = v }
    for (const [, b, , t] of boxes) for (const v of [b, t, t, b]) { glyf.u16(v - py); py = v }
    glyf.pad()
  }
  loca.u32(glyf.a.length)

  const seg = chars.length + 1, pow = 2 ** Math.floor(Math.log2(seg))
  const code = chars.map((c) => c.charCodeAt(0))
  const cmap = new Out().u16(0, 1, 3, 1).u32(12)
    .u16(4, 16 + seg * 8, 0, seg * 2, pow * 2, Math.log2(pow), (seg - pow) * 2, ...code, 0xffff, 0, ...code, 0xffff, ...code.map((c, i) => i + 1 - c), 1, ...Array(seg).fill(0))
  const names = ['Deep Static', 'Regular', 'Deep Static Pixel 1', 'Deep Static', 'Version 1.0', 'DeepStatic'], text = names.join('')
  const name = new Out().u16(0, names.length, 6 + 12 * names.length)
  let at = 0
  names.forEach((n, i) => { name.u16(3, 1, 0x409, i + 1, n.length * 2, at); at += n.length * 2 })
  for (const c of text) name.u16(c.charCodeAt(0))
  const widest = Math.max(...art.map((r) => r[0].length + 1)) * PX

  const tables: [string, Out][] = [
    ['OS/2', new Out().u16(4, 5 * PX, 400, 5, 0, 512, 512, 0, 0, 512, 512, 0, 512, 100, 300, 0).u8(...Array(10).fill(0)).u32(1, 0, 0, 0).u8(71, 76, 114, 80)
      .u16(0x40, code[0], code[code.length - 1], 8 * PX, -2 * PX, 0, 8 * PX, 2 * PX).u32(1, 0).u16(5 * PX, 7 * PX, 0, 32, 1)],
    ['cmap', cmap],
    ['glyf', glyf],
    ['head', new Out().u32(0x10000, 0x10000, 0, 0x5f0f3cf5).u16(0b1011, EM).u32(0, 0, 0, 0).u16(0, -2 * PX, widest, 7 * PX, 0, 8, 2, 1, 0)],
    ['hhea', new Out().u32(0x10000).u16(8 * PX, -2 * PX, 0, widest, 0, 0, widest, 1, 0, 0, 0, 0, 0, 0, 0, art.length)],
    ['hmtx', hmtx],
    ['loca', loca],
    ['maxp', new Out().u32(0x10000).u16(art.length, maxC * 4, maxC, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)],
    ['name', name],
    ['post', new Out().u32(0x30000, 0).u16(-PX, PX).u32(0, 0, 0, 0, 0)],
  ]
  const head = new Out().u32(0x10000).u16(tables.length, 128, 3, tables.length * 16 - 128), body = new Out()
  let headAt = 0
  for (const [tag, t] of tables) {
    const off = 12 + tables.length * 16 + body.a.length
    if (tag === 'head') headAt = off
    head.u8(...[...tag].map((c) => c.charCodeAt(0))).u32(checksum(t.a), off, t.a.length)
    for (const b of t.a) body.a.push(b)
    body.pad()
  }
  const out = Uint8Array.from([...head.a, ...body.a])
  new DataView(out.buffer).setUint32(headAt + 8, (0xb1b0afba - checksum(out)) >>> 0)
  return out
}
