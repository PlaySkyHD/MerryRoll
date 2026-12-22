import * as THREE from 'three'
import {
  ball, curls, hoop, join, locks, mix, noise, placed, tube, type Paint, type Sculptor, type Vec3,
} from './figureKit'
import { createFigureMaterial, createReliefTexture, type Finish } from './figureSurface'

/** Paints and parts that several figures share. */

const { smoothstep } = THREE.MathUtils
const TAU = Math.PI * 2
export const sides = [-1, 1]

// Paint pots, a little warmer and lighter than the scene palette so the evening light keeps them readable.
export const RED = 0xcb212d
export const GREEN = 0x2f9343
export const CREAM = 0xf6ead2
export const SKIN = 0xf9c8a2
export const BLACK = 0x17161b
export const CHEEK = 0xf0635c
export const GOLD_THREAD = 0xe9c25a

export interface FigureGeometries {
  bead: THREE.BufferGeometry
  pearl: THREE.BufferGeometry
  dot: THREE.BufferGeometry
  relief: THREE.Texture
  body: THREE.MeshStandardMaterial
}

/** Small round parts and the one body material shared by all figures; everything else is sculpted per figure. */
export function createFigureGeometries(): FigureGeometries {
  const relief = createReliefTexture()
  return { bead: ball(14, 9), pearl: ball(10, 7), dot: ball(7, 5), relief, body: createFigureMaterial(relief) }
}

// ---------- fur and cloth ----------

/** White fur, cooler in the hollows. */
export const FUR: Paint = [0xffffff, (c, p) => mix(c, 0xc6d0e8, 0.25 - 0.5 * noise(p.x * 9, p.y * 9, p.z * 9))]
/** Tufts are brightest at their tips. */
export const pile = (tip: number, root: number): Paint => [tip, (c, _p, _u, v) => mix(c, root, 0.9 * (1 - smoothstep(v, 0, 0.8)))]

/** Felt with an uneven dye and worn, lighter patches. */
export const felt = (hex: number, frequency = 14): Paint => [hex, (c, p) => {
  c.multiplyScalar(1 + 0.16 * noise(p.x * frequency, p.y * frequency, p.z * frequency) + 0.1 * noise(p.x * frequency * 3, p.y * frequency * 3, p.z * frequency * 3))
}]

/** Fur trim: a roll of thick little curls. `count` is the number of curls along it. */
export function trim(s: Sculptor, path: Vec3[], r: number, count: number, seed: number, loop = false) {
  const turn = count / TAU
  s.add('fur', tube(path, r, {
    loop, rings: Math.round(count * 2.1), around: 9,
    shape: (t, a) => 0.74 + 0.5 * curls(
      loop ? Math.cos(t * TAU) * turn + 40 : t * count + 40, (loop ? Math.sin(t * TAU) * turn : 0) + Math.sin(a) * 1.15 + seed * 9, Math.cos(a) * 1.15 + 20),
  }), FUR)
}

export const trimRing = (s: Sculptor, rx: number, rz: number, y: number, r: number, count: number, seed: number) =>
  trim(s, hoop(rx, rz, y), r, count, seed, true)

/** Ball of wool or fur. */
export const pompom = (s: Sculptor, pos: Vec3, r: number, seed: number, paint: Paint = FUR) =>
  s.add('fur', ball(20, 14, (p) => p.multiplyScalar(0.78 + 0.36 * curls(p.x * 2.3 + 30, p.y * 2.3 + seed, p.z * 2.3 + 30)), 0.3), paint, pos, r)

/** A row of short stitches along points on a surface facing away from `inside`. */
export function stitches(s: Sculptor, path: Vec3[], count: number, size: number, paint: Paint, inside: Vec3, loop = false) {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), loop)
  const center = new THREE.Vector3(...inside)
  s.add('felt', locks(Array.from({ length: count }, (_, i) => {
    const t = (i + 0.3) / count
    const at = curve.getPoint(t)
    return { at: at.toArray(), out: at.clone().sub(center).toArray(), to: curve.getTangent(t).toArray(), length: size, width: size * 0.2 }
  }), 0.5), paint)
}

// ---------- faces ----------

/** Round head in radii, turned halfway up towards the board camera. */
export function head(s: Sculptor, pos: Vec3, radius: number, yaw: number, tilt: number, build: () => void) {
  s.within(pos, [-0.43, yaw, tilt], radius, build)
}

/** Skull with airbrushed cheeks. */
export function skull(base: number, cheeks = 0.95, shape?: (p: THREE.Vector3) => void): [THREE.BufferGeometry, Paint] {
  return [ball(30, 20, shape, 0.45), [base, (c, p) => {
    c.multiplyScalar(1 + 0.05 * noise(p.x * 5, p.y * 5, p.z * 5))
    for (const side of sides) {
      const d = Math.hypot((p.x - side * 0.63) / 1.15, p.y + 0.2)
      if (p.z > 0) mix(c, CHEEK, cheeks * smoothstep(0.31 - d, 0, 0.26))
    }
  }]]
}

