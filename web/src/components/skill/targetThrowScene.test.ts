import { describe, expect, it } from 'vitest'
import { landing, perfectSwipe, winds } from './targetThrow'
import { ageOf, flightPoint, geometry, impactOf, RIM, toScreen } from './targetThrowScene'

const SIZES = [[375, 607], [430, 870], [1366, 960], [320, 420]] as const

describe('targetThrow scene', () => {
  it('ages are never negative, even for a birth after the frame clock', () => {
    expect(ageOf(1000, 1016, 130)).toBe(0)
    expect(ageOf(1065, 1000, 130)).toBe(0.5)
    expect(ageOf(Infinity, 1000, 130)).toBe(1)
  })

  it('target, snowman and ball fit the screen without covering the rings', () => {
    for (const [w, h] of SIZES) {
      const g = geometry(w, h)
      expect(g.cx + g.R * RIM).toBeLessThan(w)
      expect(g.cy - g.R * RIM).toBeGreaterThan(80) // wind label and flag
      expect(g.ball.y - g.ball.r).toBeGreaterThan(g.cy + g.R * RIM)
      expect(g.man.x + g.man.u * 1.5).toBeLessThan(w)
      // Head of the snowman stays outside the rings.
      expect(Math.hypot(g.man.x - g.cx, g.man.y - g.man.u * 3.35 - g.cy)).toBeGreaterThan(g.R + g.man.u)
    }
  })

  it('the flight starts at the ball and ends exactly where the rules say', () => {
    for (const [w, h] of SIZES)
      for (const wind of winds(5, 3)) {
        const g = geometry(w, h)
        const l = landing({ ...perfectSwipe(0), dx: 0.03 }, wind)
        const from = { x: g.ball.x + 4, y: g.ball.y - 30 }
        const [a, b] = [flightPoint(g, from, l, wind, 0), flightPoint(g, from, l, wind, 1)]
        expect(a.x).toBeCloseTo(from.x)
        expect(a.y).toBeCloseTo(from.y)
        expect(b.x).toBeCloseTo(toScreen(g, l).x)
        expect(b.y).toBeCloseTo(toScreen(g, l).y)
        expect(b.r).toBeCloseTo(g.hitR)
        for (let u = 0; u <= 1; u += 0.05) expect(flightPoint(g, from, l, wind, u).r).toBeGreaterThan(0)
      }
  })

  it('knows what the ball meets', () => {
    const g = geometry(1366, 960)
    const at = (x: number, y: number) => impactOf(g, { x, y, distance: Math.hypot(x, y), points: 0 })
    expect(at(0, 0)).toBe('board')
    expect(at(1.05, 0)).toBe('board') // wooden rim: sticks, but 0 points
    expect(at(0, 2)).toBe('past')
    expect(at(-2, 0)).toBe('past')
    expect(at(0, -1.6)).toBe('snow')
    expect(at((g.man.x - g.cx) / g.R, -(g.man.y - g.man.u * 3.4 - g.cy) / g.R)).toBe('snowman')
  })
})
