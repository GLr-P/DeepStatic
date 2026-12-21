import * as C from './content'
import { next } from './rng'

// A raid: an auto-battle on a flat arena. The outpost sits at the origin; the Static walks in from both sides (x),
// spread over the depth axis (z). Turrets, drones, burn, chains and rifts fight on their own. Watch it or skip it.

export interface Foe { id: number; type: C.EnemyId; x: number; z: number; hp: number; max: number; flash: number; burn: number; boss: boolean; wob: number }

export type RaidEv =
  | { t: 'shot'; x1: number; z1: number; x2: number; z2: number; crit: boolean; drone: boolean }
  | { t: 'chain'; pts: number[] }
  | { t: 'hit'; x: number; z: number; dmg: number; crit: boolean }
  | { t: 'kill'; x: number; z: number; type: C.EnemyId }
  | { t: 'rift'; x: number; z: number }
  | { t: 'hurt' }
  | { t: 'wave'; n: number }
  | { t: 'revive' }
  | { t: 'end'; won: boolean }

export interface Raid {
  tier: number
  time: number
  hull: number
  hullMax: number
  foes: Foe[]
  queue: { at: number; type: C.EnemyId; side: number }[]
  waves: number
  wave: number
  turretT: number[]
  droneT: number
  riftT: number
  revives: number
  kills: number
  nextId: number
  over: boolean
  won: boolean
  rng: number
  ev: RaidEv[]
}

export const TURRET_POS: [number, number][] = [[-1.6, 1.2], [1.6, 1.2], [-1.6, -1.2], [1.6, -1.2], [0, 2.2], [0, -2.2], [-2.6, 0], [2.6, 0]]
export const OUTPOST_R = 2.4
const SPAWN_X = 28
const TIME_CAP = 240

export function newRaid(tier: number, s: C.Stats, seed: number): Raid {
  const r: Raid = {
    tier, time: 0, hull: s.hull, hullMax: s.hull, foes: [], queue: [], waves: 4, wave: 0,
    turretT: TURRET_POS.map((_, i) => i * 0.13), droneT: 0, riftT: 0, revives: s.revive, kills: 0, nextId: 1,
    over: false, won: false, rng: seed >>> 0, ev: [],
  }
  const pool = Object.values(C.ENEMIES).filter((e) => e.weight > 0 && e.from <= tier)
  const total = pool.reduce((a, e) => a + e.weight, 0)
  for (let w = 0; w < r.waves; w++) {
    const count = 4 + Math.floor(tier * 0.8) + Math.floor(w * 1.5)
    for (let i = 0; i < count; i++) {
      let roll = next(r) * total
      let type: C.EnemyId = 'mote'
      for (const e of pool) if ((roll -= e.weight) <= 0) { type = e.id; break }
      r.queue.push({ at: w * 9 + (i / count) * 6, type, side: next(r) < 0.5 ? -1 : 1 })
    }
  }
  if (tier % C.SEAL_EVERY === 0) r.queue.push({ at: (r.waves - 1) * 9 + 2, type: 'seal', side: next(r) < 0.5 ? -1 : 1 })
  r.queue.sort((a, b) => a.at - b.at)
  return r
}

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

function damage(r: Raid, s: C.Stats, f: Foe, dmg: number, crit: boolean) {
  f.hp -= dmg
  f.flash = 0.08
  if (s.burn > 0) f.burn = Math.max(f.burn, 3)
  r.ev.push({ t: 'hit', x: f.x, z: f.z, dmg, crit })
  if (f.hp <= 0) kill(r, f)
}

function kill(r: Raid, f: Foe) {
  if (!r.foes.includes(f)) return
  r.foes.splice(r.foes.indexOf(f), 1)
  r.kills++
  r.ev.push({ t: 'kill', x: f.x, z: f.z, type: f.type })
}

function nearest(r: Raid, from: { x: number; z: number }, range: number, skip: Foe[] = []): Foe | undefined {
  let best: Foe | undefined
  let bd = range
  for (const f of r.foes) {
    if (skip.includes(f)) continue
    const d = dist(f, from)
    if (d < bd) { bd = d; best = f }
  }
  return best
}

export function dronePos(r: Raid, i: number, n: number) {
  const a = r.time * 1.3 + (i / Math.max(1, n)) * Math.PI * 2
  return { x: Math.cos(a) * 4.5, z: Math.sin(a) * 3 }
}

