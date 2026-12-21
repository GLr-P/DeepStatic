import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { Particles } from './particles'
import * as C from './core/content'
import * as G from './core/game'
import * as R from './core/raid'
import { hash } from './core/world'
import * as PX from './pixel'

const tex = (c: HTMLCanvasElement, rx = 1, ry = 1) => {
  const t = new THREE.CanvasTexture(c)
  t.magFilter = THREE.NearestFilter
  t.minFilter = THREE.NearestFilter
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(rx, ry)
  return t
}
const sprite = (c: HTMLCanvasElement, n: number) => {
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: tex(c), alphaTest: 0.5 }), n)
  return m
}
/** A box with UVs in metres (one texture tile = 4 m), so textures don't stretch. */
function boxUV(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d)
  const uv = g.attributes.uv as THREE.BufferAttribute
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i
    uv.setXY(k, (uv.getX(k) * dims[f][0]) / 4, (uv.getY(k) * dims[f][1]) / 4)
  }
  return g
}
const ISO = new THREE.Vector3(1, 1.25, 1).normalize()
const SIN_E = ISO.y

// The 3D view: the base (stations on a concrete plain under a brutalist skyline) and, during a raid, an arena off to
// the side. Drawn at a low resolution and scaled up with hard pixels; only neon colours (> 1) bloom.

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
const RES_NEON: Record<C.Res | 'money', THREE.Color> = { ore: NEON.yellow, wood: NEON.green, bars: NEON.orange, parts: NEON.cyan, money: NEON.violet }

// Station spots on the plain (x, z).
export const SPOT: Record<C.StationId, [number, number]> = {
  mine: [-8, -8], drill: [-8, -8], forestry: [-11, 4], smelter: [4, -10], workshop: [12, -1], market: [8, 9],
}
const RAID_X = 600
const MAX_CARGO = 300
const MAX_FOES = 120
const MAX_LINES = 500

interface Line { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Color; life: number; max: number }
interface Cargo { from: [number, number]; to: [number, number]; t: number; speed: number; c: THREE.Color }
type Belt = { from: C.StationId; to: C.StationId; res: C.Res }
const BELTS: Belt[] = [
  { from: 'mine', to: 'smelter', res: 'ore' },
  { from: 'mine', to: 'market', res: 'ore' },
  { from: 'forestry', to: 'workshop', res: 'wood' },
  { from: 'forestry', to: 'market', res: 'wood' },
  { from: 'smelter', to: 'workshop', res: 'bars' },
  { from: 'smelter', to: 'market', res: 'bars' },
  { from: 'workshop', to: 'market', res: 'parts' },
]

interface StationView { group: THREE.Group; slab: THREE.Mesh; built: THREE.Group; glow: THREE.MeshBasicMaterial[]; level: number }

