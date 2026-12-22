import type { BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { RESIDENTS } from './residentLife'
import { armGeometry, bodyGeometry, casterGeometry, legGeometry, type Build } from './residentModels'
import { axeGeometry, blockGeometry, halfGeometry, logGeometry, sledgeGeometry, snowballGeometry } from './residentProps'
import { PEOPLE } from './residents'
import { AXE, BLOCK, LOG } from './woodcutter'

const bounds = (g: BufferGeometry) => {
  g.computeBoundingBox()
  return g.boundingBox!
}
const triangles = (g: BufferGeometry) => g.index!.count / 3
const builds: Build[] = ['elder', 'stout', 'woman', 'child']

describe('village resident models (TU-27)', () => {
  it('dresses everybody', () => {
    for (const r of RESIDENTS) expect(PEOPLE[r.id], r.id).toBeDefined()
  })

  it('keeps the measures that poses and doors rely on', () => {
    for (const b of builds) {
      const { min, max } = bounds(bodyGeometry(b))
      expect(max.y, b).toBeLessThanOrEqual(0.763)
      expect(max.y, b).toBeGreaterThan(0.6)
      expect(min.y, b).toBeGreaterThan(0.07)
      expect(Math.max(max.x, -min.x), b).toBeLessThan(0.16)
    }
    expect(bounds(legGeometry()).min.y).toBeCloseTo(-0.152, 2)
    const arm = bounds(armGeometry())
    expect(arm.min.y).toBeGreaterThan(-0.18)
    expect(arm.min.y).toBeLessThan(-0.16)
  })

  it('keeps the measures that the woodcutter relies on', () => {
    const axe = bounds(axeGeometry())
    expect(axe.min.y).toBeCloseTo(-AXE.edge, 2)
    expect(bounds(blockGeometry()).max.y).toBeCloseTo(BLOCK.height, 3)
    for (const g of [logGeometry(), halfGeometry()]) {
      expect(bounds(g).max.y).toBeCloseTo(LOG.length / 2, 3)
      expect(bounds(g).min.y).toBeCloseTo(-LOG.length / 2, 3)
    }
  })

  it('stays within the triangle budget, shadow pass included', () => {
    const people = RESIDENTS.reduce((sum, r) => sum + triangles(bodyGeometry(PEOPLE[r.id]!.build)), 0)
    const limbs = RESIDENTS.length * 2 * (triangles(armGeometry()) + triangles(legGeometry()))
    const shadows = RESIDENTS.length * 3 * 2 * triangles(casterGeometry())
    const props = 2 * [sledgeGeometry(), axeGeometry(), blockGeometry(), snowballGeometry()].reduce((sum, g) => sum + triangles(g), 0)
    const wood = 2 * (4 * triangles(logGeometry()) + 8 * triangles(halfGeometry()))
    expect(people + limbs + shadows + props + wood).toBeLessThan(70_000)
  })
})
