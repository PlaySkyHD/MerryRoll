import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Figure } from '../types/views'
import type { Materials } from './materials'

// One bevelled cookie cutter outline. The flat face leaves room for piped icing.
function cookieGeometry() {
  const half = new THREE.Path()
  half.moveTo(0, 0.725)
  half.bezierCurveTo(0.16, 0.725, 0.19, 0.55, 0.09, 0.485)
  half.bezierCurveTo(0.13, 0.48, 0.22, 0.51, 0.25, 0.51)
  half.bezierCurveTo(0.33, 0.51, 0.34, 0.4, 0.26, 0.385)
  half.bezierCurveTo(0.11, 0.35, 0.09, 0.35, 0.13, 0.235)
  half.bezierCurveTo(0.17, 0.13, 0.225, 0.015, 0.12, 0.015)
  half.bezierCurveTo(0.045, 0.015, 0.045, 0.16, 0, 0.16)
  const right = half.getPoints(10)
  const left = right.slice(1, -1).reverse().map(({ x, y }) => new THREE.Vector2(-x, y))
  const shape = new THREE.Shape([...right, ...left])
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.07, bevelSize: 0.015, bevelThickness: 0.018, bevelSegments: 2,
  }).translate(0, 0, -0.035)
}

export interface FigureGeometries {
  sphere: THREE.SphereGeometry
  bead: THREE.SphereGeometry
  dot: THREE.SphereGeometry
  cylinder: THREE.CylinderGeometry
  cone: THREE.ConeGeometry
  capsule: THREE.CapsuleGeometry
  torus: THREE.TorusGeometry
  smile: THREE.TorusGeometry
  box: THREE.BoxGeometry
  cookie: THREE.ExtrudeGeometry
  icing: THREE.TubeGeometry
}

export function createFigureGeometries(): FigureGeometries {
  const wave = new THREE.CatmullRomCurve3([-2, -1, 0, 1, 2].map(i =>
    new THREE.Vector3(i * 0.025, i % 2 ? 0.009 : -0.009, 0)))
  return {
    sphere: new THREE.SphereGeometry(1, 16, 10),
    bead: new THREE.SphereGeometry(1, 8, 6),
    dot: new THREE.SphereGeometry(1, 6, 4),
    cylinder: new THREE.CylinderGeometry(1, 1, 1, 16),
    cone: new THREE.ConeGeometry(1, 1, 12),
    capsule: new THREE.CapsuleGeometry(1, 1, 2, 8),
    torus: new THREE.TorusGeometry(1, 0.25, 6, 16),
    smile: new THREE.TorusGeometry(1, 0.16, 5, 10, Math.PI * 0.6).rotateZ(-Math.PI * 0.8),
    box: new THREE.BoxGeometry(1, 1, 1),
    cookie: cookieGeometry(),
    icing: new THREE.TubeGeometry(wave, 12, 0.011, 5),
  }
}

type Vec3 = [number, number, number]
const sides = [-1, 1]
const horizontal: Vec3 = [Math.PI / 2, 0, 0]
const reindeerYaw = -0.6

class Builder {
  readonly group = new THREE.Group()
  constructor(private readonly geo: FigureGeometries) {}

  add(kind: keyof FigureGeometries, mat: THREE.MeshStandardMaterial, scale: Vec3, pos: Vec3, rot: Vec3 = [0, 0, 0]) {
    const mesh = new THREE.Mesh(this.geo[kind], mat)
    mesh.scale.set(...scale)
    mesh.position.set(...pos)
    mesh.rotation.set(...rot)
    this.group.add(mesh)
  }

  // Local head coordinates in radii. Look halfway up towards the board camera.
  head(pos: Vec3, radius: number, yaw = 0) {
    const head = new Builder(this.geo)
    head.group.position.set(...pos)
    head.group.scale.setScalar(radius)
    head.group.rotation.set(-0.43, yaw, 0, 'YXZ')
    this.group.add(head.group)
    return head
  }
}

