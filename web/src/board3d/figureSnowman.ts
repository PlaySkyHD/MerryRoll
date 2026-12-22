import * as THREE from 'three'
import { ball, hoop, join, lump, mix, noise, placed, tube, turned, zigzag, type Paint, type Sculptor, type Vec3 } from './figureKit'
import { beads, eyes, felt, head, RED, sides, skull, type FigureGeometries } from './figureDetails'

const { smoothstep } = THREE.MathUtils
const TAU = Math.PI * 2
const WOOL = 0xd62632
const CREAM_WOOL = 0xf7e7c4
const COAL = 0x2a2931

/** Rolled snow: broad dents from patting hands, layered ridges and grain. */
const relief = (x: number, y: number, z: number, seed: number) => {
  const dent = noise(x * 2.3 + seed, y * 2.3, z * 2.3)
  const layer = Math.sin((y + 0.22 * noise(x * 1.7, seed, z * 1.7)) * 15 + 2 * Math.atan2(x, z))
  return 0.045 * dent + 0.007 * layer * (0.5 + 0.5 * noise(x * 2, y * 3 + seed, z * 2)) + 0.03 * Math.abs(noise(x * 5, y * 5 + seed, z * 5))
}
const packed = (seed: number, squash: number, around: number, rings: number) => ball(around, rings, (p) => {
  p.multiplyScalar(0.985 + relief(p.x, p.y, p.z, seed))
  if (p.y < 0) p.y *= squash
}, 0.3)
const snow = (seed: number): Paint => [0xffffff, (c, p) => {
  const n = p.clone().normalize()
  mix(c, 0x9db6e6, 0.45 * smoothstep(-n.y, -0.1, 0.95) + 0.14 - 5 * relief(n.x, n.y, n.z, seed))
}]
const LOOSE: Paint = [0xffffff, (c, p) => mix(c, 0xaec3ea, 0.5 * smoothstep(-p.y, -0.2, 0.8))]

export function snowman(s: Sculptor, geo: FigureGeometries) {
  s.add('snow', packed(3, 0.86, 36, 20), snow(3), [0, 0.155, 0], [0.185, 0.165, 0.18])
  s.add('snow', packed(9, 1, 32, 17), snow(9), [0, 0.36, 0], [0.142, 0.137, 0.138])
  s.core(0, 0.155, 0, 0.165)
  s.core(0, 0.36, 0, 0.13)
  for (const [i, a] of [-1.0, 0.75, 1.35, -0.3].entries()) {
    s.add('snow', lump(14, 8, 0.24, 2, i * 5), LOOSE, [Math.sin(a) * 0.145, 0.02, Math.cos(a) * 0.145], [0.055 - i * 0.006, 0.034, 0.05 - i * 0.003])
  }
  // Snow crumbs that stuck while rolling.
  const crumb = lump(7, 5, 0.3, 2, 3)
  beads(s, 'snow', crumb, LOOSE, [
    [0.55, 0.62, 0.1], [-0.7, 0.15, 0.13], [-0.35, -0.35, 0.09], [0.85, -0.2, 0.11], [0.3, 0.1, 0.07], [-0.95, 0.45, 0.09], [-0.5, 0.75, 0.07], [0.62, -0.5, 0.12],
  ].map(([a, h, r]): [Vec3, number] => {
    const q = Math.sqrt(1 - h! * h!)
    return [[Math.sin(a!) * q * 0.184, 0.155 + h! * 0.16, Math.cos(a!) * q * 0.179], r! * 0.16]
  }))
  // Coal buttons sit in small hollows.
  for (const y of [0.3, 0.378]) {
    const z = 0.141 - Math.abs(y - 0.35) * 0.12
    s.add('snow', tube(hoop(0.027, 0.027, 0, 12), 0.008, { loop: true, rings: 16, around: 5 }), 0xe6edfb, [0.004, y, z - 0.003], 1, [Math.PI / 2, 0, 0])
    s.add('leather', lump(11, 7, 0.38, 2.2, y * 40), COAL, [0.004, y, z + 0.001], [0.0275, 0.0265, 0.02])
  }

  arms(s)
  scarf(s)
  s.core(0, 0.47, 0, 0.1)

  head(s, [0, 0.588, 0], 0.134, -0.05, -0.1, () => {
    s.core(0, 0, 0, 0.95)
    const [skin, cheeks] = skull(0xffffff, 0.8, (p) => p.multiplyScalar(0.99 + 0.6 * relief(p.x, p.y, p.z, 6)))
    s.add('snow', skin, cheeks)
    eyes(s, geo, 0.37, 0.13, 0.92, 1.2)
    for (const side of sides) {
      s.add('wood', tube([[side * 0.24, 0.47, 0.9], [side * 0.4, 0.52, 0.86], [side * 0.55, 0.46, 0.79]], [0.03, 0.036, 0.022], { rings: 5, around: 6 }), 0x5a3822)
    }
    for (const i of [-2, -1, 0, 1, 2]) {
      s.add('leather', lump(9, 6, 0.34, 2.3, i * 7 + 20), COAL, [i * 0.18, -0.5 + i * i * 0.047, 0.94 - i * i * 0.016], [0.092, 0.088, 0.075])
    }
    const ring = (v: number) => Math.sin(v * 44)
    s.add('skin', tube([[0, -0.12, 0.88], [0.1, -0.14, 1.25], [0.27, -0.16, 1.6], [0.45, -0.11, 1.95]], [0.215, 0.19, 0.12, 0.025], { rings: 30, around: 10, shape: (t, a) => 1 + 0.06 * ring(t) * (0.6 + 0.4 * Math.sin(a + t * 9)) }),
      [0xf5822a, (c, _p, _u, v) => {
        mix(c, 0xa8430d, 0.6 * smoothstep(-ring(v), 0.2, 1))
        mix(c, 0xffb05e, 0.4 * v)
      }])
    hat(s, geo)
  })
}

