import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { Particles } from './particles'
import { stratumOf, STRATUM_M } from './game'

// The world: a side cross-section of the shaft under a gray brutalist skyline. Drawn at a low resolution and
// scaled up with hard pixels; only neon things are bright enough to bloom.
// World y is "metres": the surface is y = 0 and the drill tip is at y = -depth. Everything is placed relative to
// the camera in JS (doubles), so the GPU only ever sees small numbers.

const SEG = 1.5 // metres per wall segment
const SHAFT = 2.2 // half width of the shaft
const SEGS = 44 // segments kept on screen
const CAM_Z = 40

export const NEON = {
  cyan: new THREE.Color(0.25, 1.6, 2.2),
  magenta: new THREE.Color(2.2, 0.35, 1.8),
  yellow: new THREE.Color(2.2, 1.7, 0.25),
  green: new THREE.Color(0.45, 2.2, 0.6),
  orange: new THREE.Color(2.4, 0.8, 0.15),
  violet: new THREE.Color(1.1, 0.45, 2.4),
  white: new THREE.Color(2, 2, 2),
}
const ORE = [NEON.cyan, NEON.magenta, NEON.yellow, NEON.green, NEON.orange, NEON.violet]
export const oreColor = (stratum: number) => ORE[stratum % ORE.length]

const hash = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

