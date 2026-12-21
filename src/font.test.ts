import { describe, expect, it } from 'vitest'
import { buildFont, checksum, GLYPHS } from './font'

describe('pixel font', () => {
  it('has every letter, digit and sign the game writes', () => {
    for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 $.,/+-−'!?:()%→↑×⌖") expect(GLYPHS[c], c).toBeTruthy()
  })
  it('draws glyphs on an even grid', () => {
    for (const [c, g] of Object.entries(GLYPHS)) {
      const rows = g.split('|')
      expect(new Set(rows.map((r) => r.length)).size, c).toBe(1)
      expect(rows.length, c).toBeLessThanOrEqual(9)
      expect(g, c).toMatch(/^[.#|]+$/)
    }
  })
  it('makes a font file with a valid checksum', () => {
    expect(checksum(buildFont())).toBe(0xb1b0afba)
  })
})
