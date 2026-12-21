import { expect, it } from 'vitest'
import { startGame, toss } from './baublePong'

it('gives both players the same seeded draft and six targets', () => {
  const game = startGame(123)
  expect(game).toEqual(startGame(123))
  expect(game.wind).not.toBe(startGame(124).wind)
  expect(game.mugs).toHaveLength(6)
})

it('lands in the front mug, scores once and removes it from play', () => {
  const game = startGame(123)
  const shot = toss(game, 0, 720)
  expect(shot.hit).toEqual({ x: 0, z: 3.4 })
  expect(shot.next.mugs).toHaveLength(5)
  expect(shot.next.mugs).not.toContainEqual(shot.hit)
  const repeat = toss(shot.next, 0, 720)
  expect(repeat.hit).toEqual({ x: 0, z: 5.7 })
  expect(repeat.next).toMatchObject({ attempts: [1, 1], score: 2 })
  expect(shot).toEqual(toss(startGame(123), 0, 720))
})

it.each([160, 2200])('misses at an extreme speed of %i', (speed) => {
  expect(toss(startGame(9), 0, speed).next).toMatchObject({ score: 0, attempts: [0] })
})

it('allows a single table bounce into a mug', () => {
  const shot = toss(startGame(9), 0, 410)
  expect(shot.path.filter((p) => p.y === 0)).toHaveLength(1)
  expect(shot.hit).toEqual({ x: 0, z: 3.4 })
})

it('deflects an edge strike without awarding a point', () => {
  const shot = toss(startGame(123), 96, 715)
  expect(shot.hit).toBeUndefined()
  expect(shot.path.at(-1)?.x).toBeGreaterThan(1.5)
  expect(shot.next.mugs).toHaveLength(6)
})

it('can clear the triangle with six aimed flicks', () => {
  let game = startGame(123)
  for (const [right, up] of [
    [0, 720],
    [-190, 1100],
    [130, 1100],
    [-390, 1450],
    [0, 1500],
    [310, 1460],
  ] as const) {
    game = toss(game, right, up).next
  }
  expect(game.score).toBe(6)
  expect(game.mugs).toEqual([])
})

it('marks table bounces and rim strikes on the path for the sounds', () => {
  const bounce = toss(startGame(9), 0, 410)
  expect(bounce.events.map((e) => e.kind)).toEqual(['bounce'])
  expect(bounce.path[bounce.events[0]!.index]!.y).toBe(0)
  const rim = toss(startGame(123), 96, 715)
  expect(rim.events[0]!.kind).toBe('rim')
  expect(toss(startGame(123), 0, 720).events).toEqual([])
})
