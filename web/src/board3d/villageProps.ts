import * as THREE from 'three'
import { at, boxGeo, heapGeometry, point, randomizer, snowTint, surface, wobble, type Kit } from './villageKit'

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
  for (let i = 0; i < 15; i++) {
    const x = (i / 14 - 0.5) * 1.42
    const y = top - 0.1 - 0.07 * Math.abs(Math.sin((i / 14) * Math.PI * 3))
    k.paint.add(new THREE.IcosahedronGeometry(0.055).translate(x, y, 0.63), i % 2 ? 0x2c6b3c : 0x3c8a4a, m)
    if (i % 5 === 2) k.paint.add(new THREE.SphereGeometry(0.035, 6, 5).translate(x, y - 0.04, 0.675), i % 2 ? 0xe0a526 : 0xc22532, m)
  }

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
  k.paint.add(new THREE.CylinderGeometry(0.15, 0.13, 0.36, 12).translate(side * 0.92, 0.18, 0.1), 0x9b6238, m)
  for (const y of [0.09, 0.28]) k.paint.add(new THREE.CylinderGeometry(0.155, 0.155, 0.03, 12, 1, true).translate(side * 0.92, y, 0.1), 0x3a3a42, m)
  k.heap(0.33, 0.12, 0.33, side * 0.92, 0.35, 0.1, m, seed, 10)
  k.heap(1.7, 0.09, 0.35, 0, 0, -0.4, m, seed + 1, 14)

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
  k.paint.add(new THREE.CylinderGeometry(r, r, length, 9, 1, true).rotateZ(Math.PI / 2).translate(x, y, z), BARK, m)
  for (const s of [-1, 1]) {
    k.paint.add(new THREE.CircleGeometry(r, 9).rotateY((s * Math.PI) / 2).translate(x + (s * length) / 2, y, z), CUT, m)
    k.paint.add(new THREE.CircleGeometry(r * 0.45, 7).rotateY((s * Math.PI) / 2).translate(x + s * (length / 2 + 0.003), y, z), 0xb98350, m)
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

/** Stacked firewood between two posts under a thick cap of snow, with a chopping block. */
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
  k.heap(1.26, 0.17, 0.52, 0, 0.55, 0, m, 8, 16)
  // Chopping block with an axe.
  const b = at(-0.95, 0, 0.22, 0.4, 1, m)
  k.paint.add(new THREE.CylinderGeometry(0.15, 0.17, 0.24, 10, 1, true).translate(0, 0.12, 0), BARK, b)
  k.paint.add(new THREE.CircleGeometry(0.15, 10).rotateX(-Math.PI / 2).translate(0, 0.24, 0), CUT, b)
  k.rod(V(0, 0.27, 0), V(0.3, 0.46, 0.05), 0.017, 0xb07a48, b, 5)
  k.paint.add(boxGeo(0.05, 0.15, 0.03, 0, 0.29, 0, 0, 0.3), 0x9aa4b2, b)
}

/** Rustic fence along a line of posts, with snow on posts and rails. */
export function buildFence(k: Kit, points: readonly THREE.Vector3[]) {
  points.forEach((p, i) => {
    const m = at(p.x, p.y, p.z, i)
    k.box(0.09, 0.5, 0.09, 0, 0.22, 0, 0x7a4e35, m)
    k.heap(0.15, 0.1, 0.15, 0, 0.46, 0, m, i + 2, 8)
    const q = points[i + 1]
    if (!q) return
    for (const h of [0.2, 0.36]) {
      const a = V(p.x, p.y + h, p.z)
      const b = V(q.x, q.y + h + 0.02 * (i % 2), q.z)
      k.beam(a, b, 0.05, 0x8d5d40)
    }
    const mid = p.clone().lerp(q, 0.5)
    const len = p.distanceTo(q) * 0.8
    const tilt = at(mid.x, mid.y + 0.38, mid.z, Math.atan2(-(q.z - p.z), q.x - p.x))
    k.snow.add(heapGeometry(len, 0.055, 0.08, i + 3, 8), snowTint(0, 0.055), tilt)
  })
}
