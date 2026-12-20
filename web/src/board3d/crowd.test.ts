import { describe, expect, it } from 'vitest'
import { arrangeCrowd, crowdBaseScale, FIGURE_CROWD_RANK, SINGLE_DZ } from './crowd'

describe('arrangeCrowd', () => {
  it('places a single figure at full scale slightly behind the field symbol', () => {
    expect(arrangeCrowd([3], 3).get(3)).toEqual({ dx: 0, dz: SINGLE_DZ, scale: 1 })
    expect(SINGLE_DZ).toBeLessThan(0)
    expect(Math.abs(SINGLE_DZ)).toBeLessThanOrEqual(0.58 - 0.3)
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

  it('gives the most exposed spots (outer ends, right first) to the lowest rank', () => {
    const figures = ['santa', 'elf', 'reindeer', 'snowman', 'gingerbread'] as const
    const placed = arrangeCrowd([0, 1, 2, 3, 4], 0, (seat) => FIGURE_CROWD_RANK[figures[seat]!])
    const reindeer = placed.get(2)!
    const gingerbread = placed.get(4)!
    const elf = placed.get(1)!
    const snowman = placed.get(3)!
    expect(reindeer.dx).toBeGreaterThan(0.4)
    expect(gingerbread.dx).toBeLessThan(-0.4)
    expect(Math.abs(elf.dx)).toBeLessThan(Math.abs(reindeer.dx))
    expect(Math.abs(snowman.dx)).toBeLessThan(Math.abs(reindeer.dx))
    // The reindeer stands clear of the front figure, not behind it.
    expect(reindeer.dx - placed.get(0)!.dx).toBeGreaterThan(0.4)
  })

  it('is independent of the seat order it is given', () => {
    const a = arrangeCrowd([4, 2, 0, 3], 3)
    const b = arrangeCrowd([0, 2, 3, 4], 3)
    expect([...a.entries()].sort()).toEqual([...b.entries()].sort())
  })
})
