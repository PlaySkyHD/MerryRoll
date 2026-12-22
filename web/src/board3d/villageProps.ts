import * as THREE from 'three'
import { mound } from './villageDrifts'
import { at, heapGeometry, point, randomizer, surface, wobble, type Kit } from './villageKit'

/** Low decoration: market stalls, fire basket, sleigh, woodpile, benches and fences. */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const TIMBER = 0x6b4029
const PLANKS = [0xb9774a, 0xa9683f, 0xc4835a]
const BARK = 0x5a3b2a
const CUT = 0xdcab72

function heartGeometry(size: number, depth: number): THREE.BufferGeometry {
  const s = new THREE.Shape()
  s.moveTo(0, -0.5)
  s.bezierCurveTo(-0.62, -0.05, -0.52, 0.48, -0.22, 0.46)
  s.quadraticCurveTo(-0.03, 0.44, 0, 0.24)
  s.quadraticCurveTo(0.03, 0.44, 0.22, 0.46)
  s.bezierCurveTo(0.52, 0.48, 0.62, -0.05, 0, -0.5)
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 5 }).scale(size, size, 1)
}

/** Gingerbread heart with an icing rim and a colored sugar flower. */
function gingerHeart(k: Kit, m: THREE.Matrix4, x: number, y: number, z: number, size: number, dot: number) {
  k.paint.add(heartGeometry(size * 1.08, 0.025).translate(x, y, z), 0xfff4e4, m)
  k.paint.add(heartGeometry(size * 0.88, 0.036).translate(x, y, z), 0x9a5628, m)
  k.paint.add(new THREE.OctahedronGeometry(size * 0.16).translate(x, y + size * 0.05, z + 0.036), dot, m)
}

function mug(k: Kit, m: THREE.Matrix4, x: number, y: number, z: number, color: number) {
  k.paint.add(new THREE.CylinderGeometry(0.05, 0.042, 0.1, 9).translate(x, y + 0.05, z), color, m)
  k.paint.add(new THREE.CircleGeometry(0.04, 8).rotateX(-Math.PI / 2).translate(x, y + 0.102, z), 0x5b1626, m)
  k.paint.add(new THREE.TorusGeometry(0.028, 0.009, 4, 8).translate(x + 0.055, y + 0.05, z), color, m)
}

export interface StallSpec {
  x: number
  z: number
  rotY: number
  stripe: number
  goods: 'gingerbread' | 'punch'
}

