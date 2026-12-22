import { describe, expect, it } from 'vitest'
import { axeEdge, BLOCK, BLOCK_AT, chopAt, CYCLE, HIT, LOG, type Piece } from './woodcutter'

const CHOP = 4.9
const times = Array.from({ length: Math.round(CYCLE * 60) }, (_, i) => i / 60)
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

describe('woodcutter (TU-27)', () => {
  it('hits the log in the middle of the block, every time', () => {
    for (let i = 0; i < 4; i++) {
      const before = chopAt(i * CHOP + HIT - 0.001)
      const log = before.logs[i]!
      expect(flat(log, BLOCK_AT)).toBeLessThan(0.001)
      expect(log.y - LOG.length / 2).toBeCloseTo(BLOCK.height, 3)
      const edge = axeEdge(before.axe)
      expect(flat(edge, log)).toBeLessThan(0.02)
      // Right through the log, down to the wood of the block.
      expect(Math.abs(edge.y - BLOCK.height)).toBeLessThan(0.03)
    }
  })

  it('comes down from above, not through the log from the side', () => {
    for (let t = HIT - 0.15; t < HIT; t += 0.005) {
      const e = axeEdge(chopAt(t).axe)
      if (flat(e, BLOCK_AT) > LOG.radius + 0.03) expect(e.y).toBeGreaterThan(BLOCK.height + LOG.length * 0.6)
    }
  })

  it('splits a different log each time and never loses a piece', () => {
    for (let i = 0; i < 4; i++) {
      const after = chopAt(i * CHOP + HIT + 0.01)
      expect(after.logs.map((l) => l === null)).toEqual([0, 1, 2, 3].map((n) => n <= i))
      expect(after.halves.filter(Boolean)).toHaveLength((i + 1) * 2)
    }
    const heap = chopAt(4 * CHOP).halves as Piece[]
    heap.forEach((a, i) => heap.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(0.05)))
  })

  it('moves body, axe and wood without jumps, also from round to round', () => {
    const worst = { body: 0, axe: 0, wood: 0 }
    const low: number[] = []
    let last = chopAt(-1 / 60)
    for (const t of times) {
      const now = chopAt(t)
      worst.body = Math.max(worst.body, flat(now.pose, last.pose))
      const [a, b] = [axeEdge(now.axe), axeEdge(last.axe)]
      worst.axe = Math.max(worst.axe, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z))
      for (const kind of ['logs', 'halves'] as const) {
        now[kind].forEach((p, i) => {
          const q = last[kind][i]
          if (p && p.y < 0.02) low.push(t)
          if (p && q) worst.wood = Math.max(worst.wood, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z))
        })
      }
      last = now
    }
    expect(low).toEqual([])
    expect(worst.body).toBeLessThan(0.03)
    expect(worst.axe).toBeLessThan(0.3) // the strike itself is fast
    expect(worst.wood).toBeLessThan(0.08)
  })

  it('leaves the axe in the block while carrying wood', () => {
    for (let t = 4 * CHOP; t < 4 * CHOP + 9; t += 0.5) {
      const e = axeEdge(chopAt(t).axe)
      expect(flat(e, BLOCK_AT)).toBeLessThan(0.001)
    }
  })
})
