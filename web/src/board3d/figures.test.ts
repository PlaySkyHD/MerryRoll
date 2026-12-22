import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { Figure } from '../types/views'
import { buildFigure, createFigureGeometries } from './figures'
import type { Materials } from './materials'

const FIGURES: Figure[] = ['santa', 'elf', 'reindeer', 'snowman', 'gingerbread']
const mats = { gold: new THREE.MeshStandardMaterial(), figurePaint: new THREE.MeshStandardMaterial() } as unknown as Materials
const meshes = (root: THREE.Object3D) => {
  const out: THREE.Mesh[] = []
  root.traverse((o) => o instanceof THREE.Mesh && out.push(o))
  return out
}
const triangles = (root: THREE.Object3D) => meshes(root).reduce((n, m) => n + m.geometry.index!.count / 3, 0)

describe('board figures', () => {
  it.each(FIGURES)('%s stands on the ground, fits its field and stays within the draw-call budget', (figure) => {
    const root = buildFigure(figure, createFigureGeometries(), mats)
    const box = new THREE.Box3().setFromObject(root, true)
    expect(meshes(root).length).toBeLessThanOrEqual(5)
    expect(Math.abs(box.min.y)).toBeLessThan(0.05)
    expect(box.max.y).toBeGreaterThan(1.6)
    expect(box.max.y).toBeLessThan(2.6)
    expect(box.max.x - box.min.x).toBeLessThan(1.75)
    for (const m of meshes(root)) {
      for (const name of ['position', 'normal', 'color']) {
        expect(m.geometry.getAttribute(name).array.every(Number.isFinite)).toBe(true)
      }
    }
  })

  it('keeps all five below 85k triangles', () => {
    const counts = FIGURES.map((f) => triangles(buildFigure(f, createFigureGeometries(), mats)))
    expect(counts.reduce((a, b) => a + b), counts.join()).toBeLessThan(85_000)
  })

  it('shares one body material, so a figure costs two draw calls at most', () => {
    const geo = createFigureGeometries()
    const all = FIGURES.map((f) => meshes(buildFigure(f, geo, mats)))
    for (const parts of all) expect(parts.length).toBeLessThanOrEqual(2)
    expect(new Set(all.map(([body]) => body!.material))).toEqual(new Set([geo.body]))
  })

  it('sculpts the same figure every time', () => {
    const points = () => meshes(buildFigure('snowman', createFigureGeometries(), mats)).map((m) => [...m.geometry.getAttribute('position').array])
    expect(points()).toEqual(points())
  })
})
