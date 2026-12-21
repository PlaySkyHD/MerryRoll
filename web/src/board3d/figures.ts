import * as THREE from 'three'
import type { Figure } from '../types/views'
import {
  ball, hoop, lump, mix, noise, Sculptor, solid, tube, turned, zigzag, type Paint, type Vec3,
} from './figureKit'
import type { Materials } from './materials'

const { smoothstep } = THREE.MathUtils
const sides = [-1, 1]

// Paint pots, a little warmer and lighter than the scene palette so the evening light keeps them readable.
const RED = 0xc41f2b
const GREEN = 0x2c8a3e
const CREAM = 0xf6ead2
const SKIN = 0xf7c59f
const BLACK = 0x17161b
const CHEEK = 0xf0635c
const TWIG = 0x6b4329

export interface FigureGeometries {
  bead: THREE.BufferGeometry
  pearl: THREE.BufferGeometry
  dot: THREE.BufferGeometry
}

/** Small round parts shared by all figures; everything else is sculpted per figure. */
export function createFigureGeometries(): FigureGeometries {
  return { bead: ball(14, 9), pearl: ball(10, 7), dot: ball(7, 5) }
}

// ---------- shared details ----------

/** White fur: tufts from noise, cooler in the hollows. */
const FUR: Paint = [0xfbfaf6, (c, p) => mix(c, 0xc3cbe0, 0.35 - 0.5 * noise(p.x * 9, p.y * 9, p.z * 9))]
const tufts = (seed: number, count: number, depth = 0.2) => (t: number, a: number) =>
  1 + depth * noise(Math.cos(t * Math.PI * 2) * count / 6 + seed, Math.sin(t * Math.PI * 2) * count / 6, Math.sin(a) * 1.7 + Math.cos(a) * 1.3)

const furRing = (rx: number, rz: number, y: number, r: number, seed: number, rings = 24) =>
  tube(hoop(rx, rz, y), r, { loop: true, rings, around: 9, shape: tufts(seed, 60) })

/** Felt with a slightly uneven dye and darker folds. */
const felt = (hex: number, frequency = 14): Paint =>
  [hex, (c, p) => c.multiplyScalar(1 + 0.13 * noise(p.x * frequency, p.y * frequency, p.z * frequency))]

/** Round head in radii, turned halfway up towards the board camera, with airbrushed cheeks. */
function head(s: Sculptor, pos: Vec3, radius: number, yaw: number, tilt: number, build: () => void) {
  s.within(pos, [-0.43, yaw, tilt], radius, build)
}

function skull(base: number, cheeks = 0.95, shape?: (p: THREE.Vector3) => void): [THREE.BufferGeometry, Paint] {
  return [ball(32, 22, shape, 0.45), [base, (c, p) => {
    for (const side of sides) {
      const d = Math.hypot((p.x - side * 0.63) / 1.15, p.y + 0.2)
      if (p.z > 0) mix(c, CHEEK, cheeks * smoothstep(0.31 - d, 0, 0.26))
    }
  }]]
}

function eyes(s: Sculptor, geo: FigureGeometries, x = 0.38, y = 0.1, z = 0.91, size = 1) {
  for (const side of sides) {
    s.add('gloss', geo.bead, BLACK, [side * x, y, z], [0.15 * size, 0.19 * size, 0.11 * size], [0, side * 0.35, 0])
    // Catchlights stay visible even when the reflection misses the camera.
    s.add('gloss', geo.dot, [0xffffff, (c) => c.multiplyScalar(1.6)], [side * x - 0.045 * size, y + 0.07 * size, z + 0.093 * size], [0.055 * size, 0.06 * size, 0.035 * size])
    s.add('gloss', geo.dot, 0xdfe8ff, [side * x + 0.05 * size, y - 0.075 * size, z + 0.088 * size], 0.026 * size)
  }
}

function brows(s: Sculptor, paint: Paint, y: number, r: number) {
  for (const side of sides) {
    s.add('soft', tube([[side * 0.24, y + 0.07, 0.95], [side * 0.4, y + 0.09, 0.91], [side * 0.56, y - 0.02, 0.83]],
      [r * 0.8, r, r * 0.5], { rings: 5, around: 7 }), paint)
  }
}

const smile = (width: number, y: number, z: number, sag: number, r: number) => tube(
  [[-width, y + sag, z - width * width * 0.6], [-width * 0.55, y + sag * 0.25, z - width * width * 0.12], [0, y, z],
    [width * 0.55, y + sag * 0.25, z - width * width * 0.12], [width, y + sag, z - width * width * 0.6]],
  r, { rings: 11, around: 6 })

/** Mitten: rounded palm and thumb; points along +y, thumb towards `thumb` (x). */
function mitten(s: Sculptor, paint: Paint, pos: Vec3, rot: Vec3, size: number, thumb: number) {
  s.within(pos, rot, size, () => {
    s.add('soft', tube([[0, -0.5, 0], [0, 0.25, 0], [0, 0.85, 0.05]], [0.62, 0.85, 0.66], { flat: [0.72, 1], rings: 5, around: 11 }), paint)
    s.add('soft', tube([[thumb * 0.4, -0.15, 0.1], [thumb * 0.95, 0.3, 0.15], [thumb * 1.05, 0.62, 0.15]], [0.3, 0.34, 0.26], { rings: 4, around: 8 }), paint)
  })
}

function buckle(s: Sculptor, y: number, z: number, w: number, h: number, r: number, pitch = 0) {
  const frame: Vec3[] = Array.from({ length: 24 }, (_, i) => {
    const a = i / 24 * Math.PI * 2
    const square = (v: number) => Math.sign(v) * Math.abs(v) ** 0.45
    return [square(Math.cos(a)) * w, square(Math.sin(a)) * h, 0]
  })
  s.within([0, y, z], [pitch, 0, 0], 1, () => {
    s.add('gold', tube(frame, r, { loop: true, rings: 24, around: 6 }), 0xffffff)
    s.add('gold', tube([[-w, 0, 0.004], [w * 0.35, 0, 0.006]], r * 0.7, { rings: 2, around: 6 }), 0xffffff)
  })
}

