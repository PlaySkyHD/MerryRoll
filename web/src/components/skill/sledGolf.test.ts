import { describe, expect, it } from 'vitest'
import { mulberry32 } from './contract'
import { course, cupRadius, layouts, maxPull, nearest, points, shoot, sledRadius, strokeCap, type Course, type Point } from './sledGolf'
import { bank, fit, ground, pixel, toCourse } from './sledGolfView'

it('scores completed holes and ends a miss on stroke four', () => {
  expect(points(1, true)).toBe(4)
  expect(points(3, false)).toBeNull()
  expect(points(4, true)).toBe(1)
  expect(points(4, false)).toBe(0)
})

it('deals the same distinct holes to both players, alternating between the two families', () => {
  const round = (seed: number) => [0, 1, 2].map(i => course(seed, i))
  const family = (h: Course) => layouts.findIndex(l => l.name === h.name) < 3
  const seen = new Set<string>()
  for (let seed = 0; seed < 60; seed++) {
    const holes = round(seed)
    expect(round(seed)).toEqual(holes)
    expect(new Set(holes.map(h => h.name)).size).toBe(3)
    expect(family(holes[0]!)).not.toBe(family(holes[1]!))
    for (const h of holes) seen.add(h.name + (h.start.x === layouts.find(l => l.name === h.name)!.start.x))
  }
  // All layouts turn up, the lopsided ones also mirrored.
  expect(seen.size).toBeGreaterThanOrEqual(10)
})

const pass = layouts[0]!
const origin = { x: 160, y: 380 }
const drag = { x: 40, y: 0 }

it('replays a shot exactly, coming to rest on snow before the wall', () => {
  const shot = shoot(pass, origin, drag)
  expect(shoot(pass, origin, drag)).toEqual(shot)
  expect(shot.path.length).toBeLessThan(150)
  expect(shot.end.x).toBeCloseTo(77, 0)
  expect(shot.end.y).toBe(380)
  expect(shot.holed).toBe(false)
  expect(shot.events).toEqual([])
})

it('slides farther on ice and brakes sooner in a drift', () => {
  const travel = (surface: 'ice' | 'drift') =>
    shoot({ ...pass, [surface]: [{ ...origin, r: 60 }] }, origin, drag).end.x
  expect(travel('ice')).toBeLessThan(77)
  expect(travel('drift')).toBeGreaterThan(77)
})

it.each([
  ['edge', -1, { x: 45, y: 380 }, drag, 'x', 11],
  ['log', 0, { x: 90, y: 255 }, { x: 0, y: 40 }, 'y', 221],
  ['snowman', 2, { x: 135, y: 330 }, { x: 0, y: 40 }, 'y', 297],
  ['fir', 3, { x: 266, y: 420 }, { x: 0, y: 40 }, 'y', 386],
] as const)('bounces off the %s without penetrating and reports it', (kind, target, start, pull, axis, contact) => {
  const shot = shoot(pass, start, pull)
  expect(Math.min(...shot.path.map(p => p[axis]))).toBeCloseTo(contact, 6)
  expect(shot.end[axis]).toBeGreaterThan(contact + 10)
  expect(shot.events).toHaveLength(1)
  expect(shot.events[0]).toMatchObject({ kind, target })
  expect(shot.path[shot.events[0]!.index]![axis]).toBeCloseTo(contact, 6)
})

it('reports harder knocks with more gain', () => {
  const gain = (pull: number) => shoot(pass, { x: 90, y: 255 }, { x: 0, y: pull }).events[0]!.gain
  expect(gain(90)).toBeGreaterThan(gain(40))
})

it('a bell throws the sled back harder than a fir', () => {
  const at = (kind: 'bell' | 'fir') => shoot(
    { ...pass, walls: [], drift: [], obstacles: [{ kind, x: 160, y: 250, r: 20 }] }, origin, { x: 0, y: 60 }).end.y
  expect(at('bell')).toBeGreaterThan(at('fir') + 20)
})

it('a slanted log deflects the sled sideways', () => {
  const hole: Course = { ...pass, obstacles: [], ice: [], drift: [], walls: [{ a: { x: 60, y: 200 }, b: { x: 260, y: 300 }, r: 8 }] }
  const shot = shoot(hole, origin, { x: 0, y: 80 })
  expect(shot.events[0]).toMatchObject({ kind: 'log', target: 0 })
  expect(shot.end.x).toBeLessThan(130)
})

it('a full-speed sled rushes over the cup, a gentle one drops in, a near miss stays live', () => {
  const open = { ...pass, goal: { x: 160, y: 200 }, walls: [], obstacles: [] }
  const fast = shoot(open, origin, { x: 0, y: 120 })
  expect(fast.holed).toBe(false)
  expect(fast.overshot).toBe(true)
  expect(fast.end.y).toBeLessThan(200)
  expect(fast.events.filter(e => e.kind === 'rim')).toHaveLength(1)
  expect(shoot(open, origin, { x: 0, y: 64 }).holed).toBe(true)
  expect(shoot(open, { x: 178, y: 380 }, { x: 0, y: 64 }).holed).toBe(false)
})

/** Pull that shoots towards `deg` (0 = up the course, 90 = right) with a share of full power. */
const pull = (deg: number, power: number): Point => ({
  x: -Math.sin((deg * Math.PI) / 180) * maxPull * power,
  y: Math.cos((deg * Math.PI) / 180) * maxPull * power,
})