// +Z is the front both at rest and during hops. Catchlights stay visible even
// when the small specular reflection misses the camera.
function face(h: Builder, m: Materials, base: THREE.MeshStandardMaterial) {
  h.add('sphere', base, [1, 1, 1], [0, 0, 0])
  for (const s of sides) {
    h.add('bead', m.black, [0.145, 0.175, 0.12], [s * 0.4, 0.09, 0.9])
    h.add('dot', m.white, [0.052, 0.052, 0.04], [s * 0.4 - 0.035, 0.15, 1.005])
    h.add('bead', m.blush, [0.19, 0.11, 0.06], [s * 0.59, -0.14, 0.78], [0.15, s * 0.64, 0])
  }
}

function santa(b: Builder, m: Materials) {
  b.add('sphere', m.red, [0.22, 0.24, 0.2], [0, 0.29, 0])
  b.add('torus', m.white, [0.152, 0.145, 0.12], [0, 0.12, 0], horizontal)
  b.add('cylinder', m.black, [0.224, 0.065, 0.205], [0, 0.26, 0])
  b.add('box', m.gold, [0.1, 0.08, 0.025], [0, 0.26, 0.208])
  b.add('box', m.black, [0.055, 0.04, 0.012], [0, 0.26, 0.221])
  for (const s of sides) {
    b.add('bead', m.black, [0.08, 0.055, 0.11], [s * 0.09, 0.055, 0.045])
    b.add('capsule', m.red, [0.065, 0.075, 0.065], [s * 0.195, 0.37, 0], [0, 0, s * 0.53])
    b.add('bead', m.white, [0.07, 0.045, 0.07], [s * 0.24, 0.296, 0.028], [0, 0, s * 0.53])
    b.add('bead', m.green, [0.06, 0.07, 0.064], [s * 0.257, 0.24, 0.052])
    b.add('dot', m.green, [0.027, 0.033, 0.027], [s * 0.225, 0.254, 0.1])
  }
  const h = b.head([0, 0.59, 0], 0.165)
  face(h, m, m.skin)
  h.add('sphere', m.white, [0.93, 0.71, 0.52], [0, -0.79, 0.43])
  for (const s of sides) {
    h.add('bead', m.white, [0.385, 0.396, 0.32], [s * 0.431, -1.006, 0.615])
    h.add('bead', m.white, [0.34, 0.51, 0.29], [s * 0.71, -0.54, 0.44])
    h.add('bead', m.white, [0.36, 0.17, 0.17], [s * 0.285, -0.33, 0.98], [0, s * 0.28, -s * 0.28])
  }
  h.add('bead', m.white, [0.399, 0.388, 0.3], [0, -1.166, 0.613])
  h.add('bead', m.skin, [0.22, 0.18, 0.2], [0, -0.12, 1.02])
  h.add('smile', m.bordeaux, [0.25, 0.23, 0.26], [0, -0.39, 0.934])
  h.add('cone', m.red, [0.932, 1.48, 0.932], [0.19, 1.337, 0], [0, 0, -0.235])
  h.add('torus', m.white, [0.87, 0.87, 0.78], [0, 0.57, 0], horizontal)
  h.add('bead', m.white, [0.33, 0.33, 0.33], [0.435, 1.98, 0])
}