/** Market stall: plank counter with goods, striped awning with scalloped valance and thick snow on top. */
export function buildStall(k: Kit, s: StallSpec, seed: number) {
  const m = at(s.x, 0, s.z, s.rotY)
  const rnd = randomizer(seed + 40)
  const top = 0.64
  for (let i = 0; i < 9; i++) k.box(0.145, 0.54, 0.05, (i - 4) * 0.15, 0.3, 0.44, PLANKS[i % 3]!, m)
  for (const x of [-1, 1]) {
    k.box(0.05, 0.54, 0.62, x * 0.68, 0.3, 0.14, PLANKS[1]!, m)
    k.box(0.07, 1.3, 0.07, x * 0.68, 0.65, 0.46, TIMBER, m)
    k.box(0.07, 1.62, 0.07, x * 0.68, 0.81, -0.3, TIMBER, m)
  }
  for (let i = 0; i < 5; i++) k.box(1.36, 0.19, 0.04, 0, 0.35 + i * 0.2, -0.32, PLANKS[(i + 1) % 3]!, m)
  k.box(1.5, 0.05, 0.56, 0, top - 0.02, 0.32, 0xd09a62, m)
  k.box(1.5, 0.07, 0.03, 0, top - 0.05, 0.61, TIMBER, m)
  // Fir garland along the counter.
  for (let i = 0; i < 46; i++) {
    const u = i / 45
    const x = (u - 0.5) * 1.42
    const y = top - 0.1 - 0.07 * Math.abs(Math.sin(u * Math.PI * 3))
    // Twigs sticking out in all directions around the string.
    const twig = new THREE.ConeGeometry(0.022, 0.13, 4, 1, true).translate(0, 0.05, 0).rotateX(0.5 + rnd() * 0.9).rotateZ(i * 2.4)
    k.paint.add(twig.translate(x, y, 0.625), [0x1f5a33, 0x2f7a44, 0x4a9a58][i % 3]!, m)
    if (i % 15 === 7) k.paint.add(new THREE.SphereGeometry(0.036, 8, 6).translate(x, y - 0.045, 0.675), i % 2 ? 0xe0a526 : 0xc22532, m)
  }

  // A lamp under the awning lights the goods.
  k.glows.push({ position: point(m, 0, 1.18, 0.2), reach: 1.5, power: 1.7 })

  // Awning: sagging cloth in stripes, hanging over the front as rounded scallops.
  const stripes = 10
  const width = 1.72
  const cloth = (u: number, v: number, out: THREE.Vector3) => {
    const z = lerp(-0.44, 0.66, v)
    out.set((u - 0.5) * width, 1.72 - 0.44 * v - 0.06 * Math.sin(v * Math.PI), z)
  }
  for (let i = 0; i < stripes; i++) {
    const tone = i % 2 ? 0xfaf0dc : s.stripe
    k.paint.add(surface(1, 5, (u, v, out) => cloth((i + u) / stripes, v, out)), tone, m)
    k.paint.add(
      surface(6, 2, (u, v, out) => {
        cloth((i + u) / stripes, 1, out)
        out.y -= v * (0.07 + 0.07 * Math.sin(u * Math.PI))
        out.z += 0.012 * Math.sin(v * 3)
      }),
      tone,
      m,
    )
  }
  k.box(width - 0.02, 0.03, 1.1, 0, 1.36, 0.11, 0x5b2e22, m, 0.38)
  k.snow.add(
    surface(26, 9, (a, b, out) => {
      const u = Math.sin((a - 0.5) * Math.PI)
      const v = 0.5 + 0.5 * Math.sin((b - 0.5) * Math.PI)
      const lower = 0.63 + 0.05 * wobble(u * 2.6, seed)
      cloth(0.5 + u * 0.495, v * lower, out)
      const rim = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 6)) * Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 5))
      out.y += -0.01 + 0.13 * rim * (1 + 0.2 * wobble(u * 5 + v, seed + 2))
      out.z -= 0.03 * (1 - v)
    }),
    0xf4f7ff,
    m,
  )

  if (s.goods === 'gingerbread') {
    const dots = [0xd3344a, 0x3f7fc0, 0xe0a526, 0x4a9a58]
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.35
      k.rod(V(x, 1.25, 0.5), V(x, 1.12, 0.5), 0.008, 0xc22532, m, 4)
      gingerHeart(k, m, x, 1.03 - (i % 2) * 0.02, 0.5, 0.2, dots[i]!)
    }
    // Crate of apples, tray of cookies, jar with candy canes.
    crate(k, m, -0.48, top, 0.42, 0xc22532, rnd)
    k.box(0.42, 0.025, 0.26, 0, top + 0.02, 0.42, 0xe8dcc6, m)
    for (let i = 0; i < 8; i++) {
      k.paint.add(new THREE.CylinderGeometry(0.043, 0.043, 0.026, 8).translate(-0.15 + (i % 4) * 0.1, top + 0.045, 0.36 + Math.floor(i / 4) * 0.11), i % 3 ? 0xb06a34 : 0xf4e2c4, m)
    }
    k.paint.add(new THREE.CylinderGeometry(0.075, 0.07, 0.15, 10).translate(0.48, top + 0.08, 0.42), 0xbcd6e6, m)
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26
      const foot = V(0.48 + Math.sin(a) * 0.03, top + 0.1, 0.42 + Math.cos(a) * 0.03)
      const tip = V(0.48 + Math.sin(a) * 0.075, top + 0.29, 0.42 + Math.cos(a) * 0.05)
      k.rod(foot, tip, 0.014, i % 2 ? 0xfaf4ea : 0xc22532, m, 5)
    }
  } else {
    // Copper kettle with punch, mugs, oranges.
    k.paint.add(new THREE.SphereGeometry(0.17, 14, 8, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.5).translate(-0.4, top + 0.13, 0.38), 0xc9743c, m)
    k.paint.add(new THREE.TorusGeometry(0.145, 0.016, 5, 16).rotateX(Math.PI / 2).translate(-0.4, top + 0.22, 0.38), 0xe8a468, m)
    k.paint.add(new THREE.CircleGeometry(0.14, 14).rotateX(-Math.PI / 2).translate(-0.4, top + 0.205, 0.38), 0x6b1828, m)
    k.rod(V(-0.36, top + 0.2, 0.36), V(-0.24, top + 0.42, 0.3), 0.012, 0x7a4a2c, m, 5)
    const colors = [0xc22532, 0x2f7d5a, 0x2f62a8, 0xf1e3c8, 0xc22532, 0x2f62a8]
    colors.forEach((c, i) => mug(k, m, -0.08 + (i % 3) * 0.15, top, 0.33 + Math.floor(i / 3) * 0.17, c))
    crate(k, m, 0.52, top, 0.42, 0xee8a2c, rnd)
    k.plumes.push({ position: point(m, -0.4, top + 0.25, 0.42), kind: 'steam' }, { position: point(m, 0.06, top + 0.15, 0.45), kind: 'steam' })
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.34
      k.paint.add(new THREE.OctahedronGeometry(0.075).scale(1, 1.25, 0.5).translate(x, 1.1, 0.5), i % 2 ? 0xe0a526 : 0xf1e3c8, m)
      k.rod(V(x, 1.3, 0.5), V(x, 1.17, 0.5), 0.006, 0xc22532, m, 4)
    }
  }
  // Barrel and a snow bank beside the stall.
  const side = s.x < 0 ? -1 : 1
  // Bellied staves in alternating tones between iron hoops.
  const belly = (y: number) => 0.126 + 0.032 * Math.sin((y / 0.36) * Math.PI)
  for (let i = 0; i < 12; i++) {
    const stave = surface(1, 4, (u, v, out) => {
      const a = ((i + u) / 12) * Math.PI * 2
      const y = 0.36 * (1 - v)
      out.set(side * 0.92 + Math.sin(a) * belly(y), y, 0.1 + Math.cos(a) * belly(y))
    })
    k.paint.add(stave, new THREE.Color(0x9b6238).multiplyScalar([1, 0.82, 1.1][i % 3]!), m)
  }
  for (const y of [0.07, 0.29]) k.paint.add(new THREE.CylinderGeometry(belly(y) + 0.007, belly(y) + 0.007, 0.032, 14, 1, true).translate(side * 0.92, y, 0.1), 0x3a3a42, m)
  k.heap(0.33, 0.12, 0.33, side * 0.92, 0.35, 0.1, m, seed, 10)

  k.swag(point(m, -0.84, 1.17, 0.7), point(m, 0, 1.17, 0.72), 0.05, 0.17)
  k.swag(point(m, 0, 1.17, 0.72), point(m, 0.84, 1.17, 0.7), 0.05, 0.17)
  const front = point(m, 0, 0, 1.0)
  k.pools.push({ x: front.x, z: front.z, size: 2.6, color: 0x7a4a1a })
  k.halos.push({ position: point(m, 0, 0.95, 0.55), color: 0x4a2c0e, size: 1.5 })
}

