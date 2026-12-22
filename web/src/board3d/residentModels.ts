import * as THREE from 'three'
import { ball, hoop, tube, turned } from './figureKit'
import { clamp, lerp, Sewing, smoothstep, type Shade, type V3 } from './residentKit'
import { surface } from './villageKit'

/**
 * Bodies of the villagers in four builds. Feet at y = 0, hip at 0.15, shoulders
 * at (±0.088, 0.335), nothing above 0.763: poses, doors and tools rely on it.
 */

export type Build = 'elder' | 'stout' | 'woman' | 'child'

const SKIN = 0xf9c6a0
const BLUSH = 0xe5806c
const LEATHER = 0x4a2f22
const DARK = 0x1d1720
const WOOD = 0xc99257

const move = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z)
const blob = (x: number, y: number, z: number, rx: number, ry = rx, rz = rx, around = 8, rings = 5) => move(ball(around, rings).scale(rx, ry, rz), x, y, z)
const angleOf = (p: THREE.Vector3) => Math.atan2(p.x, p.z)

type Profile = [radius: number, y: number][]
const PLEATS = 7
/** Children wear quilted jackets. */
const quilting = (y: number) => Math.cos((y - 0.14) * 140)

const COATS: Record<Build, Profile> = {
  elder: [[0.112, 0.112], [0.134, 0.106], [0.138, 0.135], [0.128, 0.18], [0.11, 0.222], [0.1, 0.27], [0.084, 0.32], [0.05, 0.36]],
  stout: [[0.115, 0.112], [0.136, 0.106], [0.142, 0.14], [0.138, 0.185], [0.122, 0.225], [0.104, 0.27], [0.086, 0.32], [0.05, 0.36]],
  woman: [[0.125, 0.108], [0.146, 0.1], [0.143, 0.125], [0.121, 0.17], [0.097, 0.222], [0.093, 0.27], [0.08, 0.32], [0.045, 0.36]],
  child: [[0.1, 0.116], [0.122, 0.112], [0.132, 0.14], [0.13, 0.185], [0.121, 0.23], [0.106, 0.28], [0.086, 0.325], [0.05, 0.36]],
}
const BELT: Record<Build, number> = { elder: 0.218, stout: 0.226, woman: 0.228, child: 0 }

function radiusAt(profile: Profile, y: number): number {
  for (let i = 2; i < profile.length; i++) {
    const [r1, y1] = profile[i]!
    const [r0, y0] = profile[i - 1]!
    if (y <= y1) return lerp(r0, r1, clamp((y - y0) / (y1 - y0), 0, 1))
  }
  return profile.at(-1)![0]
}

/** Cloth that lies on the coat between two angles and heights. */
const patch = (profile: Profile, off: number, y0: number, y1: number, half: (v: number) => number, cols: number, rows: number) =>
  surface(cols, rows, (u, v, out) => {
    const y = lerp(y1, y0, v)
    const a = (u * 2 - 1) * half(v)
    const r = radiusAt(profile, y) + off * (1 - 0.55 * Math.abs(u * 2 - 1) ** 6)
    out.set(Math.sin(a) * r, y, Math.cos(a) * r)
  })

