import * as THREE from 'three'
import { ball, curls, hoop, join, locks, mix, noise, patches, solid, tube, type Lock, type Paint, type Sculptor, type Vec3 } from './figureKit'
import { bell, brows, CREAM, eyes, GOLD_THREAD, felt, head, pile, RED, sides, skull, smile, stitches, type FigureGeometries } from './figureDetails'

const { smoothstep } = THREE.MathUtils

/** The reindeer is built in profile; a 3/4 turn keeps it narrow on crowded fields. */
export const REINDEER_YAW = -0.6

const BROWN = 0xa4683a
const DARK = 0x5b341d
const PALE = 0xf0d9b4

// ---------- body volume ----------

type Bone = [Vec3, Vec3, number, number]

function bone(x: number, y: number, z: number, [a, b, ra, rb]: Bone): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
  const px = x - a[0], py = y - a[1], pz = z - a[2]
  const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)))
  return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - ra - (rb - ra) * t
}

const melt = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k / 4
}

const TRUNK: Bone[] = [
  [[-0.185, 0.355, 0], [-0.06, 0.352, 0], 0.112, 0.1], // rump, tucked flank
  [[-0.06, 0.352, 0], [0.085, 0.35, 0], 0.1, 0.116], // ribs
  [[0.085, 0.36, 0], [0.15, 0.415, 0], 0.112, 0.092], // chest and withers
  [[0.14, 0.41, 0], [0.18, 0.55, -0.006], 0.09, 0.076], // neck
]
/** Each leg: thigh or shoulder, shin, cannon; the joints between them stand out a little. */
const LEGS: Vec3[][] = [
  ...sides.map((side): Vec3[] => [[-0.165, 0.335, side * 0.056], [-0.118, 0.222, side * 0.075], [-0.198, 0.148, side * 0.074], [-0.178, 0.05, side * 0.076]]),
  [[0.1, 0.35, 0.056], [0.112, 0.24, 0.074], [0.124, 0.148, 0.073], [0.126, 0.05, 0.074]],
  // This one is lifted mid-step.
  [[0.11, 0.345, -0.052], [0.198, 0.275, -0.074], [0.232, 0.212, -0.077], [0.188, 0.142, -0.077]],
]
const LEG_BONES = LEGS.map((p, i): Bone[] => {
  const hind = i < 2
  return [
    [p[0]!, p[1]!, hind ? 0.09 : 0.074, hind ? 0.044 : 0.041],
    [p[1]!, p[2]!, 0.042, 0.027],
    [p[2]!, p[3]!, 0.026, 0.025],
    [p[2]!, [p[2]![0] + (hind ? -0.006 : 0.004), p[2]![1] + 0.012, p[2]![2]], 0.031, 0.026],
    [p[3]!, [p[3]![0], p[3]![1] + 0.01, p[3]![2]], 0.033, 0.028],
  ]
})

/** Balls around the legs, so far away points can skip them. */
const LEG_BOUNDS = LEG_BONES.map((bones) => {
  const box = new THREE.Box3()
  for (const [a, b, ra, rb] of bones) {
    box.expandByPoint(new THREE.Vector3(...a).addScalar(ra)).expandByPoint(new THREE.Vector3(...a).addScalar(-ra))
    box.expandByPoint(new THREE.Vector3(...b).addScalar(rb)).expandByPoint(new THREE.Vector3(...b).addScalar(-rb))
  }
  const ball = box.getBoundingSphere(new THREE.Sphere())
  return [ball.center.x, ball.center.y, ball.center.z, ball.radius + 0.01] as const
})