export interface Vein { seg: number; x: number; y: number; z: number; stratum: number }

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
  private surface = new THREE.Group()
  private drill = new THREE.Group()
  private bit: THREE.Mesh
  private ring: THREE.Mesh
  private ringMat: THREE.MeshBasicMaterial
  private cable: THREE.Mesh
  private plug: THREE.Mesh
  private drillLight = new THREE.PointLight(0x66eeff, 14, 10, 2)
  private seamLines: THREE.InstancedMesh
  private fog = new THREE.Fog(0x8d9196, 40, 170)
  private sky = new THREE.Color()
  private shake = 0
  private time = 0
  private camY = 0
  private panelPx = 0
  readonly veins: Vein[] = []
  readonly mined = new Set<number>()
  pixelScale = 3

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(1)
    this.scene.fog = this.fog
    this.scene.background = this.sky

    this.scene.add(new THREE.HemisphereLight(0xc9ccd2, 0x1c1d20, 1.0))
    const sun = new THREE.DirectionalLight(0xffffff, 1.3)
    sun.position.set(-20, 40, 30)
    this.scene.add(sun)
    this.scene.add(this.drillLight)

    const rock = new THREE.MeshLambertMaterial({ color: 0xffffff })
    this.walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), rock, SEGS * 2)
    this.backs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), rock, SEGS)
    this.veinMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), SEGS)
    this.seamLines = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 0.1), new THREE.MeshBasicMaterial({ color: 0xffffff }), 4)
    for (const m of [this.walls, this.backs, this.veinMesh, this.seamLines]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      m.frustumCulled = false
      this.scene.add(m)
    }
    // Make sure instance colour buffers exist from the start.
    const c = new THREE.Color(1, 1, 1)
    for (let i = 0; i < SEGS * 2; i++) this.walls.setColorAt(i, c)
    for (let i = 0; i < SEGS; i++) { this.backs.setColorAt(i, c); this.veinMesh.setColorAt(i, c) }
    for (let i = 0; i < 4; i++) this.seamLines.setColorAt(i, c)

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
    this.scene.add(this.drill, this.cable, this.plug, this.particles.points)

    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.8, 0.2, 0.92)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
  }

  /** Concrete megastructures, the headframe over the shaft and the ground slab. Static, placed at y = 0. */
  private buildSurface() {
    const conc = (shade: number) => new THREE.MeshLambertMaterial({ color: new THREE.Color(shade, shade, shade * 1.02) })
    const add = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
      mesh.position.set(x, y, z)
      this.surface.add(mesh)
      return mesh
    }
    add(400, 2, 200, 0, -1, -103.5, conc(0.24)) // ground behind the cut
    const towers = conc(0.17)
    for (let i = 0; i < 46; i++) {
      const x = (hash(i, 1) - 0.5) * 220
      const z = -28 - hash(i, 2) * 110
      if (Math.abs(x) < 10 && z > -45) continue
      const w = 5 + hash(i, 3) * 16
      const h = 18 + hash(i, 4) ** 1.6 * 110
      add(w, h, 6 + hash(i, 5) * 14, x, h / 2, z, towers)
      if (hash(i, 6) > 0.55) add(w * 1.4, 2, 4, x, h * (0.3 + hash(i, 7) * 0.5), z + 1, towers) // slab ledge
      if (hash(i, 8) > 0.8) {
        const light = add(0.6, 0.6, 0.2, x + w * 0.3, h + 0.6, z, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.2, 0.2) }))
        light.userData.blink = hash(i, 9) * 6
      }
    }
    // Walkways between towers.
    for (let i = 0; i < 6; i++) add(80 + hash(i, 11) * 60, 1.2, 2, (hash(i, 12) - 0.5) * 80, 25 + hash(i, 13) * 50, -60 - hash(i, 14) * 40, towers)
    // Headframe over the shaft.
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
    // Base sheds either side of the shaft (future buildings go here).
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
    this.panelPx = panelPx
    this.panelBottomPx = panelBottomPx
    this.cssH = cssH
    this.cssW = cssW
  }
  private cssW = 1
  private cssH = 1
  private panelBottomPx = 0

  bump(amount: number) {
    this.shake = Math.min(1.2, this.shake + amount)
  }

  /** Where the drill tip is in world metres. */
  drillTip(depth: number) {
    return { x: 0, y: -depth, z: 0.5 }
  }

  update(dt: number, depth: number, overclocked: boolean) {
    this.time += dt
    const tipY = -depth
    const viewH = 2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    // Follow the drill (centred in the space the panels leave free) but keep the surface in view near the top.
    const shiftY = (this.panelBottomPx / 2 / this.cssH) * viewH
    this.camY = Math.min(tipY + 1.5, 4) - shiftY
    const viewW = viewH * this.camera.aspect
    const shiftX = this.panelPx > 0 ? (this.panelPx / 2 / this.cssW) * viewW : 0
    this.shake = Math.max(0, this.shake - dt * 2.5)
    const sx = (Math.random() - 0.5) * this.shake * 0.6
    const sy = (Math.random() - 0.5) * this.shake * 0.6
    this.camera.position.set(shiftX + sx, sy, CAM_Z)
    this.camera.lookAt(shiftX + sx, sy, 0)

    // Sky fades to near-black as you go underground.
    const under = THREE.MathUtils.clamp(depth / 40, 0, 1)
    this.sky.setRGB(0.42, 0.44, 0.47).lerp(tmpC.setRGB(0.045, 0.047, 0.052), under)
    this.fog.color.copy(this.sky)
    this.fog.near = THREE.MathUtils.lerp(60, 14, under)
    this.fog.far = THREE.MathUtils.lerp(520, 70, under)

    this.surface.position.y = -this.camY
    this.surface.visible = this.camY > -60
    for (const child of this.surface.children) {
      if (child.userData.spin) child.rotation.z += dt * (overclocked ? 9 : 3)
      if (child.userData.blink !== undefined) child.visible = (this.time + child.userData.blink) % 2 < 1.2
    }

    // Rock segments around the camera.
    const top = this.camY + viewH / 2 + 3
    const first = Math.max(0, Math.floor(-top / SEG))
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const s = new THREE.Vector3()
    const p = new THREE.Vector3()
    this.veins.length = 0
    let vi = 0
    for (let k = 0; k < SEGS; k++) {
      const seg = first + k
      const yTop = -seg * SEG
      const yMid = yTop - SEG / 2
      const stratum = stratumOf(seg * SEG)
      const tone = 0.26 + 0.06 * Math.sin(stratum * 1.7) + hash(seg, 1) * 0.04
      for (let side = 0; side < 2; side++) {
        const sign = side ? 1 : -1
        const jag = hash(seg, 2 + side) * 0.7
        const width = 30
        p.set(sign * (SHAFT + jag + width / 2), yMid - this.camY, 0)
        s.set(width, SEG + 0.02, 6)
        this.walls.setMatrixAt(k * 2 + side, m.compose(p, q, s))
        this.walls.setColorAt(k * 2 + side, tmpC.setRGB(tone, tone, tone * 1.03))
      }
      p.set(0, yMid - this.camY, -3.4)
      s.set(SHAFT * 2 + 2, SEG + 0.02, 1)
      this.backs.setMatrixAt(k, m.compose(p, q, s))
      const bt = tone * 0.45
      this.backs.setColorAt(k, tmpC.setRGB(bt, bt, bt * 1.05))

      // Ore veins: deterministic per segment, skipped once mined or once the drill has passed.
      if (seg > 3 && hash(seg, 7) < 0.14 && !this.mined.has(seg) && yMid < tipY + 30 && yMid > tipY + 0.8) {
        const side = hash(seg, 8) < 0.5 ? -1 : 1
        const x = side * (SHAFT + hash(seg, 2 + (side > 0 ? 1 : 0)) * 0.7 - 0.15)
        const pulse = 1 + Math.sin(this.time * 4 + seg) * 0.15
        p.set(x, yMid - this.camY, 1.8)
        s.setScalar(pulse)
        q.setFromEuler(new THREE.Euler(this.time + seg, this.time * 1.3, 0))
        this.veinMesh.setMatrixAt(vi, m.compose(p, q, s))
        this.veinMesh.setColorAt(vi, oreColor(stratum))
        q.identity()
        this.veins.push({ seg, x, y: yMid, z: 1.8, stratum })
        vi++
      }
    }
    this.veinMesh.count = vi
    for (const mesh of [this.walls, this.backs, this.veinMesh]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }

    // Neon seam lines at each stratum boundary near the camera.
    let li = 0
    const firstStratum = Math.max(1, Math.ceil(-top / STRATUM_M))
    for (let st = firstStratum; li < 4; st++, li++) {
      const y = -st * STRATUM_M
      p.set(0, y - this.camY, 2.8)
      s.set(SHAFT * 2 + 1.4, 1, 1)
      this.seamLines.setMatrixAt(li, m.compose(p, q, s))
      this.seamLines.setColorAt(li, tmpC.copy(oreColor(st)).multiplyScalar(0.8))
    }
    this.seamLines.instanceMatrix.needsUpdate = true
    if (this.seamLines.instanceColor) this.seamLines.instanceColor.needsUpdate = true

    // Undug rock below the drill tip.
    this.plug.position.set(0, tipY - 30 - this.camY, -0.05)

    // Drill.
    this.drill.position.set(0, tipY - this.camY, 0.5)
    this.bit.rotation.y += dt * (overclocked ? 30 : 9)
    this.ring.rotation.z += dt * (overclocked ? 12 : 3)
    this.ringMat.color.copy(overclocked ? NEON.orange : NEON.cyan)
    this.drillLight.color.copy(overclocked ? NEON.orange : NEON.cyan).multiplyScalar(0.45)
    this.drillLight.position.set(0, tipY - this.camY + 1.5, 3)
    const cableTop = Math.min(12.9, top + 2)
    const cableBot = tipY + 3.8
    const len = Math.max(0.01, cableTop - cableBot)
    this.cable.scale.set(1, len, 1)
    this.cable.position.set(0, (cableTop + cableBot) / 2 - this.camY, 0.5)
    this.cable.visible = depth > 0.5

    // Grinding sparks from the bit.
    if (depth > 0.2) {
      const rate = overclocked ? 40 : 12
      const n = Math.floor(rate * dt + Math.random())
      const spark = overclocked ? NEON.orange : tmpC.setRGB(1.6, 1.5, 1.2)
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI
        this.particles.emit((Math.random() - 0.5) * 1.4, tipY + 0.1, 0.8, Math.cos(a) * 7, Math.sin(a) * 5 + 2, 0, 0.45, spark, 1, false, 18)
      }
    }
    if (overclocked) {
      // Twin orbiting comets with trails.
      for (let k = 0; k < 2; k++) {
        const a = this.time * 7 + k * Math.PI
        this.particles.emit(Math.cos(a) * 2.2, tipY + 1.6 + Math.sin(this.time * 3) * 0.6, 0.5 + Math.sin(a) * 2.2, 0, 0, 0, 0.12, NEON.orange, 2, true)
      }
    }

    this.particles.update(dt, this.camY, 1)
    this.composer.render(dt)
  }

  /** Screen point (CSS px) to a world point on the cut face. */
  screenToWorld(cssX: number, cssY: number) {
    const ndc = new THREE.Vector3((cssX / this.canvas.clientWidth) * 2 - 1, -(cssY / this.canvas.clientHeight) * 2 + 1, 0.5)
    ndc.unproject(this.camera)
    const dir = ndc.sub(this.camera.position).normalize()
    const t = (1 - this.camera.position.z) / dir.z
    const hit = this.camera.position.clone().add(dir.multiplyScalar(t))
    return { x: hit.x, y: hit.y + this.camY, z: 1 }
  }

  /** The ore vein nearest a tap, if it's within `radiusPx` CSS pixels. */
  veinAt(cssX: number, cssY: number, radiusPx: number): Vein | null {
    let best: Vein | null = null
    let bestD = radiusPx
    const v = new THREE.Vector3()
    for (const vein of this.veins) {
      v.set(vein.x, vein.y - this.camY, vein.z).project(this.camera)
      const sx = (v.x + 1) / 2 * this.canvas.clientWidth
      const sy = (1 - v.y) / 2 * this.canvas.clientHeight
      const d = Math.hypot(sx - cssX, sy - cssY)
      if (d < bestD) { bestD = d; best = vein }
    }
    return best
  }

  /** CSS pixel position of a world point, for floating text. */
  toScreen(x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, y - this.camY, z).project(this.camera)
    return { x: (v.x + 1) / 2 * this.canvas.clientWidth, y: (1 - v.y) / 2 * this.canvas.clientHeight }
  }
}

const tmpC = new THREE.Color()