function coat(s: Sewing, build: Build) {
  const profile = COATS[build]
  const belt = BELT[build]
  const folds = build === 'child' ? 0 : build === 'woman' ? 0.075 : 0.045
  // Darker under the arms, the chin and the belt; folds deepen towards the hem.
  const shade: Shade = (p) => {
    const a = angleOf(p)
    const low = 1 - smoothstep(p.y, 0.11, 0.21)
    const arm = Math.abs(Math.sin(a)) ** 6 * smoothstep(p.y, 0.15, 0.25) * 0.42
    const chin = smoothstep(p.y, 0.27, 0.34) * 0.5
    const waist = belt ? 0.38 * Math.exp(-(((p.y - belt + 0.012) / 0.02) ** 2)) : 0.5 * (0.5 - 0.5 * quilting(p.y))
    return 1.12 - arm - chin - waist - low * 0.3 * (1 - Math.sin(a * PLEATS)) * (folds ? 1 : 0)
  }
  s.add(turned(profile, build === 'child' ? 16 : 21, build === 'child' ? 13 : 9, (p, a) => {
    const low = 1 - smoothstep(p.y, 0.1, 0.22)
    const k = 1 + folds * low * Math.sin(a * PLEATS) + (build === 'child' ? 0.055 * quilting(p.y) : 0)
    p.x *= k
    p.z *= k
  }), 'coat', shade)
  const hem = profile[1]!
  s.add(tube(hoop(hem[0] - 0.002, hem[0] - 0.002, (a) => hem[1] + 0.008 + 0.002 * Math.sin(a * PLEATS), 18), 0.0165, { loop: true, around: 5, rings: 21, shape: (t) => 1 + 0.09 * Math.sin(t * 74) }), 'trim', (p) => 0.78 + 0.22 * smoothstep(p.y, 0.095, 0.115))
  if (build === 'woman') {
    // Embroidered zigzag above the hem.
    s.add(surface(42, 1, (u, v, out) => {
      const a = u * Math.PI * 2
      const y = 0.134 + 0.007 * Math.sign(Math.sin(u * 42 * Math.PI + 1.5)) + (1 - v) * 0.01
      const r = radiusAt(profile, y) * (1 + folds * (1 - smoothstep(y, 0.1, 0.22)) * Math.sin(a * PLEATS)) + 0.0045
      out.set(Math.sin(a) * r, y, Math.cos(a) * r)
    }), 'wool')
  }
  if (belt) {
    const r = radiusAt(profile, belt) + 0.002
    s.add(tube(hoop(r, r, belt, 14), 0.012, { loop: true, around: 4, rings: 18, flat: [0.8, 1.3] }), LEATHER)
    s.add(move(new THREE.BoxGeometry(0.036, 0.034, 0.012), 0, belt, r + 0.009), 0xe0a93a)
    s.add(move(new THREE.BoxGeometry(0.018, 0.016, 0.014), 0, belt, r + 0.01), LEATHER)
  }
  // Placket with wooden toggles.
  for (const y of build === 'child' ? [0.165, 0.215, 0.265] : [0.15, 0.185, 0.268]) {
    s.add(blob(0.004, y, radiusAt(profile, y) + 0.003, 0.011, 0.009, 0.008, 6, 4), WOOD)
  }
  if (build === 'stout' || build === 'woman') {
    const cloth: Shade = (p) => 1 - 0.13 * Math.abs(Math.sin(angleOf(p) * 9)) * (1 - smoothstep(p.y, 0.12, 0.2)) - 0.1 * smoothstep(p.y, 0.29, 0.33)
    s.add(patch(profile, 0.017, 0.112, belt - 0.004, (v) => 0.72 + 0.12 * v, 10, 3), 'apron', cloth)
    s.add(patch(profile, 0.013, belt + 0.004, 0.318, (v) => 0.42 + 0.16 * v, 6, 2), 'apron', cloth)
  }
}

function scarf(s: Sewing, build: Build) {
  const child = build === 'child'
  const wraps: Shade = (p) => 0.92 + 0.2 * Math.sin(angleOf(p) * 8 + p.y * 160)
  s.add(tube(hoop(0.066, 0.064, (a) => 0.352 + 0.006 * Math.sin(a * 2 + 0.6), 14), child ? 0.031 : 0.027, { loop: true, around: 6, rings: 16, flat: [1, 0.9] }), 'wool', wraps)
  // One end hangs down: at the front, on children over the back.
  const end: V3[] = child
    ? [[0.03, 0.355, -0.075], [0.045, 0.31, -0.118], [0.05, 0.25, -0.14], [0.046, 0.195, -0.152]]
    : [[0.045, 0.35, 0.062], [0.056, 0.31, 0.088], [0.058, 0.265, 0.098], [0.056, 0.236, 0.106]]
  s.add(tube(end, [0.022, 0.026, 0.026, 0.028], { around: 6, rings: 5, side: [0, 0, 1], flat: [0.38, 1], cap: 0.3 }), 'wool', (p) => (Math.sin(p.y * 190) > 0.1 ? 1 : 0.72))
}

