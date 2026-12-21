import { describe, expect, it } from 'vitest'
import {
  createPose,
  dipOffset,
  FigureMotion,
  HOP_CROUCH,
  hopHeight,
  hopTravel,
  idlePose,
  LANDING_SECONDS,
  landingPose,
  resetPose,
  type Pose,
} from './motion'

const identity: Pose = { y: 0, pitch: 0, roll: 0, yaw: 0, stretch: 1 }

function expectIdentity(p: Pose) {
  for (const key of Object.keys(identity) as (keyof Pose)[]) expect(p[key], key).toBeCloseTo(identity[key], 6)
}

function run(m: FigureMotion, seconds: number, active: boolean, reduced: boolean, start = 0) {
  for (let i = 1; i <= Math.round(seconds * 50); i++) m.update(0.02, start + i * 0.02, active, reduced)
}

describe('hop curve', () => {
  it('starts and ends on the ground at the exact fields and never goes below them', () => {
    expect(hopTravel(0)).toBe(0)
    expect(hopTravel(1)).toBe(1)
    expect(hopHeight(0)).toBe(0)
    expect(hopHeight(1)).toBeCloseTo(0, 9)
    for (let u = 0; u <= 1; u += 0.02) {
      expect(hopHeight(u)).toBeGreaterThanOrEqual(0)
      expect(hopHeight(u)).toBeLessThanOrEqual(1)
      expect(hopTravel(u + 0.02)).toBeGreaterThanOrEqual(hopTravel(u))
    }
  })

  it('stays put while the figure crouches for the jump', () => {
    expect(hopTravel(HOP_CROUCH)).toBe(0)
    expect(hopHeight(HOP_CROUCH)).toBe(0)
  })
})

describe('FigureMotion', () => {
  it('starts and settles in the undistorted rest pose', () => {
    const m = new FigureMotion(2)
    expectIdentity(m.pose)
    m.hop(0.5, 1, 0)
    m.update(0.02, 0.02, true, false)
    expect(m.pose.stretch).not.toBeCloseTo(1, 3)
    m.settle()
    expectIdentity(m.pose)
  })

  it('squashes before take-off, stretches in the air and leans into the travel direction', () => {
    const m = new FigureMotion(0)
    m.hop(HOP_CROUCH * 0.6, 1, 0)
    m.update(0, 0, false, false)
    expect(m.pose.stretch).toBeLessThan(0.97)
    m.hop(0.4, 1, 0)
    m.update(0, 0, false, false)
    expect(m.pose.stretch).toBeGreaterThan(1.03)
    expect(m.pose.roll).toBeLessThan(-0.05)
    m.hop(0.4, 0, 1)
    m.update(0, 0, false, false)
    expect(m.pose.pitch).toBeGreaterThan(0.05)
  })

  it('is back in the rest pose at the end of a hop', () => {
    const m = new FigureMotion(1)
    m.hop(1, 1, 0)
    m.update(0, 0, false, false)
    expectIdentity(m.pose)
  })

  it('releases the wind-up with the take-off', () => {
    const m = new FigureMotion(1)
    m.windUp(1)
    m.update(0, 0, false, false)
    expect(m.pose.stretch).toBeLessThan(0.9)
    m.hop(0.5, 1, 0)
    m.hop(1, 1, 0)
    m.update(0, 0, false, false)
    expectIdentity(m.pose)
  })

  it('never jumps between frames while cheering', () => {
    const p = createPose()
    let y = 0
    let stretch = 1
    for (let t = 0; t < 10; t += 0.005) {
      idlePose(resetPose(p), t, 0, true, 1)
      expect(Math.abs(p.y - y)).toBeLessThan(0.02)
      expect(Math.abs(p.stretch - stretch)).toBeLessThan(0.02)
      y = p.y
      stretch = p.stretch
    }
  })

  it('gives way on landing and is upright again shortly after', () => {
    const m = new FigureMotion(1)
    m.hop(1, 1, 0)
    m.land(1)
    m.update(0.05, 0.05, false, false)
    expect(m.pose.stretch).toBeLessThan(0.95)
    const p = createPose()
    landingPose(p, LANDING_SECONDS, 1)
    expectIdentity(p)
  })

  it('moves gently while idle, the active figure more', () => {
    const range = (active: boolean) => {
      let max = 0
      const p = createPose()
      for (let t = 0; t < 12; t += 0.02) {
        idlePose(resetPose(p), t, 1.3, active, 1)
        max = Math.max(max, Math.abs(p.y) + Math.abs(p.stretch - 1))
        expect(p.y).toBeGreaterThanOrEqual(0)
        expect(p.stretch).toBeGreaterThan(0.85)
        expect(p.stretch).toBeLessThan(1.15)
      }
      return max
    }
    expect(range(false)).toBeGreaterThan(0.005)
    expect(range(false)).toBeLessThan(0.03)
    expect(range(true)).toBeGreaterThan(range(false) * 2)
  })

  it('gives every seat its own rhythm', () => {
    const a = new FigureMotion(0)
    const b = new FigureMotion(1)
    run(a, 3, false, false)
    run(b, 3, false, false)
    expect(Math.abs(a.pose.roll - b.pose.roll)).toBeGreaterThan(0.001)
  })

  it('stands still with reduced motion', () => {
    const m = new FigureMotion(3)
    run(m, 2, true, false)
    m.hop(0.5, 1, 0)
    m.land(1)
    m.update(0.02, 2.02, true, true)
    expectIdentity(m.pose)
  })

  it('is deterministic', () => {
    const a = new FigureMotion(4)
    const b = new FigureMotion(4)
    for (const m of [a, b]) {
      run(m, 1.5, true, false)
      m.hop(0.3, 0.6, 0.8)
      m.update(0.02, 1.52, true, false)
    }
    expect(a.pose).toEqual(b.pose)
  })
})

describe('dipOffset', () => {
  it('sinks after the landing and returns to rest', () => {
    expect(dipOffset(0, 1)).toBeCloseTo(0, 9)
    expect(dipOffset(0.06, 1)).toBeLessThan(-0.02)
    expect(dipOffset(LANDING_SECONDS, 1)).toBe(0)
    expect(dipOffset(Infinity, 1)).toBe(0)
  })
})
