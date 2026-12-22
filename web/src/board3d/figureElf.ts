import * as THREE from 'three'
import { hoop, join, locks, mix, tube, turned, zigzag, type Paint, type Sculptor, type Vec3 } from './figureKit'
import {
  bell, brows, buckle, CHEEK, eyes, felt, fist, GOLD_THREAD, GREEN, head, RED, sides, SKIN, skull, smile, stitches,
  type FigureGeometries,
} from './figureDetails'

const { smoothstep } = THREE.MathUtils
const TAU = Math.PI * 2

export function elf(s: Sculptor, geo: FigureGeometries) {
  const points = 9
  const hem = (a: number) => 0.222 + 0.036 * (1 - zigzag(a / TAU * points))
  const tunic: [number, number][] = [[0, 0.262], [0.115, 0.262], [0.148, 0.24], [0.141, 0.265], [0.118, 0.325], [0.108, 0.38], [0.092, 0.45], [0.05, 0.495], [0, 0.5]]
  s.add('felt', turned(tunic, 54, 14, (p, a) => {
    const low = smoothstep(Math.hypot(p.x, p.z), 0.112, 0.145) * smoothstep(0.3 - p.y, 0, 0.06)
    p.y += low * (hem(a) - 0.24)
    // Every point of the hem hangs in its own fold, cinched by the belt.
    const fold = 1 + 0.065 * smoothstep(0.335 - p.y, 0, 0.07) * Math.cos(a * points)
      + 0.025 * Math.exp(-(((p.y - 0.37) / 0.022) ** 2)) * Math.cos(a * 18)
    p.x *= fold
    p.z *= fold
  }), felt(GREEN, 18))
  const edge = (r: number, dy: number) => (Array.from({ length: points * 4 }, (_, i): Vec3 => {
    const a = i / (points * 4) * TAU
    const q = r * (1 + 0.065 * Math.cos(a * points))
    return [Math.sin(a) * q, hem(a) + dy, Math.cos(a) * q]
  }))
  // Twisted gold cord along the hem.
  s.add('knit', tube(edge(0.147, 0), 0.0118, { loop: true, rings: points * 6, around: 6, shape: (t, a) => 1 + 0.16 * Math.sin(t * TAU * 18 + a * 2) }), GOLD_THREAD)
  s.add('leather', turned([[0.1, 0.312], [0.125, 0.314], [0.128, 0.318], [0.125, 0.323], [0.127, 0.333], [0.124, 0.344], [0.126, 0.348], [0.122, 0.352], [0.1, 0.354]], 28, 9), 0x6b3f24)
  buckle(s, 0.333, 0.13, 0.03, 0.025, 0.0075)

  for (const side of sides) {
    const x = side * 0.066
    // Knitted stockings: every stripe is a little roll.
    s.add('knit', tube([[x, 0.24, 0], [x, 0.15, 0.003], [x, 0.06, 0]], [0.043, 0.043, 0.036], { rings: 24, around: 10, shape: (t) => 0.92 + 0.15 * Math.sin(Math.PI * ((t * 6) % 1)) }),
      [RED, (c, _p, _u, v) => Math.floor(v * 6 - 0.001) % 2 === 1 && c.set(0xfaf6ee)])
    // Curled shoe on a pale welt, with a turned-down cuff.
    const last: Vec3[] = [[x, 0.082, -0.004], [x, 0.05, 0.01], [side * 0.082, 0.042, 0.072], [side * 0.105, 0.048, 0.136], [side * 0.122, 0.094, 0.165], [side * 0.12, 0.13, 0.142], [side * 0.112, 0.128, 0.12]]
    s.add('felt', tube(last, [0.047, 0.053, 0.048, 0.035, 0.022, 0.014, 0.01], { rings: 16, around: 10 }), felt(0xa3572b, 20))
    s.add('wood', tube([[x, 0.009, -0.03], [side * 0.078, 0.009, 0.05], [side * 0.105, 0.014, 0.13], [side * 0.117, 0.036, 0.166]], [0.042, 0.047, 0.036, 0.012], { rings: 8, around: 10, flat: [0.22, 1.1], side: [0, 1, 0] }), 0xd9ad74)
    const cuff = (a: number) => 0.089 - 0.022 * zigzag(a / Math.PI * 3)
    s.add('felt', turned([[0.04, 0.108], [0.052, 0.106], [0.066, 0.08], [0.063, 0.078], [0.045, 0.095]], 30, 5, (p, a) => {
      const low = smoothstep(Math.hypot(p.x, p.z), 0.05, 0.064)
      p.y += low * (cuff(a) - 0.083)
    }), felt(GREEN, 20), [x, 0, -0.002])
    bell(s, geo, [side * 0.11, 0.128, 0.115], 0.019)
  }

  // One hand on the hip, the other one holds a candy cane.
  const sleeve = (path: Vec3[], radii: number[], elbow: number) => s.add('felt', tube(path, radii, {
    around: 12, rings: 15, shape: (t, a) => 1 + 0.085 * Math.exp(-(((t - elbow) / 0.25) ** 2)) * Math.sin(t * 34 + 1.6 * Math.cos(a)),
  }), felt(GREEN, 18))
  const cuffRing = (pos: Vec3, rot: Vec3) => s.within(pos, rot, 1, () =>
    s.add('knit', tube(hoop(0.036), 0.0135, { loop: true, rings: 28, around: 6, shape: (t) => 0.9 + 0.2 * zigzag(t * 14) }), GOLD_THREAD))
  sleeve([[0.07, 0.445, 0], [0.155, 0.42, -0.005], [0.2, 0.36, 0.01], [0.15, 0.325, 0.05]], [0.049, 0.045, 0.041, 0.035], 0.55)
  cuffRing([0.153, 0.325, 0.05], [0.6, 0.2, 1.35])
  s.within([0.118, 0.322, 0.085], [0.15, 0.55, 1.75], 1, () => fist(s, felt(RED, 18), 0.0165, 1))
  sleeve([[-0.07, 0.445, 0], [-0.145, 0.415, 0.02], [-0.186, 0.405, 0.066]], [0.049, 0.045, 0.037], 0.6)
  s.add('gloss', tube([[-0.215, 0.02, 0.1], [-0.215, 0.25, 0.1], [-0.215, 0.5, 0.1], [-0.232, 0.57, 0.1], [-0.275, 0.585, 0.1], [-0.31, 0.55, 0.1], [-0.31, 0.51, 0.1]], 0.02, { rings: 44, around: 7 }),
    [0xfff8f0, (c, _p, u, v) => zigzag(v * 9 + u) > 0.52 && c.set(RED)])
  s.within([-0.215, 0.405, 0.1], [0, 0.35, 0], 1, () => fist(s, felt(RED, 18), 0.021, 1))
  cuffRing([-0.184, 0.405, 0.062], [0.75, 0, 1.2])

  // Jagged collar with a bell on every front point.
  const jag = (a: number) => 1 - zigzag(a / TAU * 7 + 0.5)
  s.add('felt', turned([[0.03, 0.515], [0.075, 0.505], [0.12, 0.47], [0.128, 0.458], [0.115, 0.458], [0.07, 0.475], [0.03, 0.48]], 56, 8, (p, a) => {
    const out = smoothstep(Math.hypot(p.x, p.z), 0.07, 0.125)
    const k = 1 + out * (0.42 * jag(a) - 0.12)
    p.x *= k
    p.z *= k
    p.y -= out * jag(a) * 0.045
  }), felt(RED, 18))
  const seam = Array.from({ length: 42 }, (_, i): Vec3 => {
    const a = (i / 41 - 0.5) * 4.2
    const q = 0.108 * (1 + 0.42 * jag(a) - 0.12)
    return [Math.sin(a) * q, 0.4825 - jag(a) * 0.036, Math.cos(a) * q]
  })
  stitches(s, seam, 34, 0.0125, GOLD_THREAD, [0, 0.36, 0])
  for (const i of [-1, 0, 1]) {
    const a = i / 7 * TAU
    bell(s, geo, [Math.sin(a) * 0.166, 0.412, Math.cos(a) * 0.166], 0.018)
  }

  s.core(0, 0.36, 0, 0.1)
  head(s, [0, 0.62, 0], 0.147, 0.06, -0.11, () => {
    s.core(0, 0, 0, 1)
    s.add('skin', ...skull(SKIN, 0.95, (p) => { p.y *= p.y < 0 ? 0.96 : 1 }))
    eyes(s, geo, 0.37, 0.06, 0.92, 1.08)
    brows(s, 0xa04f22, 0.35, 0.05)
    s.add('gloss', smile(0.3, -0.42, 0.94, 0.13, 0.036), 0x5a1a1c)
    s.add('skin', geo.bead, [SKIN, (c) => mix(c, CHEEK, 0.35)], [0, -0.13, 1.0], [0.13, 0.12, 0.14])
    const freckles: Vec3[] = []
    for (const side of sides) {
      s.add('skin', tube([[side * 0.85, -0.12, 0], [side * 1.25, 0.05, 0.02], [side * 1.6, 0.3, -0.02], [side * 1.86, 0.58, -0.06]], [0.2, 0.29, 0.18, 0.025],
        { rings: 11, around: 14, flat: [0.45, 1] }), [SKIN, (c, p, u) => mix(c, CHEEK, (Math.abs(((u + 0.5) % 1) - 0.5) < 0.14 ? 0.6 : 0) + 0.35 * smoothstep(Math.abs(p.x), 1.4, 1.9))])
      for (const [x, y] of [[0.27, -0.13], [0.36, -0.2], [0.24, -0.23]] as const) freckles.push([side * x, y, Math.sqrt(1 - x * x - y * y) - 0.012])
      // Ginger curls peek out below the cap.
      const curl: Paint = [0xc9702f, (c, _p, u, v) => mix(c, 0x7d3a16, 0.35 * (1 - v) + 0.4 * (0.5 + 0.5 * Math.cos((u * 3 + v) * TAU)))]
      s.add('hair', join([0, 1, 2, 3].map((k) =>
        tube([[side * (0.1 + k * 0.25), 0.6, 0.88 - k * 0.17], [side * (0.2 + k * 0.255), 0.42 - k * 0.09, 0.98 - k * 0.16], [side * (0.33 + k * 0.23), 0.33 - k * 0.17, 0.95 - k * 0.19], [side * (0.41 + k * 0.2), 0.41 - k * 0.17, 0.9 - k * 0.19]], [0.12, 0.13, 0.08, 0.02],
          { rings: 5, around: 6, shape: (t, a) => 1 + 0.12 * Math.cos(a * 3 + t * 6) }))), curl)
    }
    s.add('skin', join(freckles.map((p) => geo.dot.clone().scale(0.026, 0.022, 0.016).translate(...p))), 0xd98a5c)
    const slump = (t: number, a: number) => smoothstep(t, 0.08, 0.4) * Math.sin(t * 42 + 1.8 * Math.cos(a))
    s.add('felt', tube([[0, 0.45, -0.02], [0, 1.05, -0.12], [0.03, 1.65, -0.22], [0.2, 2.2, -0.22], [0.6, 2.52, -0.1], [1.0, 2.4, 0.06], [1.17, 2.02, 0.16]], [0.93, 0.76, 0.54, 0.38, 0.26, 0.16, 0.08],
      { around: 19, rings: 27, cap: 0.1, shape: (t, a) => 1 + 0.085 * slump(t, a) }), felt(GREEN, 3))
    // Ribbed cap cuff.
    s.add('knit', tube(hoop(0.9, 0.9, 0.55), 0.17, { loop: true, rings: 72, around: 7, shape: (t) => 0.88 + 0.18 * Math.sqrt(zigzag(t * 36)) }), felt(RED, 4))
    // A small feather is tucked behind it.
    const barbs = Array.from({ length: 18 }, (_, i) => {
      const t = i / 18, side = i % 2 ? 1 : -1
      return { at: [-0.72 - t * 0.3, 0.72 + t * 0.62, 0.52 - t * 0.12] as Vec3, out: [-0.4, 0.2, 1] as Vec3, to: [-0.45 + side * 0.55, 0.75 + side * 0.3, 0] as Vec3, length: 0.26 * (1 - 0.45 * t), width: 0.06 }
    })
    s.add('fur', locks(barbs), [0xfff3da, (c, _p, _u, v) => mix(c, 0xd8a648, 0.8 * (1 - v))])
    bell(s, geo, [1.18, 1.84, 0.18], 0.22)
  })
}
