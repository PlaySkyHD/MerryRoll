import { describe, expect, it } from 'vitest'
import { createQualityGuard } from './quality'

/** Feeds `seconds` of frames with a constant interval; returns the ratios requested. */
function run(guard: ReturnType<typeof createQualityGuard>, interval: number, seconds: number): number[] {
  const steps: number[] = []
  for (let t = 0; t < seconds; t += interval) {
    const next = guard.frame(interval)
    if (next !== null) steps.push(next)
  }
  return steps
}

describe('quality guard', () => {
  it('keeps the resolution at 60 fps and at the 30 fps cap of the iPad low power mode', () => {
    expect(run(createQualityGuard(1.5), 1 / 60, 30)).toEqual([])
    expect(run(createQualityGuard(1.5), 1 / 30, 30)).toEqual([])
  })

  it('steps down while it stutters and stops at 1', () => {
    const steps = run(createQualityGuard(1.5), 1 / 15, 60)
    expect(steps.length).toBeGreaterThan(0)
    for (let i = 1; i < steps.length; i++) expect(steps[i]!).toBeLessThan(steps[i - 1]!)
    expect(steps.at(-1)).toBe(1)
  })

  it('ignores a single hitch and pauses in the background', () => {
    const guard = createQualityGuard(1.5)
    expect(guard.frame(0.6)).toBeNull()
    expect(run(guard, 1 / 60, 5)).toEqual([])
    expect(guard.frame(120)).toBeNull()
    expect(run(guard, 1 / 60, 5)).toEqual([])
  })

  it('never raises a ratio that is already at or below 1', () => {
    expect(run(createQualityGuard(1), 1 / 10, 30)).toEqual([])
    expect(run(createQualityGuard(0.5), 1 / 10, 30)).toEqual([])
  })
})
