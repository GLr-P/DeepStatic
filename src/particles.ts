import * as THREE from 'three'

// Pooled additive square particles. Positions are kept in world space as JS doubles (y can be millions of metres)
// and written camera-relative into the GPU buffer each frame, so deep runs never jitter.

const MAX = 6000

export interface Burst {
  x: number
  y: number
  z?: number
  color: THREE.Color
  count: number
  speed?: number
  life?: number
  size?: number
  gravity?: number
  /** Leaves a fading trail behind each particle. */
  trail?: boolean
}

export class Particles {
  readonly points: THREE.Points
  private px = new Float64Array(MAX)
  private py = new Float64Array(MAX)
  private pz = new Float64Array(MAX)
  private vx = new Float32Array(MAX)
  private vy = new Float32Array(MAX)
  private vz = new Float32Array(MAX)
  private life = new Float32Array(MAX)
  private maxLife = new Float32Array(MAX)
  private grav = new Float32Array(MAX)
  private trail = new Uint8Array(MAX)
  private cr = new Float32Array(MAX)
  private cg = new Float32Array(MAX)
  private cb = new Float32Array(MAX)
  private sz = new Float32Array(MAX)
  private pos: THREE.BufferAttribute
  private col: THREE.BufferAttribute
  private size: THREE.BufferAttribute
  private next = 0

  constructor() {
    const g = new THREE.BufferGeometry()
    this.pos = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage)
    this.col = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.size = new THREE.BufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', this.pos)
    g.setAttribute('pcol', this.col)
    g.setAttribute('psize', this.size)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9)
    const m = new THREE.ShaderMaterial({
      vertexShader: `
        attribute vec4 pcol; attribute float psize; varying vec4 vCol;
        void main() {
          vCol = pcol;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = psize;
        }`,
      fragmentShader: `
        varying vec4 vCol;
        void main() { gl_FragColor = vec4(vCol.rgb * vCol.a, 1.0); }`,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    })
    this.points = new THREE.Points(g, m)
    this.points.frustumCulled = false
  }

  private spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, c: THREE.Color, size: number, gravity: number, trail: boolean) {
    const i = this.next
    this.next = (this.next + 1) % MAX
    this.px[i] = x; this.py[i] = y; this.pz[i] = z
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz
    this.life[i] = life; this.maxLife[i] = life
    this.cr[i] = c.r; this.cg[i] = c.g; this.cb[i] = c.b
    this.sz[i] = size; this.grav[i] = gravity; this.trail[i] = trail ? 1 : 0
  }

  burst(b: Burst) {
    const speed = b.speed ?? 6
    const life = b.life ?? 0.7
    for (let k = 0; k < b.count; k++) {
      const a = Math.random() * Math.PI * 2
      const r = speed * (0.35 + Math.random() * 0.65)
      this.spawn(b.x, b.y, b.z ?? 1, Math.cos(a) * r, Math.sin(a) * r, (Math.random() - 0.5) * r * 0.4,
        life * (0.6 + Math.random() * 0.4), b.color, b.size ?? 2, b.gravity ?? 0, !!b.trail)
    }
  }

  /** One particle with an exact velocity (for spirals and streams). */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, c: THREE.Color, size = 2, trail = false, gravity = 0) {
    this.spawn(x, y, z, vx, vy, vz, life, c, size, gravity, trail)
  }

  update(dt: number, camY: number, scale: number) {
    const pos = this.pos.array as Float32Array
    const col = this.col.array as Float32Array
    const size = this.size.array as Float32Array
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) {
        col[i * 4 + 3] = 0
        size[i] = 0
        continue
      }
      this.life[i] -= dt
      this.vy[i] -= this.grav[i] * dt
      const drag = 1 - 1.8 * dt
      this.vx[i] *= drag; this.vy[i] *= drag; this.vz[i] *= drag
      this.px[i] += this.vx[i] * dt
      this.py[i] += this.vy[i] * dt
      this.pz[i] += this.vz[i] * dt
      const t = Math.max(0, this.life[i] / this.maxLife[i])
      if (this.trail[i] && Math.random() < 0.9) {
        this.spawn(this.px[i], this.py[i], this.pz[i], 0, 0, 0, 0.35, tmp.setRGB(this.cr[i] * 0.6, this.cg[i] * 0.6, this.cb[i] * 0.6), this.sz[i] * 0.75, 0, false)
      }
      pos[i * 3] = this.px[i]
      pos[i * 3 + 1] = this.py[i] - camY
      pos[i * 3 + 2] = this.pz[i]
      col[i * 4] = this.cr[i]; col[i * 4 + 1] = this.cg[i]; col[i * 4 + 2] = this.cb[i]
      col[i * 4 + 3] = t
      size[i] = Math.max(1, this.sz[i] * scale * (0.5 + 0.5 * t))
    }
    this.pos.needsUpdate = true
    this.col.needsUpdate = true
    this.size.needsUpdate = true
  }
}

const tmp = new THREE.Color()
