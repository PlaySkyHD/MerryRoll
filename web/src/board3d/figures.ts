import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Figure } from '../types/views'
import type { Materials } from './materials'

/**
 * Five toy-like player figures built from primitives with distinct silhouettes:
 * round Santa with pointed hat, slim elf with long bent hat and ears, reindeer
 * in profile on four legs with antlers, three-ball snowman with top hat, flat
 * gingerbread person. Origin = bottom center; all face the camera (+z); height
 * roughly 0.7–1.0 units before FIGURE_SCALE. Unit geometries are shared between all figures.
 */

export interface FigureGeometries {
  sphere: THREE.SphereGeometry
  cylinder: THREE.CylinderGeometry
  cone: THREE.ConeGeometry
  capsule: THREE.CapsuleGeometry
  torus: THREE.TorusGeometry
  box: THREE.BoxGeometry
}

export function createFigureGeometries(): FigureGeometries {
  return {
    sphere: new THREE.SphereGeometry(1, 16, 12),
    cylinder: new THREE.CylinderGeometry(1, 1, 1, 16),
    cone: new THREE.ConeGeometry(1, 1, 16),
    capsule: new THREE.CapsuleGeometry(1, 1, 4, 10),
    torus: new THREE.TorusGeometry(1, 0.28, 8, 20),
    box: new THREE.BoxGeometry(1, 1, 1),
  }
}

type Vec3 = [number, number, number]

class Builder {
  readonly group = new THREE.Group()
  constructor(private readonly geo: FigureGeometries) {}

  add(kind: keyof FigureGeometries, mat: THREE.Material, scale: Vec3, pos: Vec3, rot: Vec3 = [0, 0, 0]): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geo[kind], mat)
    mesh.scale.set(...scale)
    mesh.position.set(...pos)
    mesh.rotation.set(...rot)
    mesh.castShadow = true
    this.group.add(mesh)
    return mesh
  }
}

function santa(b: Builder, m: Materials) {
  for (const x of [-0.08, 0.08]) b.add('sphere', m.black, [0.07, 0.05, 0.09], [x, 0.04, 0.02])
  b.add('cylinder', m.white, [0.2, 0.05, 0.2], [0, 0.1, 0])
  b.add('sphere', m.red, [0.22, 0.24, 0.2], [0, 0.29, 0])
  b.add('cylinder', m.black, [0.215, 0.05, 0.2], [0, 0.27, 0.005])
  b.add('box', m.gold, [0.07, 0.06, 0.02], [0, 0.27, 0.2])
  b.add('cylinder', m.white, [0.03, 0.2, 0.02], [0, 0.4, 0.17], [0.35, 0, 0])
  // arms
  for (const s of [-1, 1]) {
    b.add('capsule', m.red, [0.055, 0.12, 0.055], [s * 0.21, 0.32, 0.02], [0, 0, s * 0.5])
    b.add('sphere', m.white, [0.05, 0.05, 0.05], [s * 0.26, 0.23, 0.03])
  }
  b.add('sphere', m.skin, [0.12, 0.12, 0.12], [0, 0.57, 0])
  b.add('sphere', m.white, [0.12, 0.11, 0.08], [0, 0.5, 0.07])
  b.add('sphere', m.skin, [0.025, 0.025, 0.025], [0, 0.57, 0.12])
  b.add('cylinder', m.white, [0.13, 0.04, 0.13], [0, 0.66, 0])
  b.add('cone', m.red, [0.12, 0.24, 0.12], [0.02, 0.79, -0.01], [0, 0, -0.25])
  b.add('sphere', m.white, [0.045, 0.045, 0.045], [0.08, 0.9, -0.01])
}