function face(s: Sewing, build: Build) {
  const old = build === 'elder' || build === 'stout'
  const glow: Shade = (p) => 1.02 - 0.3 * smoothstep(p.y, 0.475, 0.51) - 0.25 * (1 - smoothstep(p.y, 0.36, 0.395))
  s.add(blob(0, 0.437, 0, 0.099, 0.089, 0.092, 16, 10), SKIN, glow)
  s.add(blob(0, 0.436, old ? 0.099 : 0.094, old ? 0.025 : 0.017, old ? 0.022 : 0.015, 0.02, 10, 6), old ? 0xe89478 : 0xeea083)
  for (const m of [-1, 1]) {
    s.add(blob(m * 0.036, 0.457, 0.0815, 0.0125, 0.0165, 0.009, 8, 5), DARK)
    s.add(blob(m * 0.036 + 0.004, 0.463, 0.09, 0.0042, 0.0046, 0.003, 5, 3), 0xffffff)
    s.add(blob(m * 0.06, 0.428, 0.0665, 0.021, 0.0165, 0.01, 7, 4), BLUSH)
    s.add(tube([[m * 0.018, 0.484, 0.086], [m * 0.036, 0.489, 0.083], [m * 0.053, 0.481, 0.074]], old ? [0.006, 0.0085, 0.005] : [0.003, 0.0045, 0.003], { around: 4, rings: 2 }), 'hair', () => 0.9)
    // Pointed ears with a rosy hollow.
    const ear = ball(7, 5, (p) => {
      const t = Math.max(0, p.x)
      p.set(p.x * (1 + 0.9 * t), p.y * (1 - 0.65 * t) + 0.35 * t * t, p.z * (1 - 0.4 * t))
    }).scale((build === 'child' ? 0.022 : 0.028) * m, 0.029, 0.014)
    if (m < 0) flip(ear)
    s.add(ear.translate(m * 0.1, 0.438, 0.002), SKIN, (p) => (p.z > 0.01 ? 0.84 : 1))
  }
  // Hair at the nape and temples.
  s.add(blob(0, 0.436, -0.014, 0.103, 0.09, 0.09, 12, 7), 'hair', (p) => 0.78 + 0.22 * Math.sin(p.x * 260))
  if (!old) {
    s.add(tube([[-0.024, 0.414, 0.085], [0, 0.406, 0.089], [0.024, 0.414, 0.085]], [0.003, 0.0045, 0.003], { around: 5, rings: 4 }), 0x8e3a35)
  }
}

/** Mirrored geometry needs its triangles turned round. */
function flip(g: THREE.BufferGeometry) {
  const i = g.index!
  for (let k = 0; k < i.count; k += 3) {
    const a = i.getX(k)
    i.setX(k, i.getX(k + 2))
    i.setX(k + 2, a)
  }
  g.computeVertexNormals()
}

function beard(s: Sewing, long: boolean) {
  const strands: Shade = (p) => 0.94 + 0.2 * Math.sin(p.x * 230 + p.y * 30) - 0.3 * smoothstep(p.y, 0.37, 0.41)
  const g = ball(14, 9, (p) => {
    const down = Math.max(0, -p.y)
    p.x *= (1 - (long ? 0.62 : 0.2) * down ** 1.5) * (1 + 0.05 * Math.sin(p.y * 7))
    p.z *= 1 + 0.12 * Math.cos(p.x * 16)
  })
  s.add(move(g.scale(0.088, long ? 0.096 : 0.07, 0.048).rotateX(-0.22), 0, long ? 0.352 : 0.374, 0.064), 'hair', strands)
  for (const m of [-1, 1]) {
    s.add(tube([[m * 0.004, 0.415, 0.107], [m * 0.03, 0.409, 0.106], [m * 0.056, 0.414, 0.092], [m * 0.072, 0.427, 0.076]], [0.013, 0.0165, 0.012, 0.004], { around: 6, rings: 5 }), 'hair', (p) => 1.14 - 0.3 * (1 - smoothstep(p.y, 0.398, 0.415)))
  }
}

