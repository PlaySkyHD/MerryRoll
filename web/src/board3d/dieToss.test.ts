import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { dieRestRotation } from '../board/dice'
import { DIE_BOUNCES, DIE_CONTACTS, DIE_ROLL_ENDS } from './config'
import { buildDieTossPath } from './dieToss'

const SIZE = 0.62
const HOME = new THREE.Vector3(0, 0, 2.45)
const YAW = 0.45

function restQuaternion(value: number) {
  const r = dieRestRotation(value)
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(r.x, r.y, r.z))
}

function lowestCorner(q: THREE.Quaternion, centreY: number) {
  let min = Infinity
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    min = Math.min(min, new THREE.Vector3((x * SIZE) / 2, (y * SIZE) / 2, (z * SIZE) / 2).applyQuaternion(q).y)
  }
  return centreY + min
}

/** True when the cube's faces are axis-aligned in its parent frame. */
function isFlat(q: THREE.Quaternion) {
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
  return Math.max(Math.abs(up.x), Math.abs(up.y), Math.abs(up.z)) > 0.999
}

describe('die toss path', () => {
  for (let value = 1; value <= 6; value++) {
    it(`ends resting at home on face ${value}`, () => {
      const final = restQuaternion(value)
      const path = buildDieTossPath(HOME, YAW, SIZE, final)
      const p = new THREE.Vector3()
      const q = new THREE.Quaternion()
      path.pose(path.duration, p, q)
      expect(p.x).toBeCloseTo(HOME.x, 6)
      expect(p.z).toBeCloseTo(HOME.z, 6)
      expect(p.y).toBeCloseTo(SIZE / 2, 6)
      expect(Math.abs(q.dot(final))).toBeCloseTo(1, 6)
    })
  }

  it('never sinks into the board and lies flat on the ground at every contact', () => {
    const path = buildDieTossPath(HOME, YAW, SIZE, restQuaternion(4))
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion()
    for (let t = 0; t <= path.duration; t += 0.005) {
      path.pose(t, p, q)
      expect(lowestCorner(q, p.y)).toBeGreaterThanOrEqual(-1e-6)
    }
    for (const at of DIE_CONTACTS) {
      path.pose(at, p, q)
      expect(p.y).toBeCloseTo(SIZE / 2, 6)
      expect(isFlat(q)).toBe(true)
    }
    expect(path.duration).toBe(DIE_ROLL_ENDS[DIE_ROLL_ENDS.length - 1])
  })

  it('tips over an edge on the ground instead of spinning in the air', () => {
    const path = buildDieTossPath(HOME, YAW, SIZE, restQuaternion(2))
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion()
    let from: number = DIE_BOUNCES[DIE_BOUNCES.length - 1]!.at
    for (const to of DIE_ROLL_ENDS) {
      // Halfway through a tip the die balances on its edge, touching the board.
      path.pose((from + to) / 2, p, q)
      expect(lowestCorner(q, p.y)).toBeCloseTo(0, 6)
      expect(p.y).toBeCloseTo((SIZE / 2) * Math.SQRT2, 6)
      from = to
    }
    // In the air it turns at most about one revolution in total.
    const start = new THREE.Quaternion()
    path.pose(0, p, start)
    path.pose(DIE_BOUNCES[0].at, p, q)
    expect(start.angleTo(q)).toBeLessThanOrEqual(Math.PI + 1e-6)
  })
})