function elf(b: Builder, m: Materials) {
  for (const s of [-1, 1]) {
    b.add('cylinder', m.red, [0.035, 0.18, 0.035], [s * 0.06, 0.1, 0])
    b.add('sphere', m.darkBrown, [0.05, 0.035, 0.08], [s * 0.07, 0.025, 0.03])
  }
  b.add('cone', m.green, [0.16, 0.34, 0.16], [0, 0.34, 0])
  b.add('cylinder', m.gold, [0.105, 0.03, 0.105], [0, 0.33, 0])
  b.add('cylinder', m.red, [0.08, 0.04, 0.08], [0, 0.5, 0])
  for (const s of [-1, 1]) b.add('capsule', m.green, [0.035, 0.12, 0.035], [s * 0.1, 0.4, 0], [0, 0, s * 0.45])
  b.add('sphere', m.skin, [0.1, 0.1, 0.1], [0, 0.61, 0])
  for (const s of [-1, 1]) b.add('cone', m.skin, [0.03, 0.12, 0.03], [s * 0.13, 0.63, 0], [0, 0, -s * 1.25])
  b.add('torus', m.red, [0.09, 0.09, 0.09], [0, 0.68, 0], [Math.PI / 2, 0, 0])
  b.add('cone', m.green, [0.095, 0.36, 0.095], [-0.05, 0.84, 0], [0, 0, 0.32])
  b.add('sphere', m.red, [0.04, 0.04, 0.04], [-0.11, 1.01, 0])
}

function reindeer(b: Builder, m: Materials) {
  // Profile view facing right; body along x.
  for (const x of [-0.12, 0.12]) {
    for (const z of [-0.06, 0.06]) {
      b.add('cylinder', m.darkBrown, [0.028, 0.24, 0.028], [x, 0.12, z])
    }
  }
  b.add('capsule', m.brown, [0.12, 0.2, 0.12], [0, 0.32, 0], [0, 0, Math.PI / 2])
  b.add('sphere', m.white, [0.05, 0.05, 0.05], [-0.25, 0.36, 0])
  b.add('capsule', m.brown, [0.06, 0.12, 0.06], [0.18, 0.45, 0], [0, 0, -0.6])
  b.add('torus', m.red, [0.065, 0.065, 0.065], [0.17, 0.42, 0], [Math.PI / 2, 0.6, 0])
  b.add('sphere', m.brown, [0.085, 0.08, 0.08], [0.25, 0.56, 0])
  b.add('sphere', m.brown, [0.06, 0.055, 0.055], [0.32, 0.53, 0])
  b.add('sphere', m.red, [0.035, 0.035, 0.035], [0.375, 0.535, 0])
  b.add('sphere', m.black, [0.018, 0.018, 0.018], [0.29, 0.59, 0.055])
  for (const z of [-0.045, 0.045]) {
    b.add('cylinder', m.plaster, [0.016, 0.2, 0.016], [0.21, 0.71, z], [0, 0, 0.35])
    b.add('cylinder', m.plaster, [0.014, 0.1, 0.014], [0.15, 0.76, z], [0, 0, 1.1])
    b.add('cylinder', m.plaster, [0.014, 0.09, 0.014], [0.24, 0.78, z], [0, 0, -0.5])
  }
}

function snowman(b: Builder, m: Materials) {
  b.add('sphere', m.white, [0.16, 0.15, 0.16], [0, 0.15, 0])
  b.add('sphere', m.white, [0.12, 0.12, 0.12], [0, 0.38, 0])
  b.add('sphere', m.white, [0.09, 0.09, 0.09], [0, 0.56, 0])
  for (const y of [0.33, 0.41]) b.add('sphere', m.black, [0.018, 0.018, 0.018], [0, y, 0.117])
  for (const x of [-0.03, 0.03]) b.add('sphere', m.black, [0.014, 0.014, 0.014], [x, 0.58, 0.08])
  b.add('cone', m.orange, [0.022, 0.1, 0.022], [0, 0.555, 0.13], [Math.PI / 2, 0, 0])
  b.add('torus', m.red, [0.095, 0.095, 0.11], [0, 0.48, 0], [Math.PI / 2, 0, 0])
  b.add('box', m.red, [0.05, 0.12, 0.025], [0.05, 0.42, 0.09], [0, 0, 0.2])
  b.add('cylinder', m.black, [0.1, 0.02, 0.1], [0, 0.635, 0])
  b.add('cylinder', m.black, [0.065, 0.13, 0.065], [0, 0.71, 0])
  b.add('cylinder', m.red, [0.067, 0.025, 0.067], [0, 0.67, 0])
  for (const s of [-1, 1]) b.add('cylinder', m.darkBrown, [0.012, 0.2, 0.012], [s * 0.18, 0.42, 0], [0, 0, s * 1.0])
}