/** Round sleigh bell with a rim and a slot. */
function bell(s: Sculptor, geo: FigureGeometries, pos: Vec3, r: number) {
  s.add('gold', r > 0.03 ? geo.bead : geo.pearl, 0xffffff, pos, r)
  if (r > 0.03) {
    s.add('gold', tube(hoop(r, r, 0, 12), r * 0.13, { loop: true, rings: 20, around: 6 }), 0xffffff, pos)
    s.add('gloss', geo.dot, 0x3a2408, [pos[0], pos[1] - r * 0.45, pos[2] + r * 0.78], [r * 0.16, r * 0.4, r * 0.2])
  }
}

// ---------- Santa ----------

function santa(s: Sculptor, geo: FigureGeometries) {
  const profile: [number, number][] = [[0, 0.1], [0.12, 0.1], [0.198, 0.125], [0.226, 0.2], [0.226, 0.3], [0.2, 0.4], [0.15, 0.48], [0.08, 0.53], [0, 0.545]]
  const belly = (p: THREE.Vector3) => {
    const front = Math.max(0, p.z) / 0.2
    p.z = p.z * 0.92 + 0.03 * front * Math.exp(-(((p.y - 0.27) / 0.12) ** 2))
  }
  s.add('soft', turned(profile, 34, 18, (p, a) => {
    const flare = smoothstep(0.24 - p.y, 0, 0.12)
    const fold = 1 + 0.028 * flare * Math.cos(a * 9)
    p.set(p.x * fold, p.y, p.z * fold)
    belly(p)
  }, 0.3), felt(RED))
  s.add('soft', furRing(0.2, 0.188, 0.122, 0.037, 2, 44), FUR)
  s.add('soft', tube([[0, 0.42, 0.19], [0, 0.34, 0.225], [0, 0.29, 0.232]], 0.027, { rings: 10, around: 6, flat: [0.6, 1], shape: tufts(7, 18, 0.3) }), FUR)
  s.add('soft', tube([[0, 0.2, 0.226], [0, 0.17, 0.22], [0, 0.13, 0.205]], 0.027, { rings: 8, around: 6, flat: [0.6, 1], shape: tufts(9, 18, 0.3) }), FUR)

  s.add('gloss', turned([[0.215, 0.225], [0.236, 0.228], [0.238, 0.26], [0.236, 0.292], [0.215, 0.295]], 36, 6, belly, 0.3), BLACK)
  buckle(s, 0.26, 0.262, 0.05, 0.041, 0.011)

  for (const side of sides) {
    const x = side * 0.092
    s.add('gloss', tube([[x, 0.12, 0], [x, 0.07, 0.005], [x * 1.08, 0.056, 0.05], [x * 1.15, 0.054, 0.105]], [0.06, 0.06, 0.06, 0.054], { around: 14, rings: 9 }), BLACK)
    s.add('paint', tube([[x, 0.008, -0.03], [x * 1.15, 0.008, 0.112]], 0.05, { around: 10, rings: 1, flat: [0.2, 1.1], side: [0, 1, 0] }), 0x4a2f1f)
  }

  // One arm waves, the other mitten rests on the belly.
  s.add('soft', tube([[0.12, 0.43, 0], [0.215, 0.43, 0.025], [0.272, 0.485, 0.05], [0.288, 0.55, 0.06]], [0.08, 0.07, 0.062, 0.058], { around: 12, rings: 12, shape: (t, a) => 1 + 0.05 * Math.sin(t * 24 + Math.cos(a)) }), felt(RED))
  s.within([0.291, 0.567, 0.062], [0.1, 0, -0.1], 1, () => s.add('soft', furRing(0.05, 0.05, 0, 0.026, 11), FUR))
  mitten(s, felt(GREEN), [0.3, 0.63, 0.068], [0.1, 0, -0.2], 0.064, -1)
  s.add('soft', tube([[-0.12, 0.43, 0], [-0.222, 0.385, 0.03], [-0.245, 0.31, 0.09], [-0.19, 0.29, 0.165]], [0.08, 0.072, 0.064, 0.055], { around: 12, rings: 12, shape: (t, a) => 1 + 0.05 * Math.sin(t * 24 + Math.cos(a)) }), felt(RED))
  s.within([-0.19, 0.292, 0.165], [1.75, 0.63, 0], 1, () => s.add('soft', furRing(0.047, 0.047, 0, 0.025, 12), FUR))
  mitten(s, felt(GREEN), [-0.135, 0.298, 0.24], [0, -0.45, -1.35], 0.062, -1)

  s.core(0, 0.28, 0, 0.21)
  head(s, [0, 0.6, 0.01], 0.168, 0, 0.09, () => {
    s.core(0, 0, 0, 1)
    s.add('paint', ...skull(SKIN))
    eyes(s, geo)
    brows(s, 0xffffff, 0.36, 0.08)
    s.add('paint', geo.bead, [SKIN, (c) => mix(c, CHEEK, 0.35)], [0, -0.1, 1.02], [0.21, 0.18, 0.2])
    // Beard: one volume whose locks run from the cheeks down to soft points.
    const LOCKS = 17
    const lock = (u: number, v: number) => 0.5 + 0.5 * Math.cos((u * LOCKS + 0.22 * Math.sin(v * 9 + u * 30)) * Math.PI * 2)
    s.add('soft', ball(LOCKS * 4, 17, (p, u, v) => {
      const low = smoothstep(v, 0.3, 0.85) * smoothstep(1 - v, 0, 0.12)
      p.x *= 1 - 0.22 * smoothstep(v, 0.3, 0.85)
      if (p.y < 0) p.y *= 1.14 + 0.2 * low * (lock(u, v) - 0.5)
      p.multiplyScalar(1 + (0.13 * lock(u, v) - 0.05) * (0.3 + 0.7 * low))
      p.set(p.x * 1.02, p.y * 0.78, p.z * 0.62)
    }, 0.5), [0xfffefa, (c, _p, u, v) => mix(c, 0x8f9dc4, 0.6 * (1 - smoothstep(lock(u, v), 0, 0.6)) * smoothstep(v, 0.15, 0.5) * smoothstep(1 - v, 0, 0.2))], [0, -0.78, 0.46])
    for (const side of sides) {
      s.add('soft', tube([[side * 0.84, -0.75, 0.42], [side * 0.95, -0.3, 0.28], [side * 0.9, 0.2, 0.2], [side * 0.84, 0.5, 0.15]], [0.24, 0.23, 0.17, 0.13],
        { around: 12, rings: 9, shape: (t, a) => 1 + 0.09 * Math.cos(a * 4 + t * 5) }), FUR)
      s.add('soft', tube([[side * 0.03, -0.33, 1.1], [side * 0.26, -0.4, 1.12], [side * 0.52, -0.42, 0.98], [side * 0.73, -0.24, 0.8]], [0.12, 0.175, 0.13, 0.035],
        { around: 15, rings: 10, shape: (t, a) => 1 + 0.08 * Math.cos(a * 5 + t * 4) }), 0xffffff)
    }
    s.add('paint', geo.bead, 0x8a1f28, [0, -0.55, 1.06], [0.2, 0.1, 0.06], [-0.1, 0, 0])
    // Hat: soft felt cone that folds over to one side.
    s.add('soft', tube([[0, 0.52, -0.03], [0, 1.0, -0.08], [-0.08, 1.45, -0.12], [-0.4, 1.8, -0.1], [-0.82, 1.72, 0.02], [-1.06, 1.35, 0.12]], [0.95, 0.83, 0.58, 0.4, 0.25, 0.13],
      { around: 22, rings: 22, cap: 0.1, shape: (t, a) => 1 + 0.045 * smoothstep(t, 0.15, 0.5) * Math.sin(t * 42 + 1.6 * Math.cos(a)) }), felt(RED, 3))
    s.add('soft', furRing(0.88, 0.88, 0.65, 0.2, 5, 48), FUR)
    s.add('soft', lump(18, 12, 0.16, 4.5, 3), [0xfdfcf8, (c, p) => mix(c, 0xc3cbe0, 3.2 * (1 - p.length()))], [-1.1, 1.14, 0.15], 0.27)
    s.shade(0, 0.62, 0, 0.95)
  })
}