function hideShape(x: number, y: number, z: number): number {
  const trunk = TRUNK.reduce((d, b) => melt(d, bone(x, y, z * 1.04, b), 0.05), 1)
  // Muscle lines: a groove behind the shoulder and in front of the thigh.
  let body = trunk + 0.008 * Math.exp(-(((x - 0.045 + (y - 0.35) * 0.35) / 0.018) ** 2)) + 0.009 * Math.exp(-(((x + 0.082 - (y - 0.35) * 0.3) / 0.02) ** 2))
  for (const [i, leg] of LEG_BONES.entries()) {
    const [cx, cy, cz, reach] = LEG_BOUNDS[i]!
    if (Math.hypot(x - cx, y - cy, z - cz) - reach > body + 0.034) continue
    const d = leg.reduce((m, b) => melt(m, bone(x, y, z, b), 0.022), 1)
    body = melt(body, d, 0.034)
  }
  return body - 0.0022 * noise(x * 24 + y * 14, y * 34 - x * 20, z * 50)
}

function onHide(p: THREE.Vector3): THREE.Vector3 {
  const n = new THREE.Vector3()
  const e = 0.003
  for (let i = 0; i < 4; i++) {
    n.set(
      hideShape(p.x + e, p.y, p.z) - hideShape(p.x - e, p.y, p.z),
      hideShape(p.x, p.y + e, p.z) - hideShape(p.x, p.y - e, p.z),
      hideShape(p.x, p.y, p.z + e) - hideShape(p.x, p.y, p.z - e)).normalize()
    if (i < 3) p.addScaledVector(n, -hideShape(p.x, p.y, p.z))
  }
  return n
}

