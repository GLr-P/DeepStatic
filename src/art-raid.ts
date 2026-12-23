// Pixel art of the raids added on 2026-12-23: gear against the zones' harm, three foes, five bosses, their trophies and
// legendaries, and what stands in the new parts of the cave. Drawn into the same sheet as everything in art.ts.
import { CYAN, INK, STEEL, YEL, type Pen, type RGB } from './art'

type Draw = (p: Pen) => void
export interface Kit {
  add: (name: string, w: number, h: number, draw: Draw) => void
  outline: (name: string) => void
  shape: (p: Pen, c: RGB, has: (x: number, y: number) => boolean, w?: number, h?: number) => void
  arc: (p: Pen, cx: number, cy: number, R: number, a0: number, a1: number, t: number, c: RGB, lit: RGB | null) => void
  diag: (p: Pen, has: (a: number, c: number) => RGB | null, k?: (a: number, c: number) => number) => void
  r: () => number
}
const HOT: RGB = [255, 70, 200], WH: RGB = [240, 236, 255], VOID: RGB = [40, 22, 56], AMB: RGB = [255, 190, 90], RED: RGB = [255, 74, 70]
const IRON: RGB = [138, 142, 152], RUST: RGB = [150, 88, 56], WOOD: RGB = [128, 92, 62], CLOTH: RGB = [92, 96, 116], LEATHER: RGB = [120, 82, 58]
const MOSS: RGB = [84, 128, 72], GILL: RGB = [255, 140, 200], ROOT: RGB = [124, 96, 58], SPORE: RGB = [255, 176, 80], TEAL: RGB = [44, 98, 104]
const COAT: RGB = [48, 62, 104], PALE: RGB = [216, 220, 234], PAPER: RGB = [222, 208, 176], GLASS: RGB = [140, 170, 230], COAL: RGB = [44, 42, 56], FUR: RGB = [150, 130, 112]
const FOUR: RGB[] = [[170, 230, 90], [255, 220, 90], [255, 130, 60], [130, 200, 255]] // rot, shock, heat, cold

