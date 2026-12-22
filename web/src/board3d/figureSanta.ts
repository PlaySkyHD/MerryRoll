import * as THREE from 'three'
import { ball, mix, noise, tube, turned, type Paint, type Sculptor, type Vec3 } from './figureKit'
import {
  BLACK, brows, buckle, CHEEK, eyes, felt, FUR, GREEN, head, mitten, pompom, RED, sides, SKIN, skull, trim, trimRing,
  type FigureGeometries,
} from './figureDetails'

const { smoothstep } = THREE.MathUtils

export function santa(s: Sculptor, geo: FigureGeometries) {
  const profile: [number, number][] = [[0, 0.1], [0.12, 0.1], [0.198, 0.125], [0.226, 0.2], [0.226, 0.3], [0.2, 0.4], [0.15, 0.48], [0.08, 0.53], [0, 0.545]]
  const belly = (p: THREE.Vector3) => {
    const front = Math.max(0, p.z) / 0.2
    p.z = p.z * 0.92 + 0.03 * front * Math.exp(-(((p.y - 0.27) / 0.12) ** 2))
  }
  // The coat flares below the belt, gathers above it and drags in folds towards the arms.
  const folds = (a: number, y: number) =>
    0.05 * smoothstep(0.235 - y, 0, 0.1) * Math.cos(a * 11 + 1.4 * Math.sin(a * 2))
    + 0.022 * Math.exp(-(((y - 0.315) / 0.035) ** 2)) * Math.cos(a * 19 + Math.sin(a * 3))
    + 0.03 * smoothstep(y, 0.3, 0.36) * smoothstep(0.47 - y, 0, 0.05) * Math.cos(Math.abs(a) * 7 - y * 62)
  s.add('felt', turned(profile, 54, 21, (p, a) => {
    const fold = 1 + folds(a, p.y)
    p.set(p.x * fold, p.y, p.z * fold)
    belly(p)
  }, 0.4), [RED, (c, p) => {
    c.multiplyScalar(1 + 0.12 * noise(p.x * 12, p.y * 12, p.z * 12))
    mix(c, 0x6d0a1c, -7 * folds(Math.atan2(p.x, p.z), p.y))
  }])
  trimRing(s, 0.203, 0.19, 0.124, 0.038, 34, 2)
  trim(s, [[0, 0.42, 0.188], [0, 0.34, 0.223], [0, 0.295, 0.23]], 0.026, 6, 7)
  trim(s, [[0, 0.2, 0.226], [0, 0.17, 0.222], [0, 0.14, 0.212]], 0.026, 4, 9)

  s.add('leather', turned([[0.215, 0.225], [0.236, 0.228], [0.239, 0.233], [0.236, 0.24], [0.239, 0.26], [0.236, 0.28], [0.239, 0.287], [0.236, 0.292], [0.215, 0.295]], 30, 9, belly, 0.3), 0x24222a)
  buckle(s, 0.26, 0.262, 0.05, 0.041, 0.011)

  for (const side of sides) {
    const x = side * 0.092
    s.add('leather', tube([[x, 0.12, 0], [x, 0.07, 0.005], [x * 1.08, 0.056, 0.05], [x * 1.15, 0.054, 0.108]], [0.06, 0.057, 0.06, 0.056], { around: 14, rings: 10, shape: (t, a) => 1 + 0.05 * Math.sin(t * 40) * smoothstep(0.55 - t, 0, 0.2) * Math.cos(a) }), BLACK)
    s.add('wood', tube([[x, 0.008, -0.03], [x * 1.15, 0.008, 0.115]], 0.052, { around: 12, rings: 1, flat: [0.24, 1.12], side: [0, 1, 0] }), 0x5b3a26)
  }

  // One arm waves, the other mitten rests on the belly. The cloth bunches at the elbows.
  const sleeve = (points: Vec3[], radii: number[], elbow: number) => {
    const crease = (t: number, a: number) => Math.exp(-(((t - elbow) / 0.24) ** 2)) * Math.sin(t * 40 + 1.8 * Math.cos(a))
    s.add('felt', tube(points, radii, { around: 12, rings: 17, shape: (t, a) => 1 + 0.075 * crease(t, a) }), felt(RED))
  }
  sleeve([[0.12, 0.43, 0], [0.215, 0.43, 0.025], [0.272, 0.485, 0.05], [0.288, 0.55, 0.06]], [0.082, 0.072, 0.062, 0.058], 0.55)
  s.within([0.291, 0.567, 0.062], [0.1, 0, -0.1], 1, () => trimRing(s, 0.05, 0.05, 0, 0.028, 12, 11))
  mitten(s, felt(GREEN), [0.3, 0.63, 0.068], [0.1, 0, -0.2], 0.064, -1)
  sleeve([[-0.12, 0.43, 0], [-0.222, 0.385, 0.03], [-0.245, 0.31, 0.09], [-0.19, 0.29, 0.165]], [0.082, 0.074, 0.064, 0.055], 0.5)
  s.within([-0.19, 0.292, 0.165], [1.75, 0.63, 0], 1, () => trimRing(s, 0.047, 0.047, 0, 0.027, 12, 12))
  mitten(s, felt(GREEN), [-0.135, 0.298, 0.24], [0, -0.45, -1.35], 0.062, -1)

  s.core(0, 0.28, 0, 0.2)
  head(s, [0, 0.6, 0.01], 0.168, 0, 0.09, () => {
    s.core(0, 0, 0, 1)
    s.add('skin', ...skull(SKIN))
    eyes(s, geo)
    brows(s, 0xffffff, 0.36, 0.08)
    s.add('skin', geo.bead, [SKIN, (c) => mix(c, CHEEK, 0.4)], [0, -0.1, 1.02], [0.21, 0.18, 0.2])
    beard(s)
    for (const side of sides) {
      s.add('fur', tube([[side * 0.84, -0.75, 0.42], [side * 0.95, -0.3, 0.28], [side * 0.9, 0.2, 0.2], [side * 0.84, 0.5, 0.15]], [0.24, 0.23, 0.17, 0.13],
        { around: 12, rings: 9, shape: (t, a) => 1 + 0.12 * Math.cos(a * 4 + t * 5) }), FUR)
      // Moustache: three strands twisted together, tips curled up.
      s.add('fur', tube([[side * 0.03, -0.33, 1.1], [side * 0.26, -0.4, 1.14], [side * 0.54, -0.43, 1.0], [side * 0.76, -0.3, 0.84], [side * 0.8, -0.16, 0.8]], [0.12, 0.185, 0.14, 0.07, 0.02],
        { around: 15, rings: 13, shape: (t, a) => 1 + 0.12 * Math.cos(a * 4 + t * 7) }), [0xffffff, (c, _p, u, v) => mix(c, 0xa9b5d6, 0.45 * (0.5 - 0.5 * Math.cos((u * 4 + v * 7 / 6.28) * 6.283)))])
    }
    s.add('skin', geo.bead, 0x8a1f28, [0, -0.56, 1.1], [0.19, 0.11, 0.06], [-0.1, 0, 0])
    // Hat: soft felt cone that folds over to one side.
    const slump = (t: number, a: number) => smoothstep(t, 0.12, 0.45) * Math.sin(t * 38 + 1.9 * Math.cos(a))
    s.add('felt', tube([[0, 0.52, -0.03], [0, 1.0, -0.08], [-0.08, 1.45, -0.12], [-0.4, 1.8, -0.1], [-0.82, 1.72, 0.02], [-1.06, 1.35, 0.12]], [0.95, 0.83, 0.58, 0.4, 0.25, 0.13],
      { around: 20, rings: 26, cap: 0.1, shape: (t, a) => 1 + 0.075 * slump(t, a) }), felt(RED, 3))
    trimRing(s, 0.89, 0.89, 0.65, 0.205, 27, 5)
    pompom(s, [-1.1, 1.14, 0.15], 0.29, 3)
  })
}