export function reindeer(s: Sculptor, geo: FigureGeometries) {
  const LIFTED = LEGS[3]!
  s.add('hide', solid(hideShape, [-0.33, 0.01, -0.16], [0.29, 0.66, 0.16], 0.0175), [BROWN, (c, p) => {
    c.multiplyScalar(1 + 0.13 * noise(p.x * 20, p.y * 34, p.z * 34))
    // Dark back stripe and neck, creamy belly and rump, dark shins, pale fetlocks.
    mix(c, DARK, 0.75 * smoothstep(p.y, 0.405, 0.445) * smoothstep(0.066 - Math.abs(p.z), 0, 0.04) * smoothstep(0.15 - p.x, 0, 0.06))
    const lifted = p.z < 0 && p.x > 0.15 && p.y < 0.3
    mix(c, PALE, 0.95 * smoothstep(0.298 - p.y - 0.25 * Math.abs(p.z), 0, 0.045) * smoothstep(0.075 - Math.abs(p.z), 0, 0.03) * smoothstep(p.y, 0.2, 0.24))
    mix(c, PALE, 0.9 * smoothstep(-0.245 - p.x, 0, 0.035) * smoothstep(p.y, 0.27, 0.33))
    const knee = lifted ? LIFTED[2]![1] : 0.15
    mix(c, DARK, 0.85 * smoothstep(knee + 0.03 - p.y, 0, 0.05))
    const ankle = lifted ? LIFTED[3]![1] + 0.022 : 0.074
    mix(c, PALE, 0.95 * smoothstep(ankle - p.y, 0, 0.01))
  }])

  // Pale spots over back and flanks: they read from the raised camera even when the figure is small.
  const spots = Array.from({ length: 30 }, (_, i) => {
    // Three loose rows per flank, each shifted by half a step.
    const row = i % 3, x = -0.245 + 0.054 * Math.floor(i / 6) + 0.018 * row + 0.008 * Math.sin(i * 5)
    const turn = (i % 6 < 3 ? 1 : -1) * (0.5 + 0.38 * row + 0.06 * Math.sin(i * 3))
    return { at: [x, 0.352 + 0.12 * Math.cos(turn), 0.12 * Math.sin(turn)] as Vec3, r: 0.0125 - 0.0018 * row + 0.002 * Math.sin(i * 7) }
  })
  s.add('hide', patches(spots, 0.0022, onHide), PALE)

  LEGS.forEach((leg, i) => {
    const [x, y, z] = leg[3]!
    s.within([x + 0.004, y - 0.016, z], [0, 0, i === 3 ? -0.45 : 0], 1, () => {
      for (const toe of sides) {
        s.add('gloss', tube([[-0.008, 0.02, toe * 0.014], [0.002, -0.004, toe * 0.018], [0.013, -0.02, toe * 0.0165]], [0.024, 0.0275, 0.021], { rings: 3, around: 9, cap: 0.6 }), 0x2e1d17)
      }
      // Feathering over the hoof.
      s.add('fur', locks(Array.from({ length: 8 }, (_, k): Lock => {
        const a = k / 8 * Math.PI * 2
        const out: Vec3 = [Math.sin(a), 0.1, Math.cos(a)]
        return { at: [out[0] * 0.026 - 0.003, 0.026, out[2] * 0.028], out, to: [out[0] * 0.45, -1, out[2] * 0.45], length: 0.024, width: 0.0125 }
      })), pile(0xf6e6c8, 0xb08a62))
    })
  })

  s.within([-0.292, 0.425, 0], [0, 0, 0.5], 1, () =>
    s.add('fur', ball(18, 13, (p) => p.multiplyScalar(0.78 + 0.36 * curls(p.x * 2.4 + 30, p.y * 2 + 34, p.z * 2.4 + 30))), [0xfff6e4, (c, p) => {
      mix(c, 0xc09a70, 2 * (1 - p.length()))
      mix(c, BROWN, 0.9 * smoothstep(p.x + p.y * 0.4, 0.1, 0.7))
    }], [0, 0, 0], [0.036, 0.058, 0.042]))
  // Woolly chest that spills out below the collar.
  const curly: Paint = [0xfff3dc, (c, p) => mix(c, 0xc09a70, 2.2 * (1.0 - p.length()))]
  s.add('fur', ball(26, 17, (p) => p.multiplyScalar(0.76 + 0.4 * curls(p.x * 2.6 + 30, p.y * 2 + 30, p.z * 2.6 + 30))), curly, [0.19, 0.372, 0], [0.078, 0.098, 0.09], [0, 0, 0.35])
  s.within([0.172, 0.455, 0], [0, 0, -0.3], 1, () => {
    s.add('felt', tube(hoop(0.099, 0.097), 0.023, { loop: true, rings: 34, around: 9, flat: [1, 0.7] }), felt(RED, 25))
    for (const y of [-0.014, 0.014]) stitches(s, hoop(0.1165, 0.1145, y), 30, 0.013, GOLD_THREAD, [0, 0, 0], true)
    for (const i of [-1.6, -0.8, 0.8, 1.6]) {
      const a = Math.PI / 2 - REINDEER_YAW * -0.55 + i * 0.42
      bell(s, geo, [Math.sin(a) * 0.122, -0.002, Math.cos(a) * 0.122], 0.015)
    }
    bell(s, geo, [0.116, -0.036, 0.07], 0.04)
  })

  s.core(-0.02, 0.352, 0, 0.09)
  // The head turns back towards the table and tilts a little.
  head(s, [0.182, 0.585, -0.012], 0.147, -REINDEER_YAW, 0.1, () => {
    s.core(0, 0, 0, 0.98)
    const [shape, blush] = skull(BROWN, 0.8, (p) => {
      p.x *= 1 - 0.1 * smoothstep(p.y, 0.1, 1)
      p.multiplyScalar(1 + 0.02 * noise(p.x * 5, p.y * 12, p.z * 5))
    })
    s.add('hide', shape, [BROWN, (c, p, u, v) => {
      ;(blush as Exclude<Paint, number>)[1](c, p, u, v)
      // Dark blaze over the forehead, lighter rings around the eyes, pale throat.
      mix(c, DARK, 0.7 * smoothstep(0.3 - Math.abs(p.x), 0, 0.2) * smoothstep(p.y, 0.3, 0.75))
      if (p.z > 0) for (const side of sides) mix(c, 0xdba878, 0.65 * smoothstep(0.33 - Math.hypot(p.x - side * 0.42, (p.y - 0.17) * 0.85), 0, 0.12))
      mix(c, PALE, 0.7 * smoothstep(-p.y, 0.62, 0.9))
    }])
    s.add('hide', tube([[0, -0.22, 0.6], [0, -0.33, 0.95], [0, -0.36, 1.06]], [0.56, 0.47, 0.42], { rings: 7, around: 24, flat: [0.78, 1.1], side: [0, 1, 0] }),
      [CREAM, (c, p) => mix(c, BROWN, smoothstep(p.y, -0.04, 0.1))])
    eyes(s, geo, 0.42, 0.17, 0.89, 1.12)
    brows(s, DARK, 0.46, 0.055)
    s.add('gloss', ball(20, 13), 0xe01c2a, [0, -0.12, 1.42], [0.3, 0.25, 0.24])
    s.add('gloss', geo.dot, [0xffffff, (c) => c.multiplyScalar(1.5)], [-0.1, 0.02, 1.61], [0.065, 0.045, 0.03], [-0.5, -0.3, 0.3])
    s.add('gloss', smile(0.24, -0.5, 1.47, 0.1, 0.036), 0x3a1d14)
    for (const side of sides) {
      s.add('hide', tube([[side * 0.8, 0.42, -0.05], [side * 1.2, 0.5, 0], [side * 1.58, 0.44, 0.04], [side * 1.82, 0.32, 0.05]], [0.15, 0.27, 0.2, 0.03], { rings: 11, around: 14, flat: [0.45, 1] }),
        [BROWN, (c, p, u) => {
          mix(c, 0xf0b196, Math.min(u, 1 - u) < 0.15 && Math.abs(p.x) > 0.95 ? 0.85 : 0)
          mix(c, DARK, 0.7 * smoothstep(Math.abs(p.x), 1.6, 1.85))
        }])
      const horn: Paint = [0xf0dcb4, (c, p) => {
        mix(c, 0x8a6038, 1 - smoothstep(p.y, 0.85, 1.6))
        c.multiplyScalar(1 + 0.2 * noise(p.x * 14, p.y * 4, p.z * 14))
      }]
      const beam = (points: Vec3[], radii: number[], rings = 9) => tube(points, radii, { rings, around: 7, shape: (t, a) => 1 + 0.09 * Math.cos(a * 3 + t * 5) })
      s.add('wood', join([
        beam([[side * 0.4, 0.8, -0.05], [side * 0.62, 1.2, -0.12], [side * 0.98, 1.6, -0.1], [side * 1.02, 2.05, 0]], [0.15, 0.125, 0.105, 0.045], 12),
        beam([[side * 0.58, 1.12, -0.1], [side * 0.5, 1.4, 0.08], [side * 0.42, 1.68, 0.14]], [0.1, 0.09, 0.035]),
        beam([[side * 0.86, 1.46, -0.1], [side * 1.2, 1.58, 0], [side * 1.4, 1.86, 0.06]], [0.09, 0.085, 0.035]),
        beam([[side * 1.0, 1.72, -0.07], [side * 0.86, 1.92, 0.02], [side * 0.8, 2.08, 0.06]], [0.08, 0.065, 0.03], 6),
        tube(hoop(0.15, 0.15, 0, 12), 0.05, { loop: true, rings: 18, around: 5, shape: (t) => 1 + 0.25 * Math.sin(t * Math.PI * 14) }).rotateZ(-side * 0.45).translate(side * 0.45, 0.92, -0.07),
      ]), horn)
    }
    // Forelock.
    s.add('hair', join([-0.3, -0.12, 0.08, 0.27].map((x, i) =>
      tube([[x * 0.4, 0.92, 0.12], [x * 0.8, 1.03, 0.4], [x * 1.25, 0.84 - 0.04 * (i % 2), 0.72]], [0.1, 0.13, 0.02], { rings: 7, around: 8, shape: (t, a) => 1 + 0.12 * Math.cos(a * 3 + t * 5) }))),
    [DARK, (c, _p, _u, v) => mix(c, 0x8a5530, 0.6 * v)])
  })
}