// ---------- Elf ----------

function elf(s: Sculptor, geo: FigureGeometries) {
  const points = 9
  const hem = (a: number) => 0.222 + 0.036 * (1 - zigzag(a / (Math.PI * 2) * points))
  const tunic: [number, number][] = [[0, 0.262], [0.115, 0.262], [0.148, 0.24], [0.141, 0.265], [0.118, 0.325], [0.108, 0.38], [0.092, 0.45], [0.05, 0.495], [0, 0.5]]
  s.add('soft', turned(tunic, 54, 13, (p, a) => {
    const low = smoothstep(Math.hypot(p.x, p.z), 0.112, 0.145) * smoothstep(0.3 - p.y, 0, 0.06)
    p.y += low * (hem(a) - 0.24)
    const fold = 1 + 0.03 * smoothstep(0.33 - p.y, 0, 0.08) * Math.cos(a * points)
    p.x *= fold
    p.z *= fold
  }), felt(GREEN, 18))
  s.add('soft', tube(hoop(0.147, 0.147, hem, points * 4), 0.0115, { loop: true, rings: points * 6, around: 5 }), 0xe9c25a)
  s.add('gloss', turned([[0.1, 0.312], [0.125, 0.314], [0.126, 0.332], [0.122, 0.35], [0.1, 0.352]], 28, 5), 0x4f2d1a)
  buckle(s, 0.332, 0.129, 0.03, 0.025, 0.0075)

  for (const side of sides) {
    const x = side * 0.066
    // Knitted stockings: every stripe is a little roll.
    s.add('soft', tube([[x, 0.24, 0], [x, 0.06, 0]], 0.041, { rings: 24, around: 9, shape: (t) => 0.93 + 0.12 * Math.sin(Math.PI * ((t * 6) % 1)) }),
      [RED, (c, _p, _u, v) => Math.floor(v * 6 - 0.001) % 2 === 1 && c.set(0xfaf6ee)])
    s.add('soft', tube([[x, 0.082, 0], [x, 0.05, 0.012], [side * 0.082, 0.04, 0.07], [side * 0.105, 0.046, 0.132], [side * 0.12, 0.09, 0.158], [side * 0.118, 0.12, 0.13]],
      [0.045, 0.05, 0.043, 0.032, 0.02, 0.011], { rings: 15, around: 11 }), felt(0x8c4a26, 20))
    s.add('soft', tube(hoop(0.046, 0.046, (a) => 0.092 + 0.012 * zigzag(a / Math.PI * 3), 24), 0.012, { loop: true, rings: 18, around: 5 }), GREEN, [x, 0, 0])
    bell(s, geo, [side * 0.117, 0.128, 0.122], 0.02)
  }

  // Hand on the hip, the other one holds a candy cane.
  s.add('soft', tube([[0.07, 0.445, 0], [0.155, 0.42, -0.005], [0.2, 0.36, 0.01], [0.15, 0.325, 0.05]], [0.047, 0.043, 0.04, 0.035], { around: 11, rings: 11 }), felt(GREEN, 18))
  mitten(s, felt(RED, 18), [0.125, 0.318, 0.075], [0, 0.5, 1.9], 0.036, 1)
  s.add('soft', tube([[-0.07, 0.445, 0], [-0.145, 0.415, 0.02], [-0.19, 0.405, 0.07]], [0.047, 0.043, 0.037], { around: 11, rings: 8 }), felt(GREEN, 18))
  s.add('gloss', tube([[-0.215, 0.02, 0.1], [-0.215, 0.25, 0.1], [-0.215, 0.5, 0.1], [-0.232, 0.57, 0.1], [-0.275, 0.585, 0.1], [-0.31, 0.55, 0.1], [-0.31, 0.51, 0.1]], 0.02, { rings: 48, around: 7 }),
    [0xfff8f0, (c, _p, u, v) => zigzag(v * 9 + u) > 0.52 && c.set(RED)])
  mitten(s, felt(RED, 18), [-0.215, 0.405, 0.1], [0, 0, 0], 0.044, 1)
  s.within([-0.186, 0.405, 0.068], [0.75, 0, 1.2], 1, () => s.add('soft', tube(hoop(0.036), 0.012, { loop: true, rings: 14, around: 6 }), 0xe9c25a))

  // Jagged collar with a bell on every front point.
  const jag = (a: number) => 1 - zigzag(a / (Math.PI * 2) * 7 + 0.5)
  s.add('soft', turned([[0.03, 0.515], [0.075, 0.505], [0.12, 0.47], [0.128, 0.458], [0.115, 0.458], [0.07, 0.475], [0.03, 0.48]], 56, 8, (p, a) => {
    const out = smoothstep(Math.hypot(p.x, p.z), 0.07, 0.125)
    const k = 1 + out * (0.42 * jag(a) - 0.12)
    p.x *= k
    p.z *= k
    p.y -= out * jag(a) * 0.045
  }), felt(RED, 18))
  for (const i of [-1, 0, 1]) {
    const a = i / 7 * Math.PI * 2
    bell(s, geo, [Math.sin(a) * 0.166, 0.412, Math.cos(a) * 0.166], 0.018)
  }

  s.core(0, 0.36, 0, 0.1)
  s.shade(0, 0.28, 0, 0.13)
  head(s, [0, 0.62, 0], 0.147, 0.06, -0.11, () => {
    s.core(0, 0, 0, 1)
    s.add('paint', ...skull(SKIN, 0.95, (p) => { p.y *= p.y < 0 ? 0.96 : 1 }))
    eyes(s, geo, 0.37, 0.06, 0.92, 1.08)
    brows(s, 0xa04f22, 0.35, 0.045)
    s.add('gloss', smile(0.3, -0.42, 0.94, 0.13, 0.036), 0x5a1a1c)
    s.add('paint', geo.bead, [SKIN, (c) => mix(c, CHEEK, 0.3)], [0, -0.13, 1.0], [0.13, 0.12, 0.14])
    for (const side of sides) {
      s.add('paint', tube([[side * 0.85, -0.12, 0], [side * 1.25, 0.05, 0.02], [side * 1.6, 0.3, -0.02], [side * 1.86, 0.58, -0.06]], [0.2, 0.29, 0.18, 0.025],
        { rings: 11, around: 14, flat: [0.45, 1] }), [SKIN, (c, p, u) => mix(c, CHEEK, (Math.abs(((u + 0.5) % 1) - 0.5) < 0.14 ? 0.55 : 0) + 0.35 * smoothstep(Math.abs(p.x), 1.4, 1.9))])
      // Ginger locks peek out below the cap.
      for (const k of [0, 1, 2]) {
        s.add('soft', tube([[side * (0.12 + k * 0.27), 0.6, 0.86 - k * 0.17], [side * (0.22 + k * 0.28), 0.42 - k * 0.07, 0.95 - k * 0.14], [side * (0.38 + k * 0.25), 0.34 - k * 0.17, 0.88 - k * 0.19]], [0.12, 0.11, 0.025],
          { rings: 5, around: 7 }), felt(0xb5602a, 6))
      }
    }
    s.add('soft', tube([[0, 0.45, -0.02], [0, 1.05, -0.12], [0.03, 1.65, -0.22], [0.2, 2.2, -0.22], [0.6, 2.52, -0.1], [1.0, 2.4, 0.06], [1.17, 2.02, 0.16]], [0.93, 0.76, 0.54, 0.38, 0.26, 0.16, 0.08],
      { around: 22, rings: 24, cap: 0.1, shape: (t, a) => 1 + 0.05 * smoothstep(t, 0.1, 0.5) * Math.sin(t * 46 + 1.5 * Math.cos(a)) }), felt(GREEN, 3))
    // Ribbed cap cuff.
    s.add('soft', tube(hoop(0.9, 0.9, 0.55), 0.165, { loop: true, rings: 64, around: 7, shape: (t) => 0.9 + 0.13 * zigzag(t * 32) }), felt(RED, 4))
    bell(s, geo, [1.18, 1.84, 0.18], 0.22)
    s.shade(0, 0.62, 0, 0.92)
  })
}

