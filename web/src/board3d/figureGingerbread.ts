import * as THREE from 'three'
import { ball, hoop, mix, noise, patches, scatter, solid, tube, type Sculptor, type Vec3 } from './figureKit'
import { beads, BLACK, CHEEK, GREEN, RED, sides, type FigureGeometries } from './figureDetails'

const { smoothstep } = THREE.MathUtils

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
  // Hand-cut: the edge is never quite even.
  return melt(melt(melt(torso, legs, 0.05), arms, 0.06), face, 0.045) + 0.0028 * noise(x * 17, y * 17, 3)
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

export function gingerbread(s: Sculptor, geo: FigureGeometries) {
  const ICING = 0xfffaf0
  // Leaning back a little shows the decorated face to the table.
  s.within([0, 0, 0], [-0.12, 0, 0], 1, () => {
    /** Risen, slightly blistered crust. */
    const blister = (x: number, y: number, z: number) => 0.0032 * noise(x * 24, y * 24, z * 24) + 0.0022 * noise(x * 52, y * 52, z * 52)
    s.add('dough', solid((x, y, z) => {
      const d = dough(x, y)
      const qx = d + DOUGH_EDGE, qz = Math.abs(z) - doughHeight(d) + DOUGH_EDGE
      return Math.min(Math.max(qx, qz), 0) + Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - DOUGH_EDGE - blister(x, y, z)
    }, [-0.34, -0.02, -0.09], [0.34, 0.77, 0.09], 0.0185), [0xd98d49, (c, p) => {
      const d = dough(p.x, p.y)
      c.multiplyScalar(1 + 0.16 * noise(p.x * 16, p.y * 16, p.z * 16) + 28 * blister(p.x, p.y, p.z))
      // Golden middle, toasted towards the edge, darkest at the rim and underneath.
      mix(c, 0xa65a22, 0.55 * smoothstep(d + 0.012 * noise(p.x * 20, p.y * 20, 1), -0.075, -0.03))
      mix(c, 0x6a3212, 0.92 * smoothstep(d + 0.006 * noise(p.x * 30, p.y * 30, 5), -0.028, -0.002) + 0.3 * smoothstep(0.03 - p.z, 0, 0.06))
      if (p.z > 0) for (const side of sides) mix(c, CHEEK, 0.9 * smoothstep(0.036 - Math.hypot((p.x - side * 0.078) / 1.15, p.y - 0.57), 0, 0.016))
    }])
    // Pores burst open in the oven.
    const pores = scatter(150, 5).map(([u, v], i) => ({ x: -0.3 + 0.6 * u, y: 0.03 + 0.68 * v, r: 0.0026 + 0.0032 * ((i * 13) % 7) / 6 }))
      .filter(({ x, y }) => dough(x, y) < -0.046 && Math.hypot(x, y - 0.61) > 0.1 && (Math.abs(x) > 0.042 || y < 0.19 || y > 0.5))
    s.add('dough', patches(pores.map(({ x, y, r }) => ({ at: [x, y, 0], r })), 0.0016, (p) => {
      p.z = crust(p.x, p.y) + blister(p.x, p.y, 0.06)
      return new THREE.Vector3(0, 0, 1)
    }), [0x7a3d17, (c, _p, _u, v) => mix(c, 0xb56a31, 0.75 * v)])

    // Piped icing: the nozzle leaves small ripples.
    const outline = pipedOutline(0.026, 0.0165)
    s.add('icing', tube(outline, 0.0128, { loop: true, rings: Math.round(outline.length * 1.25), around: 6, shape: (t, a) => 1 + 0.1 * Math.sin(t * Math.PI * 2 * 23) + 0.1 * Math.sin(t * Math.PI * 2 * 62 + a) }), ICING)
    const pipe = (points: [number, number][], r = 0.0115, rings = 16) =>
      s.add('icing', tube(points.map(([x, y]): Vec3 => [x, y, crust(x, y) + r * 0.35]), r, { rings, around: 6, shape: (t, a) => 1 + 0.07 * Math.sin(t * rings * 1.6 + a) }), ICING)

    // Zigzag cuffs across the arms and legs.
    const cuff = (x: number, y: number, dx: number, dy: number) => pipe(
      [-2, -1, 0, 1, 2].map((i): [number, number] => [x + dx * i * 0.0135 - dy * (i % 2 ? 0.011 : -0.011), y + dy * i * 0.0135 + dx * (i % 2 ? 0.011 : -0.011)]), 0.0095)
    cuff(0.2, 0.487, -0.35, 0.94)
    cuff(-0.205, 0.41, 0.13, 0.99)
    cuff(0.108, 0.118, 0.94, 0.35)
    cuff(-0.105, 0.115, 0.94, -0.35)
    // Sugar pearls next to the cuffs.
    const pearls: [number, number, number][] = [[0.17, 0.452, 0], [0.163, 0.474, 1], [0.156, 0.496, 2], [-0.166, 0.392, 0], [-0.168, 0.415, 1], [-0.17, 0.438, 2],
      [0.066, 0.152, 0], [0.09, 0.161, 1], [0.114, 0.169, 2], [-0.066, 0.152, 0], [-0.09, 0.161, 1], [-0.114, 0.169, 2]]
    for (const [k, color] of [0xe5303c, 0xffd35a, 0x3fae55].entries()) {
      beads(s, 'gloss', geo.dot, color, pearls.filter((p) => p[2] === k).map(([x, y]): [Vec3, number] => [[x, y, crust(x, y) + 0.003], 0.0078]))
    }

    const z = 0.066
    for (const side of sides) {
      const x = side * 0.052 - 0.004
      s.add('icing', geo.bead, ICING, [x, 0.618, z], [0.036, 0.041, 0.013])
      s.add('gloss', geo.bead, BLACK, [x, 0.617, z + 0.009], [0.025, 0.03, 0.014])
      s.add('gloss', geo.dot, [0xffffff, (c) => c.multiplyScalar(1.6)], [x - 0.007, 0.629, z + 0.021], [0.0088, 0.0092, 0.005])
      s.add('gloss', geo.dot, 0xdfe8ff, [x + 0.008, 0.606, z + 0.021], 0.004)
      pipe([[x - side * 0.018, 0.669], [x + side * 0.004, 0.676], [x + side * 0.022, 0.668]], 0.0068, 6)
    }
    pipe([[-0.044, 0.575], [-0.027, 0.56], [-0.004, 0.554], [0.019, 0.56], [0.036, 0.575]], 0.0095, 12)

    // Bow tie with pinched folds, and candy buttons.
    for (const side of sides) {
      s.add('felt', ball(24, 12, (p) => {
        const wide = 0.42 + 0.6 * smoothstep(p.y, -1, 0.5)
        p.set(p.x * wide, p.y, p.z * wide * (1 + 0.28 * Math.cos(p.x * 11)))
      }), [RED, (c, p) => mix(c, 0x6d0f18, 0.6 * smoothstep(-p.y, 0.3, 1) + 0.35 * smoothstep(-Math.cos(p.x * 20), 0, 1) * smoothstep(0.6 - p.y, 0, 0.8))], [side * 0.043, 0.468, 0.08], [0.038, 0.045, 0.021], [0, 0, -side * Math.PI / 2])
    }
    s.add('felt', geo.bead, 0xe23a47, [0, 0.468, 0.092], [0.018, 0.022, 0.018])
    for (const [y, color] of [[0.385, GREEN], [0.305, 0xe22b38], [0.228, 0xf2bd34]] as const) {
      s.add('icing', tube(hoop(0.029, 0.029, 0, 12), 0.0078, { loop: true, rings: 24, around: 6, shape: (t) => 1 + 0.12 * Math.sin(t * Math.PI * 24) }), ICING, [0, y, 0.069], 1, [Math.PI / 2, 0, 0])
      s.add('gloss', geo.bead, color, [0, y, 0.07], [0.027, 0.027, 0.021])
    }
  })
}
