import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { moundHeight } from './mound'
import { drapeRadius, radiusAt, random, type Branch } from './treeFir'
import type { Bulb } from './treeGarlands'

type ColorAt = THREE.Color | ((x: number, y: number, z: number) => THREE.Color)
export const col = (hex: number) => new THREE.Color(hex)
const GOLD = col(0xf0b63a)
const CREAM = col(0xfff3dc)
const RED = col(0xc9182c)

/** Writes vertex colors (evaluated before `matrix` is applied). */
export function part(geo: THREE.BufferGeometry, color: ColorAt, matrix?: THREE.Matrix4): THREE.BufferGeometry {
  const pos = geo.getAttribute('position')
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const c = typeof color === 'function' ? color(pos.getX(i), pos.getY(i), pos.getZ(i)) : color
    c.toArray(colors, i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  if (matrix) geo.applyMatrix4(matrix)
  return geo
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  if (!merged) throw new Error('tree decoration merge failed')
  return merged
}

export const move = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)

// ---------- ornaments (hang from their origin) ----------

const cap = () => part(new THREE.CylinderGeometry(0.026, 0.03, 0.03, 7, 1), GOLD, move(0, -0.015, 0))

/** Glass ball, optionally with a painted band. Rows of vertices sit on the band edges. */
function ball(color: THREE.Color, band?: THREE.Color): THREE.BufferGeometry[] {
  const R = 0.105
  const pts = [1, 0.86, 0.6, 0.27, 0.25, 0, -0.25, -0.27, -0.6, -0.86, -1].map(
    (u) => new THREE.Vector2(Math.sqrt(Math.max(0, 1 - u * u)) * R, u * R),
  )
  const geo = new THREE.LatheGeometry(pts.reverse(), 14)
  // True sphere normals: the uneven rows would otherwise show as a seam.
  const normal = geo.getAttribute('normal')
  const pos = geo.getAttribute('position')
  for (let i = 0; i < pos.count; i++) normal.setXYZ(i, pos.getX(i) / R, pos.getY(i) / R, pos.getZ(i) / R)
  const paint = (_x: number, y: number) => (band && Math.abs(y) < 0.26 * R ? band : color)
  return [part(geo, paint, move(0, -0.028 - R, 0)), cap()]
}