function arms(s: Sculptor) {
  const bark: Paint = [0x7a4c2e, (c, p) => c.multiplyScalar(1 + 0.45 * noise(p.x * 60, p.y * 60, p.z * 60))]
  const twig = (points: Vec3[], radii: number[]) => tube(points, radii, { rings: 10, around: 7, shape: (t, a) => 1 + 0.16 * Math.sin(t * 17 + a * 2) + 0.2 * Math.exp(-(((t - 0.62) / 0.05) ** 2)) })
  // One arm waves, the other spreads out.
  s.add('wood', join([
    twig([[0.1, 0.395, 0.01], [0.19, 0.43, 0.03], [0.245, 0.51, 0.045], [0.27, 0.6, 0.05]], [0.022, 0.02, 0.017, 0.01]),
    twig([[0.248, 0.515, 0.045], [0.295, 0.55, 0.06], [0.33, 0.6, 0.07]], [0.015, 0.012, 0.007]),
    twig([[0.24, 0.5, 0.045], [0.222, 0.56, 0.06], [0.215, 0.615, 0.07]], [0.013, 0.011, 0.007]),
    twig([[-0.1, 0.395, 0.01], [-0.19, 0.385, 0.04], [-0.26, 0.41, 0.06], [-0.325, 0.4, 0.075]], [0.022, 0.02, 0.016, 0.009]),
    twig([[-0.255, 0.408, 0.06], [-0.295, 0.445, 0.07], [-0.31, 0.485, 0.075]], [0.014, 0.011, 0.007]),
    twig([[-0.235, 0.402, 0.055], [-0.27, 0.36, 0.075], [-0.3, 0.335, 0.085]], [0.013, 0.01, 0.007]),
  ]), bark)
  // Snow lies on the twigs.
  beads(s, 'snow', lump(9, 6, 0.22, 2, 8), LOOSE, [
    [[-0.205, 0.405, 0.044], [0.036, 0.013, 0.018]], [[-0.265, 0.424, 0.06], [0.02, 0.01, 0.014]],
    [[0.17, 0.437, 0.026], [0.03, 0.015, 0.018]], [[0.284, 0.557, 0.057], [0.016, 0.01, 0.012]],
  ])
}

