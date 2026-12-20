import { describe, expect, it } from 'vitest'
import { DIE_BOUNCES, rollDuration, TIMING } from './config'

describe('die toss', () => {
  it('hits the ground several times, each rebound lower, and settles before the toss ends', () => {
    expect(DIE_BOUNCES.length).toBeGreaterThanOrEqual(3)
    for (let i = 1; i < DIE_BOUNCES.length; i++) {
      expect(DIE_BOUNCES[i]!.at).toBeGreaterThan(DIE_BOUNCES[i - 1]!.at)
      expect(DIE_BOUNCES[i]!.rebound).toBeLessThan(DIE_BOUNCES[i - 1]!.rebound)
    }
    expect(DIE_BOUNCES[DIE_BOUNCES.length - 1]!.rebound).toBe(0)
    expect(DIE_BOUNCES[DIE_BOUNCES.length - 1]!.at).toBeLessThan(TIMING.dieToss)
  })

  it('keeps a roll under two seconds before the figure starts moving', () => {
    expect(TIMING.dieToss).toBeLessThanOrEqual(2)
    expect(rollDuration(0, true)).toBeLessThan(1)
  })
})
