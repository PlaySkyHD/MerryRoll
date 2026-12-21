import { expect, it } from 'vitest'
import { flick, HZ, RADIUS, range, RIM, startGame, streak, toss, type Game } from './baublePong'

const calm = (): Game => ({ ...startGame(1), wind: 0 })
/** Straight flick whose clean toss comes down at distance z. */
const speedFor = (z: number) => 820 * Math.exp((z - 3.4) / 2.7)
/** Flick at a point on the table, wind included, the way a practised player would. */
const aimAt = (game: Game, x: number, z: number) => {
  const slope = (x - game.wind * 0.32) / z
  const up = speedFor(z) / Math.hypot(1, slope)
  return toss(game, up * slope, up)
}

it('gives both players the same seeded draft and six targets', () => {
  const game = startGame(123)
  expect(game).toEqual(startGame(123))
  expect(game.wind).not.toBe(startGame(124).wind)
  expect(Math.abs(game.wind)).toBeLessThanOrEqual(1.2)
  expect(game.mugs).toHaveLength(6)
})

it('lands in the front mug, scores once and removes it from play', () => {
  const game = calm()
  const shot = toss(game, 0, 820)
  expect(shot.hit).toEqual({ x: 0, z: 3.4 })
  expect(shot.rattle).toBe(false)
  expect(shot.next.mugs).toHaveLength(5)
  expect(shot.next.mugs).not.toContainEqual(shot.hit)
  const back = toss(shot.next, 0, speedFor(5.7))
  expect(back.hit).toEqual({ x: 0, z: 5.7 })
  expect(back.next).toMatchObject({ attempts: [1, 1], score: 2 })
  expect(shot).toEqual(toss(calm(), 0, 820))
})

it('covers the mugs with comfortable flicks and needs the same relative precision everywhere', () => {
  expect(range(820)).toBeCloseTo(3.4)
  expect(range(1920)).toBeCloseTo(5.7, 1)
  expect(range(820 * 1.2) - range(820)).toBeCloseTo(range(1900 * 1.2) - range(1900))
  for (let s = 0; s < 4000; s += 10) expect(range(s + 10)).toBeGreaterThan(range(s) - 1e-9)
  expect(range(0)).toBe(0)
  expect(range(1e6)).toBe(8)
})

it('misses at extreme speeds and says why', () => {
  expect(toss(calm(), 0, 160)).toMatchObject({ miss: 'short', next: { score: 0, attempts: [0] } })
  expect(toss(calm(), 0, 3500)).toMatchObject({ miss: 'long', next: { score: 0, attempts: [0] } })
  expect(aimAt(calm(), 2, 3.4)).toMatchObject({ miss: 'side', hit: undefined })
  expect(aimAt(calm(), 0.75, 3.35)).toMatchObject({ miss: 'near', hit: undefined })
})

it('allows a single table bounce into a mug', () => {
  const shot = toss(calm(), 0, speedFor(1.85))
  expect(shot.events.map((e) => e.kind)).toEqual(['bounce'])
  expect(shot.path[shot.events[0]!.index]!.y).toBe(0)
  expect(shot.hit).toEqual({ x: 0, z: 3.4 })
})

it('tips in from the inside of the rim and out from the outside', () => {
  const inside = aimAt(calm(), -0.5, 3.4)
  expect(inside).toMatchObject({ rattle: true, hit: { x: 0, z: 3.4 }, next: { score: 1 } })
  expect(inside.events.at(-1)).toMatchObject({ kind: 'rim', mug: { x: 0, z: 3.4 } })
  const outside = aimAt(calm(), -0.55, 3.03)
  expect(outside.events[0]).toMatchObject({ kind: 'rim', mug: { x: 0, z: 3.4 } })
  expect(outside).toMatchObject({ miss: 'near', hit: undefined, next: { score: 0 } })
  expect(outside.next.mugs).toHaveLength(6)
})

it('never lets a ball pass through a mug, and always ends soon', () => {
  let slowest = 0
  for (let right = -500; right <= 500; right += 50)
    for (let up = 150; up <= 3000; up += 75) {
      const shot = toss(startGame(9), right, up)
      slowest = Math.max(slowest, shot.resolved)
      expect(shot.path.length - shot.resolved).toBeLessThan(0.8 * HZ)
      const low = shot.path.filter((p) => p.y < RIM - 0.05)
      const gap = Math.min(...low.flatMap((p) => shot.next.mugs.map((m) => Math.hypot(p.x - m.x, p.z - m.z))))
      expect(gap).toBeGreaterThan(RADIUS)
    }
  // Nobody waits longer than this for the next ball after a miss.
  expect(slowest).toBeLessThan(2.4 * HZ)
})

it('ends a wild throw in the snow', () => {
  const shot = toss(calm(), 0, 3500)
  expect(shot.events.at(-1)!.kind).toBe('snow')
  expect(shot.path.at(-1)!.y).toBeLessThan(0)
})

it('can clear the triangle with six aimed flicks in any wind', () => {
  for (const seed of [1, 9, 123, 4711]) {
    let game = startGame(seed)
    for (const mug of [...game.mugs].reverse()) game = aimAt(game, mug.x, mug.z).next
    expect(game).toMatchObject({ score: 6, mugs: [] })
  }
})

it('blows a straight toss visibly aside', () => {
  const shot = toss({ ...calm(), wind: 1.2 }, 0, 820)
  expect(shot.path[Math.round(0.8 * HZ)]!.x).toBeCloseTo(0.384, 2)
})

it('reads the same flick from 30, 60 and 120 Hz input, with or without a late lift', () => {
  for (const hz of [30, 60, 120])
    for (const late of [0, 8, 16]) {
      const step = 1000 / hz
      const samples = [{ x: 0, y: 600, t: 0 }]
      for (let t = step; t <= 201; t += step) samples.push({ x: 0.1 * t, y: 600 - 1.2 * t, t })
      if (late) samples.push({ ...samples.at(-1)!, t: samples.at(-1)!.t + late })
      const v = flick(samples)!
      expect(v.up).toBeCloseTo(1200)
      expect(v.right).toBeCloseTo(100)
    }
})

it('ignores taps, pauses and downward swipes', () => {
  expect(flick([])).toBeUndefined()
  expect(flick([{ x: 0, y: 0, t: 5 }])).toBeUndefined()
  expect(flick([{ x: 0, y: 100, t: 0 }, { x: 0, y: 200, t: 60 }])).toBeUndefined()
  // Swiped, then held still for 200 ms before lifting.
  expect(flick([{ x: 0, y: 300, t: 0 }, { x: 0, y: 100, t: 100 }, { x: 0, y: 100, t: 300 }])).toBeUndefined()
})

it('counts the current run of hits', () => {
  expect(streak([])).toBe(0)
  expect(streak([1, 0, 1, 1])).toBe(2)
  expect(streak([1, 1, 0])).toBe(0)
})