function crate(k: Kit, m: THREE.Matrix4, x: number, y: number, z: number, fruit: number, rnd: () => number) {
  k.box(0.26, 0.09, 0.24, x, y + 0.045, z, 0x9b6238, m)
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Color(fruit).multiplyScalar(0.8 + rnd() * 0.25)
    k.paint.add(new THREE.SphereGeometry(0.043, 7, 5).translate(x + ((i % 3) - 1) * 0.078, y + 0.1 + rnd() * 0.02, z + (Math.floor(i / 3) - 1) * 0.07), c, m)
  }
}

const lerp = THREE.MathUtils.lerp

/** Log lying along x with light cut faces and snow on top. */
function log(k: Kit, m: THREE.Matrix4, x: number, y: number, z: number, length: number, r: number, snow = false) {
  const tone = 0.85 + 0.3 * Math.abs(Math.sin(x * 7 + y * 31 + z * 17))
  k.paint.add(new THREE.CylinderGeometry(r, r, length, 11, 1, true).rotateZ(Math.PI / 2).translate(x, y, z), new THREE.Color(BARK).multiplyScalar(tone), m)
  for (const s of [-1, 1]) {
    // Bark rim, pale wood, darker heart.
    const cut = new THREE.RingGeometry(0.001, r, 11, 3)
    const p = cut.getAttribute('position')
    const ring = (px: number, py: number) => Math.hypot(px, py) / r
    const tones = Array.from({ length: p.count }, (_, i) => ring(p.getX(i), p.getY(i)))
    let i = 0
    k.paint.add(
      cut.rotateY((s * Math.PI) / 2).translate(x + (s * length) / 2, y, z),
      (_x, _y, _z, out) => {
        const t = tones[i++]!
        out.set(t > 0.95 ? 0x7a5234 : t > 0.5 ? CUT : t > 0.2 ? 0xc58f58 : 0xa06a3c).multiplyScalar(0.9 + 0.2 * (tone - 0.85))
      },
      m,
    )
  }
  if (snow) k.heap(length * 0.92, r * 0.75, r * 1.7, x, y + r * 0.6, z, m, x + z, 10)
}

