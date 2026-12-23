// WebGL2 renderer. Draws the world small (one texel per art pixel), adds glow, then scales it up to the screen.
import { fmt } from './format'
import { buildAtlas, buildCity, GEM_RGB, METAL_RGB, type Spr } from './art'
import * as M from './core/mine'
import * as S from './shaders'

const MAX_SPRITES = 4000
const STRIDE = 14
/** Where the camera may look (world pixels). */
const LIMIT = { x: 1000, top: -420, bottom: 880 }

interface Part { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; c: number[]; glow: number; size: number; puff: boolean; fl?: number }
interface Target { tex: WebGLTexture; fb: WebGLFramebuffer; w: number; h: number }

/** Height of the ground at x (same formula as in the terrain shader). */
export function groundY(x: number) {
  const t = Math.min(1, Math.max(0, x < 0 ? (-x - 915) / 80 : (x - 730) / 170)), a = t * t * (3 - 2 * t)
  return Math.floor(a * (-14 * Math.sin(x * 0.011 + 1) - 9 * Math.sin(x * 0.027 + 2.3) - 3 * Math.sin(x * 0.071)))
}
/** Where each building stands: left edge and size (world pixels). */
export const TAG = { drill: { x: 0, y: -141 }, forge: { x: 165, y: -92 }, jeweler: { x: 276, y: -92 }, armory: { x: 456, y: -98 }, forester: { x: -166, y: -96 }, farm: { x: -484, y: -86 }, butcher: { x: -766, y: -100 }, yard: { x: 650, y: -100 } }
/** Where each count is scraped into its building, and the little menu plate beside it. */
export const PLACE = { forge: { x: 126, w: 78, h: 134 }, jeweler: { x: 232, w: 88, h: 130 }, armory: { x: 404, w: 104, h: 112 }, forester: { x: -214, w: 96, h: 124 }, farm: { x: -520, w: 92, h: 106 }, butcher: { x: -818, w: 104, h: 112 }, yard: { x: 590, w: 120, h: 100 } }
/** Where each building's panel hangs (from its left edge, and its top above the ground): gauge, lamps, count and menu plate. */
const PANEL: Record<M.Building, [number, number]> = { forge: [34, -57], jeweler: [40, -57], armory: [8, -69], forester: [56, -56], farm: [14, -50], butcher: [36, -60], yard: [22, -27] }
export const MARK = { drill: { x: -84, y: -20, bx: -50, by: -27 }, ...Object.fromEntries((Object.entries(PANEL) as [M.Building, [number, number]][]).map(([b, [X, Y]]) => [b, { x: PLACE[b].x + X + 3, y: Y + 11, bx: PLACE[b].x + X + 26, by: Y + 12 }])) } as Record<M.Place, { x: number; y: number; bx: number; by: number }>
/** The rooms below, and the beacon: left edge, floor (or ground) and size. The lift runs from the control house down past them. */
export const WORK_AT: Record<M.Hot, { x: number; y: number; w: number; h: number; hot: [number, number] }> = {
  forge: { x: PLACE.forge.x + 34, y: 0, w: 48, h: 36, hot: [43, -10] }, jeweler: { x: PLACE.jeweler.x + 28, y: 0, w: 56, h: 38, hot: [67, -18] }, armory: { x: PLACE.armory.x + 58, y: 0, w: 44, h: 46, hot: [87, -18] },
}
export const ROOM_AT: Record<M.Room, { x: number; y: number; w: number; h: number }> = { pool: { x: 62, y: 152, w: 150, h: 72 }, crew: { x: -204, y: 152, w: 124, h: 56 }, lab: { x: 12, y: 250, w: 130, h: 64 }, trade: { x: -212, y: 346, w: 132, h: 62 }, beacon: { x: 764, y: 1, w: 72, h: 150 }, town: { x: -526, y: 748, w: 440, h: 100 } }
/** The cave town: left edge and width of the square and each house, from the lift outward. */
const HOUSE_AT: [string, number][] = [['house0', -206], ['house1', -246], ['house2', -316], ['house3', -384], ['house4', -424], ['house5', -524]]
const SQUARE = -146
/** Where in the great cave each zone is fought (world x of arena spot 0), its colour over the ground, its light, and the light of its tear. */
const ZONE_LOOK: { x: number; tint: number[]; c: number[]; tear: number[] }[] = [
  { x: 60, tint: [1, 1, 1, 0], c: [1, 0.3, 0.85], tear: [1, 0.3, 0.8] },
  { x: -800, tint: [0.35, 1.5, 1.35, 0.72], c: [0.2, 1, 0.8], tear: [0.35, 1, 0.8] },
  { x: 690, tint: [1.25, 0.95, 0.66, 0.85], c: [0.95, 0.62, 0.32], tear: [1.1, 0.5, 0.15] },
  { x: 370, tint: [1.5, 1.52, 1.72, 0.85], c: [0.95, 0.95, 1.15], tear: [1, 1, 1.1] },
  { x: 480, tint: [1.15, 0.95, 0.72, 0.6], c: [0.9, 0.62, 0.3], tear: [1, 0.3, 0.8] },
  { x: -880, tint: [1.3, 1.05, 0.5, 0.75], c: [1, 0.66, 0.25], tear: [1.1, 0.6, 0.15] },
  { x: 50, tint: [0.7, 0.78, 1.05, 0.8], c: [0.5, 0.6, 1.1], tear: [1.1, 0.25, 0.22] },
  { x: 180, tint: [0.98, 0.82, 0.86, 0.85], c: [0.8, 0.66, 0.9], tear: [0.5, 0.6, 1.2] },
  { x: -840, tint: [0.42, 0.4, 0.55, 0.9], c: [0.8, 0.75, 1.1], tear: [1.1, 1.1, 1.2] },
]
const LIFT = { x: -81, floors: { crew: 146, lab: 244, trade: 340 } as Record<string, number> }
/** The buildings left of the drill, going outward, and the stretch each one covers. */
const WEST: [M.Building, number, number][] = [['forester', -318, -104], ['farm', -592, -316], ['butcher', -894, -606]]
/** Each building's neon. */
const NEON = { drill: [0.26, 0.86, 1], forge: [1, 0.42, 0.12], jeweler: [1, 0.26, 0.78], armory: [0.24, 1, 0.6], violet: [0.55, 0.36, 1], forester: [0.6, 1, 0.24], farm: [0.38, 0.52, 1], butcher: [1, 0.2, 0.26], yard: [1, 0.72, 0.25] }
const METAL = METAL_RGB.map((c) => c.map((v) => v / 255))
/** Where each building's level mast stands: on the roofline. */
const MAST: Record<M.Place, [number, number]> = { drill: [-84, -41], forge: [PLACE.forge.x + 75, -62], jeweler: [PLACE.jeweler.x + 66, -110], armory: [PLACE.armory.x + 84, -78], forester: [PLACE.forester.x + 77, -123], farm: [PLACE.farm.x + 56, -62], butcher: [PLACE.butcher.x + 72, -63], yard: [PLACE.yard.x + 50, -64] }
const rand = (a: number, b: number) => a + Math.random() * (b - a)
/** Colours of the bits each kind of Static breaks into, and of the loot orbs. */
const BITS: Record<M.FoeKind, number[][]> = { tick: [[0.55, 1, 0.35], [0.3, 0.2, 0.4]], husk: [[0.6, 0.35, 0.22], [1, 0.6, 0.2]], flick: [[0.9, 0.9, 1], [1, 0.3, 0.8]], choir: [[0.35, 0.95, 1.1], [0.85, 0.88, 0.88]], lattice: [[1, 0.55, 0.2], [0.6, 0.36, 0.24]], signal: [[1, 1, 1], [1, 0.3, 0.8]], mote: [[1, 0.3, 0.8], [1, 0.6, 0.9]], shard: [[0.35, 0.95, 1.1], [0.32, 0.2, 0.42]], wisp: [[0.35, 0.95, 1.1], [1, 0.3, 0.8]], murmur: [[1, 0.3, 0.8], [0.35, 0.95, 1.1], [0.3, 0.18, 0.4]],
  spore: [[1, 0.68, 0.3], [0.6, 0.36, 0.2]], cart: [[1, 0.75, 0.35], [0.5, 0.36, 0.3]], page: [[0.88, 0.82, 0.68], [0.6, 0.68, 1.1]], hound: [[1, 0.3, 0.8], [0.35, 0.95, 1.1], [0.25, 0.17, 0.34]], bloom: [[1, 0.68, 0.3], [0.75, 0.28, 0.36]],
  conductor: [[1, 0.3, 0.26], [0.3, 0.36, 0.6], [1, 0.8, 0.35]], double: [[0.6, 0.72, 1.1], [0.2, 0.2, 0.3], [1, 1, 1]], source: [[1, 1, 1], [0.7, 0.95, 0.35], [1, 0.85, 0.35], [1, 0.5, 0.25], [0.5, 0.8, 1.1]] }
const ORB_C: Record<M.OrbKind, number[]> = { cash: [1, 0.82, 0.3], gems: [0.35, 0.95, 1.1], static: [0.85, 0.65, 1.2], core: [1, 0.35, 0.9], gear: [1, 1, 1], trophy: [1.1, 0.8, 0.35] }
/** Colour of each loot tier (0 to 1), and how it tints the hero's gear. The Static tier flickers instead. */
export const TIER_C: number[][] = [[0.75, 0.76, 0.8], [0.42, 0.9, 0.48], [0.32, 0.7, 1.1], [0.72, 0.5, 1.15], [1.15, 0.68, 0.2], [1.1, 0.35, 0.85]]
/** Tint for a slot's look. The Static's own gear keeps most of its violet. */
export const tintOf = (w: number) => (TINT[w % 10] ?? TINT[0]).map((v) => (w >= 10 ? 1 + (v - 1) * 0.3 : v))
/** What a slot shows: its tier, plus 10 for gear salvaged from the Static, which has its own colours. */
export const look = (i?: M.Item) => (i ? i.tier + (i.base >= M.DROP_BASE && i.base < M.LEGEND_BASE ? 10 : 0) : -1)
const TINT: number[][] = [[1, 1, 1], [0.85, 1.12, 0.88], [0.75, 0.95, 1.25], [1.02, 0.82, 1.28], [1.28, 1.02, 0.66], [1.2, 0.8, 1.2]]

/** Colour of each harm: rot, shock, heat, cold. */
export const HARM_C: Record<M.Ward, number[]> = { rot: [0.67, 0.95, 0.35], shock: [1.1, 0.9, 0.35], heat: [1.1, 0.5, 0.22], cold: [0.5, 0.8, 1.15] }

