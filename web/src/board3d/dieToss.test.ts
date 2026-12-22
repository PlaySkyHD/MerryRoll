import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { dieRestRotation } from '../board/dice'
import { DIE_RADIUS, DIE_SIZE, simulateThrow, THROWS, THROWS_PER_PLACE } from '../board/dieThrow'
import { TIMING } from './config'
import { buildDieTossPath, dieRestAfter } from './dieToss'

const UP = new THREE.Vector3(0, 1, 0)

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

describe.each(THROWS.map((plan, index) => ({ ...plan, index })))('die toss $seed', (plan) => {
  const thrown = simulateThrow(plan.seed)!
  // Thrown from wherever the turn before left the die.
  const group = Math.floor(plan.index / THROWS_PER_PLACE)
  const places = THROWS.length / THROWS_PER_PLACE
  const before = THROWS.slice(((group + places - 1) % places) * THROWS_PER_PLACE).slice(0, THROWS_PER_PLACE)
  const startAt = (p: { x: number; z: number }) => ({ position: new THREE.Vector3(p.x, DIE_SIZE / 2, p.z), orientation: rest(3) })
  const home = new THREE.Vector3(plan.x, DIE_SIZE / 2, plan.z)

  it('starts where the die lay and ends at its place on the rolled value', () => {
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion()
    for (let value = 1; value <= 6; value++) {
      const start = startAt(before[0]!)
      const path = buildDieTossPath(thrown, plan, start, rest(value))
      path.pose(0, p, q)
      expect(p.distanceTo(start.position)).toBeLessThan(1e-6)
      expect(q.angleTo(start.orientation)).toBeLessThan(1e-3)
      path.pose(path.duration, p, q)
      expect(p.distanceTo(home)).toBeLessThan(1e-6)
      expect(q.angleTo(dieRestAfter(thrown, plan.from, rest(value)))).toBeLessThan(1e-3)
      // The rolled face points up: only a turn about the vertical is left.
      const face = UP.clone().applyQuaternion(rest(value).invert())
      expect(face.applyQuaternion(q).angleTo(UP)).toBeLessThan(1e-3)
    }
  })

  it('moves without jumps, stays above the ground and tumbles for real', () => {
    for (const from of before) {
      const path = buildDieTossPath(thrown, plan, startAt(from), rest(4))
      const p = new THREE.Vector3()
      const q = new THREE.Quaternion()
      const lastP = new THREE.Vector3()
      const lastQ = new THREE.Quaternion()
      path.pose(0, lastP, lastQ)
      let turned = 0 // after the release: only what the physics does
      let [low, step, spin] = [0, 0, 0]
      for (let t = 1 / 120; t <= path.duration + 0.05; t += 1 / 120) {
        path.pose(t, p, q)
        low = Math.min(low, lowest(q, p.y))
        step = Math.max(step, p.distanceTo(lastP))
        spin = Math.max(spin, q.angleTo(lastQ))
        if (t > TIMING.dieWindUp) turned += q.angleTo(lastQ)
        lastP.copy(p)
        lastQ.copy(q)
      }
      expect(low).toBeGreaterThan(-0.03)
      expect(step).toBeLessThan(0.16)
      expect(spin).toBeLessThan(0.36)
      expect(turned).toBeGreaterThan(2 * 2 * Math.PI)
    }
  })

  it('lies still before the hold and keeps clear of tree, stalls, fire and fields', () => {
    for (const from of before) {
      const path = buildDieTossPath(thrown, plan, startAt(from), rest(4))
      expect(path.duration).toBeLessThanOrEqual(TIMING.dieToss)
      expect(path.impacts[0]!.at).toBeGreaterThan(TIMING.dieWindUp)
      const p = new THREE.Vector3()
      const q = new THREE.Quaternion()
      const near = { tree: Infinity, stall: Infinity, fire: Infinity, front: Infinity }
      for (let t = 0; t <= path.duration; t += 1 / 60) {
        path.pose(t, p, q)
        if (p.y > 1.1) continue
        near.tree = Math.min(near.tree, Math.hypot(p.x, p.z - 0.4)) // with the presents
        near.stall = Math.min(near.stall, Math.hypot(Math.abs(p.x) - 3.75, p.z - 0.25))
        near.fire = Math.min(near.fire, Math.hypot(p.x - 3.75, p.z - 2.35))
        near.front = Math.min(near.front, 3.35 - p.z)
      }
      expect(near.tree).toBeGreaterThan(1.75)
      expect(near.stall).toBeGreaterThan(1.35)
      expect(near.fire).toBeGreaterThan(0.9)
      expect(near.front).toBeGreaterThan(0)
    }
  })
})
