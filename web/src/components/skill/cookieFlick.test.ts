import { describe, expect, it } from 'vitest'
import { cookieEvents, score, simulate, sugarSpill, flick } from './cookieFlick'

it('scores the centres in throw order, including zeros for short and fallen cookies', () => {
  const cookies = [0, 64, 134, 211, 292, -1].map(y => ({ x: 200, y, vx: 0, vy: 0 }))
  expect(score(cookies)).toEqual({ attempts: [5, 3, 2, 1, 0, 0], score: 11 })
})

it('stops under friction and replays exactly without changing the input', () => {
  const shot = [{ x: 60, y: 478, vx: 0, vy: -700 }]
  const frames = simulate(shot, 42)
  expect(frames.at(-1)?.[0]).toMatchObject({ vx: 0, vy: 0 })
  expect(frames.at(-1)![0]!.y).toBeCloseTo(233)
  expect(shot[0]?.vy).toBe(-700)
  expect(simulate(shot, 42)).toEqual(frames)
})

it('drops beyond the far edge and stays out for the next shot', () => {
  const end = simulate([{ x: 200, y: 478, vx: 0, vy: -1150 }], 1).at(-1)!
  expect(end[0]!.y).toBeLessThan(0)
  expect(end[0]!.fall).toBe(1)
  expect(score(end).attempts).toEqual([0])
  expect(simulate(end, 1)).toEqual([end])
})

it('rebounds at the side rail', () => {
  const [cookie] = simulate([{ x: 40, y: 400, vx: -400, vy: 0 }], 1).at(-1)!
  expect(cookie!.x).toBeGreaterThan(40)
})

it('transfers momentum, knocking an earlier five off the table', () => {
  const first = { x: 200, y: 40, vx: 0, vy: 0 }
  const next = { x: 200, y: 200, vx: 0, vy: -600 }
  expect(score([first]).score).toBe(5)
  expect(score(simulate([first, next], 7).at(-1)!)).toEqual({ attempts: [0, 3], score: 3 })
})

it('repeats the seeded sugar patch and slides further through it', () => {
  const spill = sugarSpill(9)
  expect(sugarSpill(9)).toEqual(spill)
  expect(sugarSpill(10)).not.toEqual(spill)
  const shot = [{ x: spill.x, y: 478, vx: 0, vy: -700 }]
  const run = simulate(shot, 9)
  expect(run.at(-1)![0]!.y).toBeLessThan(210)
  expect(simulate(shot, 9)).toEqual(run)
})

it('uses only the final 80 ms and ignores paused or backward releases', () => {
  const end = [{ x: 200, y: 430, t: 120 }, { x: 210, y: 360, t: 200 }]
  const shot = flick(end)!
  expect(shot.vx).toBeGreaterThan(0)
  expect(shot.vy).toBeLessThan(0)
  expect(flick([{ x: 100, y: 500, t: 0 }, ...end])).toEqual(shot)
  expect(flick([...end, { x: 210, y: 360, t: 400 }])).toBeNull()
  expect(flick([{ x: 200, y: 400, t: 0 }, { x: 200, y: 440, t: 80 }])).toBeNull()
})

describe('cookieEvents (sounds)', () => {
  it('reports a bump when a flicked cookie hits a resting one, a bounce off the side and a fall over the edge', () => {
    const resting = { x: 200, y: 250, vx: 0, vy: 0 }
    const bumpFrames = simulate([resting, { x: 200, y: 478, vx: 0, vy: -1100 }], 1)
    const bump = cookieEvents(bumpFrames)
    expect(bump.filter((e) => e.kind === 'bump')).toHaveLength(1)
    expect(bump.find((e) => e.kind === 'bump')!.gain).toBeGreaterThan(0.2)

    const side = cookieEvents(simulate([{ x: 200, y: 478, vx: -900, vy: -300 }], 1))
    expect(side.map((e) => e.kind)).toContain('bounce')

    const over = cookieEvents(simulate([{ x: 200, y: 478, vx: 0, vy: -1150 }], 1))
    expect(over.map((e) => e.kind)).toEqual(['fall'])
  })

  it('stays silent for a cookie that just slides to rest', () => {
    expect(cookieEvents(simulate([{ x: 200, y: 478, vx: 0, vy: -500 }], 1))).toEqual([])
  })
})
