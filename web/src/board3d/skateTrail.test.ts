import { describe, expect, it } from 'vitest'
import { RESIDENTS } from './residentLife'
import { SkateTrail, TRAIL_LIFE } from './skateTrail'

const skater = RESIDENTS.find((r) => r.id === 'skater')!
const run = (trail: SkateTrail, from: number, to: number, alarm: (t: number) => number = () => 0) => {
  for (let t = from; t <= to; t += 1 / 60) trail.record(t, skater.pose(t, alarm(t)))
}

describe('trail of the skater (TU-27)', () => {
  it('starts at the skates and follows exactly the way skated', () => {
    const trail = new SkateTrail()
    run(trail, 0, 10)
    const p = skater.pose(10, 0)
    const newest = trail.points.at(-1)!
    expect(Math.hypot(newest.x - p.x, newest.z - p.z)).toBeLessThan(0.03)
    for (const q of trail.points) {
      const then = skater.pose(q.born, 0)
      expect(Math.hypot(q.x - then.x, q.z - then.z)).toBeLessThan(1e-9)
    }
  })

  it('fades out with age and is gone after its time', () => {
    const trail = new SkateTrail()
    run(trail, 0, 20)
    const strength = trail.points.map((q) => trail.strength(q, 20))
    for (let i = 1; i < strength.length; i++) expect(strength[i]!).toBeGreaterThanOrEqual(strength[i - 1]!)
    expect(strength.at(-1)!).toBeGreaterThan(0.95)
    expect(strength[0]!).toBeLessThan(0.1)
    expect(20 - trail.points[0]!.born).toBeLessThanOrEqual(TRAIL_LIFE + 0.1)
    expect(trail.points.length).toBeLessThanOrEqual(SkateTrail.MAX)
  })

  it('runs on without a gap while the die flies', () => {
    const trail = new SkateTrail()
    run(trail, 0, 8, (t) => Math.max(0, Math.min(1, (t - 5) / 0.46)))
    expect(8 - trail.points[0]!.born).toBeGreaterThan(TRAIL_LIFE - 0.1)
    expect(trail.points.slice(1).some((q) => q.starts)).toBe(false)
  })

  it('breaks off while the skater is in the air', () => {
    const trail = new SkateTrail()
    for (let t = 0; t <= 3; t += 1 / 60) trail.record(t, { ...skater.pose(t, 0), lift: t > 1 && t < 1.4 ? 0.2 : 0.02 })
    expect(trail.points.filter((q) => q.starts)).toHaveLength(2)
    expect(trail.points.some((q) => q.born > 1.01 && q.born < 1.39)).toBe(false)
  })

  it('starts afresh when the clock is set back', () => {
    const trail = new SkateTrail()
    run(trail, 2, 3)
    trail.record(0, skater.pose(0, 0))
    expect(trail.points).toHaveLength(1)
  })
})