// ---------- Reindeer ----------

const REINDEER_YAW = -0.6

function reindeer(s: Sculptor, geo: FigureGeometries) {
  const BROWN = 0x9a6238
  const DARK = 0x5b341d
  // Darker along the back, creamy below; legs share the tones so they grow out of the body.
  const hide = (c: THREE.Color, p: THREE.Vector3) => {
    c.multiplyScalar(1 + 0.05 * noise(p.x * 30, p.y * 12, p.z * 30))
    mix(c, DARK, 0.6 * smoothstep(p.y, 0.33, 0.45) * smoothstep(0.16 - p.x, 0, 0.1))
  }
  const coat: Paint = [BROWN, (c, p) => {
    hide(c, p)
    mix(c, 0xe6c79f, 0.9 * smoothstep(0.3 - p.y, 0, 0.07))
  }]
  s.add('soft', tube([[-0.225, 0.34, 0], [-0.15, 0.335, 0], [-0.03, 0.325, 0], [0.065, 0.335, 0], [0.13, 0.375, 0], [0.17, 0.45, -0.003], [0.18, 0.54, -0.01]], [0.1, 0.13, 0.12, 0.123, 0.104, 0.082, 0.08],
    { rings: 22, around: 24, cap: 0.75, side: [0, 0, 1], flat: [0.95, 1] }), coat)
  const leg = (sock: number): Paint => [BROWN, (c, p) => {
    hide(c, p)
    mix(c, DARK, 0.9 * smoothstep(sock - p.y, 0, 0.08))
  }]
  for (const side of sides) {
    const z = side * 0.068
    s.add('soft', tube([[-0.165, 0.315, z * 0.8], [-0.14, 0.24, z * 1.1], [-0.19, 0.145, z * 1.08], [-0.178, 0.05, z * 1.1]], [0.092, 0.068, 0.034, 0.036], { rings: 12, around: 11 }), leg(0.19))
    hoof(-0.175, 0.035, z * 1.1, 0)
  }
  // Standing front leg, the other one lifted mid-step.
  s.add('soft', tube([[0.11, 0.33, 0.05], [0.125, 0.22, 0.072], [0.118, 0.14, 0.072], [0.125, 0.05, 0.072]], [0.075, 0.052, 0.034, 0.035], { rings: 12, around: 11 }), leg(0.19))
  hoof(0.128, 0.035, 0.072, 0)
  s.add('soft', tube([[0.11, 0.33, -0.05], [0.19, 0.265, -0.075], [0.215, 0.225, -0.077], [0.19, 0.145, -0.077]], [0.075, 0.052, 0.038, 0.033], { rings: 12, around: 11 }), leg(0.24))
  hoof(0.183, 0.122, -0.077, -0.45)
  function hoof(x: number, y: number, z: number, tilt: number) {
    s.within([x, y, z], [0, 0, tilt], 1, () => {
      for (const toe of sides) {
        s.add('gloss', tube([[-0.004, 0.022, toe * 0.016], [0.006, -0.012, toe * 0.02]], [0.028, 0.032], { rings: 1, around: 9, cap: 0.7 }), 0x2a1a14)
      }
    })
  }
  const fluff: Paint = [CREAM, (c, p) => mix(c, 0xb9a58c, 0.35 - 0.5 * noise(p.x * 40, p.y * 40, p.z * 40))]
  s.add('soft', tube([[-0.29, 0.38, 0], [-0.325, 0.43, 0], [-0.325, 0.49, 0]], [0.04, 0.052, 0.02], { rings: 10, around: 10, shape: tufts(4, 22, 0.25) }), fluff)
  // Woolly chest below the collar.
  s.add('soft', ball(24, 14, (p) => {
    p.multiplyScalar(1 + 0.16 * zigzag(Math.atan2(p.z, 1.3 + p.y) * 4) * smoothstep(-p.y, -0.6, 0.6))
  }), [CREAM, (c, p) => mix(c, 0xb08a62, 1.1 * smoothstep(1.13 - p.length(), 0, 0.16))], [0.205, 0.37, 0], [0.066, 0.092, 0.08], [0, 0, 0.3])
  s.within([0.172, 0.455, 0], [0, 0, -0.3], 1, () => {
    s.add('soft', tube(hoop(0.098, 0.096), 0.022, { loop: true, rings: 32, around: 8, flat: [1, 0.75] }), felt(RED, 25))
    for (const i of [-1.6, -0.8, 0.8, 1.6]) {
      const a = Math.PI / 2 - REINDEER_YAW * -0.55 + i * 0.42
      bell(s, geo, [Math.sin(a) * 0.12, -0.002, Math.cos(a) * 0.12], 0.015)
    }
    bell(s, geo, [0.112, -0.035, 0.068], 0.04)
  })

  s.core(-0.04, 0.33, 0, 0.113)
  // The head turns back towards the table and tilts a little.
  head(s, [0.182, 0.585, -0.012], 0.147, -REINDEER_YAW, 0.1, () => {
    s.core(0, 0, 0, 0.98)
    s.add('soft', ...skull(BROWN, 0.8, (p) => {
      p.x *= 1 - 0.1 * smoothstep(p.y, 0.1, 1)
    }))
    s.add('soft', tube([[0, -0.22, 0.6], [0, -0.33, 0.95], [0, -0.36, 1.06]], [0.56, 0.47, 0.42], { rings: 7, around: 24, flat: [0.78, 1.1], side: [0, 1, 0] }),
      [CREAM, (c, p) => mix(c, BROWN, smoothstep(p.y, -0.06, 0.1))])
    eyes(s, geo, 0.42, 0.17, 0.89, 1.12)
    brows(s, DARK, 0.46, 0.05)
    s.add('gloss', ball(20, 13), 0xd31826, [0, -0.12, 1.42], [0.3, 0.25, 0.24])
    s.add('gloss', geo.dot, [0xffffff, (c) => c.multiplyScalar(1.5)], [-0.1, 0.02, 1.61], [0.065, 0.045, 0.03], [-0.5, -0.3, 0.3])
    s.add('gloss', smile(0.24, -0.5, 1.47, 0.1, 0.036), 0x3a1d14)
    for (const side of sides) {
      s.add('soft', tube([[side * 0.8, 0.42, -0.05], [side * 1.2, 0.5, 0], [side * 1.58, 0.44, 0.04], [side * 1.82, 0.32, 0.05]], [0.15, 0.27, 0.2, 0.03], { rings: 11, around: 14, flat: [0.45, 1] }),
        [BROWN, (c, p, u) => mix(c, 0xf0b196, Math.min(u, 1 - u) < 0.15 && Math.abs(p.x) > 0.95 ? 0.85 : 0)])
      const horn: Paint = [0xead3a8, (c, p) => {
        mix(c, 0x9b7347, 1 - smoothstep(p.y, 0.8, 1.5))
        c.multiplyScalar(1 + 0.12 * noise(p.x * 14, p.y * 3, p.z * 14))
      }]
      const beam = (points: Vec3[], radii: number[]) => s.add('paint', tube(points, radii, { rings: 9, around: 8 }), horn)
      beam([[side * 0.4, 0.8, -0.05], [side * 0.62, 1.2, -0.12], [side * 0.98, 1.6, -0.1], [side * 1.02, 2.05, 0]], [0.13, 0.115, 0.1, 0.045])
      beam([[side * 0.58, 1.12, -0.1], [side * 0.5, 1.4, 0.08], [side * 0.42, 1.68, 0.14]], [0.1, 0.085, 0.04])
      beam([[side * 0.86, 1.46, -0.1], [side * 1.2, 1.58, 0], [side * 1.4, 1.86, 0.06]], [0.09, 0.08, 0.04])
      s.add('soft', tube([[side * 0.02, 0.9, 0.1], [side * 0.12, 0.99, 0.36], [side * 0.27, 0.83, 0.66]], [0.1, 0.12, 0.025], { rings: 8, around: 8 }), DARK)
    }
  })
}