/** Iron fire basket with glowing logs; the flames themselves are animated separately. */
export function buildFireplace(k: Kit, x: number, z: number) {
  const m = at(x, 0, z)
  const iron = 0x2a2a31
  for (const [r, y] of [[0.2, 0.22], [0.27, 0.42]] as const) {
    k.paint.add(new THREE.TorusGeometry(r, 0.016, 5, 18).rotateX(Math.PI / 2).translate(0, y, 0), iron, m)
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    k.rod(V(Math.sin(a) * 0.2, 0.22, Math.cos(a) * 0.2), V(Math.sin(a) * 0.29, 0.5, Math.cos(a) * 0.29), 0.012, iron, m, 4)
  }
  for (let i = 0; i < 3; i++) {
    const a = i * 2.09
    k.rod(V(Math.sin(a) * 0.26, 0, Math.cos(a) * 0.26), V(Math.sin(a) * 0.15, 0.24, Math.cos(a) * 0.15), 0.016, iron, m, 5)
  }
  k.paint.add(new THREE.CylinderGeometry(0.2, 0.17, 0.06, 10).translate(0, 0.24, 0), 0x55201a, m)
  for (let i = 0; i < 4; i++) {
    const a = i * 0.8
    k.rod(V(Math.sin(a) * 0.2, 0.3, Math.cos(a) * 0.2), V(-Math.sin(a) * 0.17, 0.42, -Math.cos(a) * 0.17), 0.038, 0x59301e, m, 6)
  }
  k.plumes.push({ position: V(x, 0.55, z), kind: 'spark' })
}

/** Split-log bench. */
export function buildBench(k: Kit, x: number, z: number, yaw: number) {
  const m = at(x, 0, z, yaw)
  for (const s of [-1, 1]) k.box(0.1, 0.2, 0.2, s * 0.3, 0.1, 0, BARK, m)
  k.box(0.92, 0.07, 0.25, 0, 0.235, 0, 0xa56a40, m)
  k.box(0.92, 0.012, 0.2, 0, 0.274, 0, CUT, m)
  k.heap(0.46, 0.07, 0.24, -0.23, 0.27, -0.01, m, x, 10)
}

/** Wooden sleigh with horn runners, a woollen blanket, sacks and a small tree on board. */
export function buildSleigh(k: Kit, x: number, y: number, z: number, yaw: number, scale: number) {
  const m = at(x, y, z, yaw, scale)
  const wood = 0x8c4a2b
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([V(s * 0.26, 0.06, -0.62), V(s * 0.26, 0.03, 0.1), V(s * 0.26, 0.05, 0.5), V(s * 0.25, 0.22, 0.78), V(s * 0.22, 0.46, 0.8), V(s * 0.2, 0.54, 0.68)])
    k.paint.add(new THREE.TubeGeometry(curve, 18, 0.032, 6), 0xb5452f, m)
    for (const pz of [-0.45, 0, 0.42]) k.box(0.045, 0.24, 0.05, s * 0.25, 0.15, pz, wood, m)
    k.box(0.04, 0.12, 1.2, s * 0.31, 0.37, -0.05, 0xb5452f, m)
    k.box(0.045, 0.025, 1.22, s * 0.31, 0.44, -0.05, 0xe0a526, m)
  }
  for (let i = 0; i < 5; i++) k.box(0.115, 0.035, 1.16, (i - 2) * 0.122, 0.28, -0.05, PLANKS[i % 3]!, m)
  k.box(0.62, 0.32, 0.04, 0, 0.46, -0.64, 0xb5452f, m, -0.2)
  k.box(0.5, 0.04, 0.04, 0, 0.5, 0.72, wood, m)
  // Woollen blanket over the side, with stripes and a fringe.
  for (let i = 0; i < 5; i++) {
    const cloth = surface(1, 6, (u, v, out) => {
      const over = v * 0.62
      const x = over < 0.2 ? -0.16 - over : -0.36 - 0.012 * Math.sin(i * 2 + v * 6)
      out.set(x, over < 0.2 ? 0.475 + 0.02 * Math.sin(v * 9) : 0.475 - (over - 0.2) * 0.62, -0.02 + (i + u - 2.5) * 0.085)
    })
    k.paint.add(cloth, [0x2c5a44, 0xf0e2c6, 0xb5302f, 0xf0e2c6, 0x2c5a44][i]!, m)
  }
  // Load.
  const sack = (sx: number, sz: number, size: number, tint: number) => {
    k.paint.add(heapGeometry(size, size * 1.15, size * 0.95, sx * 7 + 2, 12, 0.9).translate(sx, 0.29, sz), tint, m)
    k.paint.add(new THREE.CylinderGeometry(size * 0.2, size * 0.09, size * 0.24, 8).translate(sx, 0.29 + size * 1.2, sz), tint, m)
    k.paint.add(new THREE.TorusGeometry(size * 0.11, size * 0.035, 5, 10).rotateX(Math.PI / 2).translate(sx, 0.29 + size * 1.1, sz), 0xe0a526, m)
  }
  sack(-0.1, -0.36, 0.38, 0xb08a5c)
  sack(0.14, 0.0, 0.3, 0xc49c68)
  const gift = (gx: number, gz: number, w: number, h: number, box: number, ribbon: number) => {
    k.box(w, h, w, gx, 0.3 + h / 2, gz, box, m)
    k.box(w * 1.03, h * 1.02, w * 0.18, gx, 0.3 + h / 2, gz, ribbon, m)
    k.box(w * 0.18, h * 1.02, w * 1.03, gx, 0.3 + h / 2, gz, ribbon, m)
  }
  gift(-0.14, 0.12, 0.2, 0.17, 0x2f62a8, 0xf4e6c8)
  gift(0.02, 0.36, 0.22, 0.13, 0x2c7a46, 0xe0a526)
  k.heap(0.3, 0.06, 0.05, 0, 0.62, -0.67, m, 3, 8)
  k.heap(0.16, 0.045, 0.3, -0.24, 0.29, 0.38, m, 5, 8)
}

