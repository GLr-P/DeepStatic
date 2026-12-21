// Shared geometry: used by both the simulation and the 3D scene so they always agree on where things are.
// World units are metres. Surface y = 0, the drill tip is at y = -depth.

export const SEG = 1.5 // metres per wall segment
export const SHAFT = 2.2 // half width of the shaft
export const STRATUM_M = 100

export const hash = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

export const stratumOf = (depth: number) => Math.floor(depth / STRATUM_M)
const NAMES = ['Topsoil', 'Slag Bed', 'Rebar Layer', 'Old Foundations', 'Gray Shale', 'Static Seam', 'Ash Vault', 'Hollow Grid', 'Signal Rot', 'Black Archive']
export const stratumName = (i: number) => NAMES[i % NAMES.length] + (i >= NAMES.length ? ' ' + (Math.floor(i / NAMES.length) + 1) : '')

/** How far the inner wall juts into the shaft on one side of a segment. */
export const wallJag = (seg: number, side: 0 | 1) => hash(seg, 2 + side) * 0.7

/** Ore vein in a wall segment, or null. Deterministic so the scene and simulation agree. */
export function veinAt(seg: number): { x: number; y: number } | null {
  if (seg <= 3 || hash(seg, 7) >= 0.14) return null
  const right = hash(seg, 8) >= 0.5
  const x = (right ? 1 : -1) * (SHAFT + wallJag(seg, right ? 1 : 0) - 0.15)
  return { x, y: -seg * SEG - SEG / 2 }
}

/** Rig layout, relative to the drill tip. */
export const RIG_CENTER_Y = 1.8
export const TURRET_SLOTS: [number, number][] = [
  [-1.25, 2.9], [1.25, 2.9], [-1.25, 1.9], [1.25, 1.9], [-0.7, 4.1], [0.7, 4.1], [-1.6, 3.6], [1.6, 3.6], [0, 4.4], [-1.6, 1.2], [1.6, 1.2], [0, 0.2],
]