/** One soft volume with two rows of curling locks on top, running down to a point. */
function beard(s: Sculptor) {
  const at = (turn: number, fall: number, lift: number): Vec3 => {
    const narrow = 1 - 0.42 * smoothstep(fall, 0.45, 1.0)
    const theta = Math.min(fall, 1) * Math.PI
    return [
      (Math.sin(theta) + 0.12 * smoothstep(fall, 0.7, 1)) * Math.sin(turn) * narrow * lift,
      -0.74 + Math.cos(theta) * (fall > 0.5 ? 1.0 : 0.85) * lift,
      0.46 + Math.sin(theta) * Math.cos(turn) * 0.62 * lift,
    ]
  }
  s.add('fur', ball(30, 11, (p) => {
    p.x *= 1 - 0.38 * smoothstep(-p.y, 0, 0.9)
    p.set(p.x * 0.98, p.y * 0.86, p.z * 0.6)
  }, 0.5), [0xe6eaf5, (c, p) => mix(c, 0xb4c0de, 0.6 * smoothstep(-p.y, 0, 0.8))], [0, -0.76, 0.46])
  const strands = (tip: number, root: number, count: number, spread: number, from: number, to: number, r: number, shift: number) => {
    const paint: Paint = [tip, (c, _p, u, v) => mix(c, root, 0.25 * (1 - v) + 0.45 * smoothstep(-Math.cos((u * 3 + v * 0.9) * Math.PI * 2), 0.1, 1))]
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1) * 2 - 1
      const turn = u * spread
      const start = from + 0.1 * (1 - Math.min(1, Math.abs(u) * 2.4))
      const long = to - 0.16 * u * u + 0.03 * Math.sin(i * 2.3 + shift)
      const wave = 0.1 * Math.sin(i * 1.9 + shift)
      s.add('fur', tube([
        at(turn, start, 0.98), at(turn + wave, start + (long - start) * 0.35, 1.03), at(turn - wave, start + (long - start) * 0.7, 1.05), at(turn * 0.8 + wave, long, 1.1),
      ], [r * 0.7, r, r * 0.84, r * 0.12], { rings: 7, around: 8, shape: (t, a) => 1 + 0.13 * Math.cos(a * 3 + t * 5.6) }), paint)
    }
  }
  strands(0xf8f9ff, 0xbcc7e2, 11, 1.45, 0.42, 0.97, 0.16, 0)
  strands(0xffffff, 0xcbd4ea, 6, 0.95, 0.42, 0.8, 0.165, 2)
}
