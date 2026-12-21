import { describe, expect, it } from 'vitest'
import {
  isThrow,
  landing,
  perfectSwipe,
  pointsAt,
  progressOf,
  RINGS,
  swipeFromSamples,
  swipeSpeed,
  throwReason,
  throwVerdict,
  windLabel,
  winds,
} from './targetThrow'

describe('targetThrow rings', () => {
  it('scores 10/5/3/1/0 from the inside out', () => {
    expect(pointsAt(0)).toBe(10)
    expect(pointsAt(0.2)).toBe(10)
    expect(pointsAt(0.3)).toBe(5)
    expect(pointsAt(0.6)).toBe(3)
    expect(pointsAt(0.9)).toBe(1)
    expect(pointsAt(1)).toBe(1)
    expect(pointsAt(1.01)).toBe(0)
    expect(RINGS.map((r) => r.points)).toEqual([10, 5, 3, 1])
  })
})

describe('targetThrow wind', () => {
  it('is deterministic per seed and the same for both duelists', () => {
    expect(winds(42, 3)).toEqual(winds(42, 3))
    expect(winds(42, 3)).not.toEqual(winds(43, 3))
  })

  it('stays within [-1, 1] in tenths and is never calm', () => {
    for (let seed = 1; seed < 200; seed++)
      for (const w of winds(seed, 3)) {
        expect(Math.abs(w)).toBeLessThanOrEqual(1)
        expect(Math.abs(w)).toBeGreaterThan(0)
        expect(Math.round(w * 10)).toBeCloseTo(w * 10, 9)
      }
  })

  it('has German labels with arrows', () => {
    expect(windLabel(-0.6)).toBe('Wind ← 0,6')
    expect(windLabel(0.3)).toBe('Wind 0,3 →')
  })
})

describe('targetThrow flight', () => {
  it('a perfect swipe against the wind hits the centre', () => {
    for (const w of [-1, -0.4, 0.1, 0.8]) {
      const l = landing(perfectSwipe(w), w)
      expect(l.distance).toBeLessThan(1e-9)
      expect(l.points).toBe(10)
    }
  })

  it('wind pushes a straight throw sideways', () => {
    const straight = perfectSwipe(0)
    expect(landing(straight, 0.8).x).toBeGreaterThan(0.5)
    expect(landing(straight, -0.8).x).toBeLessThan(-0.5)
  })

  it('direction moves the ball sideways, speed moves it up or down', () => {
    const base = perfectSwipe(0)
    expect(landing({ ...base, dx: 0.05 }, 0).x).toBeGreaterThan(0)
    expect(landing({ ...base, dx: -0.05 }, 0).x).toBeLessThan(0)
    expect(landing({ ...base, ms: 100 }, 0).y).toBeGreaterThan(0) // faster → higher
    expect(landing({ ...base, ms: 260 }, 0).y).toBeLessThan(0) // slower → lower
  })

  it('far too strong or too weak misses with a verdict', () => {
    const tooHigh = landing({ dx: 0, dy: -0.9, ms: 100 }, 0)
    expect(tooHigh.points).toBe(0)
    expect(throwVerdict(tooHigh)).toBe('Zu hoch!')
    const tooShort = landing({ dx: 0, dy: -0.12, ms: 160 }, 0)
    expect(tooShort.points).toBe(0)
    expect(throwVerdict(tooShort)).toBe('Zu kurz!')
    expect(throwVerdict(landing(perfectSwipe(0), 0))).toBe('Volltreffer!')
    expect(throwVerdict(landing({ dx: 0.15, dy: -0.36, ms: 150 }, -0.1))).toBe('Knapp daneben!')
  })

  it('explains what went wrong: strength, wind or aim', () => {
    const swipe = (slope: number, speed: number) => ({ dx: slope * speed * 0.15, dy: -speed * 0.15, ms: 150 })
    const why = (slope: number, speed: number, wind: number) => throwReason(landing(swipe(slope, speed), wind), wind)
    expect(why(0, 3.6, 0.1)).toBe('Zu kräftig gewischt')
    expect(why(0, 2.75, 0.1)).toBe('Etwas zu kräftig')
    expect(why(0, 1.2, 0.1)).toBe('Zu sanft gewischt')
    expect(why(0, 2.05, 0.1)).toBe('Etwas zu sanft')
    expect(why(0, 2.4, 0.8)).toBe('Der Wind trug ihn nach rechts')
    expect(why(0, 2.4, -0.8)).toBe('Der Wind trug ihn nach links')
    expect(why(0.4, 2.4, 0.1)).toBe('Zu weit nach rechts gezielt')
    expect(why(-0.5, 2.4, 0.6)).toBe('Zu weit gegen den Wind gezielt')
    // Two clear causes: the bigger one first.
    expect(why(0, 3.6, 0.8)).toBe('Zu kräftig gewischt · Der Wind trug ihn nach rechts')
    const w = 0.8
    expect(throwReason(landing(perfectSwipe(w), w), w)).toBe('Den Wind genau ausgeglichen!')
    expect(throwReason(landing(perfectSwipe(0.1), 0.1), 0.1)).toBe('Genau richtig!')
  })

  it('only upward, fast enough swipes throw', () => {
    expect(isThrow({ dx: 0, dy: 0.2, ms: 100 })).toBe(false)
    expect(isThrow({ dx: 0, dy: -0.02, ms: 400 })).toBe(false)
    expect(isThrow(perfectSwipe(0))).toBe(true)
    // Zero-duration samples are clamped instead of dividing by zero.
    expect(Number.isFinite(swipeSpeed({ dx: 0, dy: -0.3, ms: 0 }))).toBe(true)
  })
})

describe('targetThrow samples and progress', () => {
  it('uses the last part of the swipe', () => {
    const s = swipeFromSamples(
      [
        { t: 0, x: 100, y: 600 },
        { t: 400, x: 100, y: 590 }, // slow start
        { t: 460, x: 110, y: 500 },
        { t: 500, x: 120, y: 400 },
      ],
      800,
    )!
    expect(s.ms).toBe(100)
    expect(s.dy).toBeCloseTo(-190 / 800)
    expect(s.dx).toBeCloseTo(20 / 800)
    expect(swipeFromSamples([{ t: 0, x: 0, y: 0 }], 800)).toBeNull()
  })

  it('ignores the release repeating the last position (slow event delivery)', () => {
    const s = swipeFromSamples(
      [
        { t: 0, x: 100, y: 600 },
        { t: 150, x: 100, y: 450 },
        { t: 300, x: 100, y: 300 },
        { t: 450, x: 100, y: 300 }, // pointerup, same place
      ],
      800,
    )!
    expect(s.ms).toBe(150)
    expect(s.dy).toBeCloseTo(-150 / 800)
    expect(swipeFromSamples([{ t: 0, x: 5, y: 5 }, { t: 90, x: 5, y: 5 }], 800)).toEqual({ dx: 0, dy: 0, ms: 90 })
  })

  it('holding the finger still before letting go takes the throw back', () => {
    const s = swipeFromSamples(
      [
        { t: 0, x: 100, y: 600 },
        { t: 100, x: 100, y: 400 },
        { t: 900, x: 100, y: 400 },
      ],
      800,
    )!
    expect(isThrow(s)).toBe(false)
  })

  it('sums the attempts', () => {
    expect(progressOf([10, 5, 3])).toEqual({ score: 18, attempts: [10, 5, 3] })
    expect(progressOf([])).toEqual({ score: 0, attempts: [] })
  })
})
