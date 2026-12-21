import { expect, it } from 'vitest'
import { frameStep } from './time'

it('never runs time backwards, even when the first frame is stamped before the script started', () => {
  expect(frameStep(1000, 1012)).toBe(0)
  expect(frameStep(1016, 1000)).toBeCloseTo(0.016)
  expect(frameStep(9000, 1000)).toBe(0.1)
})
