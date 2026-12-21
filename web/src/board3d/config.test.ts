import { describe, expect, it } from 'vitest'
import { rollDuration, TIMING } from './config'

describe('roll timing', () => {
  it('lets the figure start within two and a half seconds', () => {
    expect(TIMING.dieWindUp).toBeLessThan(TIMING.dieToss)
    expect(TIMING.dieToss + TIMING.dieHold).toBeLessThanOrEqual(2.5)
    expect(rollDuration(0, true)).toBeLessThan(1)
  })
})