export function raidArt({ add, outline, shape, arc, diag, r }: Kit) {
  const both = (f: (o: number) => void, d = 9) => { f(0); f(d) }
  const sym = (p: Pen, c: RGB, half: (y: number) => number, y0: number, y1: number, cx = 9.5) => shape(p, c, (x, y) => y >= y0 && y < y1 && Math.abs(x - cx) < half(y), 19, 19)
  const blade = (p: Pen, c: RGB, lit: RGB | null, len = 10.5, wide = 2.2) => { diag(p, (a, q) => (a > -3 && a < len && Math.abs(q) < Math.min(wide, (len - a) * 0.6) ? c : null)); if (lit) for (let i = 0; i < len - 2; i++) p.glow(9 + i, 11 - i, 1, 1, lit) }
  const grip = (p: Pen, c = LEATHER) => p.line(2, 17, 6, 13, 2, c)
  const boots = (p: Pen, c: RGB, sole: RGB) => both((o) => { shape(p, c, (x, y) => (x > 2 + o && x < 7 + o && y > 3 && y < 15) || (x > 2 + o && x < 10 + o && y > 10 && y < 15), 19, 18); p.px(3 + o, 15, 7, 2, sole); p.px(3 + o, 15, 7, 1, sole, 1.4) }, 8)
  const gloves = (p: Pen, c: RGB, cuff: RGB) => both((o) => { shape(p, c, (x, y) => x > 1 + o && x < 8 + o && y > 3 && y < 16 && !(y < 7 && (x - o) % 2 === 1), 19, 19); p.px(2 + o, 13, 6, 3, cuff); p.px(2 + o, 13, 6, 1, cuff, 1.4) })
  const legs = (p: Pen, c: RGB) => { sym(p, c, () => 6, 2, 6); both((o) => shape(p, c, (x, y) => x > 2 + o && x < 9 + o && y > 4 && y < 18, 19, 19), 7) }
  const vest = (p: Pen, c: RGB) => shape(p, c, (x, y) => { const a = Math.abs(x - 9.5); return (y > 2 && y < 18 && a < 6) || (y > 1 && y < 8 && a < 8.4 && a > 3) }, 19, 19)
  const cape = (p: Pen, c: RGB, k = 0.36) => { sym(p, c, (y) => 2.4 + y * k, 3, 18); p.px(6, 2, 8, 2, INK) }
  const helm = (p: Pen, c: RGB, y1 = 16) => shape(p, c, (x, y) => y < y1 && (y < 9 ? Math.hypot(x - 9.5, y - 9) < 7.4 : Math.abs(x - 9.5) < 7), 19, 19)
  const band = (p: Pen, c: RGB, lit: RGB | null) => arc(p, 10, 11, 6.6, 0, 360, 2.6, c, lit)
  const four = (p: Pen, at: [number, number][]) => at.forEach(([x, y], k) => p.glow(x, y, 1, 1, FOUR[k]))
  const icons = (name: string, from: number, list: Draw[]) => list.forEach((d, k) => { add(name + (from + k), 20, 20, d); outline(name + (from + k)) })

  // ------------------------------------------------------------------ gear from the weaponsmith
  icons('gear', 15, [
    // scrap blade: a strip of sheet metal with a rag for a grip
    (p) => { p.line(3, 16, 7, 12, 2, [170, 90, 80]); p.px(4, 13, 2, 1, [210, 140, 120]); diag(p, (a, c) => (a > -2 && a < 9.5 && c > -2 && c < (a % 3 < 1.5 ? 2 : 1.2) ? IRON : null)); p.px(12, 6, 2, 1, RUST); p.px(9, 9, 1, 2, RUST) },
    // scrap vest: plates bolted on a leather bib
    (p) => { vest(p, LEATHER); for (const [x, y] of [[5, 7], [10, 7], [5, 12], [10, 12]]) { p.px(x, y, 4, 4, INK); p.px(x, y, 3, 3, IRON, 0.9 + r() * 0.3); p.px(x, y, 3, 1, IRON, 1.5) } },
    // filter mask: snout with two round filters
    (p) => { helm(p, [96, 104, 88], 14); both((o) => { p.px(4 + o, 7, 4, 3, INK); p.px(5 + o, 7, 2, 2, [180, 220, 200]) }, 7); both((o) => { shape(p, [70, 76, 70], (x, y) => Math.hypot(x - 5 - o, y - 14) < 3.4, 19, 19); p.glow(5 + o, 14, 1, 1, FOUR[0]) }, 9); p.px(8, 11, 4, 5, [60, 64, 60]) },
    // rubber soles: thick yellow-black boots
    (p) => { boots(p, [66, 66, 78], [226, 184, 60]); p.glow(5, 8, 1, 1, FOUR[1]); p.glow(13, 8, 1, 1, FOUR[1]) },
    // heat apron: a smith's leather with a silver front
    (p) => { p.line(6, 1, 6, 6, 1, LEATHER); p.line(13, 1, 13, 6, 1, LEATHER); sym(p, LEATHER, (y) => (y < 9 ? 4.6 : 6.6), 5, 18); sym(p, [196, 200, 210], (y) => (y < 9 ? 2.8 : 4.6), 6, 16); p.px(5, 11, 10, 1, INK); p.glow(8, 14, 4, 1, FOUR[2]) },
    // earthing gloves: long rubber with a copper wire to the ground
    (p) => { gloves(p, [66, 66, 78], [206, 128, 74]); p.line(5, 16, 3, 19, 1, [206, 128, 74]); p.line(14, 16, 12, 19, 1, [206, 128, 74]); p.glow(4, 9, 1, 1, FOUR[1]); p.glow(13, 9, 1, 1, FOUR[1]) },
    // fur hood
    (p) => { helm(p, [104, 78, 66], 18); for (let y = 5; y < 17; y++) for (let x = 4; x < 16; x++) { const d = Math.hypot((x - 9.5) / 0.9, y - 11); if (d < 6.2 && d > 3.6 && r() > 0.12) p.px(x, y, 1, 1, FUR, 0.9 + r() * 0.6); else if (d <= 3.6) p.px(x, y, 1, 1, [26, 24, 34]) } p.glow(8, 11, 1, 1, FOUR[3]); p.glow(11, 11, 1, 1, FOUR[3]) },
    // long barrel: a rifle, corner to corner
    (p) => { p.line(2, 16, 6, 12, 3, WOOD); p.line(6, 12, 18, 1, 2, IRON); p.line(6, 12, 18, 1, 1, IRON, 1.5); p.line(9, 7, 13, 3, 1, INK); p.line(9, 6, 13, 2, 1, STEEL, 1.3); p.px(8, 13, 2, 3, STEEL); p.glow(18, 1, 1, 1, [176, 120, 255]) },
    // umbral staff: a dark rod splitting round a violet shard
    (p) => { p.line(2, 18, 11, 9, 2, [70, 50, 96]); p.line(11, 9, 11, 3, 1, [120, 84, 160]); p.line(12, 9, 18, 9, 1, [120, 84, 160]); p.line(11, 3, 14, 1, 1, [120, 84, 160]); p.line(18, 9, 19, 5, 1, [120, 84, 160]); p.glow(14, 4, 2, 3, [176, 110, 255]); p.glow(15, 3, 1, 1, WH) },
  ])
  // ------------------------------------------------------------------ gear the zones drop, four to a zone
  icons('drop', 12, [
    // -- the Crack
    (p) => { p.px(6, 1, 8, 1, STEEL); p.line(6, 2, 4, 5, 1, STEEL); p.line(13, 2, 15, 5, 1, STEEL); p.px(4, 5, 12, 2, IRON); p.px(5, 7, 10, 8, [40, 34, 30]); p.glow(8, 9, 3, 5, AMB); p.glow(9, 8, 1, 3, [255, 240, 190]); p.line(6, 8, 10, 13, 1, WH); p.px(4, 15, 12, 3, IRON, 0.8) },
    (p) => { legs(p, [104, 92, 78]); p.px(4, 3, 12, 1, INK); p.px(9, 3, 2, 2, YEL); p.px(4, 11, 4, 3, [140, 122, 96]); p.px(12, 14, 3, 1, INK) },
    (p) => { shape(p, [214, 170, 62], (x, y) => y < 12 && Math.hypot(x - 9.5, (y - 11) * 1.1) < 7.6, 19, 19); p.px(1, 12, 17, 2, [214, 170, 62], 0.8); p.px(8, 5, 4, 4, INK); p.glow(9, 6, 2, 2, [255, 244, 200]); p.px(4, 8, 3, 2, [130, 96, 40]) },
    (p) => { p.line(3, 17, 14, 6, 2, IRON); p.line(3, 17, 14, 6, 1, IRON, 1.4); p.line(14, 6, 17, 5, 2, IRON); p.line(17, 5, 18, 8, 1, IRON, 1.3); p.px(2, 17, 3, 2, [180, 60, 50]); p.px(5, 14, 2, 2, [180, 60, 50]) },
    // -- the Hollow
    (p) => { grip(p); p.line(6, 13, 11, 8, 2, VOID, 1.8); arc(p, 12, 8, 6.6, 200, 440, 3, [116, 74, 150], HOT); p.glow(17, 11, 1, 1, WH) },
    (p) => { helm(p, MOSS, 17); for (const x of [6, 8, 10, 12, 14]) p.px(x, 12, 1, 5, [50, 78, 46]); for (const x of [7, 9, 11, 13]) p.glow(x, 13, 1, 3, GILL); p.px(5, 7, 4, 2, INK); p.px(11, 7, 4, 2, INK); p.glow(6, 7, 1, 1, WH); p.glow(13, 7, 1, 1, WH) },
    (p) => { gloves(p, MOSS, [150, 120, 84]); for (const [x, y] of [[3, 9], [6, 11], [12, 8], [15, 11]]) p.px(x, y, 2, 1, [140, 190, 100]) },
    (p) => { cape(p, [120, 66, 104]); for (const [x, y] of [[8, 7], [12, 10], [6, 13], [10, 15]]) { p.px(x - 1, y, 3, 1, [228, 200, 210]); p.px(x, y - 1, 1, 1, [228, 200, 210]) } for (let x = 5; x < 16; x += 2) p.glow(x, 17, 1, 1, GILL) },
    // -- the Spore Beds
    (p) => { p.line(2, 17, 6, 13, 3, WOOD); shape(p, ROOT, (x, y) => { const a = (x - y) / 1.41, c = (x + y - 20) / 1.41; return a > -3 && a < 9 && Math.abs(c) < 2.4 + Math.max(0, a - 5) * 0.8 }, 19, 19); p.glow(14, 3, 3, 3, SPORE); p.glow(16, 2, 1, 1, [255, 240, 190]); p.glow(9, 9, 1, 1, SPORE); p.px(7, 14, 2, 3, WOOD) },
    (p) => { boots(p, ROOT, [70, 56, 40]); p.line(3, 5, 6, 12, 1, [170, 136, 84]); p.line(14, 5, 12, 12, 1, [170, 136, 84]); p.px(1, 16, 2, 2, ROOT); p.px(17, 16, 2, 2, ROOT) },
    (p) => { vest(p, [156, 104, 44]); for (const [x, y, h] of [[6, 5, 6], [9, 8, 5], [13, 4, 7]]) { p.glow(x, y, 1, h, SPORE); p.px(x + 1, y, 1, h, [110, 70, 30]) } p.px(4, 17, 12, 1, [110, 70, 30]) },
    (p) => { p.line(4, 1, 10, 5, 1, ROOT); p.line(16, 1, 10, 5, 1, ROOT); shape(p, [176, 140, 74], (x, y) => ((x - 9.5) / 4.6) ** 2 + ((y - 11.5) / 6.4) ** 2 < 1, 19, 19); p.px(9, 6, 1, 11, [100, 76, 40]); for (const y of [8, 11, 14]) p.glow(10, y, 2, 2, SPORE) },
    // -- the Drowned Relay
    (p) => { p.line(3, 17, 9, 11, 2, STEEL); p.line(9, 11, 9, 5, 2, IRON); p.line(9, 5, 14, 1, 1, IRON, 1.4); p.line(9, 11, 15, 11, 2, IRON); p.line(15, 11, 18, 6, 1, IRON, 1.4); p.glow(14, 1, 1, 1, CYAN); p.glow(18, 6, 1, 1, CYAN); p.glow(14, 6, 1, 1, CYAN); p.glow(13, 7, 1, 1, CYAN) },
    (p) => { cape(p, TEAL); for (const x of [6, 9, 12]) p.line(x, 6, x - 1, 16, 1, [30, 66, 74]); for (const [x, y] of [[5, 18], [9, 18], [14, 18]]) p.glow(x, y, 1, 1, CYAN); p.px(8, 2, 4, 1, YEL) },
    (p) => { shape(p, [190, 134, 78], (x, y) => Math.hypot(x - 9.5, y - 9) < 7.4 || (y > 13 && y < 18 && Math.abs(x - 9.5) < 8), 19, 19); p.px(5, 5, 10, 8, INK); p.px(6, 6, 8, 6, [40, 90, 100]); p.glow(7, 7, 2, 1, CYAN); p.px(10, 5, 1, 8, [190, 134, 78]); for (const x of [3, 9, 15]) p.px(x, 16, 1, 1, INK) },
    (p) => { band(p, PALE, null); for (const [x, y] of [[4, 6], [10, 3], [16, 6]]) { p.px(x - 2, y - 2, 4, 5, INK); p.px(x - 1, y - 1, 2, 3, PALE); p.glow(x - 1, y + 1, 2, 1, CYAN) } },
    // -- the Rust Works
    (p) => { p.px(3, 12, 4, 6, INK); p.px(4, 12, 2, 5, LEATHER); p.px(2, 6, 14, 7, INK); p.px(3, 7, 12, 5, RUST, 1.1); p.px(3, 7, 12, 1, RUST, 1.6); p.px(15, 8, 4, 3, STEEL); p.px(6, 3, 6, 4, IRON, 0.9); for (const x of [5, 8, 11]) p.px(x, 9, 1, 1, [220, 190, 160]); p.glow(18, 9, 1, 1, [255, 150, 60]) },
    (p) => { vest(p, [112, 72, 58]); p.px(5, 7, 10, 7, INK); p.glow(6, 9, 8, 4, [255, 130, 40]); p.glow(8, 10, 4, 2, [255, 220, 130]); for (const x of [7, 10, 13]) p.px(x, 7, 1, 7, INK) },
    (p) => { gloves(p, [110, 78, 66], [70, 72, 84]); both((o) => { p.px(3 + o, 9, 4, 2, IRON, 1.2); p.glow(4 + o, 11, 2, 1, FOUR[1]) }) },
    (p) => { legs(p, [122, 78, 58]); for (const x of [5, 13]) { for (const [a, b] of [[0, -3], [0, 3], [-3, 0], [3, 0]]) p.px(x + a, 11 + b, 1, 1, IRON, 1.2); p.px(x - 2, 9, 5, 5, IRON); p.px(x, 11, 1, 1, INK) } },
    // -- the Dead Line
    (p) => { p.line(1, 18, 12, 7, 2, STEEL); shape(p, IRON, (x, y) => { const a = (x - y) / 1.41, c = (x + y - 20) / 1.41; return a > 3 && a < 12 && Math.abs(c) < (12 - a) * 0.42 }, 19, 19); p.px(6, 9, 5, 5, INK); p.glow(7, 10, 3, 3, RED); p.glow(16, 3, 1, 1, AMB) },
    (p) => { cape(p, COAT, 0.4); p.px(9, 4, 1, 14, INK); for (const y of [6, 9, 12]) { p.px(7, y, 1, 1, YEL); p.px(11, y, 1, 1, YEL) } p.px(5, 2, 10, 2, YEL, 0.9); p.px(4, 16, 12, 1, [150, 40, 50]) },
    (p) => { boots(p, COAT, INK); both((o) => { p.px(2 + o, 3, 6, 3, FUR); p.px(2 + o, 3, 6, 1, FUR, 1.4) }, 8) },
    (p) => { p.line(10, 1, 10, 4, 1, YEL); p.px(8, 3, 4, 2, YEL); shape(p, [214, 176, 90], (x, y) => Math.hypot(x - 9.5, y - 11.5) < 6.8, 19, 19); for (let y = 6; y < 18; y++) for (let x = 4; x < 16; x++) if (Math.hypot(x - 9.5, y - 11.5) < 5) p.px(x, y, 1, 1, [232, 226, 208]); p.line(9, 11, 9, 8, 1, INK); p.line(9, 11, 12, 13, 1, INK); p.glow(9, 11, 1, 1, RED) },
    // -- the White Floor
    (p) => { p.line(1, 18, 5, 14, 2, [150, 154, 172]); p.line(5, 14, 18, 1, 1, PALE, 1.1); p.line(6, 14, 17, 3, 1, PALE, 0.8); p.glow(18, 1, 1, 1, HOT); p.glow(9, 10, 1, 1, HOT); p.px(4, 13, 3, 3, INK); p.glow(5, 14, 1, 1, WH) },
    (p) => { vest(p, PALE); p.px(9, 3, 1, 15, [140, 144, 164]); p.px(6, 9, 2, 2, HOT); p.px(12, 12, 3, 3, [180, 184, 200]); p.glow(6, 9, 2, 1, HOT) },
    (p) => { helm(p, PALE, 17); p.px(4, 6, 12, 7, [40, 40, 54]); p.px(4, 6, 12, 1, [70, 70, 90]); p.glow(5, 9, 10, 1, HOT) },
    (p) => { gloves(p, PALE, [170, 174, 192]); p.glow(4, 10, 1, 1, HOT); p.glow(13, 10, 1, 1, HOT) },
    // -- the Archive
    (p) => { grip(p, CLOTH); p.line(4, 11, 8, 15, 1, STEEL, 1.4); blade(p, GLASS, WH); p.px(12, 7, 2, 1, INK); p.px(14, 5, 1, 1, INK) },
    (p) => { shape(p, GLASS, (x, y) => Math.abs(x - 10) * 1.5 + Math.abs(y - 10) < 9 && !(x > 11 && y < 6), 19, 19); p.line(7, 6, 12, 14, 1, WH); p.line(10, 4, 8, 13, 1, [220, 232, 255]); four(p, [[8, 9], [11, 8], [10, 12], [12, 11]]) },
    (p) => { band(p, [170, 176, 200], null); p.px(6, 1, 8, 6, INK); p.px(7, 2, 6, 4, GLASS, 1.2); p.line(7, 5, 11, 2, 1, WH); four(p, [[5, 13], [8, 16], [12, 16], [15, 13]]) },
    (p) => { cape(p, [36, 36, 54], 0.4); sym(p, [70, 74, 116], (y) => y * 0.24, 5, 16, 12); four(p, [[6, 17], [9, 17], [12, 17], [15, 17]]) },
    // -- the Source
    (p) => { p.line(2, 18, 11, 9, 2, COAL, 1.4); arc(p, 13, 7, 5.6, 0, 360, 1.8, COAL, WH); p.glow(12, 6, 2, 2, WH); four(p, [[13, 1], [18, 7], [13, 12], [8, 7]]) },
    (p) => { shape(p, COAL, (x, y) => y > 9 && y < 17 && Math.abs(x - 9.5) < 8, 19, 19); for (const [k, x] of [2, 7, 11, 16].entries()) { p.line(x, 10, x, k % 3 ? 2 : 5, 2, COAL, 1.6); p.glow(x, k % 3 ? 1 : 4, 2, 2, FOUR[k]) } p.glow(4, 13, 12, 1, WH) },
    (p) => { legs(p, COAL); for (const x of [4, 7, 12, 15]) for (let y = 5; y < 18; y++) p.px(x, y, 1, 1, [96, 92, 120], y % 3 ? 1.2 : 0.7); four(p, [[4, 16], [7, 13], [12, 16], [15, 13]]) },
    (p) => { band(p, INK, WH); p.px(8, 2, 4, 4, INK); p.glow(9, 3, 2, 2, WH); four(p, [[4, 8], [15, 8], [6, 16], [14, 16]]) },
  ])
  // ------------------------------------------------------------------ foes
  for (let f = 0; f < 2; f++) {
    // spore: a swollen sac on threads, ready to burst
    add('spore' + f, 15, 19, (p) => {
      const R = 5 + f * 0.7
      shape(p, [150, 92, 52], (x, y) => Math.hypot(x - 7, y - 7) < R, 15, 15)
      for (const [x, y] of [[5, 5], [8, 8], [9, 4], [5, 9]]) p.glow(x, y, 1, 1, SPORE)
      p.glow(6, 6, 2, 2, [255, 226, 150]); if (f) p.glow(4, 7, 1, 1, SPORE)
      for (const [x, l] of [[5, 5], [7, 7], [9, 4]]) p.line(x, 12, x + (f ? 1 : -1), 12 + l, 1, [110, 70, 50])
    })
    outline('spore' + f)
    // cart: a runaway rail cart with a light in its open mouth
    add('cart' + f, 27, 19, (p) => {
      shape(p, [104, 74, 60], (x, y) => y > 2 && y < 13 && x > 2 + Math.max(0, y - 6) * 0.5 && x < 25 - Math.max(0, y - 6) * 0.5, 27, 19)
      p.px(2, 2, 23, 2, IRON, 1.2); p.px(4, 7, 7, 4, INK); p.glow(4, 8, 5, 2, AMB); p.glow(4, 8, 2, 2, [255, 244, 200])
      for (const x of [14, 18, 22]) p.px(x, 5, 1, 7, INK)
      for (const x of [7, 20]) for (let y = 12; y < 18; y++) for (let i = -3; i < 4; i++) if (Math.hypot(i, y - 15) < 3.2) p.px(x + i, y, 1, 1, Math.hypot(i, y - 15) < 1.2 ? INK : STEEL, (f ? i * (y - 15) > 0 : i * (y - 15) < 0) ? 1.4 : 0.8)
      for (let i = 0; i < 6; i++) p.px(12 + i * 2, 1 + (i % 2), 2, 2, VOID, 1.6); p.glow(15, 1, 1, 1, HOT); p.glow(21, 1, 1, 1, HOT)
    })
    outline('cart' + f)
    // page: a loose sheet, creased down the middle, flapping; written lines and one inked eye
    add('page' + f, 19, 17, (p) => {
      for (let x = 1; x < 18; x++) { const a = Math.abs(x - 9), dy = Math.round(f ? a * 0.45 : 4 - a * 0.45); for (let y = 0; y < 11; y++) p.px(x, 1 + dy + y, 1, 1, PAPER, x === 9 ? 0.6 : x < 9 ? 1.05 : 0.82) ; if (x % 8 !== 1 && a > 1) for (const y of [2, 8]) p.px(x, 1 + dy + y, 1, 1, [120, 104, 90]) }
      const e = f ? 5 : 8; p.px(6, e, 7, 3, INK); p.glow(8, e, 3, 3, [150, 170, 255]); p.px(9, e + 1, 1, 1, INK)
    })
    outline('page' + f)
  }
  // ------------------------------------------------------------------ bosses: 0 and 1 rest, 2 winds up
  for (let f = 0; f < 3; f++) {
    const up = f === 2, w = f === 1 ? 1 : 0
    // The Stray: a lean hound of broken signal; its jaw is a torn line of light, its tail a bent aerial
    add('hound' + f, 48, 30, (p) => {
      const D: RGB = [58, 40, 78], dy = up ? 3 : 0
      for (const [x, d] of [[17, w], [21, -w], [33, -w], [37, w]] as const) { p.line(x, 16 + dy, x - 1 + d * 2, 23, 2, D, 0.9); p.line(x - 1 + d * 2, 23, x - 3 + d * 2, 28, 1, D, 1.2); p.px(x - 5 + d * 2, 28, 4, 1, D, 1.4) }
      shape(p, D, (x, y) => { const v = y - dy * (x < 28 ? 1 : 0.4); return x > 13 && x < 41 && v > 8 + Math.abs(x - 20) * 0.1 && v < 18 - Math.abs(x - 17) * 0.13 }, 48, 30)
      shape(p, D, (x, y) => { const v = y - dy; return x > 1 && x < 18 && v > 3 + Math.max(0, 9 - x) * 0.55 && v < 12 - Math.max(0, 8 - x) * 0.12 }, 48, 30) // head and snout
      p.line(13, 4 + dy, 16, dy, 2, D, 1.3); p.line(17, 5 + dy, 20, 1 + dy, 2, D, 1.1)
      const j = up ? WH : HOT; for (let x = 2; x < 13; x++) p.glow(x, 9 + dy + (x % 2) + (up ? 1 : 0), 1, up ? 2 : 1, j)
      p.glow(9, 6 + dy, 2, 1, [90, 240, 255])
      p.line(40, 11, 46, 4 - w, 1, STEEL, 1.2); p.line(43, 5 - w, 47, 8 - w, 1, STEEL); p.glow(46, 3 - w, 1, 1, HOT)
      for (const [x, y] of [[20, 11], [25, 13], [31, 11], [36, 13]]) p.glow(x, y + (x < 28 ? dy : 1), 2, 1, x % 2 ? [90, 240, 255] : HOT)
      for (let k = 0; k < 9; k++) p.clear(16 + Math.floor(r() * 24), 9 + Math.floor(r() * 3), 2, 1)
    })
    outline('hound' + f)
    // The Bloom: a flower of meat on a root ball; the petals close when it winds up, the pit in the middle glares
    add('bloom' + f, 62, 52, (p) => {
      for (const [x, l] of [[13, 7], [21, 4], [31, 2], [41, 5], [49, 8]]) p.line(31, 36, x + (f === 1 ? 1 : 0), 50 - (l > 6 ? 1 : 0), 3, ROOT, 0.85)
      shape(p, [104, 74, 58], (x, y) => ((x - 31) / 13) ** 2 + ((y - 40) / 9) ** 2 < 1, 62, 52)
      const open = up ? 0.55 : 1 + w * 0.06
      for (const [k, a] of [-172, -138, -104, -76, -42, -8].entries()) { // petals, back ones darker
        const q = ((a * (up ? 0.72 : 1) - (up ? 25 : 0)) * Math.PI) / 180, L = 25 * (0.8 + open * 0.2), c: RGB = k % 2 ? [196, 74, 96] : [160, 52, 84]
        for (let s = 0; s <= L; s += 0.5) { const t = 5.4 * Math.sin((s / L) * 2.5 + 0.35), cx = 31 + Math.cos(q) * s, cy = 28 + Math.sin(q) * s * 0.98; for (let e = -t; e <= t; e += 0.7) { const x = Math.round(cx - Math.sin(q) * e), y = Math.round(cy + Math.cos(q) * e); if (y > 0 && y < 50 && x > 0 && x < 61) p.px(x, y, 1, 1, c, Math.abs(e) > t - 1.2 ? 0.6 : s > L * 0.75 ? 1.35 : e < 0 ? 1.12 : 0.9) } }
        for (const s of [9, 14, 19]) { const x = Math.round(31 + Math.cos(q) * s), y = Math.round(28 + Math.sin(q) * s); if (y > 1) p.glow(x, y, 1, 1, SPORE) }
      }
      for (let y = 20; y < 38; y++) for (let x = 21; x < 42; x++) { const d = Math.hypot(x - 31, (y - 29) * 1.15); if (d < 8.6) { if (d > 6.8) p.px(x, y, 1, 1, [232, 150, 110], x < 31 ? 1.1 : 0.8); else if (d < (up ? 5 : 2.6 + w)) p.glow(x, y, 1, 1, up ? [255, 246, 200] : SPORE); else p.px(x, y, 1, 1, [46, 18, 30]) } }
      for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283; p.px(Math.round(31 + Math.cos(a) * 6), Math.round(29 + Math.sin(a) * 5.2), 1, 2, PALE) } // teeth
    })
    outline('bloom' + f)
    // The Conductor: a railway signal that walks; three lamps for a head, a coat of track plates, semaphore arms
    add('conductor' + f, 56, 64, (p) => {
      shape(p, COAT, (x, y) => { const W = 8 + (y - 26) * 0.27 + (y > 56 ? Math.sin(x * 1.5 + f * 2) * 1.5 : 0); return y > 25 && y < 62 - (x % 6 === f % 6 ? 2 : 0) && Math.abs(x - 28) < W }, 56, 64)
      for (let y = 30; y < 58; y += 7) { const W = Math.floor(7 + (y - 26) * 0.27); p.px(28 - W, y, W * 2, 2, STEEL, 0.75); p.px(28 - W, y, W * 2, 1, STEEL, 1.15) }
      p.px(27, 26, 2, 34, INK); for (const y of [34, 41, 48]) p.glow(28, y, 1, 1, YEL)
      p.px(26, 22, 5, 5, STEEL, 0.8) // neck
      p.px(20, 1, 17, 23, INK); p.px(21, 2, 15, 21, [54, 58, 70]); p.px(21, 2, 15, 1, STEEL, 1.4); p.px(21, 2, 1, 21, STEEL)
      for (const y of [3, 10, 17]) { p.px(25, y, 7, 6, INK); p.px(24, y - 1, 9, 1, STEEL); p.px(26, y + 1, 5, 4, [70, 26, 30]) } // the renderer lights the lamps
      for (const s of [-1, 1]) { const sx = 28 + s * 9, ex = 28 + s * (up ? 24 : 21), ey = up ? 10 : 47 + (s > 0 ? w : -w); p.line(sx, 29, ex, ey, 4, INK); p.line(sx, 29, ex, ey, 3, [196, 52, 48]); p.line(sx, 29, ex, ey, 1, [240, 120, 100]); p.px(ex - 2, ey - 1, 6, 4, INK); p.px(ex - 1, ey, 4, 2, PALE) }
    })
    outline('conductor' + f)
    // The Double: your own hood and cloak, twice your size, with a cracked mirror where the face should be
    add('double' + f, 50, 56, (p) => {
      const C: RGB = [44, 46, 66]
      shape(p, C, (x, y) => { const W = 9 + (y - 20) * 0.3 + (y > 48 ? Math.sin(x * 1.1 + f * 2) * 1.8 : 0); return y > 19 && y < 55 - (x % 4 === f ? 3 : 0) && Math.abs(x - 24) < W }, 50, 56)
      shape(p, C, (x, y) => (y < 14 ? Math.hypot(x - 24, (y - 14) * 1.05) < 12 : y < 25 && Math.abs(x - 24) < 12 - (y - 14) * 0.3), 50, 56)
      for (let y = 5; y < 24; y++) for (let x = 14; x < 35; x++) { const d = ((x - 24) / 7.4) ** 2 + ((y - 14.5) / 8.4) ** 2; if (d < 1) p.px(x, y, 1, 1, d > 0.78 ? INK : up ? [230, 236, 255] : GLASS, d > 0.78 ? 1 : 0.62 + (24 - y) * 0.03 + ((x + y) % 7 === 0 ? 0.35 : 0)) }
      for (const [a, b, c, d] of [[24, 14, 18, 9], [24, 14, 30, 8], [24, 14, 21, 21], [24, 14, 29, 19]]) p.line(a, b, c, d, 1, INK)
      p.glow(21, 13, 2, 1, up ? HOT : [120, 240, 255]); p.glow(26, 13, 2, 1, up ? HOT : [120, 240, 255])
      p.px(12, 25, 24, 1, [84, 88, 116]); for (const x of [18, 30]) p.line(x, 28, x + (x < 24 ? -3 : 3), 50, 1, [28, 28, 42])
      const by = up ? 2 : 50; p.line(14, 28, 7, up ? 18 : 36 + w, 4, C, 1.25); p.line(7, up ? 18 : 36 + w, up ? 14 : 1, by, 3, INK); p.line(7, up ? 18 : 36 + w, up ? 14 : 1, by, 2, GLASS, 1.2); p.glow(up ? 14 : 1, by, 1, 1, WH)
      p.line(34, 28, 41, 38 - w, 4, C, 1.05); p.px(40, 38 - w, 4, 4, [84, 88, 104])
    })
    outline('double' + f)
    // The Source: broken rings turning round a white core, hung from its own cables, a sigil for each harm
    add('source' + f, 84, 78, (p) => {
      for (const [x0, x1] of [[20, 8], [28, 20], [42, 42], [56, 64], [64, 76]]) { p.line(x0, 50, x1, 76, 3, INK); p.line(x0, 50, x1, 76, 1, [92, 88, 118], 1.1); p.px(x1 - 3, 75, 7, 2, COAL, 1.3) }
      const ring = (R: number, t: number, gap: number, turn: number, c: RGB) => { for (let y = 0; y < 78; y++) for (let x = 0; x < 84; x++) { const d = Math.hypot(x - 42, y - 36), a = ((Math.atan2(y - 36, x - 42) * 180) / Math.PI + 720 + turn) % gap; if (Math.abs(d - R) < t && a > gap * 0.16) p.px(x, y, 1, 1, c, d - R > t - 1.2 ? 0.55 : d - R < 1.2 - t ? 1.6 : (x + y) % 5 ? 1 : 0.8) } }
      ring(33, 2.8, 90, f * 22, [70, 66, 92]); ring(24, 2.2, 60, -f * 17, [96, 90, 124]); ring(16, 1.6, 120, f * 40, [130, 124, 160])
      for (let y = 24; y < 49; y++) for (let x = 30; x < 55; x++) { const d = Math.hypot(x - 42, y - 36); if (d < (up ? 11 : 8.5)) { if (d < (up ? 9.6 : 7.2)) p.glow(x, y, 1, 1, d < 4.6 ? [255, 255, 255] : up ? [255, 190, 220] : [214, 200, 255]); else p.px(x, y, 1, 1, INK) } }
      if (!up) { p.px(41, 30, 3, 13, INK); p.px(42, 31, 1, 11, [60, 20, 60]) } // a slit, wide open when it winds up
      for (let k = 0; k < 4; k++) { const a = ((k * 90 + 45 + f * 22) * Math.PI) / 180, x = Math.round(42 + Math.cos(a) * 33), y = Math.round(36 + Math.sin(a) * 33); p.px(x - 3, y - 3, 7, 7, INK); p.glow(x - 2, y - 2, 5, 5, FOUR[k]); p.px(x, y, 1, 1, INK) }
    })
    outline('source' + f)
  }
  // ------------------------------------------------------------------ trophies and their legendaries
  add('trophy5', 16, 16, (p) => { shape(p, [150, 92, 52], (x, y) => Math.hypot(x - 7.5, y - 7) < 5.6, 16, 16); p.glow(6, 5, 3, 3, SPORE); p.glow(10, 9, 1, 1, SPORE); p.glow(4, 9, 1, 1, SPORE); for (const x of [5, 8, 10]) p.line(x, 12, x - 1, 15, 1, ROOT) })
  add('trophy6', 16, 16, (p) => { p.px(1, 4, 14, 9, INK); p.px(2, 5, 12, 7, PAPER); p.px(2, 5, 12, 1, PAPER, 1.15); p.px(10, 5, 1, 7, [150, 130, 100]); p.px(4, 7, 4, 1, [150, 40, 50]); p.px(4, 9, 5, 1, [120, 104, 90]); p.px(12, 8, 1, 1, INK); p.px(1, 7, 1, 2, RED) })
  add('trophy7', 16, 16, (p) => { p.px(3, 1, 11, 14, INK); p.px(4, 2, 9, 12, [236, 232, 220]); p.px(10, 2, 3, 3, [180, 176, 166]); p.glow(6, 7, 1, 1, [150, 170, 255]); p.glow(10, 7, 1, 1, [150, 170, 255]) })
  add('trophy8', 16, 16, (p) => { arc(p, 8, 8, 6.6, 0, 360, 2.4, COAL, null); p.glow(6, 6, 4, 4, WH); FOUR.forEach((c, k) => p.glow([1, 8, 13, 7][k], [7, 1, 8, 13][k], 2, 2, c)) })
  for (const k of [5, 7, 8]) outline('trophy' + k)
  icons('legend', 6, [
    (p) => { p.line(4, 1, 7, 6, 1, LEATHER); p.line(16, 1, 13, 6, 1, LEATHER); shape(p, [132, 88, 56], (x, y) => y > 5 && y < 18 && Math.abs(x - 9.5) < 7 - Math.max(0, y - 14) * 0.6, 19, 19); p.px(3, 8, 13, 2, INK); for (const [x, y] of [[5, 7], [9, 6], [13, 7]]) { p.glow(x, y, 2, 2, SPORE); p.glow(x, y - 1, 1, 1, [255, 236, 170]) } p.px(8, 12, 4, 3, YEL) }, // brood satchel, spores peeping out
    (p) => { arc(p, 9, 13, 5.8, 0, 360, 2.4, [226, 180, 80], null); p.px(4, 2, 12, 6, INK); p.px(5, 3, 10, 4, [226, 180, 80], 1.1); p.px(5, 3, 10, 1, [255, 226, 150]); p.px(14, 4, 4, 2, [226, 180, 80]); p.px(8, 4, 2, 2, INK); p.glow(17, 4, 2, 1, WH) }, // a whistle set on a ring
    (p) => { gloves(p, [60, 62, 92], GLASS); both((o) => { p.glow(3 + o, 9, 4, 1, WH); p.glow(4 + o, 6, 1, 1, [120, 240, 255]) }); p.line(1, 18, 18, 18, 1, GLASS) }, // second hands: gloves with a mirrored back
    (p) => { shape(p, COAL, (x, y) => y > 9 && y < 16 && Math.abs(x - 9.5) < 8, 19, 19); for (const x of [2, 6, 10, 14]) p.line(x, 9, x + 1, 4 - (x === 6 || x === 10 ? 2 : 0), 2, COAL, 1.7); arc(p, 9.5, 12, 3.8, 0, 360, 1.6, WH, WH); FOUR.forEach((c, k) => p.glow(3 + k * 4, 2 + (k === 1 || k === 2 ? 0 : 2), 1, 1, c)) }, // zero crown
  ])
  // ------------------------------------------------------------------ what stands in the new parts of the cave
  add('timber', 58, 66, (p) => { // a mine frame: two props, a cap, wedges, one brace
    const beam = (x: number, y: number, w: number, h: number) => { p.px(x, y, w, h, INK); p.px(x + 1, y + 1, w - 2, h - 2, WOOD); if (h > w) { p.px(x + 1, y + 1, 1, h - 2, WOOD, 1.35); for (let j = y + 6; j < y + h - 4; j += 9) p.px(x + 3, j, 1, 5, WOOD, 0.6) } else { p.px(x + 1, y + 1, w - 2, 1, WOOD, 1.35); for (let i = x + 5; i < x + w - 6; i += 11) p.px(i, y + 4, 6, 1, WOOD, 0.6) } }
    p.line(8, 26, 22, 7, 3, INK); p.line(9, 26, 22, 8, 1, WOOD); beam(3, 6, 8, 60); beam(47, 6, 8, 60); beam(0, 0, 58, 8); p.px(4, 10, 6, 2, STEEL); p.px(48, 10, 6, 2, STEEL)
  })
  add('lantern', 9, 13, (p) => { p.px(4, 0, 1, 3, STEEL); p.px(1, 3, 7, 2, INK); p.px(1, 5, 7, 6, INK); p.glow(2, 5, 5, 5, AMB); p.glow(3, 6, 3, 3, [255, 232, 170]); p.px(4, 5, 1, 5, INK); p.px(1, 11, 7, 2, STEEL) })
  add('gilltree', 46, 78, (p) => { // a tall stalk with a hanging bell of gills
    for (let y = 18; y < 78; y++) { const w = 3 + (y > 66 ? (y - 66) * 0.5 : 0), x = 23 + Math.sin(y * 0.07) * 3; p.px(Math.round(x - w), y, Math.round(w * 2), 1, [150, 126, 92], 1); p.px(Math.round(x - w), y, 1, 1, [150, 126, 92], 1.4); p.px(Math.round(x + w) - 1, y, 1, 1, [150, 126, 92], 0.6) }
    for (let y = 1; y < 30; y++) for (let x = 0; x < 46; x++) { const k = ((x - 23) / (13 + y * 0.32)) ** 2 + ((y - 25) / 24) ** 2; if (k < 1 && y < 25 + (x % 5 < 2 ? 4 : 1)) p.px(x, y, 1, 1, [150, 84, 62], (y > 21 ? 0.55 : 1.2 - y * 0.02) * (k > 0.9 ? 0.7 : 1)) }
    for (let x = 6; x < 42; x += 4) p.glow(x, 24, 1, 3 + (x % 3), SPORE); for (const [x, y] of [[15, 10], [28, 7], [33, 15], [20, 17], [11, 18]]) p.px(x, y, 3, 2, [220, 170, 120])
  })
  add('puffs', 44, 24, (p) => { for (const [x, y, q] of [[9, 15, 8], [35, 16, 7], [22, 11, 10]]) for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const d = Math.hypot(i, j); if (d < q && y + j < 24) p.px(x + i, y + j, 1, 1, d > q - 1.2 ? INK : [186, 158, 120], d > q - 1.2 ? 1 : 1.2 - (i + j) * 0.035 + (r() - 0.5) * 0.12) } for (const [x, y] of [[22, 3], [8, 9], [35, 11]]) { p.px(x - 1, y, 4, 2, INK); p.glow(x, y, 2, 1, SPORE) } })
  add('traincar', 118, 50, (p) => { // the last train: dark but for one window
    p.px(2, 4, 114, 38, INK); p.px(3, 5, 112, 36, [62, 78, 92]); p.px(3, 5, 112, 3, [62, 78, 92], 1.5); p.px(6, 1, 106, 4, INK); p.px(7, 2, 104, 2, [46, 54, 66]); p.px(3, 28, 112, 3, [180, 62, 54]); p.px(3, 28, 112, 1, [226, 110, 90]); p.px(3, 38, 112, 3, [40, 48, 58])
    for (let k = 0; k < 6; k++) { const x = 9 + k * 18; if (k === 2 || k === 4) { p.px(x, 11, 13, 30, INK); p.px(x + 1, 12, 5, 28, [50, 62, 74]); p.px(x + 7, 12, 5, 28, [50, 62, 74]); p.px(x + 2, 14, 3, 9, [22, 28, 40]); p.px(x + 8, 14, 3, 9, [22, 28, 40]) } else { p.px(x, 12, 13, 12, INK); p.px(x + 1, 13, 11, 10, [24, 30, 44]); p.line(x + 2, 21, x + 7, 14, 1, [60, 76, 96]); if (k === 3) { p.glow(x + 1, 13, 11, 10, [196, 150, 80]); p.px(x + 6, 13, 1, 10, INK) } } }
    for (const x of [16, 30, 88, 102]) for (let y = 40; y < 50; y++) for (let i = -5; i < 6; i++) if (Math.hypot(i, y - 45) < 5) p.px(x + i, y, 1, 1, Math.hypot(i, y - 45) < 1.6 ? STEEL : INK, 1.2)
    p.px(0, 40, 118, 2, INK); for (let k = 0; k < 14; k++) p.px(4 + Math.floor(r() * 108), 32 + Math.floor(r() * 7), 3, 1, RUST)
  })
  add('railsignal', 15, 60, (p) => { p.px(6, 16, 3, 44, INK); p.px(7, 16, 1, 44, STEEL, 1.2); p.px(2, 0, 11, 18, INK); p.px(3, 1, 9, 16, [54, 58, 70]); p.px(3, 1, 9, 1, STEEL, 1.4); p.px(5, 3, 5, 5, INK); p.px(5, 10, 5, 5, INK); p.glow(6, 4, 3, 3, RED); p.px(6, 11, 3, 3, [30, 60, 44]); p.px(3, 57, 9, 3, STEEL, 0.8) })
  add('shelf', 40, 76, (p) => { // files up to the roof, some pulled out
    p.px(0, 0, 40, 76, INK); p.px(1, 1, 38, 74, [58, 46, 52]); p.px(1, 1, 38, 1, [120, 98, 96])
    const C: RGB[] = [[132, 72, 66], [92, 96, 130], [150, 130, 92], [84, 104, 92], [112, 84, 120]]
    for (let y = 3; y < 70; y += 12) { p.px(2, y, 36, 10, [24, 20, 28]); p.px(2, y + 10, 36, 1, [120, 98, 96]); for (let x = 3; x < 36;) { const w = 2 + Math.floor(r() * 3), h = 6 + Math.floor(r() * 4); if (r() > 0.12) { const c = C[Math.floor(r() * 5)]; p.px(x, y + 10 - h, w, h, c, 0.85 + r() * 0.3); p.px(x, y + 10 - h, 1, h, c, 1.4); if (w > 2) p.px(x + 1, y + 12 - h, 1, 2, PAPER) } x += w } }
  })
  add('lampshade', 21, 9, (p) => { p.px(10, 0, 1, 2, INK); for (let y = 2; y < 7; y++) p.px(10 - y - 2, y, y * 2 + 5, 1, [46, 84, 72], 1.4 - y * 0.12); p.px(1, 7, 19, 1, INK); p.glow(4, 7, 13, 1, [255, 226, 170]) })
  add('monolith', 24, 88, (p) => { shape(p, [40, 38, 52], (x, y) => y > 1 + (x > 6 ? (x - 6) * 0.55 : (6 - x) * 1.2) && y < 88 && Math.abs(x - 11.5) < 9.6, 24, 88); for (let k = 0; k < 9; k++) { const y = 14 + k * 8, c = FOUR[k % 4]; p.glow(9 + (k % 2) * 2, y, 4, 1, c); p.glow(9 + (k % 3), y + 2, 1, 2, c); p.glow(13, y + 3, 1, 1, c) } })
  add('cables', 48, 18, (p) => { for (const [h, x0, x1, k] of [[12, 2, 46, 0.7], [9, 0, 30, 1], [7, 20, 48, 1.3]] as const) for (let x = x0; x < x1; x++) { const u = (x - x0) / (x1 - x0), y = Math.round(16 - Math.sin(u * 3.14) * h); p.px(x, y - 1, 1, 4, INK); p.px(x, y, 1, 2, [92, 88, 118], k); p.px(x, y, 1, 1, [140, 134, 168], k) } })
}
