import { describe, expect, it } from 'vitest'
import { dieThrowFor, DIE_SIZE, simulateThrow, THROWS } from './dieThrow'

describe('simulated die throws', () => {
  it.each(THROWS)('throw $seed is repeatable, bounces and comes to rest flat', ({ seed }) => {
    const a = simulateThrow(seed)!
    expect(simulateThrow(seed)).toEqual(a)
    expect(a.impacts.length).toBeGreaterThanOrEqual(2)
    expect(Math.max(...a.impacts.map((i) => i.power))).toBeLessThanOrEqual(1)
    for (let i = 1; i < a.impacts.length; i++) expect(a.impacts[i]!.at).toBeGreaterThan(a.impacts[i - 1]!.at)
    expect(a.impacts.at(-1)!.at).toBeLessThanOrEqual(a.duration)
    expect(a.positions.at(-1)![1]).toBeCloseTo(DIE_SIZE / 2, 2)
  })

  /** Turn ids of a whole evening: five stages, two rounds, five people. */
  const evening = [1, 2, 3, 4, 5].flatMap((s) => [1, 2].flatMap((r) => [0, 1, 2, 3, 4].map((p) => `s${s}-r${r}-p${p}`)))

  it('never lands twice in a row in the same place, even with equal values (TU-24)', () => {
    for (const value of [1, 6]) {
      const throws = evening.map((turnId) => dieThrowFor({ turnId, value }))
      for (let i = 1; i < throws.length; i++) {
        const [a, b] = [throws[i - 1]!, throws[i]!]
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.2)
        expect(Math.cos(a.from - b.from)).toBeLessThan(0) // from the other side
      }
      expect(new Set(throws.map((t) => t.seed)).size).toBeGreaterThanOrEqual(12)
      // The same motion returns after several turns at the earliest.
      throws.forEach((t, i) => expect(throws.slice(i + 1, i + 12).some((o) => o.seed === t.seed)).toBe(false))
    }
  })

  it('depends on the value and is the same for board, sound and a reload', () => {
    const turnId = 's2-r1-p3'
    expect(new Set([1, 2, 3, 4, 5, 6].map((value) => dieThrowFor({ turnId, value }).seed)).size).toBe(6)
    expect(dieThrowFor({ turnId, value: 3 }).thrown).toBe(dieThrowFor({ turnId, value: 3 }).thrown)
    expect(dieThrowFor({ turnId: 'unknown', value: 3 }).thrown.duration).toBeGreaterThan(0)
  })
})