describe.each(layouts.map(l => [l.name, l] as const))('%s', (_, hole) => {
  it('keeps start and goal clear of everything', () => {
    for (const p of [hole.start, hole.goal]) {
      for (const o of hole.obstacles) expect(Math.hypot(p.x - o.x, p.y - o.y)).toBeGreaterThan(o.r + sledRadius + 4)
      expect(Math.min(p.x, 320 - p.x, p.y, 440 - p.y)).toBeGreaterThan(sledRadius + cupRadius)
    }
  })

  it('can be holed in one, but only with precision', { timeout: 60_000 }, () => {
    let tried = 0
    const aces: [number, number][] = []
    let longest = 0
    for (let deg = -180; deg < 180; deg++) {
      for (let power = 0.5; power <= 1; power += 0.025) {
        const shot = shoot(hole, hole.start, pull(deg, power))
        tried++
        longest = Math.max(longest, shot.path.length)
        if (shot.holed) aces.push([deg, power])
      }
    }
    expect(aces.length).toBeGreaterThan(0)
    // Below 1 in 200 of all sensible pulls, and 5° beside any ace fails in at least one direction.
    expect(aces.length / tried).toBeLessThan(0.005)
    for (const [deg, power] of aces) {
      expect([-5, 5].every(d => shoot(hole, hole.start, pull(deg + d, power)).holed)).toBe(false)
    }
    // No endless sliding: the game stays short.
    expect(longest).toBeLessThan(120 * 3.5)
  })

  it('takes a decent but unsteady player two to three strokes', { timeout: 60_000 }, () => {
    const random = mulberry32(5)
    const noise = () => random() + random() + random() - 1.5 // about ±0.5
    const value = (at: Point, deg: number, power: number) => {
      const shot = shoot(hole, at, pull(deg, power))
      if (shot.holed) return 0
      const { x, y } = shot.end
      // Hidden behind something counts as far away.
      let hidden = 0
      for (let t = 0; t < 1; t += 0.05) {
        const p = { x: x + (hole.goal.x - x) * t, y: y + (hole.goal.y - y) * t }
        if (hole.obstacles.some(o => Math.hypot(p.x - o.x, p.y - o.y) < o.r + 9)
          || hole.walls.some(w => p.x > Math.min(w.a.x, w.b.x) - 9 && p.x < Math.max(w.a.x, w.b.x) + 9
            && Math.abs(p.y - (w.a.y + ((p.x - w.a.x) / (w.b.x - w.a.x)) * (w.b.y - w.a.y))) < 17)) hidden = 150
      }
      return 80 + hidden + Math.hypot(x - hole.goal.x, y - hole.goal.y)
    }
    const results: number[] = []
    for (let game = 0; game < 16; game++) {
      let at = hole.start
      for (let stroke = 1; ; stroke++) {
        let best = { cost: Infinity, deg: 0, power: 0 }
        for (let i = 0; i < 30; i++) {
          for (const power of [0.3, 0.5, 0.75, 1]) {
            const deg = (i + random()) * 12
            const cost = value(at, deg - 3, power) + value(at, deg, power) + value(at, deg + 3, power)
            if (cost < best.cost) best = { cost, deg, power }
          }
        }
        const shot = shoot(hole, at, pull(best.deg + noise() * 7, best.power * (1 + noise() * 0.12)))
        at = shot.end
        const earned = points(stroke, shot.holed)
        if (earned !== null) {
          results.push(shot.holed ? stroke : strokeCap + 1)
          break
        }
      }
    }
    const average = results.reduce((a, b) => a + b, 0) / results.length
    expect(average).toBeGreaterThan(1.7)
    expect(average).toBeLessThan(3.3)
    expect(results.filter(n => n <= 3).length).toBeGreaterThanOrEqual(10)
  })
})

describe('view', () => {
  it.each([[375, 607], [393, 700], [440, 800], [1366, 964], [1024, 1290]])('shows the whole course at %ix%i', (w, h) => {
    const v = fit(w, h)
    expect(v.turned).toBe(w > h)
    const far = pixel(v, { x: -bank, y: -bank }), near = pixel(v, { x: v.cols + bank, y: v.rows + bank })
    expect(far.x).toBeGreaterThanOrEqual(-1)
    expect(near.x).toBeLessThanOrEqual(w + 1)
    expect(far.y).toBeGreaterThan(50)
    expect(near.y).toBeLessThan(h - 45)
    // Fills the longer side well.
    expect((near.x - far.x) / w).toBeGreaterThan(0.9)
  })

  it.each([[375, 607], [1366, 964]])('turns a finger movement back into the same course units at %ix%i', (w, h) => {
    const v = fit(w, h)
    const a = { x: 120, y: 300 }, b = { x: 95, y: 340 }
    const pa = pixel(v, ground(v, a)), pb = pixel(v, ground(v, b))
    const back = toCourse(v, pb.x - pa.x, pb.y - pa.y)
    expect(back.x).toBeCloseTo(-25)
    expect(back.y).toBeCloseTo(40)
  })
})

it('finds the closest approach to the cup', () => {
  const near = nearest([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }], { x: 11, y: 5 })
  expect(near.index).toBe(1)
  expect(near.distance).toBeCloseTo(Math.hypot(1, 5))
})