// ---------- Snowman ----------

function snowman(s: Sculptor, geo: FigureGeometries) {
  const packed = (seed: number, squash: number) => ball(32, 21, (p) => {
    p.multiplyScalar(1 + 0.035 * noise(p.x * 2.2 + seed, p.y * 2.2, p.z * 2.2) + 0.016 * noise(p.x * 7, p.y * 7 + seed, p.z * 7))
    if (p.y < 0) p.y *= squash
  })
  const SNOW: Paint = [0xffffff, (c, p) => {
    mix(c, 0xaec3ea, 0.42 * smoothstep(-p.y, -0.3, 0.9) + 0.3 * noise(p.x * 7, p.y * 7, p.z * 7) - 0.05)
  }]
  s.add('soft', packed(3, 0.86), SNOW, [0, 0.155, 0], [0.185, 0.165, 0.18])
  s.add('soft', packed(9, 1), SNOW, [0, 0.36, 0], [0.142, 0.137, 0.138])
  s.core(0, 0.155, 0, 0.17)
  s.core(0, 0.36, 0, 0.134)
  for (const [i, a] of [-1.0, 0.75, 1.35].entries()) {
    s.add('soft', lump(14, 8, 0.2, 2, i * 5), SNOW, [Math.sin(a) * 0.14, 0.022, Math.cos(a) * 0.14], [0.055 - i * 0.004, 0.034, 0.05])
  }
  for (const y of [0.3, 0.375]) {
    s.add('gloss', lump(10, 7, 0.35, 2.2, y * 40), 0x25242b, [0.004, y, 0.139 - Math.abs(y - 0.35) * 0.12], [0.026, 0.025, 0.018])
  }

  const bark: Paint = [TWIG, (c, p) => c.multiplyScalar(1 + 0.4 * noise(p.x * 60, p.y * 60, p.z * 60))]
  const twig = (points: Vec3[], radii: number[]) => s.add('paint', tube(points, radii, { rings: 9, around: 7, shape: (t, a) => 1 + 0.13 * Math.sin(t * 17 + a * 2) }), bark)
  // One arm waves, the other spreads out.
  twig([[0.1, 0.395, 0.01], [0.19, 0.43, 0.03], [0.245, 0.51, 0.045], [0.27, 0.6, 0.05]], [0.021, 0.019, 0.017, 0.01])
  twig([[0.248, 0.515, 0.045], [0.295, 0.55, 0.06], [0.33, 0.6, 0.07]], [0.015, 0.012, 0.007])
  twig([[0.24, 0.5, 0.045], [0.222, 0.56, 0.06], [0.215, 0.615, 0.07]], [0.013, 0.011, 0.007])
  twig([[-0.1, 0.395, 0.01], [-0.19, 0.385, 0.04], [-0.26, 0.41, 0.06], [-0.325, 0.4, 0.075]], [0.021, 0.019, 0.016, 0.009])
  twig([[-0.255, 0.408, 0.06], [-0.295, 0.445, 0.07], [-0.31, 0.485, 0.075]], [0.014, 0.011, 0.007])
  twig([[-0.235, 0.402, 0.055], [-0.27, 0.36, 0.075], [-0.3, 0.335, 0.085]], [0.013, 0.01, 0.007])

  // Knitted scarf: rows of stitches along the wrap and the hanging end.
  const wool = 0xd0242f
  const stitch = (rows: number, wales: number) => (t: number, a: number) =>
    1 + 0.085 * Math.sin(t * rows * Math.PI * 2 + 1.4 * Math.abs(Math.sin(a * wales / 2)) * 2)
  const knit = (stripe: (v: number) => boolean): Paint => [wool, (c, _p, _u, v) => stripe(v) && c.set(0xf7e7c4)]
  s.add('soft', tube(hoop(0.112, 0.112, (a) => 0.474 - 0.012 * Math.cos(a)), 0.038, { loop: true, rings: 84, around: 9, flat: [1, 0.85], side: [0, 1, 0], shape: stitch(21, 4) }), knit((v) => zigzag(v * 6) > 0.8))
  s.add('soft', lump(14, 9, 0.06, 6, 2), wool, [0.078, 0.462, 0.118], [0.042, 0.038, 0.034])
  const tail: Vec3[] = [[0.08, 0.45, 0.128], [0.098, 0.39, 0.155], [0.108, 0.325, 0.16], [0.116, 0.25, 0.178]]
  s.add('soft', tube(tail, [0.034, 0.04, 0.041, 0.041], { rings: 34, around: 9, flat: [0.33, 1], cap: 0.2, shape: stitch(8.5, 4) }), knit((v) => v > 0.62 && v < 0.72 || v > 0.8 && v < 0.9))
  for (const k of [-1.5, -0.5, 0.5, 1.5]) {
    s.add('soft', tube([[0.117 + k * 0.018, 0.25, 0.178], [0.12 + k * 0.021, 0.215, 0.188]], [0.0085, 0.0075], { rings: 3, around: 6 }), 0xf7e7c4)
  }
  s.core(0, 0.47, 0, 0.115)

  head(s, [0, 0.585, 0], 0.127, -0.05, -0.1, () => {
    s.core(0, 0, 0, 0.96)
    const [skin, cheeks] = skull(0xffffff, 0.75, (p) => p.multiplyScalar(1 + 0.03 * noise(p.x * 2.5 + 6, p.y * 2.5, p.z * 2.5)))
    s.add('soft', skin, cheeks)
    eyes(s, geo, 0.38, 0.12, 0.91, 1.05)
    for (const i of [-2, -1, 0, 1, 2]) {
      s.add('gloss', lump(9, 6, 0.3, 2.3, i * 7 + 20), 0x25242b, [i * 0.165, -0.5 + i * i * 0.042, 0.89 - i * i * 0.018], [0.085, 0.08, 0.06])
    }
    s.add('soft', tube([[0, -0.12, 0.9], [0.1, -0.14, 1.25], [0.27, -0.16, 1.6], [0.45, -0.13, 1.92]], [0.19, 0.17, 0.11, 0.025], { rings: 24, around: 9, shape: (t, a) => 1 + 0.06 * Math.sin(t * 40 + 1.2 * Math.sin(a)) }),
      [0xef7a22, (c, _p, _u, v) => mix(c, 0xa8430d, 0.5 * smoothstep(-Math.sin(v * 40), 0.2, 1))])
    // Old felt top hat: dented crown, rolled brim, holly on the band and a cap of snow.
    s.within([0, 0.6, -0.03], [0, 0, -0.07], 1, () => {
      s.add('soft', turned([[0, 0.1], [0.75, 0.08], [1.12, 0.05], [1.2, 0.1], [1.12, 0.16], [0.85, 0.12], [0.74, 0.17], [0.72, 0.3], [0.73, 0.7], [0.82, 1.12], [0.8, 1.2], [0.7, 1.2], [0.3, 1.14], [0, 1.13]], 30, 28, (p, a) => {
        const brim = smoothstep(Math.hypot(p.x, p.z), 0.8, 1.2) * smoothstep(0.3 - p.y, 0, 0.05)
        p.y += brim * 0.1 * Math.cos(2 * a + Math.PI)
        p.x += 0.1 * smoothstep(p.y, 0.4, 1.3)
      }), [0x25242c, (c, p) => {
        c.multiplyScalar(1 + 0.25 * noise(p.x * 5, p.y * 5, p.z * 5))
        mix(c, 0x5b5b6c, 0.35 * smoothstep(p.y, 1.13, 1.19))
      }])
      s.add('soft', turned([[0.7, 0.17], [0.775, 0.18], [0.78, 0.3], [0.775, 0.42], [0.7, 0.43]], 30, 4, (p) => { p.x += 0.1 * smoothstep(p.y, 0.4, 1.3) }), felt(wool, 5))
      s.add('soft', ball(18, 7, (p) => { p.y = Math.max(p.y, -0.3) * (1 + 0.3 * noise(p.x * 3, 4, p.z * 3)) }), SNOW, [0.1, 1.22, 0.02], [0.78, 0.3, 0.76])
      for (const [side, tilt] of [[-1, 0.35], [1, -0.2]] as const) {
        s.add('gloss', ball(14, 10, (p) => {
          const spine = 0.62 + 0.38 * zigzag(p.y * 2.2 + 0.5)
          p.set(p.x * spine * 0.52, p.y, p.z * 0.16 + 0.12 * p.y * p.y)
        }), [0x1f7a35, (c, p) => mix(c, 0x7cc26a, 0.5 * smoothstep(0.1 - Math.abs(p.x), 0, 0.08))], [-0.36 + side * 0.2, 0.34 + side * tilt * 0.1, 0.72], 0.24, [0, -0.45, -side * 1.3 + tilt])
      }
      for (const [x, y] of [[-0.42, 0.3], [-0.27, 0.3], [-0.34, 0.42]] as const) s.add('gloss', geo.pearl, 0xd31826, [x, y, 0.8 + x * -0.02], 0.085)
    })
    s.shade(0, 0.75, 0, 0.95)
  })
}

