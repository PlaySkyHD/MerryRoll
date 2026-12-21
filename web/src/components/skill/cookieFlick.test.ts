import { describe, expect, it } from 'vitest'
import { cookieEvents, flick, fps, score, simulate, strength, sugarSpill, zones } from './cookieFlick'

it('scores the centres in throw order, including zeros for short and fallen cookies', () => {
  const cookies = [0, 64, 134, 211, 292, -1].map(y => ({ x: 200, y, vx: 0, vy: 0 }))
  expect(score(cookies)).toEqual({ attempts: [5, 3, 2, 1, 0, 0], score: 11 })
})

it('stops under friction and replays exactly without changing the input', () => {
  const shot = [{ x: 60, y: 478, vx: 0, vy: -700 }]
  const frames = simulate(shot, 42)
  expect(frames.at(-1)?.[0]).toMatchObject({ vx: 0, vy: 0 })
  expect(frames.at(-1)![0]!.y).toBeCloseTo(140.6, 1)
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
  const dry = simulate([{ ...shot[0]!, x: 60 }], 9).at(-1)![0]!.y
  const gain = dry - run.at(-1)![0]!.y
  expect(gain).toBeGreaterThan(20)
  expect(gain).toBeLessThan(80)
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

it('forgives a finger that lifts one sample after its last movement', () => {
  const swipe = [0, 33, 66, 99].map(t => ({ x: 200, y: 478 - 1.4 * t, t }))
  const still = { ...swipe.at(-1)!, t: 130 }
  expect(flick([...swipe, still])!.vy).toBeCloseTo(flick(swipe)!.vy)
})

it('reads the same finger speed the same at 30, 60 and 120 Hz', () => {
  const speeds = [30, 60, 120].map(hz =>
    flick(Array.from({ length: Math.round(0.2 * hz) + 1 }, (_, i) => ({ x: 200, y: 478 - 1.2 * i * 1000 / hz, t: i * 1000 / hz })))!.vy)
  expect(speeds[1]).toBeCloseTo(speeds[0]!)
  expect(speeds[2]).toBeCloseTo(speeds[0]!)
})

describe('balance of the straight flick', () => {
  /** Points of a straight flick beside the sugar at a steady finger speed (board units per ms). */
  const points = (speed: number) => {
    const v = flick([{ x: 60, y: 478, t: 0 }, { x: 60, y: 478 - speed * 80, t: 80 }])!
    return score(simulate([{ x: 60, y: 478, ...v }], 9).at(-1)!).attempts[0]
  }
  const speeds = Array.from({ length: 121 }, (_, i) => 0.2 + i * 0.02)

  it('passes every zone in order and then drops over the edge', () => {
    const order = speeds.map(points).filter((p, i, all) => p !== all[i - 1])
    expect(order).toEqual([0, ...zones.map(z => z.points).reverse(), 0])
  })

  it('makes the five reachable but a real risk: a tenth to a fifth of the finger speed', () => {
    const five = speeds.filter(s => points(s) === 5)
    const range = five.at(-1)! - five[0]!
    expect(range / five[0]!).toBeGreaterThan(0.1)
    expect(range / five[0]!).toBeLessThan(0.22)
    expect(points(five.at(-1)! + 0.04)).toBe(0)
  })

  it('creeps to a tense stop but never takes longer than three seconds', () => {
    const frames = simulate([{ x: 60, y: 478, vx: 0, vy: -870 }], 9)
    const slow = frames.filter(f => Math.abs(f[0]!.vy) < 200).length / fps
    expect(slow).toBeGreaterThan(0.45)
    for (const vy of [-500, -870, -1150]) expect(simulate([{ x: 200, y: 478, vx: 0, vy }], 1).length / fps).toBeLessThan(3)
  })
})

it('maps launch speed to a 0..1 strength for the aim pearls', () => {
  expect(strength({ vx: 0, vy: -1150 })).toBe(1)
  expect(strength({ vx: 0, vy: -360 })).toBe(0)
  expect(strength({ vx: 0, vy: -755 })).toBeCloseTo(0.5)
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

  it('places a bump at the contact point and names the cookie', () => {
    const [bump] = cookieEvents(simulate([{ x: 200, y: 250, vx: 0, vy: 0 }, { x: 200, y: 478, vx: 0, vy: -700 }], 1))
    expect(bump).toMatchObject({ kind: 'bump', x: 200 })
    expect(bump!.y).toBeGreaterThan(260)
    expect(bump!.y).toBeLessThan(300)
  })

  it('stays silent for a cookie that just slides to rest', () => {
    expect(cookieEvents(simulate([{ x: 200, y: 478, vx: 0, vy: -500 }], 1))).toEqual([])
  })
})