/** Stacked firewood between two posts under a thick cap of snow. */
export function buildWoodpile(k: Kit, x: number, y: number, z: number, yaw: number) {
  const m = at(x, y, z, yaw)
  const rnd = randomizer(12)
  // Logs point towards the viewer so their cut faces show.
  const l = new THREE.Matrix4().multiplyMatrices(m, at(0, 0, 0, -Math.PI / 2))
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 7 - (row % 2); i++) {
      const r = 0.072 + rnd() * 0.012
      log(k, l, rnd() * 0.04, 0.09 + row * 0.135, (i - 3 + (row % 2) * 0.5) * 0.158, 0.46, r)
    }
  }
  for (const s of [-1, 1]) k.box(0.06, 0.74, 0.06, s * 0.6, 0.36, 0, TIMBER, m)
  k.heap(1.3, 0.2, 0.56, 0, 0.55, 0, m, 8, 20)
  // Snow blown against the stack, kindling leaning on it.
  mound(k.drift, m, 0.02, -0.22, 1.75, 0.2, 0.8, 5)
  mound(k.drift, m, 0, 0.2, 1.5, 0.05, 0.36, 9)
  for (const [px, tilt] of [[0.4, 0.12], [0.49, -0.08], [0.31, 0.05]] as const) k.rod(V(px, 0, 0.37), V(px + tilt, 0.42, 0.26), 0.017, 0x7a5234, m, 5)
}

/** Split firewood, pale side out: half logs in rows between two posts, the top row still unfinished and free of snow. */
export function buildSplitPile(k: Kit, x: number, y: number, z: number, yaw: number) {
  const m = at(x, y, z, yaw)
  const rnd = randomizer(31)
  const depth = 0.4
  const rows = [8, 7, 8, 5]
  rows.forEach((n, row) => {
    for (let i = 0; i < n; i++) {
      const r = 0.07 + rnd() * 0.012
      // Mostly flat side up, some tipped over.
      const roll = row < 3 && (i + row) % 3 === 0 ? Math.PI + (rnd() - 0.5) * 0.5 : (rnd() - 0.5) * 0.7
      const px = (i - (n - 1) / 2) * 0.132 + (row === 3 ? -0.17 : 0)
      halfLog(k, new THREE.Matrix4().multiplyMatrices(m, at(px, 0.075 + row * 0.108, (rnd() - 0.5) * 0.05, 0)).multiply(new THREE.Matrix4().makeRotationZ(roll)), depth, r, 0.88 + rnd() * 0.24)
    }
  })
  for (const s of [-1, 1]) k.box(0.055, 0.6, 0.055, s * 0.59, 0.29, 0, TIMBER, m)
  for (const s of [-1, 1]) k.heap(0.09, 0.05, 0.09, s * 0.59, 0.585, 0, m, s + 3, 8)
  mound(k.drift, m, 0, -0.2, 1.5, 0.12, 0.6, 7)
}

