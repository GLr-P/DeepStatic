// The HUD's look: plates, buttons and stripes drawn with the scene's colours, handed to style.css as variables.
import { CONC, CYAN, DARK, INK, rng, STEEL, YEL, type RGB } from './art'
import { buildFont } from './font'

const SCALE = 4 // two image pixels per screen pixel, two screen pixels per art pixel

/** Draw w x h art pixels, enlarged, as a CSS image. */
function image(w: number, h: number, at: (x: number, y: number) => [RGB, number] | null) {
  const c = document.createElement('canvas')
  c.width = w * SCALE; c.height = h * SCALE
  const g = c.getContext('2d')!
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const q = at(x, y)
    if (!q) continue
    g.fillStyle = `rgb(${q[0].map((v) => Math.max(0, Math.min(255, Math.round(v * q[1])))).join()})`
    g.fillRect(x * SCALE, y * SCALE, SCALE, SCALE)
  }
  return `url(${c.toDataURL()})`
}

const N = 34
const SCREEN: RGB = [25, 26, 33]
/** A concrete frame, bolted at the corners, around a dark screen. Slices at 5. */
function plate(seed: number, rim: RGB = INK) {
  const r = rng(seed)
  return image(N, N, (x, y) => {
    const X = N - 1 - x, Y = N - 1 - y, d = Math.min(x, y, X, Y), n = r()
    if (d === 0) return Math.min(x, X) + Math.min(y, Y) === 0 ? null : [INK, 1]
    if (d < 3) {
      if (Math.min(x, X) === 2 && Math.min(y, Y) === 2) return [INK, 1.6]
      const edge = y === 1 ? 1.28 : Y === 1 ? 0.62 : x === 1 ? 1.1 : X === 1 ? 0.7 : Y === 2 ? 0.74 : 0.88
      return [CONC, edge * (0.93 + n * 0.12) * (n > 0.94 ? 0.7 : 1)]
    }
    if (d === 3) return [rim, 1]
    return [SCREEN, (y === 4 ? 0.7 : 1) * (0.94 + n * 0.12)]
  })
}
/** A raised slab to press, lit from above. Slices at 4. */
function slab(c: RGB, seed: number) {
  const r = rng(seed)
  return image(N, N, (x, y) => {
    const X = N - 1 - x, Y = N - 1 - y, d = Math.min(x, y, X, Y), n = r()
    if (d === 0) return Math.min(x, X) + Math.min(y, Y) === 0 ? null : [INK, 1]
    return [c, (y === 1 ? 1.45 : Y < 3 ? 0.58 : x === 1 ? 1.15 : X === 1 ? 0.75 : 1) * (0.95 + n * 0.1)]
  })
}

/** The bottom bar's icons, bent from neon tube. The page colours them. */
const NAV: Record<string, string> = {
  hero: '....###......|...#####.....|...#.#.#...#.|...#####..#..|....###..#...|..#######....|.#.#####.#...|.#.#####.....|...#####.....|...##.##.....|...##.##.....|...##.##.....|..###.###....',
  friends: '..###........|.#...#..##...|.#...#.#..#..|.#...#.#..#..|..###...##...|.............|.#####.####..|#.....#....#.|#.....#....#.|#.....#....#.|#.....#....#.|#######.####.|.............',
  settings: '.....###.....|.##..#.#..##.|.#.##...##.#.|..#.......#..|..#..###..#..|##..#...#..##|#...#...#...#|##..#...#..##|..#..###..#..|..#.......#..|.#.##...##.#.|.##..#.#..##.|.....###.....',
  upgrades: '...#..#..#...|...#..#..#...|.###########.|##.........##|.#....#....#.|.#....#....#.|##..#####..##|.#....#....#.|.#....#....#.|##.........##|.###########.|...#..#..#...|...#..#..#...',
  resources: '....#####....|...#.....#...|..#.......#..|..#########..|.............|.####...####.|#....#.#....#|#....#.#....#|######.######|.............|.............|#############|.............',
  skills: '.....###.....|.....#.#.....|.....###.....|......#......|..#########..|..#...#...#..|.###..#..###.|.#.#..#..#.#.|.###..#..###.|..#..###..#..|..#..#.#..#..|.###.###.###.|.###.....###.',
  research: '...#######...|.....#.#.....|.....#.#.....|.....#.#.....|....#...#....|....#...#....|...#.....#...|..#..#....#..|..#.....#.#..|.#.#######.#.|.#..#####..#.|#...........#|#############',
  raid: '##.........##|#.#.......#.#|.#.#.....#.#.|..#.#...#.#..|...#.#.#.#...|....#.#.#....|.....#.#.....|....#.#.#....|.#.#.#.#.#.#.|..##.....##..|..##.....##..|##..#...#..##|##.........##',
  levels: '......#......|.....###.....|....##.##....|...##...##...|..##.....##..|.##...#...##.|.....###.....|....##.##....|...##...##...|..##.....##..|.##.......##.|.............|#############',
  dev: '.###.....###.|#...#...#...#|#.#.#...#.#.#|#...#...#...#|.#.#######.#.|..#.......#..|..#.#...#.#..|..#.......#..|..#..###..#..|..#.......#..|..#########..|.............|.............',
  stats: '..........###|..........#.#|..........#.#|.....###..#.#|.....#.#..#.#|.....#.#..#.#|.....#.#..#.#|###..#.#..#.#|#.#..#.#..#.#|#.#..#.#..#.#|###..###..###|.............|#############',
  all: '......#......|.....#.#.....|....#...#....|...#.....#...|..#.......#..|.#.........#.|#.#.......#.#|..#..###..#..|..#..#.#..#..|..#..#.#..#..|..#..#.#..#..|..#..#.#..#..|..####.####..',
}

import { ICONS } from './icons'
export function dressUi() {
  const set = (k: string, v: string) => document.documentElement.style.setProperty(k, v)
  set('--plate', plate(3))
  set('--plate-neon', plate(3, CYAN))
  set('--slab', slab(DARK, 5))
  set('--slab-off', slab([38, 39, 47], 6))
  set('--slab-green', slab([44, 104, 62], 7))
  set('--slab-bright', slab([86, 190, 108], 8))
  set('--slab-pale', slab([190, 190, 186], 9))
  set('--slab-gold', slab(YEL, 10))
  set('--slab-red', slab([150, 40, 56], 11))
  set('--slab-white', slab([214, 220, 236], 12))
  set('--hazard', image(6, 4, (x, y) => [(x + y) % 6 < 3 ? YEL : INK, y === 0 ? 1.15 : 0.85]))
  set('--groove', image(4, 2, (_, y) => (y ? [STEEL, 0.6] : [INK, 1])))
  for (const [k, art] of Object.entries(NAV)) { const rows = art.split('|'); set(`--nav-${k}`, image(13, 13, (x, y) => (rows[y][x] === '#' ? [[255, 255, 255], 1] : null))) }
  for (const [k, art] of Object.entries(ICONS)) { const rows = art.split('|'); set(`--ic-${k}`, image(11, 11, (x, y) => (rows[y][x] === '.' ? null : [[255, 255, 255], rows[y][x] === '#' ? 1 : 0.62]))) }
  // The page works in the system font too, so a device that refuses this one only looks plainer.
  new FontFace('Deep Static', buildFont()).load().then((f) => { document.fonts.add(f) }, (e) => console.warn('pixel font', e))
}
