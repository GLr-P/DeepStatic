// Small shared helpers for the 3D scene.

/** Stable pseudo-random 0..1 from two integers. */
export const hash = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}