export function eyes(s: Sculptor, geo: FigureGeometries, x = 0.38, y = 0.1, z = 0.91, size = 1) {
  for (const side of sides) {
    s.add('gloss', geo.bead, BLACK, [side * x, y, z], [0.15 * size, 0.19 * size, 0.11 * size], [0, side * 0.35, 0])
    // Catchlights stay visible even when the reflection misses the camera.
    s.add('gloss', geo.dot, [0xffffff, (c) => c.multiplyScalar(1.6)], [side * x - 0.045 * size, y + 0.07 * size, z + 0.093 * size], [0.055 * size, 0.06 * size, 0.035 * size])
    s.add('gloss', geo.dot, 0xdfe8ff, [side * x + 0.05 * size, y - 0.075 * size, z + 0.088 * size], 0.026 * size)
  }
}

export function brows(s: Sculptor, paint: Paint, y: number, r: number) {
  for (const side of sides) {
    s.add('fur', tube([[side * 0.24, y + 0.07, 0.95], [side * 0.4, y + 0.09, 0.91], [side * 0.56, y - 0.02, 0.83]],
      [r * 0.8, r, r * 0.5], { rings: 5, around: 7 }), paint)
  }
}

export const smile = (width: number, y: number, z: number, sag: number, r: number) => tube(
  [[-width, y + sag, z - width * width * 0.6], [-width * 0.55, y + sag * 0.25, z - width * width * 0.12], [0, y, z],
    [width * 0.55, y + sag * 0.25, z - width * width * 0.12], [width, y + sag, z - width * width * 0.6]],
  r, { rings: 11, around: 6 })

// ---------- hands and metal ----------

/** Knitted mitten with a ribbed wrist; points along +y, thumb towards `thumb` (x). */
export function mitten(s: Sculptor, paint: Paint, pos: Vec3, rot: Vec3, size: number, thumb: number) {
  s.within(pos, rot, size, () => {
    s.add('knit', tube([[0, -0.5, 0], [0, 0.2, 0], [thumb * -0.05, 0.62, 0.03], [thumb * -0.08, 0.95, 0.08]], [0.6, 0.84, 0.82, 0.52], { flat: [0.74, 1], rings: 8, around: 12 }), paint)
    s.add('knit', tube([[thumb * 0.4, -0.15, 0.1], [thumb * 0.92, 0.25, 0.18], [thumb * 1.06, 0.66, 0.2]], [0.32, 0.36, 0.27], { rings: 5, around: 8 }), paint)
    s.add('knit', tube(hoop(0.6, 0.46, -0.52, 14), 0.17, { loop: true, rings: 28, around: 5, shape: (t) => 0.92 + 0.2 * (Math.round(t * 28) % 2) }), paint)
  })
}

/** Closed glove around a vertical rod at the origin: four fingers in front, thumb across, palm towards `palm` (x). */
export function fist(s: Sculptor, paint: Paint, rod: number, palm: number) {
  const r = rod * 0.62
  const finger = (y: number, reach: number) => tube([0, 1, 2, 3].map((i): Vec3 => {
    const a = palm * (Math.PI / 2 - i / 3 * reach)
    return [Math.sin(a) * (rod + r * 0.8), y - i * r * 0.12, Math.cos(a) * (rod + r * 0.8)]
  }), [r, r * 1.08, r * 1.02, r * 0.85], { rings: 5, around: 6 })
  s.add('felt', join([-1.5, -0.5, 0.5, 1.5].map((i) => finger(i * r * 1.72, 2.5 - Math.abs(i) * 0.15))), paint)
  s.add('felt', ball(12, 8), paint, [palm * rod * 1.3, 0, -rod * 0.2], [rod * 0.95, rod * 2.15, rod * 1.15])
  s.add('felt', tube([[palm * rod * 1.5, rod * 1.2, rod * 0.3], [palm * rod * 0.6, rod * 2.3, rod * 1.3], [-palm * rod * 0.3, rod * 2.1, rod * 1.5]], [r, r * 1.1, r * 0.9], { rings: 5, around: 7 }), paint)
}

export function buckle(s: Sculptor, y: number, z: number, w: number, h: number, r: number) {
  const frame: Vec3[] = Array.from({ length: 24 }, (_, i) => {
    const a = i / 24 * TAU
    const square = (v: number) => Math.sign(v) * Math.abs(v) ** 0.45
    return [square(Math.cos(a)) * w, square(Math.sin(a)) * h, 0]
  })
  s.within([0, y, z], [0, 0, 0], 1, () => {
    s.add('gold', tube(frame, r, { loop: true, rings: 24, around: 6 }), 0xffffff)
    s.add('gold', tube([[-w, 0, 0.004], [w * 0.35, 0, 0.006]], r * 0.7, { rings: 2, around: 6 }), 0xffffff)
  })
}

/** Round sleigh bell with a rim and a slot. */
export function bell(s: Sculptor, geo: FigureGeometries, pos: Vec3, r: number) {
  s.add('gold', r > 0.03 ? geo.bead : geo.pearl, 0xffffff, pos, r)
  if (r > 0.03) {
    s.add('gold', tube(hoop(r, r, 0, 12), r * 0.13, { loop: true, rings: 20, around: 6 }), 0xffffff, pos)
    s.add('gloss', geo.dot, 0x3a2408, [pos[0], pos[1] - r * 0.45, pos[2] + r * 0.78], [r * 0.16, r * 0.4, r * 0.2])
  }
}

/** Little beads of one paint, e.g. sugar pearls or snow crumbs. */
export const beads = (s: Sculptor, finish: Finish, shape: THREE.BufferGeometry, paint: Paint, list: readonly [Vec3, number | Vec3][]) =>
  s.add(finish, join(list.map(([pos, size]) => placed(shape, pos, size))), paint)
