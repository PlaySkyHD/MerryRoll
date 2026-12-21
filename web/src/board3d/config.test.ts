import { describe, expect, it } from 'vitest'
import { DIE_BOUNCES, DIE_CONTACTS, DIE_ROLL_ENDS, rollDuration, TIMING } from './config'

describe('die toss', () => {
  it('bounces lower each time, then tips over its edges and settles before the toss ends', () => {
    expect(DIE_BOUNCES.length).toBeGreaterThanOrEqual(2)
    for (let i = 1; i < DIE_BOUNCES.length; i++) {
      expect(DIE_BOUNCES[i]!.rebound).toBeLessThan(DIE_BOUNCES[i - 1]!.rebound)
    }
    expect(DIE_BOUNCES[DIE_BOUNCES.length - 1]!.rebound).toBe(0)
    expect(DIE_ROLL_ENDS.length).toBeGreaterThanOrEqual(1)
    expect(DIE_CONTACTS.length).toBe(DIE_BOUNCES.length + DIE_ROLL_ENDS.length)
    for (let i = 1; i < DIE_CONTACTS.length; i++) {
      expect(DIE_CONTACTS[i]!).toBeGreaterThan(DIE_CONTACTS[i - 1]!)
    }
    expect(DIE_CONTACTS[DIE_CONTACTS.length - 1]!).toBeLessThan(TIMING.dieToss)
  })

  it('keeps a roll under two seconds before the figure starts moving', () => {
    expect(TIMING.dieToss).toBeLessThanOrEqual(2)
    expect(rollDuration(0, true)).toBeLessThan(1)
  })
})
