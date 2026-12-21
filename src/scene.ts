import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { Particles } from './particles'
import * as C from './core/content'
import * as R from './core/run'
import { RIG_CENTER_Y, SEG, SHAFT, STRATUM_M, TURRET_SLOTS, hash, stratumOf, veinAt, wallJag } from './core/world'

// The world: a side cross-section of the shaft under a gray brutalist skyline. Drawn at a low resolution and
// scaled up with hard pixels; only neon things are bright enough to bloom. Everything is placed camera-relative
// in JS (doubles), so the GPU only ever sees small numbers even kilometres down.

const SEGS = 44
const MAX_ENEMIES = 80
const MAX_LINES = 400

const col = (r: number, g: number, b: number) => new THREE.Color(r, g, b)
export const NEON = {
  cyan: col(0.25, 1.6, 2.2),
  magenta: col(2.2, 0.35, 1.8),
  yellow: col(2.2, 1.7, 0.25),
  green: col(0.45, 2.2, 0.6),
  orange: col(2.4, 0.8, 0.15),
  violet: col(1.1, 0.45, 2.4),
  red: col(2.4, 0.15, 0.25),
  white: col(2, 2, 2),
}
const ORE = [NEON.cyan, NEON.magenta, NEON.yellow, NEON.green, NEON.orange, NEON.violet]
export const oreColor = (stratum: number) => ORE[stratum % ORE.length]

interface Line { x1: number; y1: number; x2: number; y2: number; c: THREE.Color; life: number; max: number }

export class World {
  readonly canvas: HTMLCanvasElement
  readonly particles = new Particles()
  private renderer: THREE.WebGLRenderer
  private composer: EffectComposer
  private bloom: UnrealBloomPass
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(40, 1, 0.5, 400)
  private walls: THREE.InstancedMesh
  private backs: THREE.InstancedMesh
  private veinMesh: THREE.InstancedMesh
  private enemyMesh: THREE.InstancedMesh
  private droneMesh: THREE.InstancedMesh
  private turretMesh: THREE.InstancedMesh
  private seamLines: THREE.InstancedMesh
  private seal = new THREE.Group()
  private sealCore: THREE.Mesh
  private surface = new THREE.Group()
  private drill = new THREE.Group()
  private bit: THREE.Mesh
  private ring: THREE.Mesh
  private ringMat: THREE.MeshBasicMaterial
  private cable: THREE.Mesh
  private plug: THREE.Mesh
  private drillLight = new THREE.PointLight(0x66eeff, 14, 10, 2)
  private fog = new THREE.Fog(0x8d9196, 40, 170)
  private sky = new THREE.Color()
  private lines: Line[] = []
  private lineGeo = new THREE.BufferGeometry()
  private linePos = new Float32Array(MAX_LINES * 6)
  private lineCol = new Float32Array(MAX_LINES * 6)
  private shake = 0
  private time = 0
  private camY = 0
  private panelPx = 0
  private panelBottomPx = 0
  private cssW = 1
  private cssH = 1
  pixelScale = 3
  private camZ = 45

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(1)
    this.scene.fog = this.fog
    this.scene.background = this.sky
    this.scene.add(new THREE.HemisphereLight(0xc9ccd2, 0x1c1d20, 1.0))
    const sun = new THREE.DirectionalLight(0xffffff, 1.3)
    sun.position.set(-20, 40, 30)
    this.scene.add(sun, this.drillLight)

