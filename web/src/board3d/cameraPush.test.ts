import { describe, expect, it } from 'vitest'
import { PUSH_DEPTH, PUSH_SECONDS, pushDepth, pushLevel } from './cameraPush'

const board = { minX: -0.96, maxX: 0.96, minY: -0.6, maxY: 0.7 }
const free = { minX: -1, maxX: 1, minY: -0.66, maxY: 0.87 }

describe('camera push (TU-34)', () => {
  it('starts and ends at rest, without a jump', () => {
    expect(pushLevel(0)).toBe(0)
    expect(pushLevel(PUSH_SECONDS)).toBe(0)
    expect(pushLevel(-1)).toBe(0)
    let last = 0
    let peak = 0
    for (let t = 0; t <= PUSH_SECONDS + 0.05; t += 1 / 60) {
      const v = pushLevel(t)
      expect(Math.abs(v - last)).toBeLessThan(0.12)
      peak = Math.max(peak, v)
      last = v
    }
    expect(peak).toBeGreaterThan(0.99)
  })

  it('never pushes the board out of the free area, wherever the anchor is', () => {
    for (let x = -0.95; x <= 0.95; x += 0.19) {
      for (let y = -0.55; y <= 0.65; y += 0.2) {
        const depth = pushDepth({ x, y }, board, free)
        expect(depth).toBeGreaterThan(0.01)
        expect(depth).toBeLessThanOrEqual(PUSH_DEPTH)
        const zoom = 1 / (1 - depth)
        const grown = (edge: number, from: number) => from + (edge - from) * zoom
        expect(grown(board.minX, x)).toBeGreaterThanOrEqual(free.minX - 1e-9)
        expect(grown(board.maxX, x)).toBeLessThanOrEqual(free.maxX + 1e-9)
        expect(grown(board.minY, y)).toBeGreaterThanOrEqual(free.minY - 1e-9)
        expect(grown(board.maxY, y)).toBeLessThanOrEqual(free.maxY + 1e-9)
      }
    }
  })

  it('stays put when there is no room at all', () => {
    expect(pushDepth({ x: 0, y: 0 }, board, board)).toBe(0)
  })
})