export class World {
  readonly canvas: HTMLCanvasElement
  readonly particles = new Particles()
  private renderer: THREE.WebGLRenderer
  private composer: EffectComposer
  private bloom: UnrealBloomPass
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1200)
  private fog = new THREE.Fog(0x15141c, 200, 360)
  private target = new THREE.Vector3(1, 0, 0)
  private focusAt: THREE.Vector3 | null = null
  private zoomK = 1
  private halfH = 20
  private hits: THREE.Mesh[] = []
  private lights = {} as Record<C.StationId, THREE.PointLight>
  private workers: THREE.InstancedMesh[] = []
  private foeSprites = {} as Record<C.EnemyId, THREE.InstancedMesh>
  private blobs: THREE.InstancedMesh
  private stations = {} as Record<C.StationId, StationView>
  private wheel!: THREE.Mesh
  private trees: THREE.InstancedMesh
  private cargoMesh: THREE.InstancedMesh
  private cargo: Cargo[] = []
  private cargoT: Record<string, number> = {}
  private beltMeshes: THREE.Mesh[] = []
  private droneMesh: THREE.InstancedMesh
  private turretMesh: THREE.InstancedMesh
  private seal = new THREE.Group()
  private sealCore: THREE.Mesh
  private arena = new THREE.Group()
  private lines: Line[] = []
  private lineGeo = new THREE.BufferGeometry()
  private linePos = new Float32Array(MAX_LINES * 6)
  private lineCol = new Float32Array(MAX_LINES * 6)
  private time = 0
  private shake = 0
  private mode: 'base' | 'raid' = 'base'
  private camPos = new THREE.Vector3(0, 30, 50)
  private camLook = new THREE.Vector3(0, 0, 2)
  private cssW = 1
  private cssH = 1
  private insetR = 0
  private insetB = 0
  pixelScale = 3

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(1)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.BasicShadowMap
    this.scene.fog = this.fog
    this.scene.background = tex(PX.sky())
    this.scene.add(new THREE.HemisphereLight(0x8890b0, 0x151216, 1.1))
    const sun = new THREE.DirectionalLight(0xffdcb4, 2.6)
    sun.position.set(28, 46, 6)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 140 })
    sun.shadow.bias = -0.002
    this.scene.add(sun)
    for (const st of C.STATIONS) {
      if (st.id === 'drill') continue
      const l = new THREE.PointLight(new THREE.Color(C.TAGS[st.tag].css), 0, 20, 1.4)
      l.position.set(SPOT[st.id][0], 4, SPOT[st.id][1] + 3)
      this.scene.add(l)
      this.lights[st.id] = l
    }

    const panelTex = tex(PX.panel(5))
    const conc = (v: number) => new THREE.MeshLambertMaterial({ color: new THREE.Color(Math.min(1, v * 1.9), Math.min(1, v * 1.9), Math.min(1, v * 1.96)), map: panelTex })
    const box = new THREE.BoxGeometry(1, 1, 1)
    // Ground and skyline
    const ground = new THREE.Mesh(new THREE.BoxGeometry(1600, 1, 400), new THREE.MeshLambertMaterial({ map: tex(PX.concrete(3), 200, 50) }))
    ground.receiveShadow = true
    ground.position.set(300, -0.5, -60)
    this.scene.add(ground)
    const towers = new THREE.MeshLambertMaterial({ color: new THREE.Color(0.09, 0.09, 0.1) })
    for (let i = 0; i < 70; i++) {
      const x = (hash(i, 1) - 0.5) * 260
      const z = -45 - hash(i, 2) * 140
      const w = 6 + hash(i, 3) * 18
      const h = 20 + hash(i, 4) ** 1.5 * 130
      const t = new THREE.Mesh(box, towers)
      t.scale.set(w, h, 6 + hash(i, 5) * 16)
      t.position.set(x, h / 2, z)
      this.scene.add(t)
      if (hash(i, 6) > 0.6) {
        const ledge = new THREE.Mesh(box, towers)
        ledge.scale.set(w * 1.5, 2.5, 5)
        ledge.position.set(x, h * (0.3 + hash(i, 7) * 0.5), z + 2)
        this.scene.add(ledge)
      }
      if (hash(i, 8) > 0.78) {
        const lamp = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.2, 0.2), fog: false }))
        lamp.scale.setScalar(0.8)
        lamp.position.set(x + w * 0.3, h + 0.6, z)
        lamp.userData.blink = hash(i, 9) * 6
        this.scene.add(lamp)
      }
    }
    // The compound: a raised yard, a full perimeter wall with pillars and lamps, and a gate.
    const X0 = -20, X1 = 20, Z0 = -14, Z1 = 16
    const piece = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(box, mat)
      mesh.scale.set(w, h, d)
      mesh.position.set(x, y, z)
      mesh.castShadow = mesh.receiveShadow = true
      this.scene.add(mesh)
      return mesh
    }
    const yard = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0, 0.3, Z1 - Z0), new THREE.MeshLambertMaterial({ map: tex(PX.concrete(9, 74), 10, 7.5) }))
    yard.position.set((X0 + X1) / 2, 0.05, (Z0 + Z1) / 2)
    yard.receiveShadow = true
    this.scene.add(yard)
    const wallM = conc(0.3)
    const capM = conc(0.42)
    const lampM = new THREE.MeshBasicMaterial({ color: NEON.cyan.clone().multiplyScalar(0.8) })
    const gateL = 3, gateR = 9
    const runs: [number, number, number, number][] = [
      [X0, Z0, X1, Z0], [X0, Z1, gateL, Z1], [gateR, Z1, X1, Z1], [X0, Z0, X0, Z1], [X1, Z0, X1, Z1],
    ]
    for (const [ax, az, bx, bz] of runs) {
      const len = Math.hypot(bx - ax, bz - az)
      const alongX = az === bz
      piece(alongX ? len : 1, 2.4, alongX ? 1 : len, (ax + bx) / 2, 1.2, (az + bz) / 2, wallM)
      piece(alongX ? len : 1.4, 0.3, alongX ? 1.4 : len, (ax + bx) / 2, 2.55, (az + bz) / 2, capM)
    }
    const pillars: [number, number][] = []
    for (let x = X0; x <= X1; x += 8) pillars.push([x, Z0])
    for (let z = Z0 + 6; z <= Z1; z += 6) { pillars.push([X0, z]); pillars.push([X1, z]) }
    for (const x of [X0 + 8, X0 + 16, gateL, gateR, X1 - 4]) pillars.push([x, Z1])
    for (const [x, z] of pillars) {
      piece(1.8, 3.6, 1.8, x, 1.8, z, capM)
      const gate = z === Z1 && (x === gateL || x === gateR)
      const lamp = new THREE.Mesh(box, gate ? new THREE.MeshBasicMaterial({ color: NEON.red }) : lampM)
      lamp.scale.set(0.7, 0.5, 0.7)
      lamp.position.set(x, 3.85, z)
      if (gate) lamp.userData.blink = x
      this.scene.add(lamp)
    }
    piece(gateR - gateL + 1.8, 0.8, 1.6, (gateL + gateR) / 2, 5, Z1, capM)
    const sign = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: NEON.red.clone().multiplyScalar(0.7) }))
    sign.scale.set(gateR - gateL - 1, 0.25, 0.1)
    sign.position.set((gateL + gateR) / 2, 5, Z1 + 0.82)
    this.scene.add(sign)

    this.trees = sprite(PX.tree(7), 24)
    this.workers = [sprite(PX.worker('#ffffff', 0), 40), sprite(PX.worker('#ffffff', 1), 40)]
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex(PX.blob()), transparent: true, depthWrite: false }), 100)
    const seeds: Record<C.EnemyId, [number, number]> = { mote: [11, 7], crawler: [23, 9], spark: [5, 6], brute: [41, 12], seal: [77, 16] }
    for (const id of Object.keys(seeds) as C.EnemyId[]) this.foeSprites[id] = sprite(PX.creature(...seeds[id]), MAX_FOES)
    this.cargoMesh = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_CARGO)
    this.droneMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), 16)
    this.turretMesh = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ color: 0xffffff }), R.TURRET_POS.length * 2)
    const foeList = Object.values(this.foeSprites)
    for (const m of [this.trees, ...this.workers, this.blobs, this.cargoMesh, this.droneMesh, ...foeList, this.turretMesh]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      m.frustumCulled = false
      for (let i = 0; i < m.count; i++) m.setColorAt(i, new THREE.Color(1, 1, 1))
      m.count = 0
      this.scene.add(m)
    }
    this.scene.remove(...foeList, this.turretMesh)

    this.buildStations(conc)
    this.buildArena(conc)

    this.lineGeo.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3).setUsage(THREE.DynamicDrawUsage))
    this.lineGeo.setAttribute('color', new THREE.BufferAttribute(this.lineCol, 3).setUsage(THREE.DynamicDrawUsage))
    const lineObj = new THREE.LineSegments(this.lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }))
    lineObj.frustumCulled = false
    this.scene.add(lineObj, this.particles.points)

    this.sealCore = new THREE.Mesh(new THREE.OctahedronGeometry(2, 0), new THREE.MeshBasicMaterial({ color: NEON.red }))
    this.seal.add(this.sealCore)
    for (let i = 0; i < 6; i++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.1, 0.2) }))
      shard.userData.k = i
      this.seal.add(shard)
    }
    this.seal.visible = false
    this.arena.add(this.seal)

    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || !(o.geometry instanceof THREE.BoxGeometry)) return
      if (o.geometry.parameters.width !== 1 || !(o.material as THREE.MeshLambertMaterial).map) return
      o.geometry = boxUV(o.scale.x, o.scale.y, o.scale.z)
      o.scale.set(1, 1, 1)
    })

    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.2, 0.95)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
  }

  private buildStations(conc: (v: number) => THREE.Material) {
    const box = new THREE.BoxGeometry(1, 1, 1)
    const add = (g: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
      const mesh = new THREE.Mesh(box, m)
      mesh.scale.set(w, h, d)
      mesh.position.set(x, y, z)
      mesh.castShadow = !(m instanceof THREE.MeshBasicMaterial)
      mesh.receiveShadow = true
      g.add(mesh)
      return mesh
    }
    const glow = (c: THREE.Color) => new THREE.MeshBasicMaterial({ color: c.clone() })
    for (const st of C.STATIONS) {
      if (st.id === 'drill') continue
      const group = new THREE.Group()
      const [x, z] = SPOT[st.id]
      group.position.set(x, 0, z)
      const slab = add(group, 7, 0.3, 7, 0, 0.15, 0, conc(0.27))
      const built = new THREE.Group()
      group.add(built)
      const g: THREE.MeshBasicMaterial[] = []
      const steel = conc(0.36)
      if (st.id === 'mine') {
        add(built, 3.4, 0.4, 3.4, 0, 0.35, 0, conc(0.08))
        add(built, 0.5, 11, 0.5, -2.2, 5.5, 0, steel)
        add(built, 0.5, 11, 0.5, 2.2, 5.5, 0, steel)
        add(built, 5.4, 0.6, 0.9, 0, 11, 0, steel)
        add(built, 0.4, 0.4, 4, -2.2, 6, 1.6, steel).rotation.x = 0.6
        add(built, 0.4, 0.4, 4, 2.2, 6, 1.6, steel).rotation.x = 0.6
        this.wheel = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.2, 4, 10), steel)
        this.wheel.position.set(0, 12, 0)
        built.add(this.wheel)
        const m = glow(NEON.yellow)
        g.push(m)
        for (const [rx, rz, rw, rd] of [[0, 1.75, 3.6, 0.15], [0, -1.75, 3.6, 0.15], [1.75, 0, 0.15, 3.6], [-1.75, 0, 0.15, 3.6]]) add(built, rw, 0.12, rd, rx, 0.62, rz, m)
        add(built, 0.6, 0.6, 0.6, 0, 13.1, 0, m)
        add(built, 4, 3, 3, 4.5, 1.5, -1, conc(0.42))
      } else if (st.id === 'forestry') {
        add(built, 6.4, 0.3, 6.4, 0, 0.4, 0, conc(0.22))
        const m = glow(NEON.green)
        g.push(m)
        add(built, 0.3, 3, 0.3, -3.1, 1.5, -3.1, m)
        add(built, 0.3, 3, 0.3, 3.1, 1.5, 3.1, m)
      } else if (st.id === 'smelter') {
        add(built, 5, 4.5, 4.4, 0, 2.25, 0, conc(0.38))
        add(built, 1, 8, 1, -1.5, 4, -1.4, conc(0.3))
        add(built, 1, 6.5, 1, 1.2, 3.25, -1.4, conc(0.3))
        const m = glow(NEON.orange)
        g.push(m)
        add(built, 3, 1, 0.1, 0, 1.6, 2.22, m)
        add(built, 1.1, 0.2, 1.1, -1.5, 8, -1.4, m)
      } else if (st.id === 'workshop') {
        add(built, 5.6, 3.2, 4.4, 0, 1.6, 0.4, conc(0.4))
        add(built, 0.5, 6, 0.5, -2.3, 3, -2.3, conc(0.3))
        add(built, 0.5, 6, 0.5, 2.3, 3, -2.3, conc(0.3))
        const m = glow(NEON.cyan)
        g.push(m)
        add(built, 0.8, 0.8, 0.8, -2.3, 6.2, -2.3, m)
        add(built, 0.8, 0.8, 0.8, 2.3, 6.2, -2.3, m)
        add(built, 4, 0.3, 0.1, 0, 2.3, 2.62, m)
      } else if (st.id === 'market') {
        add(built, 3.4, 9, 3.4, 0, 4.5, 0, conc(0.36))
        add(built, 6, 1.2, 4.8, 0, 0.6, 0.6, conc(0.42))
        const m = glow(NEON.violet)
        g.push(m)
        add(built, 2.8, 1.4, 0.1, 0, 7.4, 1.72, m)
        add(built, 0.3, 0.3, 4.8, -3, 1.3, 0.6, m)
      }
      const hit = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ visible: false }))
      hit.scale.set(8, st.id === 'mine' ? 16 : 10, 8)
      hit.position.y = hit.scale.y / 2
      hit.userData.id = st.id
      group.add(hit)
      this.hits.push(hit)
      this.scene.add(group)
      this.stations[st.id] = { group, slab, built, glow: g, level: -1 }
    }
    this.stations.drill = this.stations.mine
    // Conveyors
    for (const b of BELTS) {
      const [x1, z1] = SPOT[b.from]
      const [x2, z2] = SPOT[b.to]
      const len = Math.hypot(x2 - x1, z2 - z1)
      const belt = new THREE.Mesh(box, conc(0.12))
      belt.scale.set(0.7, 0.25, len)
      belt.position.set((x1 + x2) / 2, 0.2, (z1 + z2) / 2)
      belt.rotation.y = Math.atan2(x2 - x1, z2 - z1)
      belt.userData.belt = b
      this.scene.add(belt)
      this.beltMeshes.push(belt)
    }
  }

  private buildArena(conc: (v: number) => THREE.Material) {
    const box = new THREE.BoxGeometry(1, 1, 1)
    this.arena.position.set(RAID_X, 0, 0)
    const pad = new THREE.Mesh(box, conc(0.14))
    pad.scale.set(80, 0.3, 22)
    pad.position.y = 0.15
    this.arena.add(pad)
    const seam = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.08, 0.12) })
    for (const z of [-11, 11]) {
      const edge = new THREE.Mesh(box, seam)
      edge.scale.set(80, 0.1, 0.25)
      edge.position.set(0, 0.32, z)
      this.arena.add(edge)
    }
    for (let i = -8; i <= 8; i++) {
      if (i === 0) continue
      const tick = new THREE.Mesh(box, conc(0.2))
      tick.scale.set(0.15, 0.05, 22)
      tick.position.set(i * 4.5, 0.32, 0)
      this.arena.add(tick)
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R.OUTPOST_R + 0.6, 0.12, 4, 24), new THREE.MeshBasicMaterial({ color: NEON.cyan.clone().multiplyScalar(0.6) }))
    ring.rotation.x = Math.PI / 2
    ring.position.y = 0.35
    this.arena.add(ring)
    const core = new THREE.Mesh(box, conc(0.45))
    core.scale.set(3, 3, 3)
    core.position.y = 1.5
    this.arena.add(core)
    const beacon = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: NEON.cyan }))
    beacon.scale.set(1, 0.6, 1)
    beacon.position.y = 3.4
    this.arena.add(beacon)
    for (let i = 0; i < 10; i++) {
      const pillar = new THREE.Mesh(box, conc(0.18))
      const h = 6 + hash(i, 21) * 14
      pillar.scale.set(3, h, 3)
      pillar.position.set(-40 + i * 9, h / 2, -14 - hash(i, 22) * 6)
      this.arena.add(pillar)
    }
    this.scene.add(this.arena)
    this.arena.add(...Object.values(this.foeSprites), this.turretMesh)
  }

  resize(cssW: number, cssH: number, insetR: number, insetB: number) {
    this.pixelScale = THREE.MathUtils.clamp(Math.min(cssW, cssH) / 420, 1.25, 1.75)
    const w = Math.max(1, Math.floor(cssW / this.pixelScale))
    const h = Math.max(1, Math.floor(cssH / this.pixelScale))
    this.renderer.setSize(w, h, false)
    this.composer.setSize(w, h)
    this.bloom.resolution.set(w, h)
    this.cssW = cssW
    this.cssH = cssH
    this.insetR = insetR
    this.insetB = insetB
  }

  /** Show only these stations (the rest of the base is hidden for now). */
  showOnly(ids: C.StationId[]) {
    for (const st of C.STATIONS) if (st.id !== 'drill') this.stations[st.id].group.visible = ids.includes(st.id)
    for (const b of this.beltMeshes) b.userData.off = true
  }

  setZoom(k: number) { this.zoomK = k }

  /** Drag the map (css px). */
  pan(dx: number, dy: number) {
    if (this.mode !== 'base') return
    const wpp = (2 * this.halfH) / this.cssH
    this.focusAt = null
    this.target.x += (-dx * wpp) / Math.SQRT2 + (-dy * wpp) / SIN_E / Math.SQRT2
    this.target.z += (dx * wpp) / Math.SQRT2 + (-dy * wpp) / SIN_E / Math.SQRT2
    this.target.x = THREE.MathUtils.clamp(this.target.x, -20, 20)
    this.target.z = THREE.MathUtils.clamp(this.target.z, -16, 20)
  }

  zoom(f: number) {
    this.zoomK = THREE.MathUtils.clamp(this.zoomK * f, 0.4, 1.5)
  }

  /** Centre a station (in the space the sheet leaves), or stop following. */
  focus(id: C.StationId | null) {
    this.focusAt = id ? new THREE.Vector3(SPOT[id][0], 0, SPOT[id][1]) : null
  }

  /** The station under a tap (css px), if any. */
  pick(cx: number, cy: number): C.StationId | null {
    if (this.mode !== 'base') return null
    const r = this.canvas.getBoundingClientRect()
    const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1)
    const ray = new THREE.Raycaster()
    ray.setFromCamera(ndc, this.camera)
    const hit = ray.intersectObjects(this.hits, false)[0]
    return hit ? (hit.object.userData.id as C.StationId) : null
  }

  setMode(mode: 'base' | 'raid') {
    this.mode = mode
    this.lines.length = 0
  }

  bump(n: number) {
    this.shake = Math.min(1, this.shake + n)
  }

  private line(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Color, life = 0.1) {
    if (this.lines.length >= MAX_LINES) this.lines.shift()
    this.lines.push({ a, b, c, life, max: life })
  }

  private bolt(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Color, life = 0.15) {
    let p = a
    for (let k = 1; k <= 4; k++) {
      const n = a.clone().lerp(b, k / 4)
      if (k < 4) n.add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8))
      this.line(p, n, c, life)
      p = n
    }
  }

  /** Raid events → effects. */
  raidFx(e: R.RaidEv) {
    const P = (x: number, y: number, z: number) => new THREE.Vector3(RAID_X + x, y, z)
    const p = this.particles
    switch (e.t) {
      case 'shot':
        this.line(P(e.x1, e.drone ? 3 : 1.6, e.z1), P(e.x2, 0.8, e.z2), e.drone ? NEON.magenta : e.crit ? NEON.yellow : NEON.cyan, 0.08)
        break
      case 'chain':
        for (let i = 0; i + 3 < e.pts.length; i += 2) this.bolt(P(e.pts[i], 0.9, e.pts[i + 1]), P(e.pts[i + 2], 0.9, e.pts[i + 3]), NEON.cyan, 0.2)
        break
      case 'hit':
        p.burst({ x: RAID_X + e.x, y: 0.9, z: e.z, color: e.crit ? NEON.yellow : NEON.white, count: e.crit ? 16 : 5, speed: e.crit ? 9 : 5, life: 0.3, size: 1 })
        break
      case 'kill': {
        const d = C.ENEMIES[e.type]
        const big = e.type === 'seal'
        p.burst({ x: RAID_X + e.x, y: 1, z: e.z, color: tmpC.setRGB(...d.color), count: big ? 260 : 14 + d.size * 16, speed: big ? 24 : 8, life: 0.6, size: 1, trail: big || d.size > 1 })
        if (big) this.bump(1)
        break
      }
      case 'rift':
        p.burst({ x: RAID_X + e.x, y: 1, z: e.z, color: NEON.violet, count: 50, speed: 10, life: 0.6, size: 1, trail: true })
        this.line(P(e.x, 0.5, e.z), P(e.x, 9, e.z), NEON.violet, 0.4)
        break
      case 'hurt':
        this.bump(0.15)
        break
      case 'revive':
        p.burst({ x: RAID_X, y: 2, z: 0, color: NEON.green, count: 200, speed: 20, life: 1, size: 1, trail: true })
        break
      case 'end':
        p.burst({ x: RAID_X, y: 3, z: 0, color: e.won ? NEON.cyan : NEON.red, count: 220, speed: 22, life: 1, size: 1, trail: true })
        this.bump(0.8)
        break
      case 'wave':
        break
    }
  }

  /** Little bursts when the player buys something. */
  pulse(id: C.StationId, big = false) {
    const [x, z] = SPOT[id]
    const c = tmpC.setRGB(...C.TAGS[C.stationDef(id).tag].neon).clone()
    this.particles.burst({ x, y: 2, z, color: c, count: big ? 90 : 28, speed: big ? 14 : 8, life: 0.6, size: 1, trail: big })
  }

  update(dt: number, g: G.Game | null, s: C.Stats | null, raid: R.Raid | null) {
    this.time += dt
    this.shake = Math.max(0, this.shake - dt * 2.5)
    // Camera: orthographic. Base: isometric diorama the player can pan and zoom. Raid: fit the arena.
    // On phones the panel hides during a raid, so the arena gets the whole screen, turned on its side.
    const raidFull = this.mode === 'raid' && this.insetB > 0
    const insetR = raidFull ? 0 : this.insetR
    const insetB = raidFull ? 140 : this.insetB
    this.camera.setViewOffset(this.cssW, this.cssH, insetR / 2, insetB / 2, this.cssW, this.cssH)
    this.camera.updateProjectionMatrix()
    const freeW = Math.max(1, this.cssW - insetR)
    const freeH = Math.max(1, this.cssH - insetB)
    const sideways = this.mode === 'raid' && freeW < freeH
    if (this.focusAt) this.target.lerp(this.focusAt, Math.min(1, dt * 5))
    const [halfW, halfH, look] = this.mode === 'raid'
      ? sideways ? [11, 30, new THREE.Vector3(RAID_X, 0, 0)] : [34, 13, new THREE.Vector3(RAID_X, 0, 0)]
      : [16 * this.zoomK, 14 * this.zoomK, this.target.clone()]
    const needHalfH = Math.max(halfH, halfW / (freeW / freeH)) * (this.cssH / freeH)
    this.halfH += (needHalfH - this.halfH) * Math.min(1, dt * 8)
    if (Math.abs(this.camPos.x - look.x) > RAID_X / 2) this.halfH = needHalfH
    const aspect = this.cssW / this.cssH
    Object.assign(this.camera, { left: -this.halfH * aspect, right: this.halfH * aspect, top: this.halfH, bottom: -this.halfH })
    this.camera.updateProjectionMatrix()
    const dist = 200
    const dir = sideways ? new THREE.Vector3(0, 1, 0.75).normalize() : this.mode === 'raid' ? new THREE.Vector3(0, 1, 0.8).normalize() : ISO
    this.camera.up.set(sideways ? 1 : 0, sideways ? 0 : 1, 0)
    const target = look.clone().addScaledVector(dir, dist)
    const k = this.mode === 'base' ? 1 : Math.min(1, dt * 4)
    this.camPos.lerp(target, this.mode === 'raid' && this.camPos.x < RAID_X / 2 ? 1 : this.mode === 'base' && this.camPos.x > RAID_X / 2 ? 1 : k)
    this.camLook.lerp(look, this.mode === 'raid' && this.camLook.x < RAID_X / 2 ? 1 : this.mode === 'base' && this.camLook.x > RAID_X / 2 ? 1 : k)
    const sh = this.shake * 0.25
    this.camera.position.copy(this.camPos).add(new THREE.Vector3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, 0))
    this.camera.lookAt(this.camLook)

    for (const child of this.scene.children) if (child.userData.blink !== undefined) child.visible = (this.time + child.userData.blink) % 2 < 1.2

    if (g && s) this.updateBase(dt, g, s)
    if (raid && s) this.updateRaid(raid, s)
    else { for (const m of Object.values(this.foeSprites)) m.count = 0; this.seal.visible = false }

    // Lines
    let li = 0
    this.lines = this.lines.filter((l) => (l.life -= dt) > 0)
    for (const l of this.lines) {
      const a = l.life / l.max
      this.linePos.set([l.a.x, l.a.y, l.a.z, l.b.x, l.b.y, l.b.z], li * 6)
      this.lineCol.set([l.c.r * a, l.c.g * a, l.c.b * a, l.c.r * a, l.c.g * a, l.c.b * a], li * 6)
      li++
    }
    this.lineGeo.setDrawRange(0, li * 2)
    ;(this.lineGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true
    ;(this.lineGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true

    this.particles.update(dt, 0, 1)
    this.composer.render(dt)
  }

  private updateBase(dt: number, g: G.Game, s: C.Stats) {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const sc = new THREE.Vector3()
    const p = new THREE.Vector3()
    const active = (id: C.StationId) =>
      g.levels[id] <= 0 ? 0 : id === 'smelter' ? g.use.smelter : id === 'workshop' ? g.use.workshop : id === 'market' ? Math.min(1, g.flow.money > 0 ? 1 : 0) : 1
    for (const st of C.STATIONS) {
      if (st.id === 'drill') continue
      const v = this.stations[st.id]
      const L = g.levels[st.id]
      if (L !== v.level) {
        v.level = L
        v.built.visible = L > 0
        const grow = L > 0 ? 1 + Math.log10(L) * 0.35 : 1
        v.built.scale.set(1, grow, 1)
      }
      const a = active(st.id)
      const pulse = 0.55 + 0.45 * Math.sin(this.time * 3 + SPOT[st.id][0])
      const base = tmpC.setRGB(...C.TAGS[st.tag].neon)
      for (const mat of v.glow) mat.color.copy(base).multiplyScalar(0.25 + 0.75 * a * pulse)
      this.lights[st.id].intensity = L > 0 ? 40 * (0.35 + 0.65 * a) * (0.8 + 0.2 * pulse) : 0
    }
    const cq = this.camera.quaternion
    let nb = 0
    const shadowAt = (x: number, z: number, r: number) => {
      if (nb >= 100) return
      p.set(x, 0.33, z)
      sc.set(r, 1, r * 0.7)
      this.blobs.setMatrixAt(nb++, m.compose(p, q, sc))
    }
    if (this.wheel) this.wheel.rotation.z += dt * (1 + Math.log2(1 + G.drillRate(g, s)) * 2)

    // Trees grow with the Forestry level
    const trees = g.levels.forestry > 0 ? Math.min(24, 4 + g.levels.forestry) : 0
    const [fx, fz] = SPOT.forestry
    for (let i = 0; i < trees; i++) {
      const gx = (i % 5) - 2
      const gz = Math.floor(i / 5) - 2
      const h = 0.7 + 0.5 * hash(i, 31) + 0.1 * Math.sin(this.time * 0.8 + i)
      p.set(fx + gx * 1.25 + (hash(i, 32) - 0.5) * 0.4, 0.45, fz + gz * 1.25)
      shadowAt(p.x, p.z, 1.4 * h)
      sc.set(2.2 * h, 3.3 * h, 1)
      this.trees.setMatrixAt(i, m.compose(p, cq, sc))
    }
    this.trees.count = trees

    // Cargo on the belts, spawned in proportion to each flow (log scale so it never floods).
    const sellOn = (r: C.Res) => g.sell[r]
    for (const b of BELTS) {
      const built = g.levels[b.from] > 0 && g.levels[b.to] > 0
      const toMarket = b.to === 'market'
      const flow = g.flow[b.res]
      const show = built || (toMarket && g.levels[b.from] > 0)
      const belt = this.beltMeshes.find((x) => x.userData.belt === b)!
      belt.visible = show && !toMarket && !belt.userData.off
      if (!show || flow <= 0) continue
      if (toMarket && !sellOn(b.res)) continue
      if (!toMarket && b.to === 'workshop' && g.use.workshop <= 0) continue
      if (!toMarket && b.to === 'smelter' && g.use.smelter <= 0) continue
      const key = b.from + b.to
      this.cargoT[key] = (this.cargoT[key] ?? 0) - dt * Math.min(5, 0.6 + Math.log10(1 + flow) * 1.2)
      if (this.cargoT[key] <= 0 && this.cargo.length < MAX_CARGO) {
        this.cargoT[key] = 1
        this.cargo.push({ from: SPOT[b.from], to: SPOT[b.to], t: 0, speed: b.to === 'market' ? 0.12 : 0.35, c: RES_NEON[b.res] })
      }
    }
    this.cargo = this.cargo.filter((c) => (c.t += dt * c.speed) < 1)
    // Goods to the market are carried by little workers (2D sprites); the rest rides the conveyors.
    const wc = [0, 0]
    for (let i = 0; i < this.cargo.length; i++) {
      const c = this.cargo[i]
      const walk = c.to === SPOT.market
      const ox = walk ? (c.to[1] - c.from[1]) * 0.06 : 0
      const oz = walk ? -(c.to[0] - c.from[0]) * 0.06 : 0
      p.set(c.from[0] + (c.to[0] - c.from[0]) * c.t + ox, walk ? 2.05 : 0.55, c.from[1] + (c.to[1] - c.from[1]) * c.t + oz)
      sc.setScalar(walk ? 0.5 : 0.42)
      this.cargoMesh.setMatrixAt(i, m.compose(p, q, sc))
      this.cargoMesh.setColorAt(i, c.c)
      if (walk) {
        const fr = Math.floor(this.time * 6 + i) % 2
        if (wc[fr] < 40) {
          p.y = 0.35
          shadowAt(p.x, p.z, 0.9)
          sc.set(1.25, 1.75, 1)
          this.workers[fr].setMatrixAt(wc[fr]++, m.compose(p, cq, sc))
        }
      }
    }
    this.cargoMesh.count = this.cargo.length
    this.workers[0].count = wc[0]
    this.workers[1].count = wc[1]
    this.blobs.count = nb

    // Ambient particles
    const P = this.particles
    if (g.levels.smelter > 0 && g.use.smelter > 0 && Math.random() < dt * 14) {
      const [x, z] = SPOT.smelter
      P.emit(x - 1.5 + (Math.random() - 0.5) * 0.5, 8.3, z - 1.4, (Math.random() - 0.5) * 1.5, 3 + Math.random() * 3, (Math.random() - 0.5), 0.9, NEON.orange, 1, false, -1)
    }
    if (g.levels.workshop > 0 && g.use.workshop > 0 && Math.random() < dt * 4) {
      const [x, z] = SPOT.workshop
      this.bolt(new THREE.Vector3(x - 2.3, 6.2, z - 2.3), new THREE.Vector3(x + 2.3, 6.2, z - 2.3), NEON.cyan, 0.15)
    }
    if (g.levels.forestry > 0 && Math.random() < dt * 5) {
      P.emit(fx + (Math.random() - 0.5) * 6, 3 + Math.random(), fz + (Math.random() - 0.5) * 6, (Math.random() - 0.5), -0.8, 0, 1.6, tmpC.copy(NEON.green).multiplyScalar(0.7), 1)
    }
    if (g.flow.money > 0 && g.levels.market > 0 && Math.random() < dt * 6) {
      const [x, z] = SPOT.market
      P.emit(x + (Math.random() - 0.5) * 2, 8.5, z + 1.8, (Math.random() - 0.5) * 2, 4, 1, 0.8, NEON.yellow, 1, false, 6)
    }
    if (Math.random() < dt * 8) {
      const [x, z] = SPOT.mine
      P.emit(x + (Math.random() - 0.5) * 2.4, 0.8, z + (Math.random() - 0.5) * 2.4, 0, 2 + Math.random() * 2, 0, 0.7, NEON.yellow, 1)
    }

    // Drones circle the base
    const n = Math.min(16, s.drones)
    for (let i = 0; i < n; i++) {
      const a = this.time * 0.7 + (i / Math.max(1, n)) * Math.PI * 2
      p.set(Math.cos(a) * 15, 7 + Math.sin(this.time * 2 + i) * 0.8, 2 + Math.sin(a) * 9)
      sc.setScalar(1)
      const dq = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.time * 3, this.time * 2 + i, 0))
      this.droneMesh.setMatrixAt(i, m.compose(p, dq, sc))
      this.droneMesh.setColorAt(i, NEON.magenta)
      if (Math.random() < 0.4) P.emit(p.x, p.y, p.z, 0, 0, 0, 0.4, tmpC.copy(NEON.magenta).multiplyScalar(0.5), 1)
    }
    this.droneMesh.count = n

    for (const mesh of [this.trees, ...this.workers, this.blobs, this.cargoMesh, this.droneMesh]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  private updateRaid(r: R.Raid, s: C.Stats) {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const sc = new THREE.Vector3()
    const p = new THREE.Vector3()
    const counts = { mote: 0, crawler: 0, spark: 0, brute: 0, seal: 0 } as Record<C.EnemyId, number>
    const cq = this.camera.quaternion
    this.seal.visible = false
    for (const f of r.foes) {
      const d = C.ENEMIES[f.type]
      if (f.boss) {
        this.seal.visible = true
        this.seal.position.set(f.x, 3, f.z)
        this.seal.scale.setScalar(1 + Math.sin(this.time * 3) * 0.06)
        this.sealCore.rotation.set(this.time * 0.6, this.time * 0.9, 0)
        ;(this.sealCore.material as THREE.MeshBasicMaterial).color.copy(f.flash > 0 ? NEON.white : NEON.red)
        for (const child of this.seal.children) {
          if (child === this.sealCore) continue
          const a = this.time * 1.4 + child.userData.k * (Math.PI / 3)
          child.position.set(Math.cos(a) * 3, Math.sin(a) * 1.5, Math.sin(a) * 2)
        }
        continue
      }
      const mesh = this.foeSprites[f.type]
      const i = counts[f.type]
      if (i >= MAX_FOES) continue
      const glitch = Math.random() < 0.06 ? 1.4 : 1
      const vs = d.size * 2.4
      p.set(f.x, 0.3 + Math.abs(Math.sin(this.time * 8 + f.wob)) * 0.3, f.z)
      sc.set(vs * glitch, vs / glitch, 1)
      mesh.setMatrixAt(i, m.compose(p, cq, sc))
      mesh.setColorAt(i, f.flash > 0 ? tmpC.setRGB(3, 3, 3) : f.burn > 0 ? tmpC.setRGB(2.6, 1.0, 0.2) : tmpC.setRGB(...d.color))
      if (f.burn > 0 && Math.random() < 0.3) this.particles.emit(RAID_X + f.x, vs + 0.4, f.z, 0, 2, 0, 0.4, NEON.orange, 1)
      counts[f.type] = i + 1
    }
    for (const id of Object.keys(counts) as C.EnemyId[]) this.foeSprites[id].count = counts[id]
    for (let t = 0; t < R.TURRET_POS.length; t++) {
      const [x, z] = R.TURRET_POS[t]
      const on = t < s.turrets
      p.set(x, 0.8, z)
      sc.setScalar(on ? 0.9 : 0)
      this.turretMesh.setMatrixAt(t * 2, m.compose(p, q, sc))
      this.turretMesh.setColorAt(t * 2, tmpC.setRGB(0.45, 0.46, 0.5))
      p.y = 1.45
      sc.set(on ? 0.4 : 0, on ? 0.4 : 0, on ? 0.4 : 0)
      this.turretMesh.setMatrixAt(t * 2 + 1, m.compose(p, q, sc))
      this.turretMesh.setColorAt(t * 2 + 1, NEON.cyan)
    }
    this.turretMesh.count = R.TURRET_POS.length * 2
    const n = Math.min(16, s.drones)
    for (let d = 0; d < n; d++) {
      const dp = R.dronePos(r, d, n)
      p.set(RAID_X + dp.x, 3, dp.z)
      sc.setScalar(1)
      this.droneMesh.setMatrixAt(d, m.compose(p, q, sc))
      this.droneMesh.setColorAt(d, NEON.magenta)
    }
    this.droneMesh.count = n
    if (s.slow > 0 && Math.random() < 0.5) this.particles.emit(RAID_X + (Math.random() - 0.5) * 50, 0.5, (Math.random() - 0.5) * 10, 0, 0.6, 0, 1, tmpC.copy(NEON.green).multiplyScalar(0.5), 1)
    for (const mesh of [...Object.values(this.foeSprites), this.turretMesh, this.droneMesh]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  /** Screen position (css px) of a station, for floating numbers. */
  screenOf(id: C.StationId) {
    const [x, z] = SPOT[id]
    const v = new THREE.Vector3(x + (id === 'drill' ? 3 : 0), id === 'mine' ? 7 : id === 'drill' ? 15 : id === 'market' ? 11 : 8, z).project(this.camera)
    const sx = ((v.x + 1) / 2) * this.cssW
    const sy = ((1 - v.y) / 2) * this.cssH
    return { x: sx, y: sy, on: this.mode === 'base' && sx > -40 && sx < this.cssW + 40 && sy > 0 && sy < this.cssH }
  }
}

const tmpC = new THREE.Color()
