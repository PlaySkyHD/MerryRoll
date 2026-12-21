import { expect, it } from 'vitest'
import { points, course, shoot, sledEvents, type Point } from './sledGolf'

it('scores completed holes and ends a miss on stroke four', () => {
  expect(points(1, true)).toBe(4)
  expect(points(3, false)).toBeNull()
  expect(points(4, true)).toBe(1)
  expect(points(4, false)).toBe(0)
})

it('deals the same three distinct holes to both players, in seed-dependent order', () => {
  const round = (seed: number) => [0, 1, 2].map(i => course(seed, i))
  expect(round(42)).toEqual(round(42))
  expect(new Set(round(42).map(h => h.name)).size).toBe(3)
  expect(round(42)).not.toEqual(round(0))
})

const pass = course(0, 0)
const origin = { x: 160, y: 380 }
const drag = { x: 40, y: 0 }

it('replays a shot exactly, coming to rest on snow before the wall', () => {
  const shot = shoot(pass, origin, drag)
  expect(shoot(pass, origin, drag)).toEqual(shot)
  expect(shot.path.length).toBeLessThan(150)
  expect(shot.end.x).toBeCloseTo(77, 0)
  expect(shot.end.y).toBe(380)
  expect(shot.holed).toBe(false)
})

it('slides farther on ice and brakes sooner in a drift', () => {
  const travel = (surface: 'ice' | 'drift') =>
    shoot({ ...pass, [surface]: { ...origin, r: 60 } }, origin, drag).end.x
  expect(travel('ice')).toBeLessThan(77)
  expect(travel('drift')).toBeGreaterThan(77)
})

it.each([
  ['edge', { x: 45, y: 380 }, drag, 'x', 11],
  ['fence', { x: 90, y: 255 }, { x: 0, y: 40 }, 'y', 221],
  ['snowman', { x: 135, y: 330 }, { x: 0, y: 40 }, 'y', 297],
  ['fir', { x: 266, y: 420 }, { x: 0, y: 40 }, 'y', 386],
] as const)('bounces off the %s without penetrating', (_, start, pull, axis, contact) => {
  const shot = shoot(pass, start, pull)
  expect(Math.min(...shot.path.map(p => p[axis]))).toBe(contact)
  expect(shot.end[axis]).toBeGreaterThan(contact + 10)
})

it('a full-speed sled rushes over the cup, a gentle one drops in, a near miss stays live', () => {
  const open = { ...pass, goal: { x: 160, y: 200 }, walls: [], obstacles: [] }
  const fast = shoot(open, origin, { x: 0, y: 120 })
  expect(fast.holed).toBe(false)
  expect(fast.overshot).toBe(true)
  expect(fast.end.y).toBeLessThan(200)
  expect(shoot(open, origin, { x: 0, y: 64 }).holed).toBe(true)
  expect(shoot(open, { x: 178, y: 380 }, { x: 0, y: 64 }).holed).toBe(false)
})

it.each<[number, string, Point, Point]>([
  [0, 'Tannenpass', { x: -46, y: 35 }, { x: 0, y: 70 }],
  [1, 'Frostkurve', { x: 42, y: 27 }, { x: -3, y: 70 }],
  [2, 'Sternental', { x: 26, y: 48 }, { x: -25, y: 58 }],
])('%i – %s can be completed in two pulls', (seed, name, first, second) => {
  const hole = course(seed, 0)
  expect(hole.name).toBe(name)
  const shot = shoot(hole, hole.start, first)
  expect(shot.holed).toBe(false)
  expect(shoot(hole, shot.end, second).holed).toBe(true)
})

it('reports a thud for each bounce, louder when faster, and none on a straight run', () => {
  const open = { ...pass, walls: [], obstacles: [], goal: { x: -100, y: -100 } }
  expect(sledEvents(shoot(open, origin, { x: 0, y: 30 }).path)).toEqual([])
  const fence = sledEvents(shoot(pass, { x: 90, y: 255 }, { x: 0, y: 40 }).path)
  expect(fence).toHaveLength(1)
  const hard = sledEvents(shoot(pass, { x: 90, y: 300 }, { x: 0, y: 94 }).path)
  expect(hard[0]!.gain).toBeGreaterThan(fence[0]!.gain)
})