/** Half a log along z: round bark below, pale split face on top, sawn ends. */
function halfLog(k: Kit, m: THREE.Matrix4, length: number, r: number, tone: number) {
  const bark = new THREE.CylinderGeometry(r, r, length, 7, 1, true, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2)
  const split = new THREE.PlaneGeometry(r * 2, length, 4, 1).rotateX(-Math.PI / 2)
  const drop = r * 0.42
  k.paint.add(bark.translate(0, drop, 0), new THREE.Color(BARK).multiplyScalar(tone), m)
  k.paint.add(split.translate(0, drop, 0), (px, _y, _z, out) => out.set(0xf0cb97).multiplyScalar(tone * (0.94 + 0.08 * Math.sin(px * 130))), m)
  for (const s of [-1, 1]) {
    const end = new THREE.CircleGeometry(r, 8, Math.PI, Math.PI)
    if (s < 0) end.scale(-1, 1, 1).setIndex([...end.getIndex()!.array].reverse())
    k.paint.add(end.translate(0, drop, (s * length) / 2), new THREE.Color(CUT).multiplyScalar(tone), m)
  }
}

/** Rustic fence along a line of posts: round posts, split rails that sag a little, snow on both. */
export function buildFence(k: Kit, points: readonly THREE.Vector3[]) {
  const rnd = randomizer(Math.round(points[0]!.x * 10) + 90)
  points.forEach((p, i) => {
    const m = at(p.x, p.y, p.z, i)
    const [lx, lz] = [(rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.05]
    const head = 0.44 + rnd() * 0.07
    const wood = new THREE.Color(0x7a4e35).multiplyScalar(0.85 + rnd() * 0.3)
    k.paint.add(new THREE.CylinderGeometry(0.047, 0.056, head + 0.05, 8, 3).translate(0, head / 2 - 0.025, 0).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, lx, lz, 0, 0)), wood, m)
    k.heap(0.16, 0.11, 0.16, lx * head * 0.5, head - 0.02, lz * head * 0.5, m, i + 2, 9)
    mound(k.drift, m, 0, 0, 0.42, 0.09, 0.38, i + 7)
    const q = points[i + 1]
    if (!q) return
    const yaw = Math.atan2(-(q.z - p.z), q.x - p.x)
    const length = Math.hypot(q.x - p.x, q.z - p.z)
    for (const h of [0.19, 0.35]) {
      const [a, b, sag] = [h + (rnd() - 0.5) * 0.04, h + (rnd() - 0.5) * 0.04, 0.012 + rnd() * 0.02]
      const along = (u: number) => lerp(p.y + a, q.y + b, u) - 4 * sag * u * (1 - u)
      const rail = at(p.x, 0, p.z, yaw)
      const tone = new THREE.Color(0x8d5d40).multiplyScalar(0.85 + rnd() * 0.3)
      const seg = 6
      k.paint.add(
        surface(6, seg, (u, v, out) => {
          const t = v * 1.08 - 0.04
          const c = -u * Math.PI * 2
          const r = 0.03 * (1 + 0.12 * Math.sin(v * 9 + h * 20))
          out.set(t * length, along(t) + Math.cos(c) * r, 0.045 + Math.sin(c) * r * 0.8)
        }),
        (_x, y, _z, out) => out.copy(tone).multiplyScalar(y > p.y + h ? 1.05 : 0.8),
        rail,
      )
      // Snow in patches, thicker on the upper rail.
      const [from, to] = h > 0.3 ? [0.08, 0.94] : [0.15 + rnd() * 0.2, 0.6 + rnd() * 0.25]
      const thick = h > 0.3 ? 0.062 : 0.035
      k.snow.add(
        surface(4, 10, (u, v, out) => {
          const t = lerp(from, to, v)
          const c = (0.5 - u) * Math.PI
          const load = Math.sqrt(Math.sin(Math.PI * (0.03 + 0.94 * v))) * (0.8 + 0.3 * wobble(t * 9, i + h))
          out.set(t * length, along(t) + 0.018 + Math.cos(c) * thick * load, 0.045 + Math.sin(c) * 0.045 * load)
        }),
        (_x, y, _z, out) => out.set(y > p.y + h + 0.03 ? 0xf6f8ff : 0xb4c4ea),
        rail,
      )
    }
  })
}
