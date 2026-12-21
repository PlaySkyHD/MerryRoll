import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { dieRestRotation } from '../board/dice'
import { DIE_RADIUS, DIE_SIZE, simulateThrow, THROW_SEEDS } from '../board/dieThrow'
import { TIMING } from './config'
import { buildDieTossPath, DIE_HOME as HOME, DIE_YAW as YAW } from './dieToss'

function rest(value: number) {
  const r = dieRestRotation(value)
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(r.x, r.y, r.z))
}

/** Lowest point of the rounded cube. */
function lowest(q: THREE.Quaternion, y: number) {
  const h = DIE_SIZE / 2 - DIE_RADIUS
  let min = Infinity
  for (const sx of [-h, h]) for (const sy of [-h, h]) for (const sz of [-h, h]) {
    min = Math.min(min, new THREE.Vector3(sx, sy, sz).applyQuaternion(q).y)
  }
  return y + min - DIE_RADIUS
}

describe.each(THROW_SEEDS)('die toss %i', (seed) => {
  const thrown = simulateThrow(seed)!

  it('starts where the die lay and ends exactly at home on the rolled value', () => {
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion()
    for (let value = 1; value <= 6; value++) {
      const path = buildDieTossPath(thrown, HOME, YAW, rest(7 - value), rest(value))
      path.pose(0, p, q)
      expect(p.distanceTo(new THREE.Vector3(HOME.x, DIE_SIZE / 2, HOME.z))).toBeLessThan(1e-6)
      expect(q.angleTo(rest(7 - value))).toBeLessThan(1e-3)
      path.pose(path.duration, p, q)
      expect(p.distanceTo(new THREE.Vector3(HOME.x, DIE_SIZE / 2, HOME.z))).toBeLessThan(1e-6)
      expect(q.angleTo(rest(value))).toBeLessThan(1e-3)
    }
  })

  it('moves without jumps, stays above the ground and tumbles for real', () => {
    const path = buildDieTossPath(thrown, HOME, YAW, rest(1), rest(4))
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion()
    const lastP = new THREE.Vector3()
    const lastQ = new THREE.Quaternion()
    path.pose(0, lastP, lastQ)
    let turned = 0 // after the release: only what the physics does
    for (let t = 1 / 120; t <= path.duration + 0.05; t += 1 / 120) {
      path.pose(t, p, q)
      expect(lowest(q, p.y)).toBeGreaterThan(-0.03)
      expect(p.distanceTo(lastP)).toBeLessThan(0.16)
      expect(q.angleTo(lastQ)).toBeLessThan(0.35)
      if (t > TIMING.dieWindUp) turned += q.angleTo(lastQ)
      lastP.copy(p)
      lastQ.copy(q)
    }
    expect(turned).toBeGreaterThan(2 * 2 * Math.PI)
  })

  it('lies still before the hold and keeps clear of tree, stall and fields', () => {
    const path = buildDieTossPath(thrown, HOME, YAW, rest(1), rest(4))
    expect(path.duration).toBeLessThanOrEqual(TIMING.dieToss)
    expect(path.impacts[0]!.at).toBeGreaterThan(TIMING.dieWindUp)
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion()
    for (let t = 0; t <= path.duration; t += 1 / 60) {
      path.pose(t, p, q)
      if (p.y > 1.1) continue
      expect(Math.hypot(p.x - HOME.x, p.z - HOME.z)).toBeLessThan(4)
      expect(Math.hypot(p.x, p.z - 0.4)).toBeGreaterThan(1.8) // tree and presents
      expect(Math.hypot(p.x + 3.75, p.z - 0.25)).toBeGreaterThan(1.4) // market stall
      expect(p.z).toBeLessThan(3.35) // front fields
    }
  })
})
