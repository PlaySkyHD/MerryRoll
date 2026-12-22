import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { DIE_SIZE, simulateThrow, THROWS } from '../board/dieThrow'
import { buildDieTossPath } from './dieToss'
import { layoutGifts, type GiftSpot } from './giftPile'
import { RESIDENTS, sledgeAt } from './residentLife'

const TREE_Z = 0.4
const EVENINGS = [[1, 1, 1, 1, 1], [4, 4, 4, 4, 4], [5, 6, 5, 6, 5], [4, 15, 5, 9, 4], [10, 10, 10, 10, 10], [15, 15, 15, 15, 15]]

/** Distance on the ground from a point to the footprint of a present (0 inside). */
function gap(s: GiftSpot, x: number, z: number) {
  const [dx, dz] = [x - s.x, z - TREE_Z - s.z]
  const lx = Math.abs(dx * Math.cos(s.rot) - dz * Math.sin(s.rot))
  const lz = Math.abs(dx * Math.sin(s.rot) + dz * Math.cos(s.rot))
  return Math.hypot(Math.max(0, lx - s.w / 2), Math.max(0, lz - s.d / 2))
}

describe.each(EVENINGS.map((counts) => ({ name: counts.join('+'), counts })))('presents under the tree $name (TU-29)', ({ counts }) => {
  const spots = layoutGifts(counts)

  it('has exactly one present per real one, numbered per person', () => {
    counts.forEach((n, owner) => {
      const numbers = spots.filter((s) => s.owner === owner).map((s) => s.number)
      expect(numbers.sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i + 1))
    })
  })

  it('never leaves a present in the air when the one below is opened', () => {
    for (const s of spots) {
      const below = spots.filter((o) => o.x === s.x && o.z === s.z && o.y < s.y)
      for (const b of below) {
        expect(b.owner).toBe(s.owner)
        expect(b.number).toBeGreaterThan(s.number)
      }
    }
  })

  it('keeps stacks apart', () => {
    const ground = spots.filter((s) => !spots.some((o) => o !== s && o.x === s.x && o.z === s.z && o.y < s.y))
    let nearest = Infinity
    ground.forEach((a, i) => ground.slice(i + 1).forEach((b) => (nearest = Math.min(nearest, Math.hypot(a.x - b.x, a.z - b.z) - (a.w + b.w) / 2))))
    expect(nearest).toBeGreaterThan(-0.02)
  })

  it('leaves room for the villagers and the sledge', () => {
    let person = Infinity
    let sledge = Infinity
    for (let t = 0; t < 180; t += 0.1) {
      for (const r of RESIDENTS) {
        const p = r.pose(t, 0)
        for (const s of spots) person = Math.min(person, gap(s, p.x, p.z))
      }
      const at = sledgeAt(t)
      for (const s of spots) sledge = Math.min(sledge, gap(s, at.x, at.z))
    }
    expect(person).toBeGreaterThan(0.14)
    expect(sledge).toBeGreaterThan(0.2)
  })

  it('is never hit by the die', () => {
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion()
    const c = new THREE.Vector3()
    const hits = new Set<string>()
    for (const plan of THROWS) {
      const path = buildDieTossPath(simulateThrow(plan.seed)!, plan, { position: new THREE.Vector3(plan.x, DIE_SIZE / 2, plan.z), orientation: q.clone().identity() }, new THREE.Quaternion())
      for (let t = 0; t <= path.duration; t += 1 / 60) {
        path.pose(t, p, q)
        // Corners, edges and faces of the cube, sampled on a 3 × 3 × 3 grid.
        for (let i = 0; i < 27; i++) {
          c.set((i % 3) - 1, (Math.floor(i / 3) % 3) - 1, Math.floor(i / 9) - 1).multiplyScalar(DIE_SIZE * 0.46).applyQuaternion(q).add(p)
          for (const s of spots) if (c.y < s.y + s.h && gap(s, c.x, c.z) < 0.01) hits.add(`${plan.seed} hits ${s.owner}/${s.number}`)
        }
      }
    }
    expect([...hits]).toEqual([])
  })
})