function braids(s: Sewing) {
  for (const m of [-1, 1]) {
    s.add(tube([[m * 0.088, 0.42, 0.03], [m * 0.098, 0.375, 0.056], [m * 0.082, 0.32, 0.092], [m * 0.07, 0.262, 0.104]], [0.017, 0.021, 0.019, 0.014], { around: 6, rings: 12, shape: (t) => 0.82 + 0.3 * Math.abs(Math.sin(t * 14)) }), 'hair', (p) => 0.66 + 0.42 * Math.abs(Math.sin(p.y * 90)))
    s.add(blob(m * 0.069, 0.258, 0.105, 0.017, 0.009, 0.017, 7, 4), 'wool')
    s.add(blob(m * 0.068, 0.24, 0.106, 0.013, 0.018, 0.013, 7, 5), 'hair')
    // Parted fringe under the brim.
    s.add(tube([[0, 0.505, 0.082], [m * 0.036, 0.498, 0.086], [m * 0.074, 0.474, 0.064], [m * 0.094, 0.44, 0.03]], [0.008, 0.013, 0.013, 0.01], { around: 5, rings: 5 }), 'hair', () => 0.94)
  }
}

/** Fluffy roll around the head; lies higher on the forehead than in the neck. */
const brim = (s: Sewing, size: number, color: 'trim' | 'hat') =>
  s.add(tube(hoop(0.087, 0.085, (a) => 0.491 + 0.021 * Math.cos(a), 14), size, { loop: true, around: 6, rings: color === 'trim' ? 18 : 22, shape: (t, a) => 1 + (color === 'trim' ? 0.07 * Math.sin(t * 69 + a) : 0.08 * Math.cos(t * Math.PI * 22)) }), color, (p) => 0.8 + 0.22 * smoothstep(p.y - 0.25 * p.z, 0.468, 0.5))

const pompom = (s: Sewing, x: number, y: number, z: number, r: number) =>
  s.add(ball(9, 6, (p) => p.multiplyScalar(1 + 0.09 * Math.sin(p.x * 9 + p.y * 7) * Math.cos(p.z * 8))).scale(r, r, r).translate(x, y, z), 'trim', (p) => 0.84 + 0.18 * smoothstep(p.y, y - r, y + r * 0.4))

/** Pointed felt hat: slumps in folds and hangs over at the tip. */
function pointedHat(s: Sewing, path: V3[], radii: number[]) {
  const folds = (t: number) => Math.sin(t * 24) * smoothstep(t, 0.12, 0.4)
  s.add(tube(path, radii, { around: 12, rings: 13, cap: 0.2, shape: (t, a) => 1 + 0.1 * folds(t + 0.02 * Math.sin(a)) }), 'hat', (p) => 1.02 - 0.22 * (1 - smoothstep(p.y, 0.5, 0.535)) + 0.24 * Math.sin((p.y - 0.47) * 88))
}

/** Knitted cap with ribs, a stripe and a bobble. */
function knittedCap(s: Sewing, height: number, bobble: number) {
  const band = (color: 'hat' | 'wool', from: number, to: number, rows: number) =>
    s.add(turned(Array.from({ length: 5 }, (_, i): [number, number] => {
      const v = lerp(from, to, i / 4)
      return [0.094 * Math.sqrt(Math.max(0, 1 - v ** 2.6)), 0.497 + v * height]
    }), 22, rows, (p, a) => {
      const k = 1 + 0.035 * Math.cos(a * 11)
      p.set(p.x * k, p.y + 0.14 * p.z, p.z * k - 0.004)
    }), color, (p) => 0.94 + 0.2 * Math.cos(angleOf(p) * 11) - 0.35 * (1 - smoothstep(p.y, 0.5, 0.53)))
  band('hat', 0, 0.36, 1)
  band('wool', 0.36, 0.62, 1)
  band('hat', 0.62, 1, 3)
  pompom(s, 0, 0.497 + height + bobble * 0.55, -0.006, bobble)
}

/** Simple closed shape inside the bodies; only it throws their shadows. Also stands in for the arms. */
export const casterGeometry = () => turned([[0.001, 0.1], [0.132, 0.105], [0.09, 0.25], [0.06, 0.35], [0.094, 0.43], [0.09, 0.5], [0.05, 0.6], [0.001, 0.69]], 7, 6)

