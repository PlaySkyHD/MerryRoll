import { describe, expect, it } from 'vitest'
import { rollToAnimate } from './rolls'
import { resolvePixelRatio } from '../board3d/config'
import { createMockBoardView, mockGather, mockRoll } from '../dev/mockBoard'

describe('pixel ratio budget', () => {
  it('defaults to min(devicePixelRatio, 1.5)', () => {
    expect(resolvePixelRatio(1)).toBe(1)
    expect(resolvePixelRatio(2)).toBe(1.5)
    expect(resolvePixelRatio(3)).toBe(1.5)
  })

  it('caps explicit requests at 2', () => {
    expect(resolvePixelRatio(3, 3)).toBe(2)
    expect(resolvePixelRatio(2, 2)).toBe(2)
    expect(resolvePixelRatio(2, 1)).toBe(1)
  })

  it('survives bogus device values', () => {
    expect(resolvePixelRatio(Number.NaN)).toBe(1)
    expect(resolvePixelRatio(0)).toBe(1)
  })
})

describe('roll animation trigger', () => {
  it('does not animate the first view (reconnect jumps to state)', () => {
    const v = mockRoll(createMockBoardView(), 3)
    expect(rollToAnimate(null, v)).toBeNull()
  })

  it('animates a new turn exactly once', () => {
    const v0 = createMockBoardView()
    const v1 = mockRoll(v0, 4)
    expect(rollToAnimate(v0, v1)).toMatchObject({ value: 4, from: 0, to: 4, seat: 0 })
    const v1b = { ...v1, version: v1.version + 1, lightsLit: 2 }
    expect(rollToAnimate(v1, v1b)).toBeNull()
  })
})

describe('mock board (dev view)', () => {
  it('wraps from field 23 to 0 and grants the bonus star on a six', () => {
    let v = mockGather(createMockBoardView(), 21)
    const stars = v.players[0]!.stars
    v = mockRoll(v, 6)
    expect(v.lastRoll).toMatchObject({ from: 21, to: 3, value: 6, isBonus: true })
    expect(v.players[0]!.position).toBe(3)
    expect(v.players[0]!.stars).toBe(stars + 1) // field 3 is an action field: only the bonus star
    expect(v.activeSeat).toBe(1)
  })
})