export class Renderer {
  readonly atlas = buildAtlas()
  cam = { x: 0, y: 40, zoom: 2 }
  /** Neon strength by building: full in focus, dimmed when it runs slowly. Eased so a switch fades over. */
  private dim: Record<M.Place, number> = { drill: 1, forge: 1, jeweler: 1, armory: 1, forester: 1, farm: 1, butcher: 1, yard: 1 }
  private want = { x: 0, y: 40, zoom: 2 }
  private gl: WebGL2RenderingContext
  private prog: Record<string, { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }> = {}
  private tex: Record<string, WebGLTexture> = {}
  private rt: Record<string, Target> = {}
  private vbo: WebGLBuffer
  private vao: WebGLVertexArrayObject
  private empty: WebGLVertexArrayObject
  private data = new Float32Array(MAX_SPRITES * STRIDE)
  private n = 0
  private lights: number[][] = []
  private parts: Part[] = []
  private props: { s: string; x: number; y: number; flip: boolean; until?: M.Building | 'beacon'; after?: M.Building }[] = []
  private ash: { x: number; y: number; v: number; p: number }[] = []
  private t = 0
  private dpr = 1
  private sparkT = 0
  private smokeT = 0
  private shake = 0
  /** From the settings: hold the camera still, leave out the flashes in raids. */
  calm = { shake: false, flash: false }
  private kick = 0
  private beat = 0
  private spin = 0
  private lift = 0
  /** Static ore on its way up the shaft (depths), and how long the hauler has been on its trip. */
  private rising: number[] = []
  private haul = 9
  private touched = false
  /** How far each building has risen, 0 to 1. */
  private risen = { forge: 1, jeweler: 1, armory: 1, forester: 1, farm: 1, butcher: 1, yard: 1 }
  private built = { forge: false, jeweler: false, armory: false, forester: false, farm: false, butcher: false, yard: false }
  private w = 1
  private h = 1

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL2 is not available')
    this.gl = gl
    gl.disable(gl.DEPTH_TEST)
    this.empty = gl.createVertexArray()!
    // start them all before asking about any, so the browser compiles them side by side
    const ready = ([
      ['air', S.FULL_VS, S.AIR_FS], ...S.GROUND_STEPS.map((fs, i) => ['ground' + i, S.FULL_VS, fs]), ['slope', S.FULL_VS, S.SLOPE_FS],
      ['scene', S.FULL_VS, S.SCENE_FS], ['sprite', S.SPRITE_VS, S.SPRITE_FS], ['blur', S.FULL_VS, S.BLUR_FS], ['final', S.FULL_VS, S.FINAL_FS],
    ] as [string, string, string][]).map(([name, vs, fs]) => this.program(name, vs, fs))
    for (const done of ready) done()
    this.tex.atlas = this.upload(this.atlas.canvas)
    for (const k of [0, 1, 2] as const) this.tex['city' + k] = this.upload(buildCity(k))
    this.bake()
    this.vao = gl.createVertexArray()!
    this.vbo = gl.createBuffer()!
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo)
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW)
    ;[4, 4, 4, 2].reduce((off, size, i) => {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, off * 4)
      gl.vertexAttribDivisor(i, 1)
      return off + size
    }, 0)
    this.scatter()
    for (let i = 0; i < 90; i++) this.ash.push({ x: Math.random(), y: Math.random(), v: rand(4, 11), p: rand(0, 6) })
    canvas.addEventListener('webglcontextrestored', () => location.reload())
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault())
  }

  // ---------------------------------------------------------------- setup
  /** Starts compiling; call the result to finish. */
  private program(name: string, vs: string, fs: string) {
    const gl = this.gl, p = gl.createProgram()!
    const shaders = ([[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const).map(([type, src]) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s)
      return s
    })
    gl.linkProgram(p)
    return () => {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name}: ${shaders.map((s) => gl.getShaderInfoLog(s)).join(' ')} ${gl.getProgramInfoLog(p)}`)
      const cache = new Map<string, WebGLUniformLocation | null>()
      this.prog[name] = { p, u: (n) => { if (!cache.has(n)) cache.set(n, gl.getUniformLocation(p, n)); return cache.get(n)! } }
    }
  }
  private newTex(filter: number) {
    const gl = this.gl, t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    return t
  }
  private upload(c: HTMLCanvasElement) {
    const gl = this.gl, t = this.newTex(gl.NEAREST)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)
    return t
  }
  private target(name: string, w: number, h: number) {
    const gl = this.gl, old = this.rt[name]
    if (old && old.w === w && old.h === h) return
    if (old) { gl.deleteTexture(old.tex); gl.deleteFramebuffer(old.fb) }
    const tex = this.newTex(gl.LINEAR), fb = gl.createFramebuffer()!
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    this.rt[name] = { tex, fb, w, h }
  }
  private hollow = new Uint8Array(0)
  private bake() {
    const gl = this.gl, { w, h } = S.TERRAIN, aw = w / S.AIR, ah = h / S.AIR, extra: WebGLTexture[] = [], fbs: WebGLFramebuffer[] = []
    gl.bindVertexArray(this.empty)
    const pass = (prog: string, outs: number, input: Record<string, WebGLTexture>, W = w, H = h) => {
      const fb = gl.createFramebuffer()!, { p, u } = this.prog[prog]
      fbs.push(fb)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
      const made = Array.from({ length: outs }, (_, i) => {
        const t = this.newTex(gl.NEAREST)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)
        return t
      })
      gl.drawBuffers(made.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
      gl.viewport(0, 0, W, H)
      gl.useProgram(p)
      Object.entries(input).forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u(n), i) })
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      return made
    }
    const read = (W: number, H: number) => { const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px }
    // how far each spot is from the nearest cave: one sweep down, one sweep up
    extra.push(...pass('air', 1, {}, aw, ah))
    const map = read(aw, ah), far = new Float32Array(aw * ah).map((_, i) => (map[i * 4] ? 0 : 1e3)), D = Math.SQRT2
    const sweep = (i: number, x: number, y: number, s: number) => {
      const up = y - s >= 0 && y - s < ah, near = (dx: number, dy: number, c: number) => { if (x + dx >= 0 && x + dx < aw) far[i] = Math.min(far[i], far[i + dx + dy * aw] + c) }
      near(-s, 0, 1)
      if (up) { near(0, -s, 1); near(-1, -s, D); near(1, -s, D) }
    }
    for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) sweep(y * aw + x, x, y, 1)
    for (let y = ah - 1; y >= 0; y--) for (let x = aw - 1; x >= 0; x--) sweep(y * aw + x, x, y, -1)
    far.forEach((v, i) => { map[i * 4] = Math.min(255, v * S.AIR) })
    gl.activeTexture(gl.TEXTURE0)
    const uAir = this.newTex(gl.NEAREST)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, aw, ah, 0, gl.RGBA, gl.UNSIGNED_BYTE, map)
    extra.push(uAir)
    let [uC, uH] = [uAir, uAir]
    S.GROUND_STEPS.forEach((_, i) => { [uC, uH] = pass('ground' + i, 2, { uAir, uC, uH }); extra.push(uC, uH) })
    this.tex.ground = uC
    ;[this.tex.normal] = pass('slope', 1, { uH })
    // remember where the open air is, so gems can stay in solid rock
    const px = read(w, h)
    this.hollow = new Uint8Array(w * h)
    for (let i = 0; i < this.hollow.length; i++) this.hollow[i] = px[i * 4 + 2]
    for (const fb of fbs) gl.deleteFramebuffer(fb)
    for (const t of extra) if (t !== uC) gl.deleteTexture(t)
  }
  /** True when this exact spot is open air. */
  open(x: number, y: number) {
    const { w, h } = S.TERRAIN, u = Math.round(x - S.TERRAIN.x), v = Math.round(y - S.TERRAIN.y)
    return u >= 0 && v >= 0 && u < w && v < h && this.hollow[v * w + u] > 0
  }
  /** True when there is only rock within a gem's reach of this spot. */
  solid = (x: number, y: number) => {
    for (const q of [ROOM_AT.pool, ROOM_AT.crew, ROOM_AT.lab, ROOM_AT.trade]) if (x > q.x - 20 && x < q.x + q.w + 20 && y > q.y - q.h - 20 && y < q.y + 20) return false
    if (x > -100 && x < -20 && y < 360) return false // the lift and the tunnel to the lab
    const { w, h } = S.TERRAIN, r = 18
    for (let j = -r; j <= r; j += 3) for (let i = -r; i <= r; i += 3) {
      const u = Math.round(x + i - S.TERRAIN.x), v = Math.round(y + j - S.TERRAIN.y)
      if (u < 0 || v < 0 || u >= w || v >= h || this.hollow[v * w + u]) return false
    }
    return true
  }
  /** Trees, ruins, lamps and grass along the surface. */
  private scatter() {
    let seed = 5
    const r = () => { const v = Math.sin(seed++ * 127.1) * 43758.5453; return v - Math.floor(v) }
    const put = (s: string, x: number, until?: M.Building | 'beacon', after?: M.Building) => {
      const q = this.atlas.s[s]
      const low = Math.max(groundY(x - q.w * 0.35), groundY(x), groundY(x + q.w * 0.35))
      this.props.push({ s, x: Math.round(x - q.w / 2), y: low - q.h + 2, flip: r() > 0.5, until, after })
    }
    for (const dir of [-1, 1]) for (let x = dir < 0 ? 935 : 856; x < 1010; x += 30 + r() * 54) {
      const k = r()
      put(k < 0.36 ? 'tree' + Math.floor(r() * 4) : k < 0.46 ? 'ruin0' : k < 0.56 ? 'ruin1' : k < 0.68 ? 'slab' : k < 0.94 ? 'rock' + Math.floor(r() * 3) : 'sign', x * dir)
    }
    // ruins and dead trees on the left, cleared as each building's place is marked out
    for (const [s, x] of [['sign', -124], ['tree1', -146], ['rock0', -134], ['ruin1', -200], ['tree2', -256], ['rock2', -296]] as const) put(s, x, 'forester')
    for (const [s, x] of [['slab', -340], ['tree0', -380], ['ruin0', -440], ['rock1', -500], ['tree3', -560]] as const) put(s, x, 'farm')
    for (const [s, x] of [['rock2', -640], ['tree2', -680], ['ruin1', -730], ['slab', -790], ['tree1', -840], ['sign', -870]] as const) put(s, x, 'butcher')
    for (const [s, x] of [['ruin0', 768], ['rock0', 796], ['tree2', 822], ['slab', 846]] as const) put(s, x, 'beacon')
    for (const x of [-106, 104, 218, 386, -600, 572, -940, 900]) put('lamp', x)
    // the town's clutter: always there by the rig, the rest once its building stands
    for (const [s, x, after] of [['crates', 92], ['barrel', 116], ['pipes', 66], ['barrel', 208, 'forge'], ['cone', 222, 'forge'], ['pole', 362, 'jeweler'], ['bench', 376, 'jeweler'],
      ['vending', 340, 'jeweler'], ['dumpster', 530, 'armory'], ['barrel', 548, 'armory'], ['crates', 566, 'armory'], ['pole', 580, 'armory'], ['bench', 722, 'yard'], ['barrel', 736, 'yard'], ['cone', 744, 'yard'],
      ['pole', -318, 'farm'], ['crates', -578, 'farm'], ['barrel', -588, 'farm'], ['dumpster', -884, 'butcher'], ['pole', -915, 'butcher'], ['cone', -870, 'butcher']] as [string, number, M.Building?][]) put(s, x, undefined, after)
    for (let x = -1010; x < 1010; x += 5 + r() * 16) if (Math.abs(x) > 60) this.props.push({ s: 'grass' + Math.floor(r() * 3), x: Math.round(x), y: groundY(x + 4) - 6, flip: r() > 0.5 })
  }

  // ---------------------------------------------------------------- camera
  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    this.w = window.innerWidth; this.h = window.innerHeight
    this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr)
    if (!this.touched) this.home(true)
    this.clamp(this.want); this.clamp(this.cam)
  }
  private range() {
    const min = Math.max(1 / this.dpr, this.w / (LIMIT.x * 2), this.h / (LIMIT.bottom - LIMIT.top))
    return { min, max: Math.max(6, min) }
  }
  private clamp(c: { x: number; y: number; zoom: number }) {
    const { min, max } = this.range()
    c.zoom = Math.min(max, Math.max(min, c.zoom))
    const hw = this.w / 2 / c.zoom, hh = this.h / 2 / c.zoom
    c.x = Math.min(LIMIT.x - hw, Math.max(-LIMIT.x + hw, c.x))
    c.y = Math.min(LIMIT.bottom - hh, Math.max(LIMIT.top + hh, c.y))
  }
  /** Tell the camera what exists, so the home view can include it. */
  setBuilt(m: M.Mine) { this.built = { ...m.seen }; this.rooms = { ...m.dug } }
  private rooms: Partial<Record<M.Room, boolean>> = {}
  /** A building can now be built: its outline flickers on, and the home view makes room for it. */
  announce(b: M.Building, m: M.Mine) {
    this.setBuilt(m)
    const p = PLACE[b]
    for (let i = 0; i < 40; i++) this.part({ x: p.x + rand(0, p.w), y: rand(-p.h, 0), vx: rand(-6, 6), vy: rand(-20, -4), g: 0, c: [0.4, 1, 1.15], glow: 0.7, life: rand(0.5, 1.6) })
    if (!this.touched && !this.narrow && p.x > 0) this.home()
  }
  private get right() { return this.built.yard ? 714 : this.built.armory ? 578 : this.built.jeweler ? 386 : this.built.forge ? 218 : 107 }
  /** True when the drill and the shops don't fit on screen together (phones). */
  get narrow() { return this.right > 107 && this.w / (this.right + 107) < 1.5 }
  get atDrill() { return Math.abs(this.want.x) < 60 }
  /** Back to the drill, sized so the tower and a good stretch of shaft fit, plus the shops when there's room. */
  home(now = false) {
    const r = this.narrow ? 107 : this.right
    this.want = { x: (r - 107) / 2, y: 20, zoom: Math.min(this.h / 390, this.w / (r + 107)) }
    this.clamp(this.want)
    if (now) this.cam = { ...this.want }
  }
  /** The shops, close up: the forge and jeweler, or the weaponsmith. */
  town(b?: M.Building) {
    const west = WEST.find((q) => q[0] === b)
    this.look(...(west ? [west[1], west[2]] as const : b === 'armory' ? [396, 578] as const : b === 'yard' ? [584, 716] as const : [118, this.built.jeweler ? 386 : 218] as const))
  }
  /** Frame the street between two points. */
  private look(l: number, r: number) {
    this.want = { x: (l + r) / 2, y: -38, zoom: Math.min(this.h / 300, this.w / (r - l + 6)) }
    this.clamp(this.want)
  }
  /** Bring one spot into the middle, close enough to tap. */
  peek(x: number, y: number) { this.touched = true; this.want = { x, y, zoom: Math.max(this.want.zoom, 1.6) }; this.clamp(this.want) }
  /** Which metal the piece in the shaft at this place is: a fixed shuffle of the mix. The pieces climb one place a turn. */
  private lifts = 0
  private oreAt(k: number, m: M.Mine): number {
    let r = (((k + this.lifts) * 0.618034) % 1 + 1) % 1, i = 0
    const p = M.chances(m)
    while (i < m.veins - 1 && (r -= p[i]) >= 0) i++
    return i
  }
  /** The places worth a look: drill (and shops), then on small screens each shop, then the left side. */
  nextStop() {
    const left = WEST.filter((q) => this.built[q[0]])
    const stops = [() => this.home(), ...(this.narrow ? [() => this.town(), ...(this.built.armory ? [() => this.town('armory')] : []), ...(this.built.yard ? [() => this.town('yard')] : [])] : []),
      ...(this.rooms.beacon ? [() => this.lookAt('beacon')] : []), ...(this.rooms.pool && !this.rooms.crew ? [() => this.lookAt('pool')] : []), ...left.map((q) => () => this.town(q[0])), ...(this.rooms.crew ? [() => this.lookAt('below')] : []), ...(this.rooms.town ? [() => this.lookAt('town')] : [])]
    const now = this.want, at = stops.findIndex((go) => { go(); return Math.hypot(this.want.x - now.x, this.want.y - now.y) < 12 && Math.abs(this.want.zoom / now.zoom - 1) < 0.1 })
    const next = (at + 1) % stops.length
    this.touched = next > 0 // so a resize keeps this view
    stops[next]()
  }
  /** A new building climbs out of the ground. */
  raise(b: M.Building) {
    this.risen[b] = 0
    this.shake = 1
    const p = PLACE[b]
    for (let i = 0; i < 60; i++) this.part({ x: p.x + rand(0, p.w), y: rand(-6, 0), vx: rand(-40, 40), vy: rand(-90, -10), c: [0.55, 0.52, 0.5], life: rand(0.5, 1.4), size: Math.random() < 0.4 ? 2 : 1 })
    for (let i = 0; i < 14; i++) this.part({ x: p.x + rand(0, p.w), y: rand(-10, 0), vx: rand(-14, 14), vy: rand(-14, -4), g: 0, puff: true, c: [0.9, 0.86, 0.84], life: rand(1, 2.2) })
  }
  /** Whether this spot is on the drill: tower, base or shaft. */
  onDrill(x: number, y: number, slack = 0) {
    const ax = Math.abs(x) - slack
    return (y > -138 && y <= 4 && ax < (y > -14 ? 58 : 38)) || (y > 0 && ax < 13)
  }
  /** The drill spins up for a moment, throwing sparks where it was hit. */
  bite(at: number) {
    const y = Math.max(-6, at)
    this.kick = 1
    this.shake = Math.max(this.shake, 0.3)
    this.sparks(rand(-5, 5), y, [1, 0.72, 0.28], 9)
    for (let i = 0; i < 4; i++) this.part({ x: rand(-8, 8), y, vx: rand(-50, 50), vy: rand(-80, -30), c: Math.random() < 0.5 ? [1, 0.78, 0.3] : [0.5, 0.46, 0.43], life: rand(0.4, 0.8), size: 2 })
  }
  /** A piece of static ore comes up the shaft. */
  strike() { this.rising.push(Math.min(LIMIT.bottom, Math.max(150, this.cam.y + this.h / 2 / this.cam.zoom + 10))) }
  /** The hauler comes for a load of ore. */
  callHauler() { if (this.haul > 2.8) this.haul = 0 }
  /** A tap on a workplace: sparks fly where the heat is. */
  stoke(at: M.Hot) {
    const [x, y] = WORK_AT[at].hot, X = PLACE[at].x + x
    this.sparks(X, y, at === 'forge' ? [1.2, 0.6, 0.2] : at === 'jeweler' ? [1.2, 0.7, 0.5] : NEON.armory, 16)
    this.shake = Math.max(this.shake, 0.15)
    return { x: X, y }
  }
  sparks(x: number, y: number, c: number[], n: number) {
    for (let i = 0; i < n; i++) this.part({ x, y, vx: rand(-55, 55), vy: rand(-85, -15), c, glow: 0.9, life: rand(0.2, 0.7) })
  }
  pan(dx: number, dy: number) {
    this.touched = true
    this.want.x -= dx / this.want.zoom; this.want.y -= dy / this.want.zoom
    this.clamp(this.want)
    this.cam.x = this.want.x; this.cam.y = this.want.y
  }
  /** Zoom by a factor, keeping the point under the cursor in place. */
  zoomAt(k: number, sx = this.w / 2, sy = this.h / 2, now = false) {
    this.touched = true
    const o = this.want, ox = sx - this.w / 2, oy = sy - this.h / 2
    const wx = o.x + ox / o.zoom, wy = o.y + oy / o.zoom
    o.zoom *= k
    const r = this.range(); o.zoom = Math.min(r.max, Math.max(r.min, o.zoom))
    o.x = wx - ox / o.zoom; o.y = wy - oy / o.zoom
    this.clamp(o)
    if (now) this.cam = { ...o }
  }
  toWorld(sx: number, sy: number) { return { x: this.cam.x + (sx - this.w / 2) / this.cam.zoom, y: this.cam.y + (sy - this.h / 2) / this.cam.zoom } }
  toScreen(x: number, y: number) { return { x: (x - this.cam.x) * this.cam.zoom + this.w / 2, y: (y - this.cam.y) * this.cam.zoom + this.h / 2 } }

  // ---------------------------------------------------------------- effects
  private part(p: Partial<Part> & { x: number; y: number }) {
    if (this.parts.length > (this.raid ? 1100 : 500)) this.parts.shift()
    const life = p.life ?? 0.6
    this.parts.push({ vx: 0, vy: 0, g: 160, c: [1, 1, 1], glow: 0, size: 1, puff: false, max: life, ...p, life })
  }
  burst(x: number, y: number, kind: number) {
    const c = GEM_RGB[kind].map((v) => v / 255)
    for (let i = 0; i < 46; i++) { const a = rand(0, 6.283), v = rand(20, 130); this.part({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 25, c: Math.random() < 0.25 ? [1, 1, 1] : c, glow: 0.9, life: rand(0.35, 0.95), size: Math.random() < 0.3 ? 2 : 1 }) }
    this.shake = 1
  }
  /** Rock cracks open where a gem appears. */
  reveal(x: number, y: number, kind: number) {
    for (let i = 0; i < 18; i++) this.part({ x: x + rand(-6, 6), y: y + rand(-6, 6), vx: rand(-45, 45), vy: rand(-60, 10), c: [0.5, 0.48, 0.47], life: rand(0.4, 0.9), size: Math.random() < 0.4 ? 2 : 1 })
    const c = GEM_RGB[kind].map((v) => v / 255)
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; this.part({ x, y, vx: Math.cos(a) * 55, vy: Math.sin(a) * 55, g: 0, c, glow: 0.8, life: 0.45 }) }
  }

  // ---------------------------------------------------------------- frame
  private spr(name: string, x: number, y: number, o: { flip?: boolean; tint?: number[]; glow?: number; em?: number; a?: number; w?: number; h?: number; sy?: number; sh?: number } = {}) {
    if (this.n >= MAX_SPRITES) return
    const s: Spr = this.atlas.s[name], w = o.w ?? s.w, h = o.h ?? o.sh ?? s.h, d = this.data
    let i = this.n++ * STRIDE
    d[i++] = Math.round(x); d[i++] = Math.round(y); d[i++] = w; d[i++] = h
    d[i++] = o.flip ? s.x + s.w : s.x; d[i++] = s.y + (o.sy ?? 0); d[i++] = o.flip ? -s.w : s.w; d[i++] = o.sh ?? s.h
    const t = o.tint
    d[i++] = t ? t[0] : 1; d[i++] = t ? t[1] : 1; d[i++] = t ? t[2] : 1; d[i++] = o.em ?? 0.6
    d[i++] = o.glow ?? 0; d[i++] = o.a ?? 1
  }
  private light(x: number, y: number, r: number, c: number[], k = 1) { this.lights.push([x, y, r, c[0] * k, c[1] * k, c[2] * k]) }

  /** A building's panel: the job gauge and up to two lamps (the count and menu plate go on it in marks()). */
  private panel(b: M.Building, k: number, c: number[], a: 'off' | 'red' | 'amber', z?: 'off' | 'red' | 'amber') {
    const [X, Y] = PANEL[b], x = PLACE[b].x + X
    this.spr('panel' + b, x, Y, { em: 0.15 })
    this.gauge(x + 3, Y + 4, 18, k, c)
    this.lamp(x + 25, Y + 3, a)
    if (z) this.lamp(x + 32, Y + 3, z)
  }
  /** A slot in a wall that fills up as the work gets done. */
  private gauge(x: number, y: number, w: number, k: number, c: number[]) {
    const n = Math.round(w * Math.max(0, Math.min(1, k)))
    if (n) this.spr('dot', x, y, { w: n, h: 3, tint: c.map((v) => v * 0.62), glow: 0.1 })
  }
  /** A small lamp: blinks red when something has run out, amber when there's no room left. */
  private lamp(x: number, y: number, state: 'off' | 'red' | 'amber') {
    const lit = state === 'amber' || (state === 'red' && this.t % 1.4 < 0.95)
    this.spr('lamp' + (lit ? state : 'off'), x, y, { em: 0.2 })
    if (lit) this.light(x + 2, y + 2, 13, state === 'red' ? [1, 0.12, 0.1] : [0.8, 0.45, 0.1], 0.3)
  }
  private walker(name: string, x: number, moving: boolean, left: boolean) {
    this.spr(name + (moving ? 1 + (Math.floor(this.t * 7 + Math.abs(x) * 0.01) % 4) : 0), x - 8, groundY(x) - 22, { flip: left })
  }
  /** Lights up a building's scraped count for a moment. */
  private flash = { drill: 0, forge: 0, jeweler: 0, armory: 0, forester: 0, farm: 0, butcher: 0, yard: 0 }
  ping(b: M.Place) { this.flash[b] = 1 }
  /** Something can be bought here, so the menu plate's dots glow. */
  can = { drill: false, forge: false, jeweler: false, armory: false, forester: false, farm: false, butcher: false, yard: false }
  /** A neon tube and the light it throws. */
  /** A mast on each roof grows a section every 10 levels of the building's skill, with a slow blinking tip. */
  private masts(m: M.Mine) {
    for (const [at, [x, y]] of Object.entries(MAST) as [M.Place, [number, number]][]) {
      if (at !== 'drill' && !m[at]) continue
      const stage = Math.min(9, Math.floor(M.level(m, at) / 10)), h = 2 + 3 * stage
      this.spr('dot', x, y - h, { w: 1, h, tint: [0.2, 0.2, 0.23] })
      for (let i = 1; i <= stage; i++) this.spr('dot', x - 1, y - 3 * i, { w: 3, h: 1, tint: [0.26, 0.26, 0.3] })
      if (!stage) continue
      const c = NEON[at], k = 0.35 + 0.65 * Math.max(0, Math.sin(this.t * 1.3 + x)) * this.dim[at]
      this.spr('dot', x, y - h - 1, { w: 1, h: 1, tint: c.map((v) => v * k + 0.1), glow: 0.4 * k })
      this.light(x, y - h - 1, 16, c, 0.18 * k)
    }
  }
  private tube(x: number, y: number, w: number, h: number, c: number[], k = 1) {
    k *= this.dim[M.BUILDINGS.find((b) => x >= PLACE[b].x - 2 && x <= PLACE[b].x + PLACE[b].w + 2) ?? 'drill']
    this.spr('dot', x, y, { w, h, tint: c.map((v) => v * (0.35 + 0.55 * k) + 0.08), glow: 0.3 * k })
    const n = Math.max(1, Math.round(Math.max(w, h) / 32))
    for (let i = 0; i < n; i++) this.light(x + (w * (i + 0.5)) / n, y + (h * (i + 0.5)) / n, 44, c, (y === 0 ? 0.5 : 0.3) * k) // softer on the pale walls than on the ground
  }
  private scrape(x: number, y: number, icon: string, text: string, glow: number) {
    let i = 0
    for (const ch of [icon, ...text]) {
      const q = this.atlas.s['cut' + ch]
      if (!q) continue
      this.spr('cut' + ch, x, y + (i ? i % 2 : 0), glow > 0.02 ? { glow, tint: [1 + glow * 3, 1 + glow * 3, 1 + glow * 3] } : {})
      x += q.w + (i++ ? 0 : 2)
    }
    return x
  }
  /** A count lit on a building's display, in its own colour; brightens for a moment when it changes. */
  private readout(x: number, y: number, text: string, c: number[], flash: number) {
    for (const ch of text) {
      const q = this.atlas.s['led' + ch]
      if (!q) continue
      this.spr('led' + ch, x, y, { tint: c.map((v) => Math.min(1.6, v * (0.75 + flash))), glow: 0.35 + flash * 0.4 })
      x += q.w + 1
    }
    this.light(x - 6, y + 3, 10, c, 0.12 + flash * 0.2)
  }
  private marks(dt: number, m: M.Mine) {
    for (const b of ['drill', ...M.BUILDINGS] as const) {
      const q = MARK[b], f = (this.flash[b] *= Math.exp(-dt * 4)) * 0.5
      if (b !== 'drill' && (!m[b] || this.risen[b] < 1)) continue
      if (b === 'drill') {
        this.scrape(q.x, q.y - (m.rareFound ? 0 : -4), 'ore', fmt(Math.floor(m.ore.reduce((a, n) => a + n, 0))), 0)
        this.spr('dot', q.x - 3, q.y - (m.rareFound ? 0 : -4) + 1, { w: 2, h: 5, tint: METAL[m.vein].map((v) => v * 0.8), glow: 0.12 })
        if (m.rareFound) this.scrape(q.x, q.y + 9, 'static', fmt(m.rare), f)
      } else this.readout(q.x + 1, q.y, b === 'forge' ? String(m.bars[m.melt]) : b === 'forester' ? String(m.wood) : b === 'farm' ? String(m.crops.reduce((a, n) => a + n, 0)) : b === 'butcher' ? String(m.meat) : b === 'armory' ? String(m.goods.length) : b === 'yard' ? String(M.combatLevel(m)) : fmt(m.gems),
        b === 'forge' ? METAL[m.melt] : NEON[b], f)
      this.spr(this.can[b] ? 'morelit' : 'more', q.bx, q.by, { em: 0.15 })
    }
  }
  /** The worm's body follows the path its head took. */
  private path: { x: number; y: number }[] = []
  private crawler(dt: number, m: M.Mine) {
    const w = m.worm, P = this.path
    if (!w) { P.length = 0; return }
    if (!P.length || Math.hypot(P[0].x - w.x, P[0].y - w.y) > 40) { P.length = 0; for (let i = 0; i < 60; i++) P.push({ x: w.x - Math.cos(w.a) * i, y: w.y - Math.sin(w.a) * i }) }
    while (Math.hypot(P[0].x - w.x, P[0].y - w.y) >= 1) {
      const d = Math.hypot(w.x - P[0].x, w.y - P[0].y)
      P.unshift({ x: P[0].x + (w.x - P[0].x) / d, y: P[0].y + (w.y - P[0].y) / d })
    }
    P.length = Math.min(P.length, 60)
    const t = this.t, N = 9
    for (let i = N; i > 0; i--) {
      const q = P[Math.min(P.length - 1, i * 6)], sway = Math.sin(t * 5 - i * 0.9) * 0.9
      this.spr('worm' + (i > N - 1 ? 3 : i > N - 3 ? 2 : i % 2), q.x - 6 + Math.sin(w.a) * sway, q.y - 6 + Math.cos(w.a) * sway, { em: 0.35 })
    }
    // jaws open and close around the head
    const bite = 0.45 + 0.3 * Math.sin(t * (w.eat ? 16 : 6))
    for (const s of [-1, 1]) for (const r of [6, 7, 8]) this.spr('dot', w.x + Math.cos(w.a + s * bite) * r, w.y + Math.sin(w.a + s * bite) * r, { w: 2, h: 2, tint: [0.75, 0.7, 0.66] })
    this.spr('wormhead', w.x - 6, w.y - 6, { em: 0.5 })
    this.light(w.x, w.y, 44, [0.5, 0.75, 1], 0.7)
    if (Math.random() < dt * (w.eat ? 26 : 9)) this.part({ x: w.x + rand(-6, 6), y: w.y + rand(-6, 6), vx: rand(-14, 14), vy: rand(-22, 4), c: w.eat ? [0.6, 0.9, 1] : [0.45, 0.38, 0.34], glow: w.eat ? 0.6 : 0, life: rand(0.3, 0.8), size: Math.random() < 0.3 ? 2 : 1 })
  }
  /** The street: forge, runner, jeweler, customers (all abstract creatures, no people). */
  private street(dt: number, m: M.Mine) {
    const t = this.t
    for (const b of M.BUILDINGS) {
      const p = PLACE[b]
      if (!m[b] && !M.offered(m, b)) continue
      this.risen[b] = Math.min(1, this.risen[b] + dt / 1.1)
      if (!m[b]) { // the plan, standing where it would go
        const ok = M.canBuild(m, b)
        this.spr(b, p.x, 1 - p.h, { tint: ok ? [0.4, 1, 1.15].map((v) => v * (0.85 + 0.2 * Math.sin(t * 4))) : [0.26, 0.42, 0.5], glow: ok ? 0.22 : 0.03, a: -1 })
        continue
      }
      const k = 1 - Math.pow(1 - this.risen[b], 3), h = Math.max(1, Math.round(p.h * k))
      this.spr(b, p.x, 1 - h, { sh: h })
    }
    if (m.forge && this.risen.forge >= 1) {
      const x = PLACE.forge.x, on = m.smelt >= 0, fl = 0.85 + Math.random() * 0.3
      const hum = on ? 0.9 + 0.1 * Math.sin(t * 7) : 0.45
      this.tube(x, 0, 78, 1, NEON.forge, hum * 0.8)
      this.spr('neonflame', x + 11, -62 + (on && t % 0.5 < 0.25 ? 1 : 0), { tint: [hum, hum, hum], em: 0.6 * hum }); this.light(x + 15, -56, 36, NEON.forge, 0.6 * hum)
      const lit = on ? 1 : 0.85; this.spr('neonforge', x + 37, -100, { em: 0.6, tint: [lit, lit, lit] }); this.light(x + 54, -88, 66, NEON.forge, 1.05 * lit)
      this.spr('fire' + (Math.floor(t * 9) % 3), x + 38, -15 + (on ? 0 : 5), { h: on ? 11 : 6, em: on ? 0.8 : 0.4 })
      this.light(x + 43, -12, on ? 66 : 40, [1.5, 0.66, 0.2], (on ? 0.42 : 0.28) * fl)
      this.light(x + 15, -22, 30, [1.2, 0.65, 0.25], 0.14)
      // the smith's own iron floats over, presses the hot metal, kneads it a little and lifts again
      const heat = m.heat.forge
      this.beat += dt * 0.55 * M.heatSpeed(m, 'forge')
      if (on && heat > 0) { this.light(x + 43, -14, 60 + 50 * heat, [1.7, 0.6, 0.15], 0.75 * heat * fl); if (Math.random() < dt * 34 * heat) this.sparks(x + 43 + rand(-5, 5), -13, [1.2, 0.62, 0.2], 1) }
      const beat = this.beat % 1, ease = (k: number) => k * k * (3 - 2 * k)
      const down = !on ? 1 : beat < 0.3 ? 0 : beat < 0.42 ? ease((beat - 0.3) / 0.12) : beat < 0.8 ? 1 : 1 - ease((beat - 0.8) / 0.2)
      const press = on && beat >= 0.42 && beat < 0.8, done = on ? m.smelt / M.smeltSec(m) : 0
      const mx = x + 63 + (press ? Math.round(Math.sin((beat - 0.42) * 33) * 1.4) : 0), my = Math.round((on ? -21 : -13) + (on ? down * 7 : 0) + (on && !press ? Math.sin(t * 4) * 0.8 : 0))
      this.spr('smith' + (press ? 2 : 0), x + 47, -22)
      this.spr('anvil', x + 62, -7)
      if (on) this.spr(done < 0.34 ? 'lump0' : done < 0.67 ? 'lump1' : 'barhot', x + 64, -11, { em: 0.7 })
      for (const k of [0.12, 0.45, 0.78]) this.spr('link', x + 58 + (mx - x - 54) * k - 2, -17 + (my + 17) * k - Math.sin(k * 3.14) * (on ? 7 : 4) + Math.sin(t * 3 + k * 5) * 0.7)
      this.spr('mould', mx, my, { em: 0.6 })
      if (press) { this.light(x + 69, -11, 20, [1.4, 0.6, 0.2], 0.3); if (Math.random() < dt * 5) this.sparks(x + 69 + rand(-6, 6), -12, [1, 0.72, 0.3], 1) }
      m.bars.forEach((n, k) => { for (let i = 0; i < Math.min(3, n); i++) this.spr('bar' + k, x + 4 + k * 5, -12 - i * 3) })
      this.spr('crate', x + 1, -9)
      this.panel('forge', on ? m.smelt / M.smeltSec(m) : 0, [1, 0.6, 0.2], on ? 'off' : m.bars[m.melt] < M.maxBars(m) ? 'red' : 'off', m.bars[m.melt] >= M.maxBars(m) ? 'amber' : 'off')
      if (on && Math.random() < dt * 4) this.part({ x: x + 15 + rand(-3, 3), y: 2 - PLACE.forge.h, vx: rand(4, 10), vy: rand(-18, -11), g: 0, life: rand(2, 3.4), puff: true, c: [0.62, 0.58, 0.6] })
    }
    if (m.jeweler && this.risen.jeweler >= 1) {
      const x = PLACE.jeweler.x, on = m.craft >= 0
      this.tube(x, 0, 88, 1, NEON.jeweler, 0.8)
      this.tube(x + 7, -34, 1, 32, NEON.violet, 0.7); this.tube(x + 82, -34, 1, 32, NEON.violet, 0.7)
      this.spr('gemmer' + (t % 1.2 < 0.6 ? 2 : 0), x + 47, -31 + (on ? Math.round(Math.sin(t * 9)) : 0))
      this.spr('counter', x + 30, -13)
      m.stock.flatMap((n, k) => Array(n).fill(k) as number[]).sort((a, b) => M.RINGS[m.ring].bars[b] - M.RINGS[m.ring].bars[a]).slice(0, 4).forEach((k, i) => this.spr('bar' + k, x + 34, -19 - i * 3))
      this.spr('tray', x + 32, -17)
      if (on) { this.spr('crucible', x + 63, -19, { em: 0.7 }); this.light(x + 67, -18, 34, [1.5, 0.8, 0.3], 0.8 + Math.random() * 0.3); if (Math.random() < dt * (9 + 30 * m.heat.jeweler)) this.sparks(x + 67, -19, [1, 0.8, 0.45], 1); this.light(x + 67, -18, 60, [1.6, 0.7, 0.3], m.heat.jeweler) }
      m.rings.slice(0, 7).forEach((k, i) => this.spr('ring' + k, x + 32 + i * 6, -8, { em: 0.45 }))
      this.light(x + 55, -28, 46, [1.1, 0.8, 0.55], 0.32)
      this.light(x + 44, -120, 66, [1.2, 0.32, 0.95], 1.05 + 0.12 * Math.sin(t * 9))
      this.panel('jeweler', on ? m.craft / M.craftSec(m) : 0, [1, 0.4, 0.85], m.gems < M.RINGS[m.ring].gems ? 'red' : 'off', M.RINGS[m.ring].bars.some((n, k) => m.stock[k] < n) ? 'red' : 'off')
      this.lamp(x + 73, -9, m.rings.length >= M.maxRings(m) ? 'amber' : 'off')
      // the big gem flashes when it's waiting for a click
    }
    if (m.armory && this.risen.armory >= 1) {
      const x = PLACE.armory.x, j = m.job, done = j ? (j.t - M.FETCH_SEC) / M.gearSec(m) : -1, on = done >= 0
      const buzz = Math.sin(t * 31) * Math.sin(t * 2.3) > 0.9 ? 0.5 : 1
      this.tube(x, 0, 104, 1, NEON.armory, 0.8)
      this.tube(x + 60, -45, 1, 43, NEON.violet, 0.8); this.tube(x + 98, -45, 1, 43, NEON.violet, 0.8)
      this.light(x + 60, -102, 72, NEON.armory, 1.05 * buzz); this.light(x + 26, -102, 44, NEON.violet, 0.75)
      this.light(x + 33, -34, 34, [0.6, 0.8, 1], 0.4)
      const step = Math.min(15, 28 / Math.max(1, m.goods.length - 1))
      m.goods.forEach((k, i) => this.spr('ware' + k, x + 9 + i * step, -43 + (i % 2), { em: 0.5 }))
      this.spr('armorer' + (t % 1.4 < 0.7 ? 0 : 1), x + 62, -26 + Math.round(Math.sin(t * 2) * 1.2))
      this.spr('plinth', x + 79, -6)
      if (j && on) { // the piece grows out of light above the plinth
        const y = -30 + Math.round(Math.sin(t * 2.6) * 1.2)
        const piece = (j.keep ? 'gear' : 'ware') + j.gear
        this.spr(piece, x + 77, y, { tint: [0.3, 1, 0.65], glow: 0.18, a: -1 })
        this.spr(piece, x + 77, y, { em: 0.6, a: Math.min(0.99, done) })
        this.light(x + 87, -16, 32, NEON.armory, 0.55 + 0.15 * Math.sin(t * 11))
        const scan = y + 19 - Math.floor(((t * 0.8) % 1) * 19)
        this.spr('dot', x + 78, scan, { w: 18, h: 1, tint: NEON.armory, glow: 0.3, a: 0.6 })
        if (Math.random() < dt * (7 + 30 * m.heat.armory)) this.sparks(x + 87 + rand(-6, 6), scan, NEON.armory, 1)
        this.light(x + 87, -18, 60, NEON.armory, 0.9 * m.heat.armory)
      }
      this.panel('armory', on ? done : 0, NEON.armory, m.goods.length >= M.maxGoods(m) ? 'amber' : 'off')
      // his own robot: over to the forge, back with the metal, then home beside the door
      const home = x - 7, bench = x + 68, far = M.SPOT.forge + 6, q = j ? j.t / M.FETCH_SEC : 9, leg = (home - far) / (home - far + bench - far)
      const rx = q < leg ? home + (far - home) * (q / leg) : q < 1 ? far + (bench - far) * ((q - leg) / (1 - leg)) : j ? Math.max(home, bench - ((j.t - M.FETCH_SEC) / M.pace(m, 'armory')) * 34) : home
      this.walker('runner', rx, rx !== home || q < 1, q < leg || q >= 1)
      if (j && q >= leg && q < 1) this.spr('bar' + (j.keep ? M.GEAR : M.WARES)[j.gear].bars.findIndex((n) => n > 0), rx - 4, -17 - (Math.floor(t * 7) % 2))
    }
    if (m.forge && m.jeweler) {
      const r = m.runner
      this.walker('runner', r.x, r.leg !== 'load', r.leg === 'back')
      if (r.leg === 'go') { this.spr('bar' + r.metal, r.x - 4, -17 - (Math.floor(t * 7) % 2), { em: 0.6 }); this.light(r.x, -14, 20, [1.3, 0.6, 0.2], 0.35) }
    }
    this.yard(dt, m)
    this.land(dt, m)
    this.tops(m)
    this.masts(m)
    for (const c of m.customers) {
      const west = M.edge(c.shop) < 0
      this.walker('cust' + c.look, c.x, c.state !== 'wait', (c.state !== 'out') !== west)
      if (c.state !== 'out' || c.item < 0) continue
      const left = (c.state !== 'out') !== west, sw = Math.round(Math.sin(this.t * 7 + c.x * 0.05))
      this.spr('bag' + ['jeweler', 'armory', 'farm', 'butcher'].indexOf(c.shop), c.x + (left ? -9 : 2), groundY(c.x) - 13 + sw, { em: 0.35 })
    }
  }

  /** Shots in the air at the yard: arrows and bolts from the hero to the target or dummy. */
  private shots: { x: number; y: number; tx: number; ty: number; t: number; magic: boolean }[] = []
  private heroFrame = 0
  private dummyHit = 0
  /** The training yard and the hero sparring in it. */
  /** The hero and its gear, back to front. y is the sprite's top; its feet are 22 below. */
  /** The tier worn in each slot, -1 where there is nothing. */
  private looks(m: M.Mine) { return Object.fromEntries(M.SLOTS.map((s) => [s, look(M.inSlot(m, s))])) as Record<M.Slot, number> }
  private hero(hx: number, y: number, f: number, style: M.Style, w: Record<M.Slot, number>, o: { glow?: number; a?: number; dim?: number } = {}) {
    const lean = [0, -1, 1][f], has = (s: M.Slot) => w[s] >= 0, k = o.dim ?? 1, q = { glow: o.glow ?? 0, a: o.a ?? 1, tint: [k, k, k] }
    const g = (s: M.Slot) => ({ ...q, tint: (w[s] % 10 === 5 && Math.random() < 0.12 ? [0.5, 1.5, 1.6] : tintOf(w[s])).map((v) => v * k) })
    const x = (s: M.Slot) => (w[s] >= 10 ? 'x' : '')
    if (has('cape')) this.spr(x('cape') + 'hcape', hx + lean, y, g('cape'))
    this.spr('hero' + f, hx, y, q)
    if (has('legs')) this.spr(x('legs') + 'hlegs', hx, y, g('legs'))
    if (has('boots')) this.spr(x('boots') + 'hboots', hx, y, g('boots'))
    if (has('chest')) this.spr(x('chest') + 'hchest', hx + lean, y, g('chest'))
    if (has('helmet')) this.spr(x('helmet') + 'hhelmet', hx + lean, y, g('helmet'))
    if (has('accessory')) this.spr(x('accessory') + 'haccessory', hx + lean, y, { em: 0.4, ...q })
    if (has('trinket')) this.spr(x('trinket') + 'htrinket', hx + lean, y, { em: 0.5, ...q })
    if (has('gloves')) this.spr(x('gloves') + 'hgloves' + f, hx, y, g('gloves'))
    if (has('ring')) this.spr(x('ring') + 'hring' + f, hx, y, { em: 0.6, ...q })
    if (has('weapon')) this.spr(x('weapon') + 'hw' + style + f, hx, y, { em: 0.4, ...g('weapon') })
    if (w.weapon % 10 >= M.LEGENDARY) { const c = TIER_C[w.weapon % 10]; this.light(hx + 18, y + 12, 22, c, 0.4); if (Math.random() < 0.15) this.part({ x: hx + rand(15, 23), y: y + rand(8, 18), vy: rand(-14, -4), g: 0, c, glow: 0.8, life: rand(0.3, 0.7) }) }
  }
  // ---------------------------------------------------------------- raid: the cave under the town
  /** The run being fought, if any. */
  raid: M.Run | null = null
  /** World x of arena spot 0, and the cave floor under each spot (smoothed). */
  get RX() { return ZONE_LOOK[this.zone].x }
  private zone = 0
  /** On to another part of the cave: the floor there is another one. */
  private setZone(z: number) { if (z !== this.zone) { this.zone = z; this.floors = [] } }
  private floors: number[] = []
  private rv = { anim: 0, lastX: 0, tear: 0, flash: 0, landed: false, shots: [] as { x0: number; y0: number; x1: number; y1: number; t: number; dur: number; kind: string }[], arcs: [] as { pts: number[][]; life: number }[], rings: [] as { x: number; y: number; r: number; v: number; life: number; max: number; c: number[] }[] }
  /** Start drawing a run: the hero hops out of the shaft. */
  beginRaid(r: M.Run | null) {
    this.raid = r
    this.setZone(r?.area.look ?? 0)
    this.rv = { ...this.rv, anim: 0, lastX: r?.x ?? 0, tear: 1, flash: 0, landed: false, shots: [], arcs: [], rings: [] }
    if (!r) { this.touched = false; this.home() }
  }
  /** The cave floor under an arena spot (world y). */
  floorAt(pos: number) {
    if (!this.floors.length) {
      const raw: number[] = []
      for (let i = -40; i <= 300; i++) {
        const x = this.RX + i, { mid } = S.caveAt(x)
        let y = Math.round(mid)
        while (y < LIMIT.bottom && this.open(x, y + 1)) y++
        raw.push(y)
      }
      // the rail runs level, on a stone bank built up from the ground; everywhere else the floor is only smoothed a little
      const top = Math.min(...raw.slice(20, 280)), from = this.zone === 6 ? raw.map(() => top) : raw
      this.floors = raw.map((_, i) => { let t = 0, n = 0; for (let k = -7; k <= 7; k++) { const v = from[i + k]; if (v !== undefined) { t += v; n++ } } return Math.round(t / n) })
    }
    return this.floors[Math.max(0, Math.min(this.floors.length - 1, Math.round(pos) + 40))]
  }
  /** Where an orb floats (world), for taps. */
  orbSpot(o: M.Orb) { return { x: this.RX + o.x, y: this.floorAt(o.x) - 7 } }
  /** Where a foe's middle is (world). */
  foeSpot(kind: M.FoeKind, pos: number) {
    const h = this.atlas.s[kind + '0'].h
    return { x: this.RX + pos, y: kind === 'wisp' ? this.floorAt(pos) - 24 : kind === 'page' || kind === 'spore' ? this.floorAt(pos) - 16 : kind === 'signal' ? this.floorAt(pos) - 38 : this.floorAt(pos) - h / 2 }
  }
  get heroSpot() { const r = this.raid!; return { x: this.RX + r.x, y: this.floorAt(r.x) - 11 } }
  private raidCam() {
    // the floor sits above the ability buttons
    const zoom = Math.min(this.h / 200, this.w / (this.w < 720 ? 222 : 262)), low = Math.max(this.w < 720 ? 250 : 230, this.h * 0.36)
    this.want = { x: this.RX + (this.w < 720 ? 116 : 118), y: (this.zone ? Math.max(this.floorAt(118), this.floorAt(150), this.floorAt(180), this.floorAt(205)) : this.floorAt(118)) - (this.h / 2 - low) / zoom, zoom }
    this.clamp(this.want)
  }
  /** Broken signal: bits that fall, bounce on the floor and fade. */
  private bits(x: number, y: number, n: number, cs: number[][], fl: number, v = 60) {
    for (let i = 0; i < n; i++) this.part({ x, y, vx: rand(-v, v), vy: rand(-v * 1.5, -8), g: 260, c: cs[i % cs.length], glow: 0.75, life: rand(0.6, 1.7), size: Math.random() < 0.25 ? 2 : 1, fl: fl + rand(-1, 1) })
  }
  private ring(x: number, y: number, r: number, v: number, life: number, c: number[]) { this.rv.rings.push({ x, y, r, v, life, max: life, c }) }
  /** The cave roof over a spot. */
  private roofAt(x: number) { let y = Math.round(S.caveAt(x).mid); while (y > 400 && this.open(x, y - 1)) y--; return y }
  /** What stands in this part of the cave, behind the fight. */
  private scenery(dt: number) {
    const t = this.t, z = this.zone, s = this.atlas.s, X = this.RX, fy = (p: number) => this.floorAt(p)
    // things stand on the lowest bit of ground under them, so nothing floats
    const stand = (n: string, p: number, o: { flip?: boolean; em?: number; tint?: number[] } = {}) => { const w = s[n].w; let y = 0; for (let i = 2; i < w - 2; i += 3) y = Math.max(y, fy(p + i)); y = Math.round(y); for (let i = 1; i < w - 1; i += 4) { let low = y; for (let k = 0; k < 4; k++) low = Math.max(low, this.caveFloor(X + p + i + k)); if (low > y) this.spr('foot', X + p + i, y, { sh: Math.min(60, low - y + 1), tint: z === 3 ? [1.7, 1.7, 1.75] : z === 2 ? [0.95, 0.72, 0.6] : z === 1 ? [0.6, 0.85, 0.85] : z === 8 ? [0.4, 0.38, 0.5] : z === 6 ? [0.6, 0.65, 0.8] : [0.8, 0.7, 0.58] }) }
      this.spr(n, X + p, y - s[n].h + 2, o); return y - s[n].h + 2 }
    if (z === 1) {
      for (const [p, n] of [[-34, 'rack'], [2, 'rack'], [66, 'dish'], [128, 'rack'], [148, 'rack'], [230, 'dish'], [282, 'rack']] as [number, string][]) {
        const y = stand(n, p, { flip: p === 230 })
        if (n === 'rack') { for (let k = 0; k < 5; k++) if (Math.sin(t * (1.6 + k * 0.4) + p + k * 2.3) > 0.3) this.spr('dot', X + p + 11 + (k % 2) * 2, y + 6 + k * 5, { tint: k % 3 ? [0.3, 1, 0.75] : [1, 0.6, 0.2], glow: 0.9 }); this.light(X + p + 9, y + 14, 26, [0.2, 1, 0.8], 0.45) }
        else this.light(X + p + (p === 230 ? 39 : 7), y + 9, 24, [0.3, 1, 0.85], 0.5 + 0.3 * Math.sin(t * 3 + p))
      }
      // black water fills every dip up to one level
      const lv = Math.round(this.waterLevel())
      for (let p = -60; p < 300; p++) {
        const d = this.caveFloor(X + p) - lv
        if (d < 1) continue
        this.spr('dot', X + p, lv, { h: d, tint: [0.02, 0.2, 0.2], a: 0.82 })
        if (Math.sin(p * 0.31 + t * 1.3) + Math.sin(p * 0.13 - t * 0.8) > 0.5) this.spr('dot', X + p, lv, { tint: [0.35, 1, 0.9], glow: 0.35, a: 0.8 })
        if ((p * 7) % 23 === 0 && d > 2) this.spr('dot', X + p + Math.round(Math.sin(t + p) * 2), lv + 2, { w: 3, h: 1, tint: [0.2, 0.75, 0.7], glow: 0.2, a: 0.6 })
      }
      if (Math.random() < dt * 5) { const p = rand(-40, 280); this.part({ x: X + p, y: this.roofAt(X + p) + 2, vy: 10, g: 220, c: [0.4, 0.95, 0.9], glow: 0.4, life: 1.5, fl: Math.min(lv, fy(p)) }) }
    } else if (z === 2) {
      stand('bigcog', -46); stand('smelter', 20, { tint: [0.8, 0.8, 0.85] }); stand('bigcog', 74, { flip: true }); stand('smelter', 138, { flip: true, tint: [0.7, 0.7, 0.75] }); stand('bigcog', 262)
      for (const p of [20, 138]) { const y = fy(p + 20), k = 0.8 + 0.2 * Math.sin(t * 9 + p) * Math.sin(t * 5.3); this.light(X + p + 20, y - 8, 60, [1.3, 0.66, 0.26], k * 0.8); if (Math.random() < dt * 7) this.part({ x: X + p + rand(12, 28), y: y - 14, vx: rand(-14, 14), vy: rand(-50, -16), g: 10, c: [1, 0.6, 0.2], glow: 0.9, life: rand(0.5, 1.6) }); const cx = X + p + (p === 20 ? 10 : 30); if (Math.random() < dt * 5) this.part({ x: cx + rand(-3, 3), y: y - 52, vx: rand(-3, 5), vy: rand(-20, -10), g: 0, puff: true, c: [0.42, 0.32, 0.28], life: rand(1.4, 3) }) }
    } else if (z === 3) {
      for (const p of [-38, 22, 142, 288]) stand('pillar', p)
      const y = stand('whitedoor', 88); this.light(X + 101, y + 40, 30, [1, 0.6, 0.9], 0.7); stand('whitedoor', 242)
      for (const p of [-10, 56, 120, 172, 244]) { // strip lights on two wires from the roof; one of them flickers
        const top = this.roofAt(X + p + 15), ly = Math.min(fy(p) - 96, top + 44), on = p !== 120 || Math.sin(t * 23) + Math.sin(t * 7.1) > -0.6
        for (const w of [4, 25]) this.spr('dot', X + p + w, top, { h: Math.max(1, ly - top), tint: [0.3, 0.3, 0.36] })
        this.spr('strip', X + p, ly, { em: on ? 1 : 0.1 }); if (on) this.light(X + p + 15, ly + 12, 84, [0.85, 0.87, 1.1], 0.75)
      }
    } else if (z === 4) { // the Crack: old mine timbers, a lantern still burning under each cap
      for (const p of [-34, 58, 150, 238]) {
        const y = stand('timber', p), sway = Math.round(Math.sin(t * 1.1 + p) * 1.2)
        this.spr('dot', X + p + 28 + (sway >> 1), y + 8, { h: 5, tint: [0.4, 0.4, 0.45] }); this.spr('lantern', X + p + 24 + sway, y + 12, { em: 0.8 })
        this.light(X + p + 28 + sway, y + 19, 58, [1.2, 0.8, 0.4], 0.62 + 0.05 * Math.sin(t * 11 + p))
      }
      stand('barrel', 34); stand('crates', 122); stand('barrel', 216)
      if (Math.random() < dt * 2) { const p = rand(-30, 280); this.part({ x: X + p, y: this.roofAt(X + p) + 2, vy: 8, g: 160, c: [0.5, 0.42, 0.36], life: 2, fl: fy(p) }) }
    } else if (z === 5) { // the Spore Beds: bells of gills that breathe out spores
      for (const p of [-36, 34, 118, 176, 262]) {
        const y = stand('gilltree', p, { flip: p === 118 || p === 262, tint: [0.72, 0.72, 0.76], em: 0.5 })
        this.light(X + p + 23, y + 30, 44, [1.1, 0.68, 0.28], 0.32 + 0.08 * Math.sin(t * 0.9 + p))
        if (Math.random() < dt * 3) this.part({ x: X + p + rand(6, 40), y: y + 28, vx: rand(-7, 7), vy: rand(2, 9), g: 0, c: [1, 0.68, 0.3], glow: 0.7, life: rand(2, 5) })
      }
      for (const p of [4, 86, 226]) stand('puffs', p, { tint: [0.62, 0.62, 0.66], em: 0.5 })
    } else if (z === 6) { // the Dead Line: rails along the floor, still live, and the train that never got in
      for (let p = -52; p < 300; p += 4) { let low = 0; for (let k = 0; k < 4; k++) low = Math.max(low, this.caveFloor(X + p + k)); const y = fy(p + 2); if (low > y) this.spr('foot', X + p, y + 1, { sh: Math.min(60, low - y + 2), tint: [0.5, 0.54, 0.68] }) }
      stand('traincar', 34); stand('railsignal', -6); stand('railsignal', 176); stand('railsignal', 268)
      for (const p of [-6, 176, 268]) this.light(X + p + 7, fy(p + 7) - 55, 26, [1.2, 0.25, 0.2], Math.sin(t * 2 + p) > -0.4 ? 0.6 : 0.1)
      this.light(X + 34 + 70, fy(100) - 32, 40, [1.1, 0.8, 0.4], 0.4)
      for (let p = -50; p < 300; p++) { const y = fy(p); if (((p % 9) + 9) % 9 < 5) this.spr('dot', X + p, y + 1, { h: 2, tint: [0.34, 0.25, 0.2] }); this.spr('dot', X + p, y, { tint: [0.6, 0.64, 0.74] }) }
      const run = (t * 130) % 520 - 60; for (let k = 0; k < 16; k++) this.spr('dot', X + run - k, fy(run - k), { tint: [0.6, 0.8, 1.2], glow: 0.9, a: 1 - k / 16 })
      if (Math.random() < dt * 3) { const p = rand(-20, 270); this.sparks(X + p, fy(p) - 1, [0.7, 0.85, 1.2], 5) }
    } else if (z === 7) { // the Archive: shelves, shaded lamps, loose sheets coming down
      for (const p of [-40, 6, 48, 100, 142, 196, 238, 284]) stand('shelf', p, { flip: p % 4 === 0, tint: p === 48 || p === 142 ? [0.72, 0.72, 0.8] : [0.88, 0.88, 0.92] })
      for (const p of [-6, 88, 186, 276]) { const top = this.roofAt(X + p), ly = Math.min(fy(p) - 84, top + 40); this.spr('dot', X + p, top, { h: Math.max(1, ly - top), tint: [0.3, 0.3, 0.36] }); this.spr('lampshade', X + p - 10, ly, { em: 0.9 }); this.light(X + p, ly + 14, 78, [1.15, 0.95, 0.66], 0.66) }
      for (let k = 0; k < 7; k++) { const u = (t * 0.05 + k * 0.143) % 1, p = ((k * 53) % 290) - 10 + Math.sin(t * 0.9 + k) * 9, y0 = this.roofAt(X + p) + 6; this.spr('dot', X + p, y0 + (fy(p) - y0) * u, { w: Math.sin(t * 2 + k * 2) > 0 ? 4 : 3, h: Math.sin(t * 2 + k * 2) > 0.3 ? 1 : 2, tint: [0.9, 0.84, 0.7], a: 0.85 }) }
    } else if (z === 8) { // the Source: marked stones, and every cable running to the same place
      for (const p of [-34, 34, 104, 172, 268]) { const y = stand('monolith', p, { flip: p === 104 }); this.light(X + p + 12, y + 40, 40, [[0.7, 1, 0.4], [1.1, 0.9, 0.4], [1.1, 0.55, 0.25], [0.5, 0.8, 1.1]][Math.abs(p >> 1) % 4], 0.45 + 0.15 * Math.sin(t * 1.7 + p)) }
      for (const p of [-10, 60, 130, 200, 292]) stand('cables', p)
      for (let k = 0; k < 4; k++) { const u = ((t * 60 + k * 90) % 360) - 50, c = [[0.7, 1, 0.4], [1.1, 0.9, 0.4], [1.1, 0.55, 0.25], [0.5, 0.8, 1.1]][k]; for (let n = 0; n < 10; n++) this.spr('dot', X + u - n, fy(u - n) + 1, { tint: c, glow: 0.8, a: 1 - n / 10 }) }
    }
  }
  /** Knee deep at the lowest spot. */
  private waterLevel() { let low = 0; for (let p = 0; p < 240; p += 4) low = Math.max(low, this.floorAt(p)); return low - 11 }
  /** Effects for what just happened in the fight. */
  raidFx(e: M.RaidEvent) {
    const r = this.raid
    if (!r) return
    const H = this.heroSpot, fl = (p: number) => this.floorAt(p)
    if (e.type === 'hit') {
      const p = this.foeSpot(e.kind, e.x), c = BITS[e.kind]
      this.bits(p.x, p.y, e.crit ? 10 : 4, c, fl(e.x), e.crit ? 80 : 50)
      if (e.crit) { this.shake = Math.max(this.shake, 0.35); this.sparks(p.x, p.y, [1, 0.95, 0.7], 8) }
    } else if (e.type === 'die') {
      const p = this.foeSpot(e.kind, e.x), big = M.isBoss(e.kind)
      this.bits(p.x, p.y, big ? 220 : 24, BITS[e.kind].concat([[1, 1, 1]]), fl(e.x), big ? 150 : 70)
      this.ring(p.x, p.y, 4, big ? 160 : 70, big ? 0.9 : 0.4, [1, 0.4, 0.9])
      this.shake = Math.max(this.shake, big ? 1.6 : 0.4); if (big) this.rv.flash = 1
    } else if (e.type === 'swing') {
      this.rv.anim = 0.2
      if (e.style === 'melee') this.sparks(H.x + 14, H.y - 2, [1, 0.85, 0.5], 6)
      else this.rv.shots.push({ x0: H.x + 8, y0: H.y - 2, x1: this.RX + e.to, y1: this.foeSpot(r.foes.find((f) => f.id === e.id)?.kind ?? 'mote', e.to).y, t: 0, dur: Math.max(0.05, e.travel), kind: e.style === 'ranged' ? 'arrow' : 'bolt' })
    } else if (e.type === 'shot') this.rv.shots.push({ x0: this.RX + e.from, y0: fl(e.from) - 24, x1: H.x + 2, y1: H.y - 2, t: 0, dur: e.travel, kind: 'wisp' })
    else if (e.type === 'arc') { const y = H.y + 2; this.rv.arcs.push({ pts: [[this.RX + e.from, y], [this.RX + (e.from + e.to) / 2, y - 14], [this.RX + e.to, y]], life: 0.25 }); this.sparks(this.RX + e.to, y, [0.8, 0.6, 1.2], 8) }
    else if (e.type === 'turret') this.rv.shots.push({ x0: H.x + 16, y0: H.y - 4, x1: this.RX + e.to, y1: H.y - 2, t: 0, dur: e.travel, kind: 'turret' })
    else if (e.type === 'hurt') {
      if (e.dodged) { for (let i = 0; i < 8; i++) this.part({ x: H.x + rand(-6, 6), y: H.y + rand(-10, 8), vx: rand(-20, 20), vy: rand(-20, 0), g: 0, c: [0.4, 1, 1], glow: 0.7, life: 0.4 }) }
      else if (e.blocked) this.sparks(H.x + 8, H.y, [0.45, 0.75, 1.2], 12)
      else { this.sparks(H.x + 4, H.y, [1, 0.3, 0.3], 8); this.shake = Math.max(this.shake, 0.3) }
    } else if (e.type === 'cast') this.cast(e, H)
    else if (e.type === 'parry') {
      if (e.ok) { this.ring(H.x + 10, H.y, 4, 220, 0.5, [1, 1, 1]); this.ring(H.x + 10, H.y, 2, 120, 0.7, [0.5, 1, 1.2]); this.sparks(H.x + 14, H.y - 2, [1, 1, 1], 40); this.rv.flash = 0.8; this.shake = 1 }
      else this.sparks(H.x + 12, H.y - 2, [0.5, 0.5, 0.55], 6)
    } else if (e.type === 'slam') {
      this.shake = 1.8; this.rv.flash = 0.5
      for (let i = 0; i < 70; i++) { const x = H.x + rand(-60, 60); this.part({ x, y: fl(x - this.RX), vx: rand(-30, 30), vy: rand(-140, -40), c: Math.random() < 0.5 ? [0.45, 0.32, 0.55] : [1, 0.35, 0.45], glow: 0.3, life: rand(0.8, 1.8), size: Math.random() < 0.4 ? 2 : 1, fl: fl(x - this.RX) }) }
    } else if (e.type === 'wave' || e.type === 'summon') this.rv.tear = 1.5
    else if (e.type === 'deeper') { this.setZone(e.look); this.rv = { ...this.rv, tear: 2, flash: 1.2, shots: [], arcs: [], rings: [], lastX: r.x }; this.raidCam(); this.cam = { ...this.want } }
    else if (e.type === 'song' || e.type === 'hush') { const p = this.foeSpot('choir', e.x); if (e.type === 'song') { this.ring(p.x, p.y - 8, 6, 90, 0.8, [0.35, 1, 1]); this.shake = Math.max(this.shake, 0.3) } else { this.ring(p.x, p.y - 8, 40, -80, 0.4, [1, 1, 1]); this.bits(p.x, p.y - 8, 40, BITS.choir, fl(e.x), 90); this.shake = 0.8 } }
    else if (e.type === 'shell') { const p = this.foeSpot('lattice', e.x); if (e.up) this.ring(p.x, p.y, 44, -90, 0.45, [1, 0.6, 0.3]); else { this.bits(p.x, p.y, 90, [[0.5, 0.4, 0.38], [0.6, 0.36, 0.24], [1, 0.6, 0.2]], fl(e.x), 120); this.ring(p.x, p.y, 6, 130, 0.5, [1, 0.7, 0.35]); this.shake = 1.2 } }
    else if (e.type === 'blink') for (let k = 0; k < 20; k++) this.part({ x: this.RX + e.to + ((e.from - e.to) * k) / 20, y: fl(e.to) - rand(2, 22), g: 0, vx: rand(-4, 4), c: k % 3 ? [0.9, 0.9, 1] : [1, 0.3, 0.8], glow: 0.8, life: rand(0.15, 0.45) })
    else if (e.type === 'boom') { const x = this.RX + e.x, y = fl(e.x) - 8; this.ring(x, y, 4, 130, 0.4, [1, 0.7, 0.35]); for (let i = 0; i < 46; i++) this.part({ x, y, vx: rand(-90, 90), vy: rand(-110, -10), g: 220, c: i % 3 ? [1, 0.65, 0.28] : [0.5, 0.42, 0.4], glow: i % 3 ? 0.8 : 0, life: rand(0.4, 1.2), fl: fl(e.x) }); this.shake = Math.max(this.shake, 0.9) }
    else if (e.type === 'mirror') { const p = this.foeSpot('double', e.x); if (e.up) this.ring(p.x, p.y, 44, -80, 0.5, [0.7, 0.8, 1.2]); else this.bits(p.x, p.y, 50, [[0.6, 0.72, 1.1], [1, 1, 1]], fl(e.x), 90) }
    else if (e.type === 'thrown') { this.sparks(H.x + 4, H.y, [0.7, 0.8, 1.2], 30); this.rv.flash = 0.4; this.shake = 1.2 }
    else if (e.type === 'dash') for (let k = 0; k < 18; k++) this.part({ x: this.RX + e.from + ((e.to - e.from) * k) / 18, y: fl(e.from) - rand(2, 18), g: 0, vx: rand(-6, 6), c: k % 3 ? [1, 0.3, 0.8] : [0.35, 0.95, 1.1], glow: 0.8, life: rand(0.15, 0.5) })
    else if (e.type === 'layed') this.sparks(this.RX + e.x, fl(e.x) - 3, [1, 0.5, 0.3], 8)
    else if (e.type === 'rise') { this.ring(H.x, H.y, 4, 120, 0.8, [0.5, 1, 0.5]); this.rv.flash = 0.6; for (let i = 0; i < 60; i++) this.part({ x: H.x + rand(-10, 10), y: H.y + 10, vx: rand(-20, 20), vy: rand(-90, -20), g: 20, c: i % 4 ? [0.4, 1, 0.45] : [1, 0.6, 0.8], glow: 0.8, life: rand(0.6, 1.6) }) }
    else if (e.type === 'burst') { this.ring(H.x + 6, H.y + 4, 4, 150, 0.35, [1, 0.7, 0.35]); this.shake = Math.max(this.shake, 0.6) }
    else if (e.type === 'boss') { this.rv.tear = 3; this.shake = 1.2 }
    else if (e.type === 'eat') for (let i = 0; i < 18; i++) this.part({ x: H.x + rand(-6, 6), y: H.y + rand(-6, 8), vx: rand(-6, 6), vy: rand(-30, -10), g: 0, c: [0.5, 1, 0.45], glow: 0.7, life: rand(0.6, 1.2) })
    else if (e.type === 'grab') { const p = this.orbSpot(e.orb); this.ring(p.x, p.y, 2, 60, 0.3, e.orb.item ? TIER_C[e.orb.item.tier] : ORB_C[e.orb.kind]); this.sparks(p.x, p.y, e.orb.item ? TIER_C[e.orb.item.tier] : ORB_C[e.orb.kind], e.orb.item ? 24 : 10) }
    else if (e.type === 'lost') { this.bits(H.x, H.y, 40, [[0.5, 0.95, 1.05], [0.6, 0.6, 0.7]], fl(r.x), 60); this.shake = 1 }
  }
  private cast(e: Extract<M.RaidEvent, { type: 'cast' }>, H: { x: number; y: number }) {
    const r = this.raid!, at = (id: number) => { const f = r.foes.find((q) => q.id === id); return f ? this.foeSpot(f.kind, f.x) : null }
    const a = e.ability
    if (a === 'cleave') { for (let k = 0; k < 24; k++) { const ang = -1.4 + (k / 24) * 2.4; this.part({ x: H.x + 8 + Math.cos(ang) * 14, y: H.y + Math.sin(ang) * 14, vx: Math.cos(ang) * 60, vy: Math.sin(ang) * 60, g: 0, c: [1, 0.9, 0.6], glow: 1, life: 0.25 }) } this.shake = 0.6 }
    else if (a === 'volley') e.to.forEach((id, k) => { const p = at(id); if (p) this.rv.shots.push({ x0: H.x + 8, y0: H.y - 4 - k, x1: p.x, y1: p.y, t: -k * 0.06, dur: 0.18, kind: 'arrow' }) })
    else if (a === 'nova') { this.ring(H.x, H.y, 4, 160, 0.45, [0.75, 0.5, 1.2]); this.ring(H.x, H.y, 2, 90, 0.6, [1, 1, 1]); this.shake = 0.8 }
    else if (a === 'chain') { const pts = [[H.x + 8, H.y - 4], ...e.to.map(at).filter((p): p is { x: number; y: number } => !!p).map((p) => [p.x, p.y])]; this.rv.arcs.push({ pts, life: 0.35 }); this.rv.flash = 0.3 }
    else if (a === 'bulwark') this.ring(H.x, H.y, 20, -30, 0.4, [0.45, 0.75, 1.2])
    else if (a === 'mend' || a === 'second') for (let i = 0; i < 30; i++) this.part({ x: H.x + rand(-8, 8), y: H.y + rand(-4, 10), vx: rand(-5, 5), vy: rand(-36, -12), g: 0, c: [0.5, 1, 0.5], glow: 0.8, life: rand(0.6, 1.2) })
    else if (a === 'mark') this.ring(H.x + 4, H.y - 14, 10, -14, 0.5, [1, 0.85, 0.4])
    else if (a === 'frenzy') this.ring(H.x, H.y, 4, 70, 0.4, [1, 0.3, 0.25])
    else if (a === 'turret') this.sparks(H.x + 18, H.y + 6, [0.4, 1, 1.1], 14)
    else if (a === 'leap') { this.ring(H.x + 20, H.y + 10, 6, 180, 0.4, [1, 0.6, 0.35]); this.shake = 1.4; for (let i = 0; i < 50; i++) { const x = H.x + rand(0, 90); this.part({ x, y: this.floorAt(x - this.RX), vx: rand(-20, 20), vy: rand(-120, -30), c: [0.5, 0.42, 0.42], life: rand(0.4, 1), fl: this.floorAt(x - this.RX) }) } }
    else if (a === 'meteor') { const p = at(e.to[0]) ?? { x: H.x + 60, y: H.y }; for (let i = 0; i < 40; i++) this.part({ x: p.x - 60 + i * 1.5, y: p.y - 120 + i * 3, vx: rand(20, 50), vy: rand(40, 110), g: 0, c: i % 3 ? [0.8, 0.5, 1.2] : [1, 1, 1], glow: 0.9, life: rand(0.15, 0.5) }); this.ring(p.x, p.y, 4, 200, 0.5, [0.8, 0.5, 1.2]); this.sparks(p.x, p.y, [0.9, 0.7, 1.2], 50); this.shake = 1.6; this.rv.flash = 0.4 }
    else if (a === 'bash') { this.ring(H.x + 16, H.y, 3, 120, 0.3, [0.45, 0.75, 1.2]); this.sparks(H.x + 16, H.y, [0.6, 0.85, 1.2], 26); this.shake = 1 }
    else if (a === 'cloud') for (const id of e.to) { const p = at(id); if (p) for (let i = 0; i < 16; i++) this.part({ x: p.x + rand(-9, 9), y: p.y + rand(-8, 10), vx: rand(-6, 6), vy: rand(-12, 2), g: 0, puff: i % 4 === 0, c: [0.8, 0.62, 0.25], glow: i % 4 ? 0.7 : 0, life: rand(0.8, 2.2) }) }
    else if (a === 'rain') e.to.forEach((id, k) => { const p = at(id); if (p) this.rv.shots.push({ x0: p.x - 30 + rand(-6, 6), y0: p.y - 130, x1: p.x + rand(-4, 4), y1: p.y, t: -k * 0.05, dur: 0.2, kind: 'arrow' }) })
  }
  private fight(dt: number, m: M.Mine) {
    const r = this.raid
    if (!r) return
    const t = this.t, s = this.atlas.s, RX = this.RX, v = this.rv, fy = (p: number) => this.floorAt(p)
    this.scenery(dt)
    const Z = ZONE_LOOK[this.zone]
    // the tear the Static come out of
    const tx = RX + M.ARENA.spawn + 6, ty = fy(M.ARENA.spawn)
    v.tear *= Math.exp(-dt * 2)
    for (let y = ty - 54; y < ty; y++) {
      const j = Math.sin(y * 0.7 + t * 9) * (1.5 + v.tear) + Math.sin(y * 0.21 - t * 4) * 3, k = 1 - Math.abs(y - (ty - 27)) / 29
      if (Math.random() < 0.85) this.spr('dot', tx + j, y, { w: v.tear > 0.5 ? 2 : 1, tint: Math.random() < 0.3 ? [1, 1, 1] : Z.tear, glow: 0.9, a: Math.max(0.15, k) })
    }
    this.light(tx, ty - 27, 80, Z.c, 0.9 + 0.2 * Math.sin(t * 7) + v.tear * 0.5)
    if (Math.random() < dt * (10 + v.tear * 30)) this.part({ x: tx + rand(-3, 3), y: ty - rand(4, 52), vx: rand(-40, 4), vy: rand(-20, 10), g: 80, c: Math.random() < 0.4 ? [0.4, 1, 1] : Z.tear, glow: 0.8, life: rand(0.4, 1.2), fl: ty })
    // the Static
    for (const f of r.foes) {
      const boss = M.isBoss(f.kind), sp = f.kind + (boss ? (f.wind > 0 ? 2 : f.song > 0 ? 3 : Math.floor(t * 1.6) % 2) : (Math.floor(t * 6 + f.id) % 2)), q = s[sp]
      const x = RX + f.x - (q.w >> 1)
      let y = fy(f.x) - q.h + 1
      if (f.kind === 'wisp') y = fy(f.x) - 32 + Math.round(Math.sin(t * 3 + f.id) * 3)
      if (f.kind === 'husk' && f.stun <= 0 && Math.sin(t * 6 + f.id) > 0.9 && Math.random() < 0.3) this.part({ x: RX + f.x - 10, y: fy(f.x) - 1, vx: rand(-8, 4), vy: rand(-14, -4), c: [0.6, 0.45, 0.35], life: 0.4, fl: fy(f.x) })
      if (f.kind === 'page') y = fy(f.x) - 24 + Math.round(Math.sin(t * 4 + f.id) * 4)
      if (f.kind === 'spore') y = fy(f.x) - 26 + Math.round(Math.sin(t * 2 + f.id) * 2)
      if (f.kind === 'cart' && f.stun <= 0 && Math.random() < dt * 25) this.part({ x: RX + f.x + rand(-8, 10), y: fy(f.x), vx: rand(20, 60), vy: rand(-30, -8), c: [1, 0.75, 0.35], glow: 0.9, life: rand(0.1, 0.3) })
      if (f.kind === 'mote' && f.stun <= 0) y -= Math.abs(Math.round(Math.sin(t * 9 + f.id) * 3))
      if (boss) { y += Math.round(Math.sin(t * 1.6) * 1); if (f.wind > 0) y += Math.round(rand(-1, 1)) }
      const glow = f.hurt * 0.9
      if (f.hurt > 0.3 || Math.random() < 0.05) { this.spr(sp, x - 1, y, { tint: [1, 0.2, 0.6], a: 0.45, glow: 0.4 }); this.spr(sp, x + 1, y, { tint: [0.2, 1, 1], a: 0.45, glow: 0.4 }) }
      if (Math.random() < 0.06) { const cut = 1 + Math.floor(Math.random() * (q.h - 2)); this.spr(sp, x + Math.round(rand(-3, 3)), y, { sh: cut, glow }); this.spr(sp, x, y + cut, { sy: cut, sh: q.h - cut, glow }) }
      else this.spr(sp, x, y, { glow })
      const c = f.kind === 'murmur' ? [1, 0.3, 0.8] : f.kind === 'signal' ? [1, 0.75, 1] : BITS[f.kind][f.kind === 'husk' ? 1 : 0]
      this.light(RX + f.x, y + (boss ? 18 : q.h / 2), boss ? 100 : 26, c, boss ? 0.7 : 0.3)
      if (f.stun > 0) for (let k = 0; k < 3; k++) { const a = t * 6 + k * 2.1; this.spr('dot', RX + f.x + Math.cos(a) * 6, y - 3 + Math.sin(a) * 2, { tint: [1, 1, 0.6], glow: 0.8 }) }
      if (f.burnT > 0 && Math.random() < dt * 20) this.part({ x: RX + f.x + rand(-4, 4), y: y + rand(0, q.h), vy: rand(-30, -10), g: 0, c: [1, 0.55, 0.2], glow: 0.9, life: rand(0.2, 0.5) })
      if (boss) {
        const mid = y + (q.h >> 1)
        if (M.guarded(r, f)) for (const o of r.foes) if (o.kind === 'spore') for (let n = 0; n < 14; n++) { // threads from each spore: what keeps the boss safe
          const u = (n / 14 + t * 0.5) % 1; this.spr('dot', RX + o.x + (f.x - o.x) * u, fy(o.x) - 18 + (mid - fy(o.x) + 18) * u + Math.sin(u * 6 + t * 3) * 3, { tint: [1, 0.68, 0.3], glow: 0.8, a: 0.9 }) }
        if (f.kind === 'conductor') { // a lamp for every hit still to come; one alone while it waits
          const left = f.wind > 0 ? f.chain ?? 1 : 0
          for (let n = 0; n < 3; n++) { const on = left ? n < left : n === Math.floor(t * 0.8) % 3; if (on) { this.spr('dot', x + 26, y + 4 + n * 7, { w: 5, h: 4, tint: left ? [1.2, 0.25, 0.2] : [1, 0.75, 0.35], glow: left ? 1 : 0.6 }); this.light(x + 28, y + 6 + n * 7, 20, left ? [1.2, 0.25, 0.2] : [1, 0.75, 0.35], 0.5) } }
        }
        if ((f.mirror ?? 0) > 0) { // the mirror: a pane in front of it, with light running down
          const mx = Math.round(Math.max(RX + f.x - (q.w >> 1) - 9, RX + r.x + 11))
          for (let n = 0; n < 46; n++) this.spr('dot', mx + (n % 2), fy(f.x) - 48 + n, { w: 3, tint: [0.6, 0.72, 1.1], glow: 0.35, a: 0.55 })
          for (let n = 0; n < 9; n++) this.spr('dot', mx + 1, fy(f.x) - 48 + ((t * 60 + n * 1.5) % 46), { w: 2, tint: [1, 1, 1], glow: 0.9 })
          this.light(mx, fy(f.x) - 24, 50, [0.7, 0.8, 1.2], 0.7)
        }
        if (f.kind === 'source') { const p = 1 - f.hp / f.max; for (let n = 0; n < 5 + 12 * p; n++) { const a = Math.random() * 6.283, d = rand(14, 40); this.spr('dot', RX + f.x + Math.cos(a) * d, y + 36 + Math.sin(a) * d, { w: 2, h: 1, tint: BITS.source[n % 5], glow: 0.9, a: 0.8 }) } this.light(RX + f.x, y + 36, 130, [1, 0.95, 1.1], 0.6 + 0.3 * p) }
        if (f.kind === 'hound' && Math.random() < dt * 12) this.part({ x: RX + f.x - 18, y: y + 12, vx: rand(-6, 6), vy: rand(4, 20), g: 60, c: [1, 0.3, 0.8], glow: 0.8, life: rand(0.3, 0.7), fl: fy(f.x) })
        const k = f.wind > 0 ? 1 - f.wind / M.BIG.wind : 0, mur = f.kind === 'murmur'
        if (f.kind === 'choir' && f.song > 0) { // the song: rings of sound from each mouth, and light flowing back into it
          for (const [mx, my, o] of [[14, 16, 0], [28, 12, 0.33], [42, 16, 0.66]]) { const u = (t * 0.9 + o) % 1; for (let n = 0; n < 22; n++) { const a = (n / 22) * 6.283; this.spr('dot', x + mx + Math.cos(a) * (4 + u * 26), y + my + Math.sin(a) * (4 + u * 26), { tint: [0.4, 1, 1.05], glow: 0.8, a: 1 - u }) } }
          if (Math.random() < 0.6) this.part({ x: RX + f.x + rand(-26, 26), y: fy(f.x), vy: rand(-50, -20), g: 0, c: [0.5, 1, 0.6], glow: 0.8, life: rand(0.4, 0.9) })
          this.light(RX + f.x, y + 14, 110, [0.4, 1, 1.05], 0.8)
        }
        if (f.kind === 'lattice') { // plates over the cage: they fall away one after another
          if (f.shell > 0) this.spr('shellplate', x, y, { glow: glow * 0.6, a: 1 }); else this.light(RX + f.x, y + 21, 56, [1.2, 0.7, 0.32], 0.5 + 0.2 * Math.sin(t * 13))
          if (Math.random() < dt * 14) this.part({ x: RX + f.x + rand(-5, 5), y: y + 22, vx: rand(-10, 10), vy: rand(-30, -8), g: -10, c: [1, 0.6, 0.2], glow: 0.9, life: rand(0.3, 0.9) })
        }
        if (f.kind === 'signal') { // brighter the longer it lives
          const p = Math.min(1, f.age / 60)
          this.light(RX + f.x, y + 14, 60 + 70 * p, [1, 0.8, 1.1], 0.5 + 0.9 * p)
          for (let n = 0; n < 3 + 14 * p; n++) if (Math.random() < 0.4) { const a = Math.random() * 6.283, d = rand(13, 18 + 16 * p); this.spr('dot', x + 23 + Math.cos(a) * d, y + 14 + Math.sin(a) * d, { w: Math.random() < 0.3 ? 4 : 1, h: 1, tint: n % 2 ? [1, 0.4, 0.85] : [1, 1, 1], glow: 0.8 }) }
        }
        // the Murmur's screen: static noise, turning into hot bars as it winds up
        if (mur) for (let n = 0; n < 34; n++) this.spr('dot', x + 14 + Math.floor(Math.random() * 22), y + 12 + Math.floor(Math.random() * 16), { tint: Math.random() < 0.5 ? [1, 1, 1] : Math.random() < 0.5 ? [1, 0.3, 0.8] : [0.4, 1, 1], glow: 0.5 + k * 0.5, a: 0.5 + Math.random() * 0.5 })
        if (k > 0) {
          if (mur) for (let b = 0; b < 4; b++) this.spr('dot', x + 14, y + 12 + Math.floor(Math.random() * 16), { w: 22, h: 1, tint: [1, 0.35 + 0.65 * k, 0.4 + 0.6 * k], glow: 0.9, a: 0.4 + k * 0.6 })
          const open = f.wind <= M.BIG.window, rad = 10 + 46 * (f.wind / M.BIG.wind), cx = RX + f.x, cy = y + Math.min(36, q.h >> 1)
          for (let n = 0; n < 36; n++) { const a = (n / 36) * 6.283 + t; this.spr('dot', cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.8, { w: open ? 2 : 1, h: open ? 2 : 1, tint: open ? [1, 1, 1] : [1, 0.25, 0.3], glow: 1 }) }
          this.light(cx, cy, 70 + 40 * k, open ? [1, 1, 1] : [1, 0.2, 0.25], 0.35 + k * 0.4)
        }
      }
    }
    // the hero: hops out of the shaft, then fights
    v.anim = Math.max(0, v.anim - dt)
    let hx = RX + r.x - 12, hy = fy(r.x) - 22
    if (r.phase === 'drop') {
      // out of the shaft; deeper zones are reached on a rope from the roof
      const k = Math.min(1, r.t / 1.1), far = this.zone > 0, x0 = far ? hx : -12, top = far ? this.roofAt(hx + 12) : S.caveAt(0).mid - S.caveAt(0).half, y0 = top + 6
      if (far) this.spr('dot', hx + 12, top, { w: 1, h: Math.max(1, Math.round(y0 + (hy - y0) * k * k - top)), tint: [0.62, 0.55, 0.42] })
      hx = Math.round(x0 + (hx - x0) * k); hy = Math.round(y0 + (hy - y0) * k * k - (far ? 0 : Math.sin(k * Math.PI) * 26))
      if (k >= 1 && !v.landed) { v.landed = true; this.shake = 0.8; for (let i = 0; i < 26; i++) this.part({ x: hx + 12 + rand(-10, 10), y: fy(r.x), vx: rand(-50, 50), vy: rand(-50, -10), c: [0.5, 0.4, 0.6], life: rand(0.4, 1), fl: fy(r.x) }) }
    }
    const moving = Math.abs(r.x - v.lastX) > 0.01
    v.lastX = r.x
    if (moving && Math.sin(t * 14) > 0) hy -= 1
    const first = r.foes.length ? r.foes.reduce((a, b) => (a.x < b.x ? a : b)) : null
    const f = v.anim > 0 ? 2 : first && first.x - r.x <= M.STYLE[r.style].range && r.swing < 0.25 ? 1 : 0
    if (r.phase === 'lost') { this.hero(hx, hy + 2, 0, r.style, this.looks(m), { a: 0.6 }); if (Math.random() < dt * 4) this.sparks(hx + 12, hy + 10, [0.5, 0.9, 1], 3) }
    else this.hero(hx, hy, f, r.style, this.looks(m), { glow: r.frenzy > 0 ? 0.25 : 0, dim: r.foes.some((q) => M.isBoss(q.kind) && q.x - r.x < 60) ? 0.5 : 0.68 })
    this.light(hx + 12, hy + 10, 46, [0.5, 0.95, 1.05], 0.2)
    if (r.shield > 0) for (let n = 0; n < 28; n++) { const a = (n / 28) * 6.283 + t * 2; this.spr('dot', hx + 12 + Math.cos(a) * 14, hy + 12 + Math.sin(a) * 14, { tint: [0.45, 0.75, 1.2], glow: 0.8, a: 0.6 }) }
    if (r.frenzy > 0 && Math.random() < dt * 30) this.part({ x: hx + 12 + rand(-6, 6), y: hy + rand(4, 22), vy: rand(-30, -10), g: 0, c: [1, 0.3, 0.2], glow: 0.9, life: 0.4 })
    if (r.mark > 0) this.spr('dot', hx + 11, hy - 3, { w: 3, h: 2, tint: [1, 0.85, 0.4], glow: 1 })
    if (r.turret > 0 || r.mods.sentry) { const x = hx + 24, y = fy(r.x + 14) - 11; this.spr('turret', x, y); this.light(x + 11, y + 3, 16, [0.4, 1, 1.1], 0.6) }
    // whoever wades is behind a thin sheet of water
    if (this.zone === 1) { const lv = Math.round(this.waterLevel()); for (let p = Math.floor(r.x) - 50; p < 250; p++) { const d = this.caveFloor(RX + p) - lv; if (d > 0) this.spr('dot', RX + p, lv, { h: d, tint: [0.05, 0.42, 0.4], a: 0.3 }) } }
    // charges laid on the ground
    for (const x of r.mines) { const y = fy(x); this.spr('dot', RX + x - 3, y - 1, { w: 7, h: 2, tint: [0.35, 0.36, 0.42] }); this.spr('dot', RX + x - 1, y - 2, { w: 3, tint: [1, 0.3, 0.2], glow: Math.sin(t * 9) > 0 ? 1 : 0.2 }); this.light(RX + x, y - 3, 14, [1, 0.3, 0.2], 0.4) }
    // no ward against this place: it gets at the hero
    if (r.lack > 0 && r.phase !== 'lost' && Math.random() < dt * 26 * r.lack) this.part({ x: hx + 12 + rand(-8, 8), y: hy + rand(4, 22), vx: rand(-8, 8), vy: rand(-26, -6), g: 0, c: HARM_C[r.area.harm[0][0]], glow: 0.8, life: rand(0.3, 0.9) })
    // loot orbs: tap them before they fade
    for (const o of r.orbs) {
      if (o.life < 2 && Math.floor(t * 8) % 2) continue
      const p = this.orbSpot(o), c = o.item ? TIER_C[o.item.tier] : ORB_C[o.kind], z = o.kind === 'core' ? 5 : 3, y = p.y + Math.round(Math.sin(t * 3 + o.id) * 1.5)
      if (o.kind === 'trophy') { for (let n = 0; n < 40; n++) this.spr('dot', p.x - 1, y - 9 - n, { w: 3, tint: c, glow: 0.8, a: (1 - n / 40) * 0.7 }); this.spr('trophy' + o.n, p.x - 8, y - 10, { em: 0.7 }) } else
      if (o.item) { // gear lies there as itself, under a beam in its tier's colour
        const b = 16 + 12 * o.item.tier
        for (let n = 0; n < b; n++) this.spr('dot', p.x - (o.item.tier > 2 ? 1 : 0), y - 10 - n, { w: o.item.tier > 2 ? 3 : 1, tint: c, glow: 0.8, a: (1 - n / b) * 0.7 })
        this.spr(M.iconOf(o.item.base), p.x - 10, y - 13, { em: 0.6 })
      } else { this.spr('dot', p.x - (z >> 1), y - (z >> 1), { w: z, h: z, tint: c, glow: 1 }); this.spr('dot', p.x, y, { glow: 1 }) }
      const u = (t * 0.8 + o.id * 0.3) % 1
      for (let n = 0; n < 12; n++) { const a = (n / 12) * 6.283; this.spr('dot', p.x + Math.cos(a) * (5 + u * 7), y + Math.sin(a) * (5 + u * 7), { tint: c, glow: 0.7, a: 1 - u }) }
      this.light(p.x, y, 26, c, 0.9)
    }
    // shots in the air
    v.shots = v.shots.filter((q) => {
      q.t += dt
      if (q.t < 0) return true
      const k = Math.min(1, q.t / q.dur), x = q.x0 + (q.x1 - q.x0) * k, y = q.y0 + (q.y1 - q.y0) * k - Math.sin(k * Math.PI) * (q.kind === 'arrow' ? 5 : 2)
      if (q.kind === 'arrow') this.spr('dot', x - 4, y, { w: 5, h: 1, tint: [0.9, 0.88, 0.8], glow: 0.15 })
      else { const c = q.kind === 'bolt' ? [0.75, 0.5, 1.2] : q.kind === 'turret' ? [0.4, 1, 1.1] : [0.35, 1, 1.1]; this.spr('dot', x - 1, y - 1, { w: 3, h: 3, tint: c, glow: 1 }); this.light(x, y, 18, c, 0.6); if (Math.random() < 0.7) this.part({ x, y, vx: rand(-8, 8), vy: rand(-8, 8), g: 0, c, glow: 0.8, life: rand(0.1, 0.35) }) }
      return k < 1
    })
    v.arcs = v.arcs.filter((a) => {
      a.life -= dt
      for (let i = 1; i < a.pts.length; i++) {
        const [x0, y0] = a.pts[i - 1], [x1, y1] = a.pts[i], n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 2))
        for (let j = 0; j <= n; j++) this.spr('dot', x0 + ((x1 - x0) * j) / n + rand(-2, 2), y0 + ((y1 - y0) * j) / n + rand(-2, 2), { tint: Math.random() < 0.5 ? [1, 1, 1] : [0.75, 0.6, 1.2], glow: 1 })
        this.light(x1, y1, 30, [0.7, 0.6, 1.2], 0.8)
      }
      return a.life > 0
    })
    v.rings = v.rings.filter((q) => {
      q.life -= dt; q.r = Math.max(0, q.r + q.v * dt)
      const n = Math.max(10, Math.round(q.r * 1.2))
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; this.spr('dot', q.x + Math.cos(a) * q.r, q.y + Math.sin(a) * q.r * 0.8, { tint: q.c, glow: 1, a: q.life / q.max }) }
      return q.life > 0
    })
    v.flash *= this.calm.flash ? 0 : Math.exp(-dt * 5)
    if (v.flash > 0.02) this.light(hx + 40, hy, 260, [1, 0.95, 1], v.flash * 1.3)
  }

  private yard(dt: number, m: M.Mine) {
    const t = this.t
    if (!m.yard || this.risen.yard < 1) return
    const x = PLACE.yard.x, h = M.hero(m), on = M.focused(m, 'yard')
    this.tube(x, 0, 120, 1, NEON.yard, 0.7 * this.dim.yard)
    this.light(x + 103, -76, 66, NEON.yard, 1.0); this.light(x + 96, -56, 46, [1, 0.9, 0.7], 0.3); this.light(x + 12, -6, 26, [1.2, 0.7, 0.3], 0.3); this.light(x + 45, -45, 22, [1.1, 0.8, 0.5], 0.25)
    this.panel('yard', m.bout / M.BOUT_SEC, NEON.yard, 'off')
    // the dummy shakes when hit; the target stands behind it
    this.dummyHit = Math.max(0, this.dummyHit - dt * 3)
    this.spr('target', x + 100, -39)
    this.spr('dummy', x + 84 + Math.round(Math.sin(t * 40) * this.dummyHit * 1.5), -29)
    // the hero's swing: quick in focus, an occasional one otherwise
    const style = h.style, ranged = style !== 'melee', hx = x + (ranged ? 58 : 62), period = on ? 0.9 : 4.5, u = (t % period) / period
    // away in the cave: nobody spars; broken after a raid: the hero sits idle, shorting out, until repaired
    const away = !!this.raid, broken = m.raid.broken
    const f = away || broken ? 0 : u < 0.45 ? 0 : u < 0.62 ? 1 : u < 0.8 ? 2 : 0
    if (f === 2 && this.heroFrame !== 2) {
      const hand = { x: hx + 18, y: -9 }
      if (style === 'melee') { this.dummyHit = 1; this.sparks(x + 88, -14, m.train === 'defence' ? [0.4, 0.7, 1] : [1, 0.8, 0.4], 10); for (let i = 0; i < 5; i++) this.part({ x: x + 92, y: rand(-22, -10), vx: rand(5, 40), vy: rand(-40, -5), c: [0.75, 0.62, 0.42], life: rand(0.4, 1) }) }
      else this.shots.push({ x: hand.x, y: hand.y, tx: style === 'ranged' ? x + 107 : x + 92, ty: style === 'ranged' ? -33 : -16, t: 0, magic: style === 'magic' })
    }
    this.heroFrame = f
    this.shots = this.shots.filter((s) => {
      s.t += dt * 4
      const k = Math.min(1, s.t), sx = s.x + (s.tx - s.x) * k, sy = s.y + (s.ty - s.y) * k - Math.sin(k * Math.PI) * 4
      if (s.magic) { this.spr('dot', sx - 1, sy - 1, { w: 3, h: 3, tint: [0.75, 0.5, 1.2], glow: 0.9 }); this.light(sx, sy, 20, [0.7, 0.45, 1], 0.6); this.part({ x: sx, y: sy, vx: rand(-8, 8), vy: rand(-8, 8), g: 0, c: [0.7, 0.5, 1.1], glow: 0.8, life: rand(0.15, 0.4) }) }
      else this.spr('dot', sx - 4, sy, { w: 5, h: 1, tint: [0.85, 0.85, 0.9], glow: 0.1 })
      if (k < 1) return true
      if (s.magic) { this.dummyHit = 1; for (let i = 0; i < 26; i++) { const a = rand(0, 6.283), v = rand(15, 80); this.part({ x: s.tx, y: s.ty, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 15, c: Math.random() < 0.3 ? [1, 1, 1] : [0.7, 0.45, 1], glow: 0.9, life: rand(0.25, 0.7) }) } } else this.sparks(s.tx, s.ty, [1, 0.75, 0.4], 8)
      return false
    })
    if (!away) this.hero(hx, -22 + (broken ? 1 : 0), f, style, this.looks(m), { a: broken ? 0.75 : 1 })
    if (!away && broken && Math.random() < dt * 3) this.sparks(hx + 12, -14, [0.5, 0.9, 1], 4)
    this.light(hx + 12, -14, 18, [0.5, 0.95, 1.05], 0.25)
  }

  /** Wires strung between poles and roofs, with small bulbs that sway. */
  private wires(m: M.Mine) {
    const t = this.t, H = (b: M.Building) => m[b] && this.risen[b] >= 1
    const runs: [number, number, number, number, M.Building, number][] = [
      [PLACE.jeweler.x + 86, -58, 366, -58, 'jeweler', 0], [366, -58, PLACE.armory.x + 5, -70, 'jeweler', 1], [PLACE.armory.x + 99, -70, 584, -58, 'armory', 2],
      [PLACE.forester.x + 1, -32, -322, -58, 'farm', 3], [-322, -58, PLACE.farm.x + 90, -62, 'farm', 0], [PLACE.butcher.x + 3, -78, -918, -58, 'butcher', 1],
    ]
    const bulbs: [number, number, number][] = [[1, 0.5, 0.85], [0.4, 1, 0.65], [1, 0.62, 0.3], [0.5, 0.7, 1]]
    for (const [x0, y0, x1, y1, b, k] of runs) {
      if (!H(b) || (b === 'jeweler' && k === 1 && !H('armory'))) continue
      const n = Math.ceil(Math.abs(x1 - x0) / 2), sag = Math.abs(x1 - x0) * 0.12, sway = Math.sin(t * 0.9 + x0) * 1.2
      for (let i = 0; i <= n; i++) {
        const u = i / n, y = y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * (sag + sway)
        this.spr('dot', Math.round(x0 + (x1 - x0) * u), Math.round(y), { tint: [0.1, 0.1, 0.12] })
        if (i % 7 === 3) { const c = bulbs[(i + k) % 4], on = 0.55 + 0.45 * Math.sin(t * 1.3 + i * 0.7); this.spr('dot', Math.round(x0 + (x1 - x0) * u), Math.round(y) + 1, { w: 1, h: 2, tint: c, glow: 0.4 * on }); if (i % 14 === 3) this.light(x0 + (x1 - x0) * u, y + 2, 12, c, 0.18 * on) }
      }
    }
  }
  /** How far each room has been dug (0 to 1), and where the lift is. */
  private dugOut: Record<M.Room, number> = { crew: 1, lab: 1, trade: 1, beacon: 1, town: 1, pool: 1 }
  private cab = { y: 0, to: 0, wait: 2 }
  private roomT = 0
  /** A room breaks through, or the beacon goes up. */
  digOut(r: M.Room) {
    const q = ROOM_AT[r]
    this.dugOut[r] = 0; this.shake = 1
    for (let i = 0; i < 90; i++) this.part({ x: q.x + rand(0, q.w), y: q.y - rand(0, r === 'beacon' ? 6 : q.h), vx: rand(-50, 50), vy: rand(-70, 10), c: Math.random() < 0.3 ? [0.75, 0.7, 0.66] : [0.45, 0.4, 0.38], life: rand(0.5, 1.6), size: Math.random() < 0.4 ? 2 : 1, fl: q.y - 7 })
    for (let i = 0; i < 24; i++) this.part({ x: q.x + rand(0, q.w), y: q.y - rand(0, r === 'beacon' ? 12 : q.h), vx: rand(-12, 12), vy: rand(-12, -2), g: 0, puff: true, c: [0.75, 0.7, 0.68], life: rand(1, 2.4) })
  }
  /** Look at a room, or at everything below. */
  lookAt(r: M.Room | 'below') {
    this.touched = true
    if (r === 'below') this.want = { x: -34, y: 215, zoom: Math.min(this.h / 340, this.w / 372) }
    else if (r === 'town') this.want = { x: -300, y: this.caveFloor(-300) - 46, zoom: Math.min(this.h / 210, this.w / (this.w < 720 ? 250 : 470)) }
    else { const q = ROOM_AT[r]; this.want = { x: q.x + q.w / 2, y: q.y - q.h / 2 + (this.h > this.w ? 40 : 14), zoom: Math.min(this.h / (q.h * 2.4), this.w / (q.w + 24)) } }
    this.clamp(this.want)
  }
  /** The lift, the rooms along it and who works there, and the beacon on the surface. */
  private below(dt: number, m: M.Mine) {
    const t = this.t, dug = (r: M.Room) => m.dug[r] && this.dugOut[r] >= 1
    this.roomT += dt
    for (const r of M.ROOMS) {
      if (m.dug[r]) { this.dugOut[r] = Math.min(1, this.dugOut[r] + dt / 1.2); continue }
      if (!M.roomOffered(m, r)) continue
      const q = ROOM_AT[r], ok = M.canPay(m, M.ROOM[r].cost)
      const blue = r === 'town' ? 'square' : r, bx = r === 'town' ? SQUARE : q.x, by = r === 'town' ? this.ground(SQUARE, 62) - 44 : q.y - q.h
      this.spr(blue, bx, by, { tint: ok ? [0.4, 1, 1.15].map((v) => v * (0.85 + 0.2 * Math.sin(t * 4))) : [0.26, 0.42, 0.5], glow: ok ? 0.22 : 0.03, a: -1 })
    }
    const deep = (['town', 'trade', 'lab', 'crew'] as const).find((r) => m.dug[r])
    if (deep) { // the shaft, with its counterweight cable and the cab
      const foot = deep === 'town' ? this.ground(LIFT.x, 16) : LIFT.floors[deep]
      if (deep === 'town') LIFT.floors.town = foot
      for (let y = 2; y < foot; y += 16) this.spr('liftshaft', LIFT.x, y, { sh: Math.min(16, foot - y) })
      if (m.dug.lab && this.dugOut.lab > 0.3) this.spr('tunnel', -66, LIFT.floors.lab - 21)
      const stops = [22, ...(['crew', 'lab', 'trade', 'town'] as const).filter((r) => m.dug[r]).map((r) => LIFT.floors[r])], cab = this.cab
      if (Math.abs(cab.to - cab.y) < 0.5) { cab.y = cab.to || 22; if ((cab.wait -= dt) <= 0) { cab.to = stops[Math.floor(Math.random() * stops.length)]; cab.wait = rand(2, 6) } } else cab.y += Math.sign(cab.to - cab.y) * Math.min(Math.abs(cab.to - cab.y), dt * 46)
      const y = Math.round(cab.y)
      this.spr('dot', LIFT.x + 7, 2, { w: 1, h: Math.max(0, y - 22), tint: [0.5, 0.5, 0.56] })
      this.spr('liftcab', LIFT.x + 1, y - 20); this.light(LIFT.x + 8, y - 14, 34, [1.2, 0.95, 0.6], 0.5)
      if (m.dug.lab) this.light(-39, LIFT.floors.lab - 12, 34, [1.2, 0.9, 0.5], 0.55)
    }
    if (m.dug.pool) { // the way down: a hatch beside the drill and a ladder
      const q = ROOM_AT.pool, x = q.x + 9, g = groundY(x + 6)
      for (let y = g + 1; y < q.y - q.h + 4; y += 8) this.spr('ladder', x, y, { sh: Math.min(8, q.y - q.h + 4 - y) })
      this.spr('hatch', x - 3, g - 4)
    }
    for (const r of ['pool', 'crew', 'lab', 'trade', 'beacon'] as const) if (m.dug[r]) { const q = ROOM_AT[r]; if (r === 'beacon' && this.raid) continue; const k = 1 - (1 - this.dugOut[r]) ** 3, h = Math.max(1, Math.round(q.h * k)); this.spr(r, q.x, r === 'beacon' ? q.y - h : q.y - q.h, { sh: h }) }
    if (dug('pool')) this.pool(dt)
    if (dug('crew')) {
      const { x, y, h } = ROOM_AT.crew, top = y - h, sway = Math.sin(t * 0.8) * 1.5, fire = 0.75 + 0.25 * Math.sin(t * 11) * Math.sin(t * 7.3)
      this.light(x + 99 + sway, top + 24, 62, [1.3, 0.95, 0.5], 0.95); this.light(x + 112, top + 41, 34, [1.4, 0.6, 0.2], 0.8 * fire); this.light(x + 40, top + 26, 50, [1.1, 0.8, 0.5], 0.35)
      if (Math.random() < dt * 3) this.part({ x: x + rand(110, 115), y: top + 42, vx: rand(-3, 3), vy: rand(-14, -6), g: 0, c: [1, 0.6, 0.2], glow: 0.8, life: rand(0.2, 0.5) })
      // the sleeper breathes out small z's
      const z = (t * 0.45) % 1.4
      if (z < 1) { const zx = Math.round(x + 14 + z * 5 + Math.sin(z * 9)), zy = Math.round(top + 34 - z * 9), a = 1 - z; for (const [i, j, w] of [[0, 0, 3], [1, 1, 1], [0, 2, 3]]) this.spr('dot', zx + i, zy + j, { w, h: 1, tint: [0.8, 0.85, 0.95], glow: 0.2, a }) }
      // someone off shift, pacing between the bunks and the table
      const u = (t * 0.07) % 2, w = u < 1 ? u : 2 - u, gx = x + 74 + Math.min(1, Math.max(0, w * 1.6 - 0.3)) * 14, moving = w > 0.19 && w < 0.81
      this.spr('runner' + (moving ? 1 + (Math.floor(t * 8) % 4) : 0), gx - 8, y - 6 - 23, { flip: u >= 1 })
    }
    if (dug('lab')) {
      const { x, y, h } = ROOM_AT.lab, top = y - h, busy = m.project ? 1 : 0.4
      this.light(x + 28, top + 34, 44, [0.4, 1.1, 1.3], 0.9); this.light(x + 65, top + 26, 40, [0.35, 1.1, 1], 0.5 + 0.35 * busy); this.light(x + 98, top + 18, 54, [0.8, 0.95, 1.1], 0.55); this.light(x + 28, top + 14, 50, [0.8, 0.95, 1.1], 0.3)
      // the caught mote bumps around its tank
      const mx = x + 28 + Math.sin(t * 1.7) * 5 + Math.sin(t * 4.1) * 1.5, my = top + 34 + Math.cos(t * 1.3) * 9
      for (let k = 0; k < 7; k++) { const a = t * 6 + k * 0.9, q = 1.5 + (k % 3); this.spr('dot', mx + Math.cos(a) * q, my + Math.sin(a * 1.3) * q, { w: k < 2 ? 2 : 1, h: k < 2 ? 2 : 1, tint: k % 2 ? [1, 0.35, 0.85] : [0.4, 1, 1.1], glow: 0.8 }) }
      if (Math.random() < dt * 4) this.part({ x: x + rand(22, 35), y: top + 49, vy: rand(-16, -8), g: 0, c: [0.6, 0.95, 1], life: rand(0.8, 1.6) })
      // the screen: a trace of the signal, and how far the project is
      for (let k = 0; k < 28; k++) { const v = Math.sin(k * 0.5 + t * 5 * busy) * Math.sin(k * 0.19 + t * 1.7) * 5 * (m.project ? 1 : 0.35); this.spr('dot', x + 51 + k, Math.round(top + 25 + v), { tint: [0.35, 1, 0.75], glow: 0.55 }) }
      if (m.project) { const p = 1 - m.project.left / (M.projectOf(m.project.id)!.minutes * 60); this.spr('dot', x + 51, top + 32, { w: Math.max(1, Math.round(28 * p)), h: 1, tint: [1, 0.75, 0.3], glow: 0.6 }) }
      for (let k = 0; k < 7; k++) for (let j = 0; j < 3; j++) if (Math.sin(t * (2 + k * 0.7 * busy) + j * 2.1 + k * 5) > 0.1) this.spr('dot', x + 115 + j * 2, top + 22 + k * 5, { tint: j === 1 ? [1, 0.7, 0.25] : [0.35, 1, 0.55], glow: 0.55 })
      // the researcher goes from the tank to the bench and back, faster with a project on
      const u = (t * (m.project ? 0.12 : 0.05)) % 2, w = Math.min(1, Math.max(0, (u < 1 ? u : 2 - u) * 1.8 - 0.4)), moving = w > 0 && w < 1
      this.spr('sage' + (moving ? 1 + (Math.floor(t * 7) % 4) : 0), x + 38 + w * 34, y - 6 - 23, { flip: moving ? u >= 1 : w < 0.5 })
    }
    if (dug('trade')) {
      const { x, y, h } = ROOM_AT.trade, top = y - h
      // two lanterns on hooks, swinging out of step
      for (const [dx, c, ph] of [[30, [1.3, 0.7, 0.3], 0], [102, [1.1, 0.45, 1.1], 1.7]] as const) {
        const sx = Math.round(Math.sin(t * 1.1 + ph) * 1.4), lx = x + dx + sx
        this.spr('dot', x + dx, top + 9, { w: 1, h: 5, tint: [0.3, 0.26, 0.24] }); this.spr('dot', lx - 1, top + 14, { w: 4, h: 1, tint: [0.3, 0.26, 0.24] }); this.spr('dot', lx, top + 15, { w: 2, h: 3, tint: [...c], glow: 0.8 }); this.spr('dot', lx - 1, top + 18, { w: 4, h: 1, tint: [0.3, 0.26, 0.24] })
        this.light(lx + 1, top + 18, 58, [...c], 0.85)
      }
      this.light(x + 66, top + 34, 50, [1.1, 0.7, 0.9], 0.45)
      const bob = Math.sin(t * 1.4) > 0.3 ? 2 : 0
      this.spr('trader' + bob, x + 53, top + 21, { sh: 21 }) // behind the counter: only what shows above it
      if (m.offers.some((o) => o.item && !o.sold)) { const o = m.offers.find((q) => q.item && !q.sold)!, c = TIER_C[o.item!.tier]; this.spr('dot', x + 50, top + 39, { w: 2, h: 3, tint: c, glow: 0.7 }); this.light(x + 51, top + 40, 16, c, 0.5) }
    }
    if (dug('town')) this.caveTown(dt, m)
    if (dug('beacon')) {
      const { x, y, h } = ROOM_AT.beacon, top = y - h, beat = (t * 0.5) % 1, sway = Math.sin(t * 0.7) * 1.2, c = [1, 0.4, 0.85]
      const px = Math.round(x + 36 + sway), py = top + 56 + Math.round(Math.sin(t * 0.9) * 2)
      this.spr('dot', x + 36, top + 26, { w: 1, h: py - top - 26, tint: [0.4, 0.4, 0.46] })
      this.spr('plumb', px - 10, py, { em: 0.3 + 0.4 * Math.max(0, 1 - beat * 3) }); this.light(px, py + 20, 60, c, 0.55 + 0.4 * Math.max(0, 1 - beat * 3))
      // every beat a ring of light leaves the point and drops down the hole
      const ry = py + 46 + beat * (y - 14 - py - 46), rw = 3 + beat * 8
      if (beat < 0.92) { this.spr('dot', px - rw, ry, { w: rw * 2 + 1, h: 1, tint: c, glow: 0.8 * (1 - beat * 0.6) }); this.light(px, ry, 18, c, 0.5) }
      this.light(x + 36, y - 12, 34, c, 0.4); this.light(x + 27, top + 17, 22, c, 0.35)
      if (t % 1.6 < 0.2) { this.spr('dot', x + 35, top - 1, { w: 2, h: 2, tint: [1, 0.25, 0.2], glow: 0.8 }); this.light(x + 36, top, 18, [1, 0.25, 0.2], 0.6) }
      this.tube(x, 0, 72, 1, c, 0.6)
      if (Math.random() < dt * 6) this.part({ x: x + rand(26, 46), y: y - 16, vx: rand(-3, 3), vy: rand(-22, -8), g: 0, c, glow: 0.8, life: rand(0.5, 1.3) })
    }
  }
  /** The cast being played, if any, and whether someone is fishing at all. */
  line: M.Cast | null = null
  angling = false
  private float = { x: 0, y: 0 }
  fishFx(e: M.CastEvent, c: M.Cast) {
    const { x, y } = this.float, n = { nibble: 3, bite: 12, surge: 14, landed: 34, lost: 10 }[e]
    for (let i = 0; i < n; i++) this.part({ x: x + rand(-3, 3), y: y - 1, vx: rand(-22, 22), vy: rand(e === 'nibble' ? -14 : -60, -10), c: [0.5, 0.8, 0.9], life: rand(0.3, 0.8), fl: y })
    if (e === 'landed' && c.kind < 0) for (let i = 0; i < 20; i++) this.part({ x: ROOM_AT.pool.x + 40, y: ROOM_AT.pool.y - 40, vx: rand(-30, 30), vy: rand(-60, -10), c: [1, 0.8, 0.35], glow: 0.7, life: rand(0.4, 1.1) })
  }
  /** The flooded cave: water that moves, fish under it, and the angler on the jetty. */
  private pool(dt: number) {
    const t = this.t, { x, y, h } = ROOM_AT.pool, top = y - h, sea = top + 42, c = this.line
    const swell = (dx: number) => Math.round(Math.sin(t * 1.3 + dx * 0.14) * 0.6 + Math.sin(t * 0.8 - dx * 0.09) * 0.5)
    // the lantern on the jetty post, and the glow of what grows under water
    const sway = Math.sin(t * 0.9)
    this.light(x + 27 + sway, top + 24, 66, [1.3, 0.95, 0.5], 0.85); this.light(x + 98, sea + 18, 70, [0.2, 0.7, 0.8], 0.5); this.light(x + 134, sea + 10, 40, [0.3, 0.8, 0.7], 0.3)
    for (let k = 0; k < 97; k += 2) this.spr('dot', x + 48 + k, sea + swell(k), { w: 2, h: 1, tint: [0.42, 0.66, 0.74], glow: 0.12 })
    // light from the lantern broken up on the water
    for (let k = 0; k < 7; k++) { const w = 2 + Math.round(2 * Math.abs(Math.sin(t * 1.6 + k * 2))); this.spr('dot', x + 52 + k * 3 + Math.round(Math.sin(t + k) * 1.5), sea + 2 + k * 2, { w, h: 1, tint: [0.75, 0.6, 0.36], a: 0.6 - k * 0.07 }) }
    // shadows going round, shy of a fight
    for (let k = 0; k < 4; k++) {
      const u = t * (0.16 + k * 0.05) + k * 2.1, fx = x + 96 + Math.sin(u) * (38 - k * 5), left = Math.cos(u) < 0
      this.spr('fish' + [0, 2, 1, 0][k], fx - 13, sea + 1 + k * 2 + Math.sin(u * 2.3), { flip: left, tint: [0.16, 0.3, 0.36] })
    }
    if (Math.random() < dt * 1.2) { const bx = x + rand(56, 140); this.part({ x: bx, y: sea + 20, vy: rand(-12, -7), g: 0, c: [0.5, 0.8, 0.86], life: 1.5 }) }
    // the angler, rod up; it bends with the pull
    const fight = c?.phase === 'fight', bend = fight ? c.tension : 0, shakeX = fight && c.surge > 0 ? Math.round(rand(-1, 1)) : 0, ax = x + 33 + shakeX, breathe = Math.sin(t * 1.6) > 0.4 ? 1 : 0
    this.spr('angler', ax, top + 22 + breathe)
    const hx = ax + 13, hy = top + 32 + breathe, tipX = hx + 18 - Math.round(bend * 3), tipY = hy - 17 + Math.round(bend * 11)
    for (let i = 0; i <= 18; i++) { const u = i / 18; this.spr('dot', Math.round(hx + (tipX - hx) * u), Math.round(hy + (tipY - hy) * (u + bend * 0.5 * u * (u - 1) * -1)), { tint: i < 5 ? [0.55, 0.4, 0.28] : [0.72, 0.6, 0.44] }) }
    if (!c) { // line wound in, hook hanging
      for (let i = 1; i < 9; i++) this.spr('dot', tipX + Math.round(sway * i * 0.08), tipY + i, { tint: [0.7, 0.72, 0.76], a: 0.7 })
      this.float.x = tipX; this.float.y = sea
      return
    }
    const live = c.phase !== 'landed' && c.phase !== 'lost', bx = Math.round(x + 58 + (live ? c.dist : 0) * 80), dx = bx - x - 48
    const under = c.phase === 'bite' ? 4 : fight ? 2 : c.phase === 'wait' && Math.abs(c.t - c.nibble) < 0.18 ? 2 : 0, by = sea + swell(dx) + under
    this.float.x += (bx - this.float.x) * Math.min(1, dt * 9); this.float.y = by
    const fx = Math.round(this.float.x)
    if (live) {
      for (let i = 0; i <= 26; i++) { const u = i / 26, sag = (1 - bend) * 7 * Math.sin(u * Math.PI); this.spr('dot', Math.round(tipX + (fx - tipX) * u), Math.round(tipY + (by - 2 - tipY) * u + sag), { tint: bend > 0.88 ? [1, 0.45, 0.35] : [0.78, 0.8, 0.84], a: 0.8 }) }
      if (c.phase === 'bite') { const q = 3 + Math.round((c.t * 14) % 8); this.spr('dot', fx - q, by - 3, { w: 3, h: 1, tint: [0.7, 0.95, 1], glow: 0.3 }); this.spr('dot', fx + q - 1, by - 3, { w: 3, h: 1, tint: [0.7, 0.95, 1], glow: 0.3 }) }
      if (!fight) { this.spr('dot', fx - 1, by - 2, { w: 3, h: 2, tint: [0.95, 0.3, 0.26], glow: under > 3 ? 0 : 0.35 }); this.spr('dot', fx - 1, by, { w: 3, h: 1, tint: [0.92, 0.92, 0.9] }) }
      else { // what's on the hook: a dark shape until it is out
        const run = c.surge > 0, s = c.kind < 0 ? 'fishchest' : 'fish' + c.kind, w = this.atlas.s[s].w, wag = Math.round(Math.sin(t * (run ? 26 : 11)) * (run ? 1.4 : 0.7))
        this.spr(s, run ? fx - 3 : fx - 3, by + 2 + wag, { flip: !run && c.kind >= 0, tint: [0.26, 0.42, 0.48] })
        if (Math.random() < dt * (run ? 40 : 9)) this.part({ x: fx + rand(0, w * 0.6), y: sea, vx: rand(-14, 14), vy: rand(run ? -46 : -20, -6), c: [0.55, 0.82, 0.9], life: rand(0.25, 0.6), fl: sea + 1 })
      }
    } else if (c.phase === 'landed') { const s = c.kind < 0 ? 'fishchest' : 'fish' + c.kind; for (let i = 1; i < 6; i++) this.spr('dot', tipX, tipY + i, { tint: [0.78, 0.8, 0.84] }); this.spr(s, c.kind < 0 ? tipX - 8 : tipX - 2, tipY + (c.kind < 0 ? 6 : -2) + Math.round(Math.sin(t * 14) * 0.8), { flip: c.kind >= 0 }); this.light(tipX + 6, tipY + 10, 26, [0.8, 0.95, 1], 0.6) }
  }
  /** Lowest ground in the cave under something this wide: nothing hangs in the air. */
  private groundMemo = new Map<number, number>()
  private caveFloor(x: number) {
    x = Math.round(x)
    let y = this.groundMemo.get(x)
    if (y === undefined) { y = Math.round(S.caveAt(x).mid); while (y < LIMIT.bottom && this.open(x, y + 1)) y++; this.groundMemo.set(x, ++y) }
    return y
  }
  /** The highest ground under it: it stands there, and stone footings fill the rest. */
  private ground(x: number, w: number) { let y = 9999; for (let i = 0; i < w; i += 2) y = Math.min(y, this.caveFloor(x + i)); return y }
  private footed(n: string, x: number, h?: number) {
    const w = this.atlas.s[n].w, y = this.ground(x, w)
    for (let i = 1; i < w - 1; i += 4) { let low = y; for (let k = 0; k < 4; k++) low = Math.max(low, this.caveFloor(x + i + k)); if (low > y) this.spr('foot', x + i, y, { sh: Math.min(60, low - y + 1) }) }
    const H = this.atlas.s[n].h, k = h ?? H
    this.spr(n, x, y + 1 - k, { sh: k })
    return y + 1 - H
  }
  private raised = new Map<number, number>()
  /** A house has just been paid for: it goes up out of the ground. */
  raiseHouse(k: number) { this.raised.set(k, 0); const x = HOUSE_AT[k][1], w = this.atlas.s[HOUSE_AT[k][0]].w; for (let i = 0; i < 60; i++) { const px = x + rand(0, w); this.part({ x: px, y: this.caveFloor(px), vx: rand(-30, 30), vy: rand(-70, -10), c: [0.5, 0.46, 0.58], life: rand(0.5, 1.5), fl: this.caveFloor(px) }) } }
  private caveTown(dt: number, m: M.Mine) {
    const t = this.t, warm = [1.3, 0.9, 0.45], top = this.footed('square', SQUARE)
    this.light(SQUARE + 19, top + 4, 62, warm, 0.95)
    for (let k = 0; k < m.houses; k++) {
      const [n, x] = HOUSE_AT[k], H = this.atlas.s[n].h, up = this.raised.has(k) ? Math.min(1, this.raised.get(k)! + dt / 1.4) : 1
      if (up < 1) this.raised.set(k, up); else this.raised.delete(k)
      const y = this.footed(n, x, Math.max(1, Math.round(H * (1 - (1 - up) ** 3))))
      if (up < 1) continue
      if (k === 0) { this.light(x + 19, y + 37, 40, warm, 0.7); this.light(x + 41, y + 37, 40, warm, 0.7); this.light(x + 29, y + 12, 46, [1, 0.5, 0.8], 0.45) }
      else if (k === 1) { const sw = Math.sin(t * 2.1) * Math.max(0, Math.sin(t * 0.35)); this.spr('bell', x + 11 + Math.round(sw * 3), y + 18); this.light(x + 16, y + 26, 30, warm, 0.6); this.light(x + 16, y + 46, 22, warm, 0.5) }
      else if (k === 2) { this.light(x + 19, y + 31, 34, warm, 0.7); this.light(x + 20, y + 2, 16, [1, 0.35, 0.3], t % 1.4 < 0.7 ? 0.7 : 0.1); if (Math.sin(t * 0.9) > 0.2 && Math.random() < dt * 40) this.part({ x: x + 44, y: y + 32, vx: rand(-26, 26), vy: rand(-40, -5), c: [1, 0.85, 0.5], glow: 1, life: rand(0.2, 0.6), fl: y + 41 }) }
      else if (k === 3) { this.light(x + 30, y + 22, 60, [0.45, 1, 0.55], 0.7); if (Math.random() < dt * 3) this.part({ x: x + rand(12, 48), y: y + rand(12, 28), vx: rand(-3, 3), vy: rand(-5, 1), g: 0, c: [0.8, 1, 0.5], glow: 0.9, life: rand(0.8, 1.8) }) }
      else if (k === 4) for (let j = 0; j < 7; j++) { const on = Math.max(0, Math.sin(t * 1.3 - j * 0.7)); this.spr('dot', x + 14 + ((j * 3) % 5), y + 12 + j * 6, { w: 4 + (j % 2) * 2, h: 1, tint: [1, 0.45, 0.9], glow: 0.3 + 0.7 * on, a: 0.35 + 0.65 * on }); if (j === 3) this.light(x + 17, y + 30, 40, [1, 0.4, 0.85], 0.35 + 0.4 * on) }
      else { for (const w of [17, 29, 65, 77]) this.light(x + w, y + 32, 34, warm, 0.6); if (Math.random() < dt * 4) this.part({ x: x + 59 + rand(-1, 1), y: y - 1, vx: rand(0, 5), vy: rand(-14, -7), g: 0, puff: true, c: [0.55, 0.52, 0.62], life: rand(1.5, 3) }) }
    }
    // townsfolk, each on the terrace of its own house (two on the square); they walk, then stand a while
    const folk = ['runner', 'sage', 'trader'], wide = HOUSE_AT.filter(([n], k) => k < m.houses && this.atlas.s[n].w > 50)
    ;[['square', SQUARE] as [string, number], ...wide, ...(m.houses ? [['square', SQUARE] as [string, number]] : [])].forEach(([n, x0], i) => {
      const w = this.atlas.s[n].w - 18, y = this.ground(x0, this.atlas.s[n].w), u = (t * 0.06 + i * 0.43) % 2, q = Math.min(1, Math.max(0, (u < 1 ? u : 2 - u) * 1.8 - 0.4)), going = q > 0 && q < 1
      this.spr(folk[i % 3] + (going ? 1 + (Math.floor(t * 7 + i) % 4) : 0), x0 + 1 + q * w, y - 22, { flip: going ? u >= 1 : q > 0.5 })
    })
  }
  /** What moves up on the buildings; each has something on the building it comes from. */
  private tops(m: M.Mine) {
    const t = this.t, up = (b: M.Building) => m[b] && this.risen[b] >= 1
    const blink = (x: number, y: number, ph: number) => { if ((t + ph) % 2.2 < 0.18) { this.spr('dot', x, y, { w: 2, h: 2, tint: [1, 0.25, 0.2], glow: 0.6 }); this.light(x + 1, y + 1, 14, [1, 0.25, 0.2], 0.5) } }
    if (up('forge')) { // furnace glow through the roof glazing and the furnace room's vents, a warning light on the chimney
      const x = PLACE.forge.x, on = m.smelt >= 0
      blink(x + 14, -136, 0)
      for (let i = 0; i < 3; i++) this.light(x + 31 + i * 16, -69, 20, [1.4, 0.6, 0.22], (on ? 0.32 : 0.12) * (0.85 + 0.15 * Math.sin(t * 9 + i * 2)))
      for (const dx of [8, 21]) this.light(x + dx, -44, 10, [1.3, 0.6, 0.2], on ? 0.25 : 0.1)
    }
    if (up('jeweler')) { // warm light in the upstairs windows
      const x = PLACE.jeweler.x
      this.light(x + 44, -84, 26, [1.1, 0.8, 0.5], 0.26 + 0.03 * Math.sin(t * 1.3))
      for (const dx of [18, 70]) this.light(x + dx, -66, 12, [1.1, 0.8, 0.5], 0.2)
      this.light(x + 20, -47, 14, [1.1, 0.8, 0.5], 0.22)
    }
    if (up('armory')) { // the workshop's heat showing through the roof vents
      const x = PLACE.armory.x, on = !!m.job
      for (const dx of [35, 53, 71]) this.light(x + dx, -82, 12, [0.6, 1.1, 0.8], (on ? 0.24 : 0.1) * (0.85 + 0.15 * Math.sin(t * 5 + dx)))
    }
    if (up('forester')) { // the lookout's lamp, and a lantern swinging from its corner
      const x = PLACE.forester.x, sw = Math.sin(t * 1.7) * 2
      this.light(x + 76, -106, 30, [1.2, 0.8, 0.4], 0.3 + 0.06 * Math.sin(t * 7) * Math.sin(t * 2.3))
      this.spr('dot', Math.round(x + 93 + sw * 0.3), -99, { w: 1, h: 3, tint: [0.2, 0.2, 0.22] }); this.spr('dot', Math.round(x + 92 + sw), -96, { w: 3, h: 3, tint: [1, 0.8, 0.4], glow: 0.5 }); this.light(x + 93 + sw, -95, 12, [1, 0.8, 0.4], 0.3)
    }
    if (up('farm')) { // the windmill turns; a light on the silo
      const x = PLACE.farm.x + 35, y = -99, sp = t * 1.4
      for (let b = 0; b < 3; b++) { const an = sp + b * 2.094; for (let r = 2; r < 14; r++) this.spr('dot', Math.round(x + Math.cos(an) * r), Math.round(y + Math.sin(an) * r), { w: r < 9 ? 2 : 1, h: r < 9 ? 2 : 1, tint: [0.09, 0.09, 0.11] }); this.spr('dot', Math.round(x + Math.cos(an) * 14), Math.round(y + Math.sin(an) * 14), { tint: NEON.farm, glow: 0.4 }) }
      this.spr('dot', x - 1, y - 1, { w: 3, h: 3, tint: [0.5, 0.52, 0.56] })
      blink(PLACE.farm.x + 80, -104, 0.6)
      { // a sign hung off the silo's side on a bracket, swaying a little
        const X = PLACE.farm.x, sw = Math.round(Math.sin(t * 1.1) * 0.6)
        this.spr('dot', X + 89, -86, { w: 20, h: 2, tint: [0.1, 0.1, 0.12] }); this.spr('dot', X + 89, -84, { w: 3, h: 4, tint: [0.1, 0.1, 0.12] })
        for (const dx of [93, 105]) this.spr('dot', X + dx + sw, -84, { w: 1, h: 5, tint: [0.3, 0.3, 0.34] })
        this.spr('neonfarm', X + 90 + sw, -79); this.spr('neonfarmt', X + 90 + sw, -79, { em: 0.6 }); this.light(X + 99, -68, 64, NEON.farm, 1.0 + 0.06 * Math.sin(t * 1.7))
      }
      this.light(PLACE.farm.x + 35, -61, 16, [1.2, 0.8, 0.4], 0.3)
    }
    if (up('butcher')) { // the condenser fan turns and cold air spills down; the tank's level light
      const x = PLACE.butcher.x, an = t * 9
      for (const o of [0, Math.PI]) for (let r = 1; r < 4; r++) this.spr('dot', Math.round(x + 13 + Math.cos(an + o) * r), Math.round(-85 + Math.sin(an + o) * r), { tint: [0.1, 0.1, 0.12] })
      if (Math.random() < 0.05) this.part({ x: x + 13 + rand(-5, 5), y: -78, vx: rand(1, 5), vy: rand(2, 6), g: 0, life: rand(1.5, 2.5), puff: true, c: [0.62, 0.72, 0.8] })
      this.light(x + 99, -55, 10, [0.4, 0.85, 1], 0.2)
      blink(x + 94, -113, 1.6)
    }
  }

  /** Left of the drill: forester, farm and slaughterer. */
  private land(dt: number, m: M.Mine) {
    const t = this.t
    if (m.forester && this.risen.forester >= 1) {
      const x = PLACE.forester.x, c = m.cutter, at = c.at, sawing = at >= 0 && c.x === M.TREE_X[at] + 13
      m.trees.forEach((q, i) => {
        const X = M.TREE_X[i], a = q.grow >= 1 ? 2 : q.grow > 0.5 ? 1 : 0, s = this.atlas.s['sap' + i + a]
        const shake = q.cut > 0 && ((sawing && at === i) || this.hit[i] > 0) ? Math.round(Math.sin(t * 40)) : 0
        this.hit[i] = Math.max(0, this.hit[i] - dt)
        if (q.grow < 0.12) this.spr('stump', X - 7, -7)
        if (q.grow > 0.06) this.spr('sap' + i + a, X - s.w / 2 + shake, 2 - s.h, { em: 0.5 })
        if (a) this.light(X, -s.h * 0.7, a * 24, NEON.forester, 0.3 + 0.05 * Math.sin(t * 1.4 + i * 2))
        if (a === 2 && Math.random() < dt * 0.8) this.part({ x: X + rand(-16, 16), y: -s.h * rand(0.6, 0.9), vx: rand(-3, 3), vy: rand(3, 8), g: 0, c: [0.7, 1, 0.35], glow: 0.6, life: rand(2, 4) })
      })
      this.tube(x, 0, 96, 1, NEON.forester, 0.7)
      this.light(x + 30, -50, 62, NEON.forester, 1.05); this.light(x + 21, -20, 30, [1.1, 0.8, 0.5], 0.3)
      const n = Math.ceil((m.wood / M.maxWood(m)) * 12)
      for (let i = 0; i < n; i++) this.spr('billet', x + 9 + (i % 3 | 0) * 8 + (Math.floor(i / 3) % 2), -4 - Math.floor(i / 3) * 4)
      this.panel('forester', at >= 0 ? m.trees[at].cut : 0, NEON.forester, m.wood >= M.maxWood(m) ? 'amber' : 'off')
      this.walker('cutter', c.x, at >= 0 || c.x !== M.HOME.cutter, at >= 0)
      if (sawing && Math.random() < dt * 14) this.part({ x: M.TREE_X[at] + 3, y: rand(-20, -14), vx: rand(8, 40), vy: rand(-30, 0), c: Math.random() < 0.4 ? [0.75, 1, 0.4] : [0.66, 0.5, 0.42], glow: Math.random() < 0.4 ? 0.6 : 0, life: rand(0.3, 0.7) })
    }
    if (m.farm && this.risen.farm >= 1) {
      const x = PLACE.farm.x, f = m.farmer, busy = f.at >= 0
      this.tube(x, 0, 92, 1, NEON.farm, 0.7)
      this.light(x + 52, -16, 30, [1, 0.8, 0.6], 0.2); this.light(x + 18, -20, 32, [0.8, 0.9, 1.2], 0.3)
      const held = Math.max(...m.crops) / M.maxCrops(m)
      this.spr('dot', x + 76, -39 - Math.round(12 * held), { w: 11, h: 1 + Math.round(12 * held), tint: NEON.farm.map((v) => v * 0.6), glow: 0.12 })
      const show = m.crops.map((n, k) => (n ? k : -1)).filter((k) => k >= 0)
      show.forEach((k, i) => this.spr('crop' + k + '1', x + 1 + i * 10, -36, { em: 0.45 }))
      m.plots.forEach((q, i) => {
        const X = M.PLOT_X[i], k = q.t / M.ripeSec(m, q.k), a = k >= 1 ? 2 : k > 0.45 ? 1 : 0, c = [[0.3, 0.88, 1], [1, 0.5, 0.36], [0.65, 0.44, 1]][q.k]
        this.spr('crop' + q.k + a, X - 9, -26, { em: 0.55 })
        this.spr('bed', X - 10, -6)
        this.light(X, -14, 16 + a * 10, c, 0.2 + a * 0.12 + (a === 2 ? 0.06 * Math.sin(t * 2.4 + i) : 0))
      })
      this.panel('farm', Math.max(...m.plots.map((q) => q.t / M.ripeSec(m, q.k))), NEON.farm, m.crops.some((n) => n >= M.maxCrops(m)) ? 'amber' : 'off')
      this.walker('farmer', f.x, busy || f.x !== M.HOME.farmer, !busy)
      if (busy && f.t > 0 && Math.random() < dt * 14) this.part({ x: M.PLOT_X[f.at] + rand(-7, 7), y: rand(-18, -8), vx: rand(-6, 6), vy: rand(-26, -10), g: 30, c: [0.6, 0.72, 1], glow: 0.7, life: rand(0.3, 0.7) })
    }
    if (m.butcher && this.risen.butcher >= 1) {
      const x = PLACE.butcher.x, on = m.carve >= 0, done = on ? m.carve / M.carveSec(m) : 0
      this.tube(x, 0, 104, 1, NEON.butcher, 0.7)
      this.tube(x + 54, -40, 1, 38, NEON.violet, 0.6)
      this.light(x + 58, -84, 64, NEON.butcher, 1.05); this.light(x + 20, -26, 32, [1.1, 0.75, 0.85], 0.32)
      for (let i = 0; i < Math.min(8, m.meat); i++) this.spr('cube', x + 9 + (i % 4) * 6, i < 4 ? -25 : -31)
      this.spr('carver' + (on ? 1 + (Math.floor(t * 5) % 4) : 0), x + 54, -25 + Math.round(Math.sin(t * 2)))
      this.spr('slabtable', x + 64, -9)
      if (on) { // the beast comes apart into light above the table
        this.spr('beast0', x + 62, -28, { tint: NEON.butcher, glow: 0.14, a: -1 })
        this.spr('beast0', x + 62, -28, { a: Math.max(0.02, 1 - done), em: 0.5 })
        this.light(x + 74, -18, 30, NEON.butcher, 0.4 + 0.1 * Math.sin(t * 9))
        if (Math.random() < dt * 9) this.part({ x: x + 74 + rand(-9, 9), y: rand(-24, -12), vx: rand(-4, 4), vy: rand(-22, -8), g: 0, c: NEON.butcher, glow: 0.8, life: rand(0.4, 0.9) })
      }
      const full = m.meat >= M.maxMeat(m)
      this.panel('butcher', done, NEON.butcher, full ? 'amber' : m.pen.some((b) => b.fed < 1) && !m.crops.some((n) => n) ? 'red' : 'off')
      for (let X = M.PEN.l - 8; X < M.PEN.r + 14; X += 19) this.spr('fence', X, -20, { tint: [0.6, 0.6, 0.64] })
      for (const b of m.pen) {
        const grown = b.fed >= 1, n = grown || b.fed > 0.6 ? 'beast' : 'calf', s = this.atlas.s[n + '0'], going = b.x !== b.to || (grown && !on && !full)
        this.spr(n + (going ? Math.floor(t * 5 + b.id) % 2 : 0), b.x - s.w / 2, 1 - s.h, { flip: (grown && !on && !full ? M.PEN.l : b.to) < b.x, em: 0.5 })
        this.light(b.x, -10, 20, NEON.butcher, grown ? 0.34 : 0.14)
      }
    }
  }
  /** Seconds a tree still shakes after a click. */
  private hit = [0, 0, 0]
  /** A tree was hit by hand. */
  chop(i: number) {
    this.hit[i] = 0.25
    for (let k = 0; k < 9; k++) this.part({ x: M.TREE_X[i] + rand(-3, 3), y: rand(-22, -10), vx: rand(-45, 45), vy: rand(-60, -10), c: k % 3 ? [0.66, 0.5, 0.42] : [0.75, 1, 0.4], glow: k % 3 ? 0 : 0.7, life: rand(0.3, 0.8), size: k % 2 ? 2 : 1 })
  }

  private build(dt: number, m: M.Mine) {
    const gems = m.field
    // a faster motor lifts rock faster, up to what the eye can follow
    this.lift += dt * Math.min(3, 0.7 + 0.3 * M.perSec(m))
    this.lifts = (this.lifts + Math.floor(this.lift)) % 1e4; this.lift %= 1
    const orePhase = this.lift
    const t = this.t, s = this.atlas.s
    this.n = 0; this.lights = []
    const hw = this.w / 2 / this.cam.zoom + 60
    this.wires(m)
    for (const p of this.props) if (Math.abs(p.x - this.cam.x) < hw && !(p.until && (p.until === 'beacon' ? m.dug.beacon || M.roomOffered(m, 'beacon') : this.built[p.until])) && !(p.after && !(m[p.after] && this.risen[p.after] >= 1))) {
      this.spr(p.s, p.x, p.y, { flip: p.flip })
      if (p.s === 'lamp') { const on = Math.sin(t * 23 + p.x) * Math.sin(t * 3.1 + p.x) > 0.93 ? 0.35 : 1; this.light(p.x + (p.flip ? 3 : 12), p.y + 8, 95, [0.35, 1.05, 1.25], 0.72 * on) }
      if (p.s === 'ruin1') this.light(p.x + 17, p.y + 36, 46, [1.2, 0.6, 0.2])
      if (p.s === 'vending') this.light(p.x + 6, p.y + 9, 26, [0.7, 0.6, 1.2], 0.3 + 0.04 * Math.sin(t * 3 + p.x))
      if (p.s === 'dish' && t % 2 < 0.15) this.light(p.x + 12, p.y + 3, 8, [1, 0.3, 0.25], 0.5)
    }

    // shaft: rock being carried up beside the turning auger, then tipped into the hopper
    this.spin = (this.spin + dt * (26 + this.kick * 90)) % 16
    this.kick *= Math.exp(-dt * 7)
    const turn = 16 - Math.floor(this.spin), top = this.cam.y - this.h / 2 / this.cam.zoom - 20, foot = Math.min(LIMIT.bottom + 8, this.cam.y + this.h / 2 / this.cam.zoom + 20)
    const hoist = Math.sin(t * 1.3) * 7
    for (let y = Math.max(-4, Math.floor((top + 4) / 16) * 16 - 4); y < foot; y += 16) this.spr('auger', -7, y, { sy: turn, sh: 16 })
    for (let k = Math.max(0, Math.floor(top / 18)); k * 18 < foot + 18; k++) { const y = (k - orePhase) * 18; if (y > -6) this.spr('ore' + this.oreAt(k, m) + (k % 3), k % 2 ? 3 : -8, y, { em: 0.35 }) }
    for (let k = 0, y = 26; y < LIMIT.bottom; k++, y += 42) if (y > top - 60 && y < foot + 60) { const x = k % 2 ? 12 : -16; this.spr('wall', x, y); this.light(x + 2, y + 3, 58, [1.25, 0.74, 0.25], 1 + this.kick * 0.6) }

    // rig
    this.street(dt, m)
    this.spr('house', -92, -48); this.marks(dt, m); this.spr('hopper', 48, -40)
    this.spr('tower', -38, -136)
    this.spr('neondrill', -13, -157, { em: 0.6 }); this.light(0, -146, 70, NEON.drill, 1.0 + 0.08 * Math.sin(this.t * 3))
    this.spr('dot', 0, -160, { w: 1, h: 3, tint: [0.2, 0.2, 0.23] })
    this.spr('dot', -3, -112, { w: 1, h: 42 + hoist, tint: [0.12, 0.12, 0.14] }); this.spr('dot', 2, -112, { w: 1, h: 42 + hoist, tint: [0.12, 0.12, 0.14] })
    this.spr('auger', -7, -56 + hoist, { sy: turn, sh: 32 }); this.spr('auger', -7, -24 + hoist, { sy: turn, sh: 24 })
    this.spr('block', -10, -70 + hoist)
    this.spr('chute', 22, -46)
    // neon: the roofline, the foot of the base, and pulses running down the legs into the ground
    this.tube(-90, -41, 40, 1, NEON.drill, 0.8); this.tube(-58, 0, 50, 1, NEON.drill, 0.8); this.tube(8, 0, 50, 1, NEON.drill, 0.8)
    for (let i = 0; i < 9; i++) {
      const f = i / 8, k = 0.25 + 0.75 * Math.max(0, 1 - (((t * 0.9 - f) % 1) + 1) % 1 * 2.2), x = 21.5 + 9.5 * f, y = -110 + 90 * f
      for (const q of [-x, x - 1]) { this.spr('dot', q, y, { w: 1, h: 6, tint: NEON.drill.map((v) => v * (0.3 + 0.7 * k)), glow: 0.3 * k }); if (i % 2) this.light(q, y + 3, 30, NEON.drill, 0.4 * k) }
    }
    this.light(73, -46, 40, METAL[m.vein], 0.35)
    if (orePhase < 0.6) {
      const q = orePhase / 0.6, u = Math.max(0, (q - 0.7) / 0.3), x = q < 0.7 ? 23 + (q / 0.7) * 31 : 54 + u * 14, y = q < 0.7 ? -48 + ((x - 23) * 6) / 33 : -42.4 - 3 * u + 13 * u * u
      if (y < -39) this.spr('ore' + this.oreAt(0, m) + '1', x, y, { em: 0.5 })
    }
    this.spr('base', -58, -12)
    this.rising = this.rising.map((y) => y - dt * 95).filter((y) => {
      if (y > -44) { this.spr('static', -5, y, { em: 0.7 + Math.random() * 0.3 }); this.light(0, y + 4, 54, [1.2, 1.35, 1.6], 0.9 + Math.random() * 0.5); if (Math.random() < dt * 30) this.sparks(rand(-4, 4), y + 5, [0.85, 0.94, 1], 1); return true }
      this.sparks(72, -36, [0.85, 0.94, 1], 26)
      return false
    })
    if (this.haul < 2.8) {
      const q = (this.haul += dt), i = 1 - Math.pow(1 - Math.min(1, q), 3), u = Math.max(0, (q - 1.7) / 1.1), o = u * u
      const x = 73 - 170 * (1 - i) + 280 * o, y = -72 - 150 * (1 - i) - 190 * o + Math.sin(q * 5) * 1.5
      this.spr('hauler' + (Math.floor(q * 6) % 2), x - 17, y)
      this.light(x + 6, y + 8, 40, [0.4, 1.1, 1.3], 0.6)
      if (q > 0.9 && q < 1.7 && Math.random() < dt * 40) this.part({ x: x + rand(-14, 14), y: -36, vx: rand(-6, 6), vy: rand(-62, -44), c: [1, 0.78, 0.3], g: 0, life: 0.35, size: 2 })
    }
    this.light(-66, -24, 70, [1.35, 0.85, 0.3], 0.55)
    this.light(-24, -118, 50, [0.4, 1.1, 1.3], 0.42); this.light(25, -118, 50, [0.4, 1.1, 1.3], 0.42)
    this.light(73, -20, 40, [0.4, 1.1, 1.3], 0.25)
    this.light(0, -4, 52, [1.3, 0.8, 0.3], 0.7)
    const blink = t % 1.8 < 0.25
    this.spr('dot', -1, -162, { w: 3, h: 2, tint: blink ? [1, 0.22, 0.2] : [0.3, 0.06, 0.07], glow: blink ? 1 : 0.05 })

    // the great cave: mycelium light around the rim, spores drifting up inside
    const C = S.CAVE, tint = (x: number) => { const q = Math.min(1, Math.max(0, (x + 420) / 880)); return this.raid && this.zone ? ZONE_LOOK[this.zone].c.map((v) => v * 0.8) : [0.3 + 0.7 * q, 0.88 - 0.56 * q, 1 - 0.16 * q] }
    for (let i = 0, x = -975; x < 1000; i++, x += 150) { const { mid, half } = S.caveAt(x), k = 0.62 + 0.12 * Math.sin(t * 0.7 + i * 1.7); this.light(x, mid - half * 0.8, 140, tint(x), k); this.light(x + 75, mid + half * 0.8, 140, tint(x + 75), k) }
    if (this.cam.y + this.h / 2 / this.cam.zoom > C.y - C.ry && Math.random() < dt * 11) {
      const x = this.cam.x + rand(-0.55, 0.55) * this.w / this.cam.zoom, { mid, half } = S.caveAt(x)
      this.part({ x, y: mid + rand(-0.7, 0.7) * half, vx: rand(-4, 4), vy: rand(-7, -1), g: 0, c: tint(x), glow: 0.7, life: rand(2, 5) })
    }

    this.crawler(dt, m)
    this.below(dt, m)
    this.fight(dt, m)
    // gems
    for (const g of gems) {
      const born = Math.min(1, g.age / 0.35), c = GEM_RGB[g.kind].map((v) => v / 255)
      const bob = Math.round(Math.sin(t * 2.2 + g.id) * 1.4), pulse = 0.8 + 0.2 * Math.sin(t * 3 + g.id)
      this.spr('socket', g.x - 13, g.y - 13, { a: born })
      const k = born < 1 ? 1 + Math.sin(born * 3.14) * 0.5 : 1, w = Math.max(1, Math.round(s.gem0.w * born * k)), h = Math.max(1, Math.round(s.gem0.h * born * k))
      this.spr('gem' + g.kind, g.x - (w >> 1), g.y - (h >> 1) + bob, { w, h, em: 0.55 * pulse })
      this.light(g.x, g.y, 58, c, 1.75 * pulse * born)
      // a ring that calls for a click, and a glint
      const q = (t * 0.55 + g.id * 0.37) % 1
      if (g.age > 0.5) for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; this.spr('dot', g.x + Math.cos(a) * (9 + q * 13), g.y + Math.sin(a) * (9 + q * 13), { tint: c, glow: 0.7, a: (1 - q) * 0.9 }) }
      const gl = (t * 0.8 + g.id * 0.61) % 1.7
      if (gl < 0.3) { const l = gl < 0.15 ? 1 : 0; const x = g.x - 3, y = g.y - 4 + bob; this.spr('dot', x - 1 - l, y, { w: 3 + 2 * l, h: 1, glow: 1 }); this.spr('dot', x, y - 1 - l, { w: 1, h: 3 + 2 * l, glow: 1 }) }
      if (Math.random() < dt * 5) this.part({ x: g.x + rand(-7, 7), y: g.y + rand(-7, 7), vy: rand(-14, -5), g: 0, c, glow: 0.7, life: rand(0.5, 1.1) })
    }

    // sparks and rock dust along the shaft, exhaust from the house
    this.sparkT += dt * 16
    while (this.sparkT > 1) {
      this.sparkT--
      const side = Math.random() < 0.5 ? -1 : 1, y = rand(Math.max(-4, top), foot)
      if (y < -4) continue
      if (Math.random() < 0.4) this.part({ x: side * 7, y, vx: -side * rand(5, 40), vy: rand(-55, -5), c: Math.random() < 0.4 ? [1, 0.93, 0.7] : [1, 0.62, 0.2], glow: 0.9, life: rand(0.15, 0.45) })
      else this.part({ x: rand(-7, 7), y, vx: side * rand(0, 12), vy: rand(-30, 0), c: [0.5, 0.45, 0.42], life: rand(0.25, 0.6), size: Math.random() < 0.3 ? 2 : 1 })
    }
    this.smokeT -= dt
    if (this.smokeT < 0) { this.smokeT = 0.26; this.part({ x: -44, y: -50, vx: rand(3, 9), vy: rand(-17, -11), g: 0, life: rand(2.4, 3.8), puff: true, c: [0.8, 0.8, 0.84] }) }
    this.parts = this.parts.filter((p) => (p.life -= dt) > 0)
    for (const p of this.parts) {
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt
      if (p.fl !== undefined && p.y > p.fl) { p.y = p.fl; p.vy *= -0.32; p.vx *= 0.55; if (Math.abs(p.vy) < 12) { p.vy = 0; p.g = 0; p.vx *= 0.8 } }
      const q = p.life / p.max
      if (p.puff) { const n = 'puff' + Math.min(2, Math.floor((1 - q) * 3)); this.spr(n, p.x - s[n].w / 2, p.y - s[n].h / 2, { a: q * 0.62, tint: p.c }) }
      else this.spr('dot', p.x, p.y, { w: p.size, h: p.size, tint: p.c, glow: p.glow, a: Math.min(1, q * 2) })
    }
    // ash on the wind, wrapped around the view so it's everywhere
    const vw = this.w / this.cam.zoom + 40, vh = Math.min(420, this.h / this.cam.zoom + 40)
    for (const a of this.ash) {
      a.x = (a.x + (dt * (5 + a.v)) / vw) % 1; a.y = (a.y + (dt * a.v) / vh) % 1
      const wrap = (v: number, o: number, n: number) => o + ((((v * n - o) % n) + n) % n)
      const x = wrap(a.x, this.cam.x - vw / 2, vw) + Math.sin(t + a.p) * 4, y = wrap(a.y, this.cam.y - vh / 2, vh)
      if (y < groundY(x)) this.spr('dot', x, y, { tint: [0.75, 0.74, 0.76], a: 0.7 })
    }
  }

  draw(dt: number, m: M.Mine) {
    const gl = this.gl
    this.t += dt
    const e = 1 - Math.exp(-dt * 14), c = this.cam, o = this.want
    // ease zoom and position together so the point under the cursor stays put
    const z0 = c.zoom
    c.zoom += (o.zoom - c.zoom) * e
    const k = Math.abs(o.zoom - z0) > 1e-4 ? (1 / c.zoom - 1 / z0) / (1 / o.zoom - 1 / z0) : e
    c.x += (o.x - c.x) * k; c.y += (o.y - c.y) * k
    if (this.raid) this.raidCam()
    for (const p of M.PLACES) this.dim[p] += ((M.focused(m, p) ? 1 : 0.45) - this.dim[p]) * (1 - Math.exp(-dt * 3))
    this.build(dt, m)
    this.shake *= this.calm.shake ? 0 : Math.exp(-dt * 12)
    const cx = c.x + rand(-1, 1) * this.shake * 1.5, cy = c.y + rand(-1, 1) * this.shake * 1.5

    const scale = c.zoom * this.dpr, W = this.canvas.width, H = this.canvas.height
    const left = cx - W / 2 / scale, top = cy - H / 2 / scale
    const ox = Math.floor(left) - 1, oy = Math.floor(top) - 1
    const w = Math.ceil((W / scale + 4) / 8) * 8, h = Math.ceil((H / scale + 4) / 8) * 8
    this.target('scene', w, h)
    for (const n of ['a1', 'b1']) this.target(n, w >> 1, h >> 1)
    for (const n of ['a2', 'b2']) this.target(n, w >> 3, h >> 3)

    // nearest lights first when there are more than the shader takes
    const near = this.lights.filter((l) => l[0] + l[2] > ox && l[0] - l[2] < ox + w && l[1] + l[2] > oy && l[1] - l[2] < oy + h)
      .map((l) => [l, (l[2] * (l[3] + l[4] + l[5])) / (1 + Math.hypot(l[0] - c.x, l[1] - c.y) / 150)] as const).sort((a, b) => b[1] - a[1]).slice(0, S.MAX_LIGHTS).map((q) => q[0])
    const lp = new Float32Array(S.MAX_LIGHTS * 4), lc = new Float32Array(S.MAX_LIGHTS * 3)
    near.forEach((l, i) => { lp.set([l[0], l[1], l[2], 0], i * 4); lc.set([l[3], l[4], l[5]], i * 3) })
    const setLights = (u: (n: string) => WebGLUniformLocation | null) => { gl.uniform1i(u('uLn'), near.length); gl.uniform4fv(u('uLp'), lp); gl.uniform3fv(u('uLc'), lc) }
    const bind = (u: (n: string) => WebGLUniformLocation | null, list: [string, WebGLTexture][]) => list.forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u(n), i) })

    let P = this.prog.scene
    gl.useProgram(P.p)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.rt.scene.fb); gl.viewport(0, 0, w, h)
    gl.uniform2f(P.u('uOrg'), ox, oy); gl.uniform2f(P.u('uCam'), c.x, c.y); gl.uniform1f(P.u('uT'), this.t)
    gl.uniform4fv(P.u('uZone'), this.raid ? ZONE_LOOK[this.zone].tint : [1, 1, 1, 0])
    setLights(P.u)
    bind(P.u, [['uCol', this.tex.ground], ['uNrm', this.tex.normal], ['uCity0', this.tex.city0], ['uCity1', this.tex.city1], ['uCity2', this.tex.city2]])
    gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3)

    P = this.prog.sprite
    gl.useProgram(P.p)
    gl.uniform2f(P.u('uOrg'), ox, oy); gl.uniform2f(P.u('uSize'), w, h)
    setLights(P.u); bind(P.u, [['uAtlas', this.tex.atlas]])
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * STRIDE)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n)

    P = this.prog.blur
    gl.useProgram(P.p); gl.bindVertexArray(this.empty)
    const blur = (from: string, to: string, dx: number, dy: number, first = 0) => {
      const a = this.rt[from], b = this.rt[to]
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, b.w, b.h)
      gl.uniform2f(P.u('uDir'), dx / b.w, dy / b.h); gl.uniform2f(P.u('uOut'), b.w, b.h); gl.uniform1f(P.u('uFirst'), first)
      bind(P.u, [['uTex', a.tex]]); gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    blur('scene', 'a1', 1, 0, 1); blur('a1', 'b1', 0, 1); blur('b1', 'a1', 1, 0); blur('a1', 'b1', 0, 1)
    blur('b1', 'a2', 1, 0); blur('a2', 'b2', 0, 1); blur('b2', 'a2', 1, 0); blur('a2', 'b2', 0, 1)

    P = this.prog.final
    gl.useProgram(P.p)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H)
    gl.uniform2f(P.u('uScreen'), W, H); gl.uniform2f(P.u('uOff'), left - ox, top - oy); gl.uniform2f(P.u('uSize'), w, h); gl.uniform1f(P.u('uScale'), scale)
    bind(P.u, [['uScene', this.rt.scene.tex], ['uB1', this.rt.b1.tex], ['uB2', this.rt.b2.tex]])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