function gingerbread(b: Builder, m: Materials) {
  const t = 0.06 // flat cookie thickness
  for (const s of [-1, 1]) b.add('capsule', m.gingerbread, [0.055, 0.14, t], [s * 0.075, 0.13, 0], [0, 0, s * 0.3])
  b.add('capsule', m.gingerbread, [0.11, 0.12, t], [0, 0.34, 0])
  for (const s of [-1, 1]) {
    b.add('capsule', m.gingerbread, [0.05, 0.13, t], [s * 0.16, 0.42, 0], [0, 0, s * 1.1])
    b.add('torus', m.white, [0.035, 0.035, 0.03], [s * 0.235, 0.455, 0.035], [0, Math.PI / 2, 0])
  }
  b.add('cylinder', m.gingerbread, [0.12, t * 1.3, 0.12], [0, 0.6, 0], [Math.PI / 2, 0, 0])
  for (const x of [-0.04, 0.04]) b.add('sphere', m.white, [0.018, 0.018, 0.01], [x, 0.63, 0.045])
  b.add('torus', m.white, [0.045, 0.045, 0.03], [0, 0.585, 0.04], [0, 0, Math.PI])
  for (const y of [0.3, 0.37]) b.add('sphere', m.red, [0.022, 0.022, 0.015], [0, y, 0.06])
  for (const s of [-1, 1]) b.add('cone', m.red, [0.035, 0.06, 0.02], [s * 0.03, 0.47, 0.05], [0, 0, (s * Math.PI) / 2])
  for (const s of [-1, 1]) b.add('torus', m.white, [0.04, 0.04, 0.03], [s * 0.1, 0.07, 0.035], [0, 0, 0])
}

const BUILDERS: Record<Figure, (b: Builder, m: Materials) => void> = { santa, elf, reindeer, snowman, gingerbread }

/**
 * Figures are toy-sized but larger than "life" so their silhouettes read on
 * the 12.9" iPad from across the table (1–2 m); a lone figure is about as
 * wide as its tile and roughly twice as tall.
 */
export const FIGURE_SCALE = 2.35

export function buildFigure(figure: Figure, geo: FigureGeometries, mats: Materials): THREE.Group {
  const b = new Builder(geo)
  BUILDERS[figure](b, mats)
  // Draw-call budget: bake the parts into one mesh per material (own geometries,
  // disposed with the figure; shared unit geometries stay untouched).
  const inner = mergeByMaterial(b.group)
  inner.name = `figure-${figure}`
  // Toy look: slightly larger than life on the tiles.
  const outer = new THREE.Group()
  inner.scale.setScalar(FIGURE_SCALE)
  // The reindeer is built in profile; a 3/4 turn keeps it narrow on crowded fields.
  if (figure === 'reindeer') inner.rotation.y = -0.6
  outer.add(inner)
  outer.name = `figure-${figure}`
  return outer
}

function mergeByMaterial(group: THREE.Group): THREE.Group {
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>()
  for (const child of group.children) {
    const mesh = child as THREE.Mesh
    mesh.updateMatrix()
    const g = mesh.geometry.clone().applyMatrix4(mesh.matrix)
    const mat = mesh.material as THREE.Material
    const list = byMat.get(mat) ?? []
    list.push(g)
    byMat.set(mat, list)
  }
  const out = new THREE.Group()
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos)
    geos.forEach((g) => g.dispose())
    if (!merged) throw new Error('figure merge failed')
    const mesh = new THREE.Mesh(merged, mat)
    mesh.castShadow = true
    out.add(mesh)
  }
  return out
}
