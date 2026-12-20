import { describe, expect, it } from 'vitest'
import { arrangeCrowd, crowdBaseScale } from './crowd'

describe('arrangeCrowd', () => {
  it('centers a single figure at full scale', () => {
    expect(arrangeCrowd([3], 3).get(3)).toEqual({ dx: 0, dz: 0, scale: 1 })
  })

  it.each([2, 3, 4, 5])('keeps %i figures on the tile and apart', (n) => {
    const seats = Array.from({ length: n }, (_, i) => i)
    const placed = [...arrangeCrowd(seats, null).values()]
    expect(placed).toHaveLength(n)
    for (const p of placed) {
      expect(Math.abs(p.dx)).toBeLessThanOrEqual(0.69 - 0.15)
      expect(Math.abs(p.dz)).toBeLessThanOrEqual(0.58 - 0.15)
    }
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const d = Math.hypot(placed[i]!.dx - placed[j]!.dx, placed[i]!.dz - placed[j]!.dz)
        expect(d).toBeGreaterThan(0.25)
      }
    }
  })

  it('puts the active figure in front and slightly larger', () => {
    const placed = arrangeCrowd([0, 1, 2, 3, 4], 2)
    const active = placed.get(2)!
    for (const [seat, p] of placed) {
      if (seat === 2) continue
      expect(active.dz).toBeGreaterThan(p.dz)
      expect(active.scale).toBeGreaterThan(p.scale)
    }
    expect(active.scale).toBeLessThan(1)
  })

  it('shrinks with crowding', () => {
    expect(crowdBaseScale(1)).toBe(1)
    for (let n = 2; n <= 5; n++) expect(crowdBaseScale(n)).toBeLessThan(crowdBaseScale(n - 1))
  })
})