function elf(b: Builder, m: Materials) {
  b.add('cone', m.green, [0.16, 0.41, 0.16], [0, 0.4, 0])
  b.add('cylinder', m.darkBrown, [0.119, 0.04, 0.119], [0, 0.325, 0])
  b.add('box', m.gold, [0.055, 0.046, 0.02], [0, 0.325, 0.12])
  for (const s of sides) {
    const x = s * 0.066
    b.add('cylinder', m.red, [0.037, 0.18, 0.037], [x, 0.13, 0])
    for (const y of [0.1, 0.16]) b.add('cylinder', m.white, [0.038, 0.026, 0.038], [x, y, 0])
    b.add('bead', m.darkBrown, [0.07, 0.045, 0.095], [x, 0.045, 0.03])
    b.add('cone', m.darkBrown, [0.038, 0.08, 0.038], [s * 0.12, 0.068, 0.087], [0, 0, -s * 0.7])
    b.add('dot', m.gold, [0.02, 0.02, 0.02], [s * 0.15, 0.104, 0.087])
    b.add('capsule', m.green, [0.04, 0.08, 0.04], [s * 0.115, 0.398, 0], [0, 0, s * 0.54])
    b.add('bead', m.red, [0.043, 0.05, 0.045], [s * 0.17, 0.305, 0.015])
  }
  for (const i of [-1, 0, 1]) {
    b.add('cone', m.red, [0.054, 0.11, 0.046], [i * 0.069, 0.461, 0.085], [3.49, 0, -i * 0.41])
    b.add('dot', m.gold, [0.018, 0.018, 0.018], [i * 0.089, 0.414, 0.104])
  }
  const h = b.head([0, 0.616, 0], 0.143)
  face(h, m, m.skin)
  for (const s of sides) {
    h.add('cone', m.skin, [0.275, 0.79, 0.19], [s * 1.135, 0.01, 0], [0, 0, -s * 0.96])
    h.add('bead', m.blush, [0.1, 0.23, 0.045], [s * 1.1, 0, 0.14], [0, 0, -s * 0.96])
  }
  h.add('smile', m.black, [0.32, 0.28, 0.3], [0, -0.127, 0.913])
  h.add('bead', m.skin, [0.13, 0.12, 0.14], [0, -0.088, 0.985])
  h.add('torus', m.red, [0.865, 0.865, 0.7], [0, 0.585, 0], horizontal)
  h.add('cone', m.green, [0.928, 2.3, 0.928], [-0.24, 1.737, 0], [0, 0, 0.202])
  h.add('bead', m.gold, [0.265, 0.265, 0.265], [-0.53, 2.86, 0])
}

function reindeer(b: Builder, m: Materials) {
  for (const x of [-0.135, 0.135]) {
    for (const z of [-0.068, 0.068]) {
      b.add('cylinder', m.brown, [0.036, 0.23, 0.036], [x, 0.162, z])
      b.add('cylinder', m.darkBrown, [0.043, 0.065, 0.043], [x, 0.0325, z])
    }
  }
  b.add('sphere', m.brown, [0.26, 0.14, 0.13], [-0.03, 0.305, 0])
  b.add('bead', m.white, [0.048, 0.08, 0.048], [-0.268, 0.38, 0], [0, 0, 0.74])
  b.add('capsule', m.brown, [0.088, 0.1, 0.088], [0.151, 0.409, 0], [0, 0, -0.46])
  b.add('torus', m.red, [0.089, 0.089, 0.1], [0.166, 0.418, 0], [Math.PI / 2, -0.46, 0])
  b.add('bead', m.gold, [0.041, 0.041, 0.041], [0.211, 0.369, 0.083])

  // Counter the body's three-quarter turn so both eyes face the table.
  const h = b.head([0.178, 0.563, -0.023], 0.143, -reindeerYaw)
  face(h, m, m.brown)
  h.add('sphere', m.plaster, [0.565, 0.386, 0.36], [0, -0.393, 0.866])
  h.add('bead', m.red, [0.325, 0.264, 0.265], [0, -0.208, 1.176])
  h.add('dot', m.white, [0.067, 0.047, 0.05], [-0.105, -0.107, 1.402])
  h.add('smile', m.darkBrown, [0.22, 0.18, 0.24], [0, -0.381, 1.186])
  for (const s of sides) {
    h.add('bead', m.brown, [0.25, 0.5, 0.16], [s * 1.045, 0.459, 0], [0, 0, -s * 1.02])
    h.add('bead', m.skin, [0.149, 0.32, 0.08], [s * 1.08, 0.49, 0.107], [0, 0, -s * 1.02])
    h.add('capsule', m.plaster, [0.112, 0.466, 0.112], [s * 0.666, 1.275, 0], [0, 0, -s * 0.32])
    h.add('capsule', m.plaster, [0.095, 0.227, 0.095], [s * 0.962, 1.496, 0], [0, 0, -s * 1.025])
    h.add('capsule', m.plaster, [0.092, 0.233, 0.092], [s * 0.486, 1.375, 0], [0, 0, s * 0.531])
  }
}