// ---------- Gingerbread ----------

/** 2D cookie outline as a distance field: overlapping rounds melted together. */
function dough(x: number, y: number): number {
  const limb = (ax: number, ay: number, bx: number, by: number, ra: number, rb: number) => {
    const dx = bx - ax, dy = by - ay
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    return Math.hypot(x - ax - dx * t, y - ay - dy * t) - ra - (rb - ra) * t
  }
  const melt = (a: number, b: number, k: number) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k
    return Math.min(a, b) - h * h * k / 4
  }
  const torso = limb(0, 0.41, 0, 0.27, 0.098, 0.118)
  const arms = Math.min(limb(0.05, 0.43, 0.235, 0.5, 0.058, 0.064), limb(-0.05, 0.43, -0.245, 0.405, 0.058, 0.064))
  const legs = melt(limb(0.055, 0.24, 0.115, 0.083, 0.072, 0.074), limb(-0.055, 0.24, -0.115, 0.083, 0.072, 0.074), 0.03)
  const face = Math.hypot((x + 0.008) / 1.06, y - 0.605) - 0.13
  return melt(melt(melt(torso, legs, 0.05), arms, 0.06), face, 0.045)
}

const DOUGH_EDGE = 0.042
const doughHeight = (d: number) => 0.052 + 0.016 * smoothstep(-d, 0.02, 0.1)

