import { describe, expect, it } from 'vitest'
import { dieThrowFor, DIE_SIZE, simulateThrow, THROW_SEEDS } from './dieThrow'

describe('simulated die throws', () => {
  it.each(THROW_SEEDS)('throw %i is repeatable, bounces and comes to rest flat', (seed) => {
    const a = simulateThrow(seed)!
    expect(simulateThrow(seed)).toEqual(a)
    expect(a.impacts.length).toBeGreaterThanOrEqual(2)
    expect(Math.max(...a.impacts.map((i) => i.power))).toBeLessThanOrEqual(1)
    for (let i = 1; i < a.impacts.length; i++) expect(a.impacts[i]!.at).toBeGreaterThan(a.impacts[i - 1]!.at)
    expect(a.impacts.at(-1)!.at).toBeLessThanOrEqual(a.duration)
    expect(a.positions.at(-1)![1]).toBeCloseTo(DIE_SIZE / 2, 2)
  })

  it('shows different throws for the six values and from field to field', () => {
    const throws = [1, 2, 3, 4, 5, 6].map((value) => dieThrowFor(value, 0))
    expect(new Set(throws).size).toBe(6)
    expect(dieThrowFor(3, 5)).not.toBe(dieThrowFor(3, 6))
    expect(dieThrowFor(3, 5)).toBe(dieThrowFor(3, 5))
  })
})