/** Chunky hand-knitted scarf: the visible stitches are modelled, two leaning loops each. */
function scarf(s: Sculptor) {
  const loop = ball(6, 3)
  const tint = (stripe: boolean) => stripe ? CREAM_WOOL : WOOL
  const up = new THREE.Vector3(0, 1, 0)
  const rows = new Map<number, THREE.BufferGeometry[]>()
  /** Stitch at `at`, running along `along` on a surface facing `out`. */
  const stitch = (at: THREE.Vector3, out: THREE.Vector3, along: THREE.Vector3, size: number, color: number) => {
    const across = new THREE.Vector3().crossVectors(along, out).normalize()
    const list = rows.get(color) ?? []
    rows.set(color, list)
    for (const side of sides) {
      const lean = along.clone().addScaledVector(across, side * 0.62).normalize()
      const q = new THREE.Quaternion().setFromUnitVectors(up, lean)
      const pos = at.clone().addScaledVector(across, side * size * 0.31)
      list.push(loop.clone().scale(size * 0.3, size * 0.66, size * 0.3).applyQuaternion(q).translate(pos.x, pos.y, pos.z))
    }
  }

  const wrapY = (a: number) => 0.478 - 0.014 * Math.cos(a)
  s.add('knit', tube(hoop(0.112, 0.112, wrapY), 0.036, { loop: true, rings: 36, around: 9, flat: [1, 0.85], side: [0, 1, 0] }),
    [WOOL, (c, _p, _u, v) => { c.set(tint(Math.round(v * 36) % 6 === 0)).multiplyScalar(0.75) }])
  const COLUMNS = 32
  for (let i = 0; i < COLUMNS; i++) {
    const a = i / COLUMNS * TAU
    if (Math.cos(a) < -0.3) continue
    for (const turn of [-0.8, -0.1, 0.6]) {
      const out = new THREE.Vector3(Math.sin(a) * Math.cos(turn), Math.sin(turn), Math.cos(a) * Math.cos(turn))
      const at = new THREE.Vector3(Math.sin(a) * (0.112 + 0.034 * Math.cos(turn)), wrapY(a) + 0.037 * Math.sin(turn), Math.cos(a) * (0.112 + 0.034 * Math.cos(turn)))
      stitch(at, out, new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), 0.031, tint(i % 6 >= 4))
    }
  }

  // Knot and hanging end.
  s.add('knit', lump(14, 9, 0.08, 5, 2), [WOOL, (c, p) => c.multiplyScalar(1 + 0.2 * Math.sin(p.y * 14 + 3 * Math.abs(p.x)))], [0.078, 0.464, 0.122], [0.044, 0.039, 0.036])
  const path = new THREE.CatmullRomCurve3([[0.08, 0.45, 0.132], [0.098, 0.39, 0.158], [0.108, 0.325, 0.163], [0.116, 0.245, 0.182]].map((p) => new THREE.Vector3(...p as Vec3)))
  s.add('knit', tube(path.points.map((p) => p.toArray()), [0.034, 0.04, 0.041, 0.041], { rings: 14, around: 9, flat: [0.3, 1], cap: 0.2 }), 0xa81a26)
  const ROWS = 11
  for (let i = 0; i < ROWS; i++) {
    const t = (i + 0.5) / ROWS
    const along = path.getTangent(t)
    const across = new THREE.Vector3(1, 0, 0).addScaledVector(along, -along.x).normalize()
    const out = new THREE.Vector3().crossVectors(across, along).normalize()
    if (out.z < 0) out.negate()
    for (const k of [-1, 0, 1]) {
      const at = path.getPoint(t).addScaledVector(across, k * 0.0265).addScaledVector(out, 0.0115 - 0.003 * k * k)
      stitch(at, out, along, 0.026, tint(i === 7 || i === 9))
    }
  }
  for (const [color, list] of rows) s.add('felt', join(list), [color, (c, _p, _u, v) => c.multiplyScalar(0.8 + 0.3 * Math.sin(v * Math.PI))])
  s.add('felt', join([-1.5, -0.5, 0.5, 1.5].map((k) =>
    tube([[0.117 + k * 0.018, 0.25, 0.182], [0.119 + k * 0.021, 0.23, 0.189], [0.12 + k * 0.022, 0.207, 0.19]], [0.0075, 0.0095, 0.006], { rings: 4, around: 6 }))), CREAM_WOOL)
}