    const box = new THREE.BoxGeometry(1, 1, 1)
    const rock = new THREE.MeshLambertMaterial({ color: 0xffffff })
    const glow = () => new THREE.MeshBasicMaterial({ color: 0xffffff })
    this.walls = new THREE.InstancedMesh(box, rock, SEGS * 2)
    this.backs = new THREE.InstancedMesh(box, rock, SEGS)
    this.veinMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.45, 0), glow(), SEGS)
    this.enemyMesh = new THREE.InstancedMesh(box, glow(), MAX_ENEMIES)
    this.droneMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.35, 0), glow(), 16)
    this.turretMesh = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ color: 0xffffff }), TURRET_SLOTS.length * 2)
    this.seamLines = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 0.1), glow(), 4)
    const white = new THREE.Color(1, 1, 1)
    for (const m of [this.walls, this.backs, this.veinMesh, this.enemyMesh, this.droneMesh, this.turretMesh, this.seamLines]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      m.frustumCulled = false
      for (let i = 0; i < m.count; i++) m.setColorAt(i, white)
      this.scene.add(m)
    }

    this.buildSurface()
    this.scene.add(this.surface)

    const steel = new THREE.MeshLambertMaterial({ color: 0x7c7f85, flatShading: true })
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.4, 1.7), steel)
    body.position.y = 2.6
    this.bit = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.9, 6), new THREE.MeshLambertMaterial({ color: 0xb8bbc0, flatShading: true }))
    this.bit.rotation.x = Math.PI
    this.bit.position.y = 0.95
    this.ringMat = new THREE.MeshBasicMaterial({ color: NEON.cyan })
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.12, 4, 8), this.ringMat)
    this.ring.rotation.x = Math.PI / 2
    this.ring.position.y = 1.65
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.1), new THREE.MeshBasicMaterial({ color: NEON.cyan }))
    lamp.position.set(0, 3.2, 0.86)
    this.drill.add(body, this.bit, this.ring, lamp)
    this.cable = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1, 0.12), new THREE.MeshLambertMaterial({ color: 0x3c3e42 }))
    this.plug = new THREE.Mesh(new THREE.BoxGeometry(SHAFT * 2 + 0.4, 60, 6), new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(0.2, 0.2, 0.21) }))

    // The Seal: a cluster of glowing shards.
    this.sealCore = new THREE.Mesh(new THREE.OctahedronGeometry(1.6, 0), new THREE.MeshBasicMaterial({ color: NEON.red }))
    this.seal.add(this.sealCore)
    for (let i = 0; i < 6; i++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.1, 0.2) }))
      shard.userData.k = i
      this.seal.add(shard)
    }
    this.seal.visible = false

    this.lineGeo.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3).setUsage(THREE.DynamicDrawUsage))
    this.lineGeo.setAttribute('color', new THREE.BufferAttribute(this.lineCol, 3).setUsage(THREE.DynamicDrawUsage))
    const lineObj = new THREE.LineSegments(this.lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }))
    lineObj.frustumCulled = false

    this.scene.add(this.drill, this.cable, this.plug, this.seal, lineObj, this.particles.points)

    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.8, 0.2, 0.92)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
  }

  private buildSurface() {
    const conc = (shade: number) => new THREE.MeshLambertMaterial({ color: new THREE.Color(shade, shade, shade * 1.02) })
    const add = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
      mesh.position.set(x, y, z)
      this.surface.add(mesh)
      return mesh
    }
    add(400, 2, 200, 0, -1, -103.5, conc(0.24))
    const towers = conc(0.17)
    for (let i = 0; i < 46; i++) {
      const x = (hash(i, 1) - 0.5) * 220
      const z = -28 - hash(i, 2) * 110
      if (Math.abs(x) < 10 && z > -45) continue
      const w = 5 + hash(i, 3) * 16
      const h = 18 + hash(i, 4) ** 1.6 * 110
      add(w, h, 6 + hash(i, 5) * 14, x, h / 2, z, towers)
      if (hash(i, 6) > 0.55) add(w * 1.4, 2, 4, x, h * (0.3 + hash(i, 7) * 0.5), z + 1, towers)
      if (hash(i, 8) > 0.8) {
        const light = add(0.6, 0.6, 0.2, x + w * 0.3, h + 0.6, z, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.2, 0.2) }))
        light.userData.blink = hash(i, 9) * 6
      }
    }
    for (let i = 0; i < 6; i++) add(80 + hash(i, 11) * 60, 1.2, 2, (hash(i, 12) - 0.5) * 80, 25 + hash(i, 13) * 50, -60 - hash(i, 14) * 40, towers)
    const steel = conc(0.33)
    add(0.5, 12, 0.5, -3.4, 6, 0.5, steel)
    add(0.5, 12, 0.5, 3.4, 6, 0.5, steel)
    add(7.4, 0.6, 0.8, 0, 12, 0.5, steel)
    add(9, 0.4, 0.4, 0, 7, 0.5, steel)
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.18, 4, 10), steel)
    wheel.position.set(0, 12.9, 0.5)
    wheel.userData.spin = true
    this.surface.add(wheel)
    const beacon = add(0.5, 0.5, 0.5, 0, 13.6, 0.5, new THREE.MeshBasicMaterial({ color: NEON.cyan }))
    beacon.userData.blink = 0
    add(6, 3, 4, -9, 1.5, -1, conc(0.48))
    add(4, 5, 4, 9, 2.5, -1.5, conc(0.5))
    add(1, 9, 1, 11.5, 4.5, -2, steel)
  }

  resize(cssW: number, cssH: number, panelPx: number, panelBottomPx = 0) {
    this.pixelScale = Math.max(2, Math.round(Math.min(cssW, cssH) / 200))
    const w = Math.max(1, Math.floor(cssW / this.pixelScale))
    const h = Math.max(1, Math.floor(cssH / this.pixelScale))
    this.renderer.setSize(w, h, false)
    this.composer.setSize(w, h)
    this.bloom.resolution.set(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    // Portrait: fit ~16 m of width; landscape: fit ~22 m of height.
    this.camZ = Math.max(30, Math.min(55, 16 / (0.728 * this.camera.aspect)))
    this.panelPx = panelPx
    this.panelBottomPx = panelBottomPx
    this.cssW = cssW
    this.cssH = cssH
  }

  bump(amount: number) {
    this.shake = Math.min(1.2, this.shake + amount)
  }

  line(x1: number, y1: number, x2: number, y2: number, c: THREE.Color, life = 0.12) {
    if (this.lines.length >= MAX_LINES) this.lines.shift()
    this.lines.push({ x1, y1, x2, y2, c, life, max: life })
  }

  /** A jagged electric line through points (world coords). */
  bolt(pts: number[], c: THREE.Color, life = 0.18) {
    for (let i = 0; i + 3 < pts.length; i += 2) {
      let px = pts[i], py = pts[i + 1]
      const steps = 4
      for (let k = 1; k <= steps; k++) {
        const t = k / steps
        const nx = pts[i] + (pts[i + 2] - pts[i]) * t + (k < steps ? (Math.random() - 0.5) * 0.7 : 0)
        const ny = pts[i + 1] + (pts[i + 3] - pts[i + 1]) * t + (k < steps ? (Math.random() - 0.5) * 0.7 : 0)
        this.line(px, py, nx, ny, c, life)
        px = nx; py = ny
      }
    }
  }

  /** Turn simulation events into effects. */
  fx(e: R.Ev, depth: number) {
    const tip = -depth
    const p = this.particles
    switch (e.t) {
      case 'shot': {
        const c = e.drone ? NEON.magenta : tmpC.setRGB(1.4, 1.9, 2.2)
        this.line(e.x1, e.y1, e.x2, e.y2, e.drone ? NEON.magenta : NEON.cyan, 0.07)
        p.burst({ x: e.x2, y: e.y2, color: c, count: 4, speed: 5, life: 0.25, size: 1 })
        break
      }
      case 'arc':
        this.bolt(e.pts, NEON.cyan, 0.2)
        break
      case 'lightning':
        for (let i = 0; i < e.pts.length; i += 2) {
          this.bolt([e.pts[i] + (Math.random() - 0.5) * 2, e.pts[i + 1] + 14, e.pts[i], e.pts[i + 1]], NEON.white, 0.3)
          p.burst({ x: e.pts[i], y: e.pts[i + 1], color: NEON.cyan, count: 30, speed: 12, life: 0.5, size: 1, trail: true })
        }
        this.bump(0.4)
        break
      case 'rift':
        for (let i = 0; i < e.pts.length; i += 2) {
          this.line(e.pts[i], e.pts[i + 1], 0, tip + RIG_CENTER_Y, NEON.violet, 0.35)
          p.burst({ x: e.pts[i], y: e.pts[i + 1], color: NEON.violet, count: 30, speed: 9, life: 0.5, size: 1 })
        }
        p.burst({ x: 0, y: tip + RIG_CENTER_Y, color: NEON.violet, count: 50, speed: 14, life: 0.6, size: 1, trail: true })
        this.bump(0.3)
        break
      case 'kill': {
        const d = C.ENEMIES[e.type]
        const c = e.popped ? NEON.white : tmpC.setRGB(...d.color)
        const big = e.type === 'seal'
        p.burst({ x: e.x, y: e.y, color: c, count: big ? 260 : 18 + d.size * 20, speed: big ? 26 : 9, life: 0.6, size: 1, trail: big || d.size > 1 })
        if (big) this.bump(1.2)
        break
      }
      case 'hit':
        p.burst({ x: e.x, y: e.y, color: e.crit ? NEON.yellow : NEON.white, count: e.crit ? 24 : 10, speed: e.crit ? 12 : 7, life: 0.35, size: 1 })
        break
      case 'vein':
        p.burst({ x: e.x, y: e.y, z: 1.8, color: oreColor(stratumOf(-e.y)), count: 40, speed: 14, life: 0.7, size: 1, trail: true })
        if (e.auto) this.line(e.x, e.y, 0, tip + RIG_CENTER_Y, NEON.cyan, 0.2)
        break
      case 'tap':
        if (!e.auto) this.bump(0.1)
        p.burst({ x: 0, y: tip + 0.4, color: e.crit ? NEON.white : NEON.yellow, count: e.crit ? 30 : 12, speed: e.crit ? 14 : 10, life: 0.4, size: 1, gravity: 12 })
        break
      case 'shock':
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * Math.PI * 2
          p.emit(Math.cos(a) * 0.8, tip + RIG_CENTER_Y + Math.sin(a) * 0.8, 1, Math.cos(a) * e.r * 3.2, Math.sin(a) * e.r * 3.2, 0, 0.3, NEON.yellow, 1)
        }
        break
      case 'stratum':
        p.burst({ x: 0, y: tip, color: oreColor(e.st), count: 60, speed: 20, life: 0.9, size: 1, trail: true })
        this.bump(0.5)
        break
      case 'boss':
        this.bump(1)
        p.burst({ x: 0, y: tip - 2.8, color: NEON.red, count: 120, speed: 18, life: 0.8, size: 1, trail: true })
        break
      case 'oc':
        p.burst({ x: 0, y: tip + 1.5, color: NEON.orange, count: 70, speed: 26, life: 0.8, size: 1, trail: true })
        p.burst({ x: 0, y: tip + 1.5, color: NEON.yellow, count: 30, speed: 12, life: 0.5, size: 1 })
        this.bump(1)
        break
      case 'revive':
        p.burst({ x: 0, y: tip + 2, color: NEON.green, count: 200, speed: 24, life: 1, size: 1, trail: true })
        this.bump(1)
        break
      case 'over':
        p.burst({ x: 0, y: tip + 2, color: NEON.red, count: 300, speed: 20, life: 1.2, size: 2, trail: true })
        this.bump(1.2)
        break
      case 'bossDown':
        break
    }
  }

  update(dt: number, run: R.Run | null, s: C.Stats | null) {
    this.time += dt
    const depth = run?.depth ?? 0
    const oc = run ? R.isOverclocked(run) : false
    const tipY = -depth
    const viewH = 2 * this.camZ * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    const viewW = viewH * this.camera.aspect
    const shiftY = (this.panelBottomPx / 2 / this.cssH) * viewH
    const shiftX = (this.panelPx / 2 / this.cssW) * viewW
    this.camY = Math.min(tipY + 1.5, 4) - shiftY
    this.shake = Math.max(0, this.shake - dt * 2.5)
    const sx = (Math.random() - 0.5) * this.shake * 0.6
    const sy = (Math.random() - 0.5) * this.shake * 0.6
    this.camera.position.set(shiftX + sx, sy, this.camZ)
    this.camera.lookAt(shiftX + sx, sy, 0)

    const under = THREE.MathUtils.clamp(depth / 40, 0, 1)
    this.sky.setRGB(0.42, 0.44, 0.47).lerp(tmpC.setRGB(0.045, 0.047, 0.052), under)
    this.fog.color.copy(this.sky)
    this.fog.near = THREE.MathUtils.lerp(60, this.camZ - 8, under)
    this.fog.far = THREE.MathUtils.lerp(520, this.camZ + 45, under)

    this.surface.position.y = -this.camY
    this.surface.visible = this.camY > -60
    for (const child of this.surface.children) {
      if (child.userData.spin) child.rotation.z += dt * (oc ? 9 : 3)
      if (child.userData.blink !== undefined) child.visible = (this.time + child.userData.blink) % 2 < 1.2
    }

    const top = this.camY + viewH / 2 + 3
    const first = Math.max(0, Math.floor(-top / SEG))
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const sc = new THREE.Vector3()
    const p = new THREE.Vector3()
    let vi = 0
    for (let k = 0; k < SEGS; k++) {
      const seg = first + k
      const yMid = -seg * SEG - SEG / 2
      const stratum = stratumOf(seg * SEG)
      const tone = 0.26 + 0.06 * Math.sin(stratum * 1.7) + hash(seg, 1) * 0.04
      for (const side of [0, 1] as const) {
        const sign = side ? 1 : -1
        const width = 30
        p.set(sign * (SHAFT + wallJag(seg, side) + width / 2), yMid - this.camY, 0)
        sc.set(width, SEG + 0.02, 6)
        this.walls.setMatrixAt(k * 2 + side, m.compose(p, q, sc))
        this.walls.setColorAt(k * 2 + side, tmpC.setRGB(tone, tone, tone * 1.03))
      }
      p.set(0, yMid - this.camY, -3.4)
      sc.set(SHAFT * 2 + 2, SEG + 0.02, 1)
      this.backs.setMatrixAt(k, m.compose(p, q, sc))
      const bt = tone * 0.45
      this.backs.setColorAt(k, tmpC.setRGB(bt, bt, bt * 1.05))

      if (run && R.veinOpen(run, seg)) {
        const v = veinAt(seg)!
        p.set(v.x, v.y - this.camY, 1.8)
        sc.setScalar(1 + Math.sin(this.time * 4 + seg) * 0.15)
        const rq = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.time + seg, this.time * 1.3, 0))
        this.veinMesh.setMatrixAt(vi, m.compose(p, rq, sc))
        this.veinMesh.setColorAt(vi, oreColor(stratum))
        vi++
      }
    }
    this.veinMesh.count = vi

    const firstStratum = Math.max(1, Math.ceil(-top / STRATUM_M))
    for (let li = 0; li < 4; li++) {
      const st = firstStratum + li
      p.set(0, -st * STRATUM_M - this.camY, 2.8)
      sc.set(SHAFT * 2 + 1.4, 1, 1)
      this.seamLines.setMatrixAt(li, m.compose(p, q, sc))
      this.seamLines.setColorAt(li, tmpC.copy(st % C.BOSS_EVERY === 0 ? NEON.red : oreColor(st)).multiplyScalar(0.8))
    }

    // Enemies.
    let ei = 0
    this.seal.visible = false
    for (const e of run?.enemies ?? []) {
      const d = C.ENEMIES[e.type]
      if (e.boss) {
        this.seal.visible = true
        this.seal.position.set(e.x, e.y - this.camY, 0.5)
        this.seal.scale.setScalar(1 + Math.sin(this.time * 3) * 0.06)
        this.sealCore.rotation.set(this.time * 0.6, this.time * 0.9, 0)
        ;(this.sealCore.material as THREE.MeshBasicMaterial).color.copy(e.flash > 0 ? NEON.white : NEON.red)
        for (const child of this.seal.children) {
          if (child === this.sealCore) continue
          const a = this.time * 1.4 + child.userData.k * (Math.PI / 3)
          child.position.set(Math.cos(a) * 2.6, Math.sin(a) * 1.2, Math.sin(a) * 1.5)
          child.rotation.set(this.time * 2, a, 0)
        }
        continue
      }
      if (ei >= MAX_ENEMIES) continue
      const glitch = Math.random() < 0.08 ? 1.6 : 1
      p.set(e.x + (Math.random() < 0.05 ? (Math.random() - 0.5) * 0.4 : 0), e.y - this.camY, 1.2)
      const vs = d.size * 1.5
      sc.set(vs * glitch, vs / glitch, vs)
      const eq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.sin(this.time * 6 + e.wob) * 0.4 + this.time * (d.speed > 3 ? 8 : 1)))
      this.enemyMesh.setMatrixAt(ei, m.compose(p, eq, sc))
      this.enemyMesh.setColorAt(ei, e.flash > 0 ? NEON.white : tmpC.setRGB(...d.color))
      if (d.speed > 3 && Math.random() < 0.5) this.particles.emit(e.x, e.y, 1.2, 0, 0, 0, 0.25, NEON.white, 1)
      ei++
    }
    this.enemyMesh.count = ei

    // Rig: drill, turrets, drones.
    this.drill.position.set(0, tipY - this.camY, 0.5)
    this.bit.rotation.y += dt * (oc ? 30 : 9)
    this.ring.rotation.z += dt * (oc ? 12 : 3)
    this.ringMat.color.copy(oc ? NEON.orange : NEON.cyan)
    this.drillLight.color.copy(oc ? NEON.orange : NEON.cyan).multiplyScalar(0.45)
    this.drillLight.position.set(0, tipY - this.camY + 1.5, 3)
    const turrets = s?.turretCount ?? 1
    for (let i = 0; i < TURRET_SLOTS.length; i++) {
      const [ox, oy] = TURRET_SLOTS[i]
      const on = i < turrets
      p.set(ox, tipY + oy - this.camY, 1.1)
      sc.setScalar(on ? 0.55 : 0)
      this.turretMesh.setMatrixAt(i * 2, m.compose(p, q, sc))
      this.turretMesh.setColorAt(i * 2, tmpC.setRGB(0.45, 0.46, 0.5))
      p.set(ox, tipY + oy - this.camY, 1.45)
      sc.set(on ? 0.25 : 0, on ? 0.25 : 0, 0.1)
      this.turretMesh.setMatrixAt(i * 2 + 1, m.compose(p, q, sc))
      this.turretMesh.setColorAt(i * 2 + 1, NEON.cyan)
    }
    const drones = run && s ? s.droneCount : 0
    for (let i = 0; i < drones; i++) {
      const dp = R.dronePos(run!, i, drones)
      p.set(dp.x, dp.y - this.camY, 1.6)
      sc.setScalar(1)
      const dq = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.time * 3, this.time * 2 + i, 0))
      this.droneMesh.setMatrixAt(i, m.compose(p, dq, sc))
      this.droneMesh.setColorAt(i, NEON.magenta)
      if (Math.random() < 0.6) this.particles.emit(dp.x, dp.y, 1.6, 0, 0, 0, 0.3, tmpC.copy(NEON.magenta).multiplyScalar(0.5), 1)
    }
    this.droneMesh.count = drones

    for (const mesh of [this.walls, this.backs, this.veinMesh, this.enemyMesh, this.droneMesh, this.turretMesh, this.seamLines]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }

    this.plug.position.set(0, tipY - 30 - this.camY, -3.6)
    const cableTop = Math.min(12.9, top + 2)
    const cableBot = tipY + 3.8
    this.cable.scale.set(1, Math.max(0.01, cableTop - cableBot), 1)
    this.cable.position.set(0, (cableTop + cableBot) / 2 - this.camY, 0.5)
    this.cable.visible = depth > 0.5

    // Ambient effects.
    if (run && !run.over) {
      if (depth > 0.2 && !run.bossStratum) {
        const n = Math.floor((oc ? 40 : 12) * dt + Math.random())
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI
          this.particles.emit((Math.random() - 0.5) * 1.4, tipY + 0.1, 0.8, Math.cos(a) * 7, Math.sin(a) * 5 + 2, 0, 0.45, oc ? NEON.orange : tmpC.setRGB(1.6, 1.5, 1.2), 1, false, 18)
        }
      }
      if (run.bossStratum) {
        for (let i = 0; i < 3; i++) this.particles.emit((Math.random() - 0.5) * 2, tipY - 0.3, 1, (Math.random() - 0.5) * 12, Math.random() * 6, 0, 0.3, NEON.red, 1, false, 20)
      }
      if (oc) {
        for (let k = 0; k < 2; k++) {
          const a = this.time * 7 + k * Math.PI
          this.particles.emit(Math.cos(a) * 2.2, tipY + 1.6 + Math.sin(this.time * 3) * 0.6, 0.5 + Math.sin(a) * 2.2, 0, 0, 0, 0.12, NEON.orange, 2, true)
        }
      }
      if (s && s.burnRadius > 0 && s.burnDps > 0) {
        const rad = s.burnRadius * (oc ? 1.4 : 1)
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2
          this.particles.emit(Math.cos(a) * rad, tipY + RIG_CENTER_Y + Math.sin(a) * rad, 1, 0, 2 + Math.random() * 2, 0, 0.5, NEON.orange, 1)
        }
      }
      if (s && s.slow > 0) {
        for (let i = 0; i < 2; i++) {
          const side = Math.random() < 0.5 ? -1 : 1
          this.particles.emit(side * (SHAFT - 0.1), tipY + Math.random() * 14, 1.5, 0, -0.5, 0, 0.9, tmpC.copy(NEON.green).multiplyScalar(0.6), 1)
        }
      }
    }

    // Lines.
    let li = 0
    this.lines = this.lines.filter((l) => (l.life -= dt) > 0)
    for (const l of this.lines) {
      const a = l.life / l.max
      this.linePos.set([l.x1, l.y1 - this.camY, 1.5, l.x2, l.y2 - this.camY, 1.5], li * 6)
      this.lineCol.set([l.c.r * a, l.c.g * a, l.c.b * a, l.c.r * a, l.c.g * a, l.c.b * a], li * 6)
      li++
    }
    this.lineGeo.setDrawRange(0, li * 2)
    ;(this.lineGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true
    ;(this.lineGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true

    this.particles.update(dt, this.camY, 1)
    this.composer.render(dt)
  }

  toScreen(x: number, y: number, z = 1) {
    const v = new THREE.Vector3(x, y - this.camY, z).project(this.camera)
    return { x: ((v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - v.y) / 2) * this.canvas.clientHeight }
  }

  /** What a tap at a CSS point hits: an enemy, an ore vein, or nothing (the drill). */
  pick(run: R.Run, cssX: number, cssY: number): { enemy?: number; vein?: number } {
    let best: { enemy?: number; vein?: number } = {}
    let bd = 44
    for (const e of run.enemies) {
      const sp = this.toScreen(e.x, e.y, 1.2)
      const d = Math.hypot(sp.x - cssX, sp.y - cssY) - (e.boss ? 40 : C.ENEMIES[e.type].size * 10)
      if (d < bd) { bd = d; best = { enemy: e.id } }
    }
    const tipSeg = Math.floor(run.depth / SEG)
    for (let seg = tipSeg; seg > tipSeg - 22 && seg > 0; seg--) {
      if (!R.veinOpen(run, seg)) continue
      const v = veinAt(seg)!
      const sp = this.toScreen(v.x, v.y, 1.8)
      const d = Math.hypot(sp.x - cssX, sp.y - cssY)
      if (d < bd) { bd = d; best = { vein: seg } }
    }
    return best
  }
}

const tmpC = new THREE.Color()