/** Front surface of the cookie at a point of its outline plane. */
function crust(x: number, y: number): number {
  const d = dough(x, y)
  const q = Math.max(0, d + DOUGH_EDGE)
  return doughHeight(d) - DOUGH_EDGE + Math.sqrt(Math.max(0, DOUGH_EDGE ** 2 - q * q))
}

/** Walks around the cookie at a fixed distance inside its edge. */
function pipedOutline(inset: number, step: number): Vec3[] {
  const e = 1e-4
  const p = new THREE.Vector2(0, 0.7)
  const g = new THREE.Vector2()
  const settle = () => {
    for (let i = 0; i < 4; i++) {
      g.set(dough(p.x + e, p.y) - dough(p.x - e, p.y), dough(p.x, p.y + e) - dough(p.x, p.y - e)).divideScalar(2 * e)
      p.addScaledVector(g, -(dough(p.x, p.y) + inset) / g.lengthSq())
    }
  }
  settle()
  const start = p.clone()
  const out: Vec3[] = []
  do {
    out.push([p.x, p.y, crust(p.x, p.y)])
    p.add(new THREE.Vector2(g.y, -g.x).setLength(step))
    settle()
  } while (out.length < 600 && (out.length < 5 || p.distanceTo(start) > step * 0.7))
  return out
}