export function step(r: Raid, s: C.Stats, dt: number) {
  if (r.over) return
  r.time += dt
  // Spawning
  while (r.queue.length && r.queue[0].at <= r.time) {
    const q = r.queue.shift()!
    const d = C.ENEMIES[q.type]
    const boss = q.type === 'seal'
    const hp = d.hp * C.raidHp(r.tier)
    const w = Math.floor(q.at / 9) + 1
    if (w > r.wave) { r.wave = w; r.ev.push({ t: 'wave', n: w }) }
    r.foes.push({ id: r.nextId++, type: q.type, x: q.side * (SPAWN_X + next(r) * 4), z: (next(r) - 0.5) * (boss ? 2 : 9), hp, max: hp, flash: 0, burn: 0, boss, wob: next(r) * 6 })
  }
  // Foes walk in and attack
  for (const f of [...r.foes]) {
    const d = C.ENEMIES[f.type]
    f.flash = Math.max(0, f.flash - dt)
    if (f.burn > 0) {
      f.burn -= dt
      f.hp -= s.burn * s.dmg * dt
      if (f.hp <= 0) { kill(r, f); continue }
    }
    const to = Math.hypot(f.x, f.z)
    const reach = OUTPOST_R + d.size / 2
    if (to > reach) {
      const v = d.speed * (1 - s.slow) * dt
      f.x -= (f.x / to) * Math.min(v, to - reach)
      f.z -= (f.z / to) * Math.min(v, to - reach)
    } else {
      r.hull -= d.dps * C.raidDmg(r.tier) * dt
      if (next(r) < dt * 2) r.ev.push({ t: 'hurt' })
    }
  }
  // Turrets
  for (let i = 0; i < Math.min(s.turrets, TURRET_POS.length); i++) {
    r.turretT[i] -= dt
    if (r.turretT[i] > 0) continue
    const [tx, tz] = TURRET_POS[i]
    const from = { x: tx, z: tz }
    const target = nearest(r, from, s.range)
    if (!target) continue
    r.turretT[i] = 1 / s.fireRate
    const crit = next(r) < s.crit
    const dmg = s.dmg * (crit ? s.critMult : 1)
    r.ev.push({ t: 'shot', x1: tx, z1: tz, x2: target.x, z2: target.z, crit, drone: false })
    const hitList = [target]
    const pts = [target.x, target.z]
    damage(r, s, target, dmg, crit)
    let last: Foe = target
    for (let c = 0; c < s.chain; c++) {
      const nx = nearest(r, last, 7, hitList)
      if (!nx) break
      hitList.push(nx)
      pts.push(nx.x, nx.z)
      damage(r, s, nx, dmg * 0.6, false)
      last = nx
    }
    if (pts.length > 2) r.ev.push({ t: 'chain', pts })
  }
  // Drones
  if (s.drones > 0) {
    r.droneT -= dt
    if (r.droneT <= 0) {
      r.droneT = 0.8 / s.drones
      const k = Math.floor(next(r) * s.drones)
      const p = dronePos(r, k, s.drones)
      const target = nearest(r, p, 14)
      if (target) {
        r.ev.push({ t: 'shot', x1: p.x, z1: p.z, x2: target.x, z2: target.z, crit: false, drone: true })
        damage(r, s, target, s.droneDmg * (s.dmg / 8), false)
      }
    }
  }
  // Rifts eat the weakest
  if (s.rift > 0) {
    r.riftT -= dt
    if (r.riftT <= 0 && r.foes.length) {
      r.riftT = 5 / s.rift
      const weak = r.foes.filter((f) => !f.boss).sort((a, b) => a.hp - b.hp)[0]
      if (weak) { r.ev.push({ t: 'rift', x: weak.x, z: weak.z }); kill(r, weak) }
    }
  }
  r.hull = Math.min(r.hullMax, r.hull + s.regen * dt)
  // End
  if (r.hull <= 0) {
    if (r.revives > 0) { r.revives--; r.hull = r.hullMax; r.ev.push({ t: 'revive' }) }
    else { r.over = true; r.won = false; r.ev.push({ t: 'end', won: false }) }
  } else if (!r.queue.length && !r.foes.length) {
    r.over = true; r.won = true; r.ev.push({ t: 'end', won: true })
  } else if (r.time > TIME_CAP) {
    r.over = true; r.won = false; r.ev.push({ t: 'end', won: false })
  }
}

/** Play the whole raid instantly. */
export function resolve(r: Raid, s: C.Stats) {
  while (!r.over) { step(r, s, 0.05); r.ev.length = 0 }
}