/** Old felt top hat: dented crown, rolled brim, holly on the band and a cap of snow. */
function hat(s: Sculptor, geo: FigureGeometries) {
  s.within([0, 0.6, -0.03], [0, 0, -0.07], 0.95, () => {
    const lean = (p: THREE.Vector3) => { p.x += 0.1 * smoothstep(p.y, 0.4, 1.3) }
    s.add('felt', turned([[0, 0.1], [0.75, 0.08], [1.12, 0.05], [1.2, 0.1], [1.12, 0.16], [0.85, 0.12], [0.74, 0.17], [0.72, 0.3], [0.73, 0.7], [0.82, 1.12], [0.8, 1.2], [0.7, 1.2], [0.3, 1.14], [0, 1.13]], 30, 28, (p, a) => {
      const brim = smoothstep(Math.hypot(p.x, p.z), 0.8, 1.2) * smoothstep(0.3 - p.y, 0, 0.05)
      p.y += brim * 0.1 * Math.cos(2 * a + Math.PI)
      const dent = 1 - 0.07 * smoothstep(p.y, 0.45, 0.75) * smoothstep(1.15 - p.y, 0, 0.3) * Math.cos(a * 3 + p.y * 3)
      p.x *= dent
      p.z *= dent
      lean(p)
    }), [0x34333f, (c, p) => {
      c.multiplyScalar(1 + 0.3 * noise(p.x * 5, p.y * 5, p.z * 5))
      // Worn edges.
      mix(c, 0x77778c, 0.5 * smoothstep(p.y, 1.1, 1.18) + 0.45 * smoothstep(Math.hypot(p.x, p.z), 1.08, 1.2))
    }])
    s.add('knit', turned([[0.7, 0.17], [0.775, 0.18], [0.785, 0.2], [0.775, 0.3], [0.785, 0.4], [0.775, 0.42], [0.7, 0.43]], 30, 7, lean), felt(RED, 5))
    s.add('snow', ball(22, 9, (p) => { p.y = Math.max(p.y, -0.3) * (1 + 0.45 * noise(p.x * 3, 4, p.z * 3)) }), LOOSE, [0.1, 1.2, 0.02], [0.8, 0.34, 0.78])
    beads(s, 'snow', lump(10, 7, 0.2, 2, 5), LOOSE, [[[0.75, 0.2, 0.66], [0.26, 0.09, 0.2]], [[1.0, 0.16, 0.2], [0.15, 0.08, 0.2]], [[-0.98, 0.15, 0.32], [0.16, 0.07, 0.2]]])
    for (const [side, tilt] of [[-1, 0.35], [1, -0.2]] as const) {
      s.add('leather', ball(14, 10, (p) => {
        const spine = 0.62 + 0.38 * zigzag(p.y * 2.2 + 0.5)
        p.set(p.x * spine * 0.52, p.y, p.z * 0.16 + 0.12 * p.y * p.y)
      }), [0x24883d, (c, p) => mix(c, 0x9bd985, 0.6 * smoothstep(0.1 - Math.abs(p.x), 0, 0.08))], [-0.36 + side * 0.2, 0.34 + side * tilt * 0.1, 0.74], 0.26, [0, -0.45, -side * 1.3 + tilt])
    }
    s.add('gloss', join(([[-0.42, 0.3], [-0.27, 0.3], [-0.34, 0.42]] as const).map(([x, y]) => placed(geo.pearl, [x, y, 0.82 + x * -0.02], 0.088))), 0xe01c2a)
  })
}