function gingerbread(s: Sculptor, geo: FigureGeometries) {
  const ICING = 0xfffaf0
  // Leaning back a little shows the decorated face to the table.
  s.within([0, 0, 0], [-0.12, 0, 0], 1, () => {
    s.add('soft', solid((x, y, z) => {
      const d = dough(x, y)
      const qx = d + DOUGH_EDGE, qz = Math.abs(z) - doughHeight(d) + DOUGH_EDGE
      return Math.min(Math.max(qx, qz), 0) + Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - DOUGH_EDGE
    }, [-0.34, -0.02, -0.09], [0.34, 0.77, 0.09], 0.0235), [0xcb8142, (c, p) => {
      const d = dough(p.x, p.y)
      c.multiplyScalar(1 + 0.12 * noise(p.x * 22, p.y * 22, p.z * 22))
      mix(c, 0x7d3f18, 0.8 * smoothstep(d, -0.045, -0.002) + 0.25 * smoothstep(0.03 - p.z, 0, 0.06))
      if (p.z > 0) for (const side of sides) mix(c, CHEEK, 0.9 * smoothstep(0.036 - Math.hypot((p.x - side * 0.078) / 1.15, p.y - 0.57), 0, 0.016))
    }])
    const outline = pipedOutline(0.026, 0.0175)
    s.add('paint', tube(outline, 0.0125, { loop: true, rings: outline.length, around: 6, shape: (t) => 1 + 0.1 * Math.sin(t * Math.PI * 2 * 23) }), ICING)
    const pipe = (points: [number, number][], r = 0.0115, rings = 16) =>
      s.add('paint', tube(points.map(([x, y]): Vec3 => [x, y, crust(x, y) + r * 0.35]), r, { rings, around: 6 }), ICING)

    // Zigzag cuffs across the arms and legs.
    const cuff = (x: number, y: number, dx: number, dy: number) => pipe(
      [-2, -1, 0, 1, 2].map((i): [number, number] => [x + dx * i * 0.0135 - dy * (i % 2 ? 0.011 : -0.011), y + dy * i * 0.0135 + dx * (i % 2 ? 0.011 : -0.011)]), 0.0095)
    cuff(0.2, 0.487, -0.35, 0.94)
    cuff(-0.205, 0.41, 0.13, 0.99)
    cuff(0.108, 0.118, 0.94, 0.35)
    cuff(-0.105, 0.115, 0.94, -0.35)

    const z = 0.066
    for (const side of sides) {
      const x = side * 0.052 - 0.004
      s.add('paint', geo.bead, ICING, [x, 0.618, z], [0.034, 0.039, 0.013])
      s.add('gloss', geo.bead, BLACK, [x, 0.617, z + 0.009], [0.024, 0.029, 0.014])
      s.add('gloss', geo.dot, [0xffffff, (c) => c.multiplyScalar(1.6)], [x - 0.007, 0.629, z + 0.021], [0.0088, 0.0092, 0.005])
      pipe([[x - side * 0.018, 0.669], [x + side * 0.004, 0.676], [x + side * 0.022, 0.668]], 0.0068, 6)
    }
    pipe([[-0.044, 0.575], [-0.027, 0.56], [-0.004, 0.554], [0.019, 0.56], [0.036, 0.575]], 0.0095, 12)

    // Sugar bow tie and candy buttons.
    for (const side of sides) {
      s.add('soft', ball(18, 12, (p) => {
        const wide = 0.45 + 0.55 * smoothstep(p.y, -1, 0.5)
        p.set(p.x * wide, p.y, p.z * wide * (1 + 0.12 * Math.cos(p.x * 9)))
      }), [RED, (c, p) => mix(c, 0x6d0f18, 0.5 * smoothstep(-p.y, 0.3, 1))], [side * 0.042, 0.468, 0.078], [0.036, 0.043, 0.02], [0, 0, -side * Math.PI / 2])
    }
    s.add('soft', geo.bead, 0xdd3340, [0, 0.468, 0.09], [0.018, 0.021, 0.017])
    for (const [y, color] of [[0.385, GREEN], [0.305, 0xd9242f], [0.228, 0xe9b52c]] as const) {
      s.add('paint', tube(hoop(0.029, 0.029, 0, 12), 0.0075, { loop: true, rings: 18, around: 5 }), ICING, [0, y, 0.069], 1, [Math.PI / 2, 0, 0])
      s.add('gloss', geo.bead, color, [0, y, 0.07], [0.027, 0.027, 0.021])
    }
  })
}

// ---------- assembly ----------

const BUILDERS: Record<Figure, (s: Sculptor, geo: FigureGeometries) => void> = { santa, elf, reindeer, snowman, gingerbread }

/**
 * Figures are toy-sized but larger than "life" so their silhouettes read on
 * the 12.9" iPad from across the table (1–2 m); a lone figure is about as
 * wide as its tile and roughly twice as tall.
 */
export const FIGURE_SCALE = 2.35

/** Origin at the feet, front towards +z both at rest and during hops. */
export function buildFigure(figure: Figure, geo: FigureGeometries, mats: Materials): THREE.Group {
  const sculptor = new Sculptor()
  BUILDERS[figure](sculptor, geo)
  const inner = sculptor.build(mats)
  inner.name = `figure-${figure}`
  inner.scale.setScalar(FIGURE_SCALE)
  // The reindeer is built in profile; a 3/4 turn keeps it narrow on crowded fields.
  if (figure === 'reindeer') inner.rotation.y = REINDEER_YAW
  const outer = new THREE.Group()
  outer.add(inner)
  outer.name = `figure-${figure}`
  return outer
}