/** Slim drop with golden tip. */
function drop(color: THREE.Color): THREE.BufferGeometry[] {
  const pts = [
    [0.003, -0.3],
    [0.018, -0.24],
    [0.045, -0.19],
    [0.078, -0.13],
    [0.08, -0.095],
    [0.058, -0.05],
    [0.02, -0.025],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  return [part(new THREE.LatheGeometry(pts, 12), (_x, y) => (y < -0.2 ? GOLD : color)), cap()]
}

function bell(): THREE.BufferGeometry[] {
  const pts = [
    [0.1, -0.2],
    [0.108, -0.192],
    [0.082, -0.15],
    [0.066, -0.09],
    [0.05, -0.045],
    [0.004, -0.022],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  return [part(new THREE.LatheGeometry(pts, 12), GOLD), part(new THREE.SphereGeometry(0.03, 7, 5), col(0x9a5a14), move(0, -0.205, 0))]
}

/** Candy cane hooked over a twig, with stripes as separate segments. */
function cane(): THREE.BufferGeometry[] {
  const at = (f: number) => {
    if (f < 0.62) return new THREE.Vector3(0.045, -0.25 + (f / 0.62) * 0.25, 0)
    const a = ((f - 0.62) / 0.38) * Math.PI * 1.1
    return new THREE.Vector3(Math.cos(a) * 0.045, Math.sin(a) * 0.05, 0)
  }
  const parts: THREE.BufferGeometry[] = []
  const N = 13
  for (let i = 0; i < N; i++) {
    const curve = new THREE.LineCurve3(at(i / N), at((i + 1.05) / N))
    parts.push(part(new THREE.TubeGeometry(curve, 1, 0.021, 6), i % 2 ? CREAM : RED))
  }
  return parts
}

/** Straw star: thin crossed straws with a red binding. */
function strawStar(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = []
  const straw = col(0xf3d28a)
  for (let i = 0; i < 6; i++) {
    const long = i % 2 === 0
    const g = new THREE.BoxGeometry(long ? 0.3 : 0.23, 0.022, 0.014)
    parts.push(part(g, (x) => (Math.abs(x) > 0.05 ? CREAM : straw), new THREE.Matrix4().makeRotationZ((i * Math.PI) / 6).setPosition(0, -0.125, i * 0.002)))
  }
  parts.push(part(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8).rotateX(Math.PI / 2), RED, move(0, -0.125, 0.006)))
  return parts
}

/** Ornaments on the visible side, kept clear of the bulbs and of each other. */
export function ornamentGeometry(bulbs: readonly Bulb[], branches: readonly Branch[]): THREE.BufferGeometry {
  const rnd = random(77)
  const kinds: (() => THREE.BufferGeometry[])[] = [
    () => ball(RED),
    () => strawStar(),
    () => ball(GOLD),
    () => ball(col(0x1f5fb0), col(0xe6eefc)),
    () => cane(),
    () => ball(RED, GOLD),
    () => bell(),
    () => ball(col(0xdfe7f5)),
    () => drop(col(0x9c1230)),
    () => strawStar(),
    () => ball(GOLD, RED),
    () => cane(),
    () => ball(RED),
    () => bell(),
    () => drop(col(0x2a72c4)),
  ]
  const placed: THREE.Vector3[] = []
  const parts: THREE.BufferGeometry[] = []
  const bands = [0.5, 0.94, 1.39, 1.82, 2.22, 2.62]
  bands.forEach((y0, band) => {
    const count = Math.max(3, Math.round(radiusAt(y0) * 6.2))
    const size = 1.08 - band * 0.065
    for (let k = 0; k < count; k++) {
      let best = new THREE.Vector3()
      let bestScore = -Infinity
      let angle = 0
      for (let attempt = 0; attempt < 14; attempt++) {
        const a = -1.6 + (3.2 * (k + 0.5 + (rnd() - 0.5) * 0.7)) / count
        const y = y0 + (rnd() - 0.5) * 0.12
        const r = drapeRadius(branches, a, band === 0 ? y + 0.05 : y - 0.12) + 0.05
        const p = new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r)
        const body = p.clone().setY(y - 0.12)
        let score = Math.min(0.17, ...bulbs.map((b) => b.position.distanceTo(body))) * 2
        score += Math.min(0.42, ...placed.map((q) => q.distanceTo(p)))
        if (score > bestScore) {
          bestScore = score
          best = p
          angle = a
        }
      }
      placed.push(best)
      const place = new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(-0.18, angle * 0.6, (rnd() - 0.5) * 0.24, 'YXZ'))
        .scale(new THREE.Vector3().setScalar(size * (0.9 + rnd() * 0.22)))
        .setPosition(best)
      const made = kinds[parts.length === 0 ? 0 : placed.length % kinds.length]!()
      for (const g of made) parts.push(g.applyMatrix4(place))
    }
  })
  return merge(parts)
}

// ---------- snow mound ----------

export function moundGeometry(): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(0.1, 2.05, 48, 9)
  g.rotateX(-Math.PI / 2)
  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    pos.setY(i, moundHeight(Math.atan2(x, z), Math.hypot(x, z)))
  }
  g.computeVertexNormals()
  // The rim fades into the ground (vertex alpha).
  const rgba = new Float32Array(pos.count * 4).fill(1)
  for (let i = 0; i < pos.count; i++) rgba[i * 4 + 3] = 1 - THREE.MathUtils.smoothstep(Math.hypot(pos.getX(i), pos.getZ(i)), 1.25, 1.85)
  g.setAttribute('color', new THREE.BufferAttribute(rgba, 4))
  return g
}