function snowman(b: Builder, m: Materials) {
  b.add('sphere', m.white, [0.17, 0.15, 0.17], [0, 0.15, 0])
  b.add('sphere', m.white, [0.134, 0.134, 0.134], [0, 0.354, 0])
  for (const y of [0.313, 0.39]) b.add('bead', m.black, [0.022, 0.022, 0.022], [0, y, 0.129])
  for (const s of sides) {
    b.add('capsule', m.darkBrown, [0.017, 0.075, 0.017], [s * 0.176, 0.408, 0], [0, 0, -s * 1.025])
    b.add('capsule', m.darkBrown, [0.013, 0.032, 0.013], [s * 0.213, 0.47, 0], [0, 0, s * 0.11])
  }
  b.add('torus', m.red, [0.107, 0.107, 0.14], [0, 0.463, 0], horizontal)
  b.add('box', m.red, [0.061, 0.175, 0.031], [0.079, 0.384, 0.112], [0, 0, 0.21])
  b.add('box', m.gold, [0.062, 0.017, 0.033], [0.092, 0.326, 0.112], [0, 0, 0.21])
  const h = b.head([0, 0.574, 0], 0.122)
  face(h, m, m.white)
  for (const i of [-2, -1, 0, 1, 2]) {
    h.add('dot', m.black, [0.065, 0.065, 0.065], [i * 0.163, -0.46 + i * i * 0.035, 0.886])
  }
  h.add('cone', m.orange, [0.163, 0.802, 0.163], [0.307, -0.177, 1.194], [Math.PI / 2 + 0.38, 0, -1.02])
  h.add('cylinder', m.black, [1.11, 0.135, 1.11], [0, 0.681, 0])
  h.add('cylinder', m.black, [0.754, 1.076, 0.754], [0, 1.25, 0])
  h.add('cylinder', m.red, [0.766, 0.233, 0.766], [0, 0.918, 0])
}

function gingerbread(b: Builder, m: Materials) {
  b.add('cookie', m.gingerbread, [1, 1, 1], [0, 0, 0])
  for (const s of sides) {
    const x = s * 0.057
    b.add('bead', m.white, [0.032, 0.037, 0.013], [x, 0.61, 0.055])
    b.add('bead', m.black, [0.023, 0.027, 0.014], [x, 0.61, 0.064])
    b.add('dot', m.white, [0.008, 0.008, 0.007], [x - 0.006, 0.62, 0.077])
    b.add('bead', m.blush, [0.027, 0.017, 0.009], [s * 0.09, 0.569, 0.055])
    b.add('icing', m.white, [1, 1, 1], [s * 0.218, 0.439, 0.055], [0, 0, -s * 1.32])
    b.add('icing', m.white, [1, 1, 1], [s * 0.11, 0.1, 0.055], [0, 0, s * 0.323])
    b.add('cone', m.red, [0.041, 0.069, 0.026], [s * 0.038, 0.466, 0.055], [0, 0, s * Math.PI / 2])
  }
  b.add('smile', m.white, [0.063, 0.055, 0.067], [0, 0.578, 0.056])
  b.add('bead', m.red, [0.028, 0.028, 0.026], [0, 0.466, 0.071])
  b.add('bead', m.green, [0.032, 0.032, 0.025], [0, 0.368, 0.055])
  b.add('bead', m.red, [0.032, 0.032, 0.025], [0, 0.273, 0.055])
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
  const inner = mergeByMaterial(b.group, mats)
  inner.name = `figure-${figure}`
  // Toy look: slightly larger than life on the tiles.
  const outer = new THREE.Group()
  inner.scale.setScalar(FIGURE_SCALE)
  // The reindeer is built in profile; a 3/4 turn keeps it narrow on crowded fields.
  if (figure === 'reindeer') inner.rotation.y = reindeerYaw
  outer.add(inner)
  outer.name = `figure-${figure}`
  return outer
}

function mergeByMaterial(group: THREE.Group, mats: Materials): THREE.Group {
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>()
  group.updateMatrixWorld()
  group.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return
    const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
    // Bake paint colours into the vertices. Keep the shiny, metallic and
    // blush finishes separate, as well as the non-indexed cookie extrusion.
    const source = mesh.material as THREE.MeshStandardMaterial
    let mat = source
    if (g.index && source !== mats.gold && source !== mats.black && source !== mats.blush) {
      mat = mats.figurePaint
      const count = g.getAttribute('position').count
      const colors = new Float32Array(count * 3)
      for (let i = 0; i < count; i++) source.color.toArray(colors, i * 3)
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    }
    const list = byMat.get(mat) ?? []
    list.push(g)
    byMat.set(mat, list)
  })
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