export function bodyGeometry(build: Build): THREE.BufferGeometry {
  const s = new Sewing()
  coat(s, build)
  scarf(s, build)
  // Faces look up a little: the table sees them from above.
  s.within([0, 0.36, -0.01], -0.14, build === 'child' ? 1.12 : 1.02, () => {
    face(s, build)
    if (build === 'elder') {
      beard(s, true)
      brim(s, 0.0225, 'trim')
      pointedHat(s, [[0, 0.488, -0.004], [0, 0.55, -0.01], [0.008, 0.615, -0.022], [0.04, 0.672, -0.036], [0.088, 0.675, -0.042], [0.116, 0.635, -0.04]], [0.087, 0.08, 0.06, 0.042, 0.028, 0.016])
      pompom(s, 0.121, 0.61, -0.039, 0.03)
    } else if (build === 'stout') {
      beard(s, false)
      brim(s, 0.024, 'hat')
      knittedCap(s, 0.105, 0.036)
    } else if (build === 'woman') {
      braids(s)
      brim(s, 0.021, 'trim')
      pointedHat(s, [[0, 0.488, -0.004], [0, 0.545, -0.012], [-0.004, 0.61, -0.03], [-0.016, 0.67, -0.058], [-0.03, 0.705, -0.092]], [0.087, 0.075, 0.05, 0.03, 0.016])
      pompom(s, -0.034, 0.712, -0.108, 0.026)
    } else {
      brim(s, 0.021, 'hat')
      knittedCap(s, 0.085, 0.042)
      // Ear flaps with cords.
      for (const m of [-1, 1]) {
        s.add(blob(m * 0.1, 0.448, -0.006, 0.013, 0.05, 0.036, 8, 6), 'hat', (p) => 0.82 + 0.2 * smoothstep(p.y, 0.4, 0.46))
        s.add(tube([[m * 0.107, 0.408, 0], [m * 0.112, 0.37, 0.022], [m * 0.108, 0.335, 0.034]], 0.0055, { around: 5, rings: 4 }), 'wool')
        s.add(blob(m * 0.107, 0.328, 0.036, 0.013, 0.013, 0.013, 6, 4), 'trim')
      }
    }
  })
  return s.build()
}

/** Hangs down from the shoulder at the origin; the palm is at y = -0.135. */
export function armGeometry(): THREE.BufferGeometry {
  const s = new Sewing()
  s.add(tube([[0, 0.004, 0], [0, -0.035, -0.003], [0, -0.07, 0], [0, -0.1, 0.002]], [0.034, 0.036, 0.034, 0.037], { around: 8, rings: 6, cap: 0.7, shape: (t) => 1 + 0.03 * Math.sin(t * 19) }), 'coat', (p) => 0.98 + 0.07 * Math.sin(p.y * 170))
  s.add(tube(hoop(0.029, 0.029, -0.104, 10), 0.0125, { loop: true, around: 5, rings: 10 }), 'trim', (p) => 0.84 + 0.16 * smoothstep(p.y, -0.115, -0.1))
  s.add(blob(0, -0.137, 0.002, 0.029, 0.035, 0.033, 8, 6), 'wool', (p) => 0.86 + 0.14 * smoothstep(p.z, -0.03, 0.02))
  s.add(blob(0, -0.127, 0.032, 0.012, 0.019, 0.013, 6, 4), 'wool')
  return s.build()
}

/** Hangs down from the hip at the origin; the sole is at y = -0.152. */
export function legGeometry(): THREE.BufferGeometry {
  const s = new Sewing()
  const boot = 0x5b3926
  s.add(tube([[0, 0, 0], [0, -0.09, 0]], 0.034, { around: 7, rings: 1, cap: 0.4 }), 0x453d42)
  s.add(tube(hoop(0.031, 0.031, -0.078, 10), 0.012, { loop: true, around: 5, rings: 9 }), 0xd9cdbb)
  s.add(tube([[0, -0.08, 0], [0, -0.13, 0]], [0.036, 0.038], { around: 8, rings: 1, cap: 0.3 }), boot)
  // Round toe, slightly turned up.
  s.add(ball(10, 6, (p) => {
    p.y = Math.max(p.y, -0.72) + (p.z > 0 ? 0.28 * p.z * p.z : 0)
  }).scale(0.041, 0.034, 0.064).translate(0, -0.121, 0.022), boot, (p) => 0.75 + 0.4 * smoothstep(p.y, -0.145, -0.105))
  s.add(turned([[0.001, -0.152], [0.034, -0.152], [0.037, -0.143], [0.001, -0.141]], 10, 3).scale(1, 1, 1.55).translate(0, 0, 0.022), 0x3a261c)
  return s.build()
}
