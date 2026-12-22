import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bakeOcclusion } from './figureBake'
import { COATS, type Finish } from './figureSurface'
import type { Materials } from './materials'

/** Small modelling kit for the player figures: smooth closed surfaces, painted per vertex, merged into one mesh plus gold. */

export type Vec3 = [number, number, number]
const { clamp, lerp, smoothstep } = THREE.MathUtils
const TAU = Math.PI * 2

// ---------- deterministic noise ----------

function hash(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

/** Smooth value noise in -1..1, identical on every run. */
export function noise(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const u = smoothstep(x - xi, 0, 1), v = smoothstep(y - yi, 0, 1), w = smoothstep(z - zi, 0, 1)
  const row = (dy: number, dz: number) =>
    lerp(hash(xi, yi + dy, zi + dz), hash(xi + 1, yi + dy, zi + dz), u)
  return lerp(lerp(row(0, 0), row(1, 0), v), lerp(row(0, 1), row(1, 1), v), w) * 2 - 1
}

/** Rounded bumps, like curls of fur or grains packed together: 0 between them, 1 on top. */
export function curls(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  let near = 1
  for (let i = xi - 1; i <= xi + 1; i++) {
    for (let j = yi - 1; j <= yi + 1; j++) {
      for (let k = zi - 1; k <= zi + 1; k++) {
        const dx = i + 0.15 + 0.7 * hash(i, j, k) - x, dy = j + 0.15 + 0.7 * hash(i + 71, j, k) - y, dz = k + 0.15 + 0.7 * hash(i, j + 37, k) - z
        near = Math.min(near, dx * dx + dy * dy + dz * dz)
      }
    }
  }
  return Math.max(0, 1 - 1.7 * near)
}

/** Triangle wave in 0..1 with its peaks at whole numbers. */
export const zigzag = (x: number) => Math.abs((((x % 1) + 1) % 1) * 2 - 1)

// ---------- surfaces ----------

/** Skins rows of points into one smooth surface. Single-point rows are poles; uv = (around, along). */
function loft(rows: THREE.Vector3[][], along: number[], loop = false): THREE.BufferGeometry {
  const pos: number[] = []
  const uv: number[] = []
  const start: number[] = []
  rows.forEach((row, i) => {
    start.push(pos.length / 3)
    row.forEach((p, k) => {
      pos.push(p.x, p.y, p.z)
      uv.push(k / row.length, along[i]!)
    })
  })
  const index: number[] = []
  for (let i = 0; i < rows.length - (loop ? 0 : 1); i++) {
    const j = (i + 1) % rows.length
    const n = rows[i]!.length, m = rows[j]!.length
    for (let k = 0; k < Math.max(n, m); k++) {
      const a = start[i]! + (k % n), b = start[i]! + ((k + 1) % n)
      const c = start[j]! + (k % m), d = start[j]! + ((k + 1) % m)
      if (n > 1) index.push(a, c, b)
      if (m > 1) index.push(b, c, d)
    }
  }
  // The rows may run either way: the enclosed volume tells which side is outside.
  let volume = 0
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (let i = 0; i < index.length; i += 3) {
    a.fromArray(pos, index[i]! * 3)
    b.fromArray(pos, index[i + 1]! * 3)
    c.fromArray(pos, index[i + 2]! * 3)
    volume += a.dot(b.cross(c))
  }
  if (volume < 0) index.reverse()
  return geometry(pos, uv, index)
}

function geometry(pos: number[], uv: number[], index: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Angle around the y axis; `front` (0..1) packs the samples towards +z, where the table looks. */
const around360 = (k: number, n: number, front: number) => TAU * k / n - front * Math.sin(TAU * k / n)

/** Unit ball; `shape` may move every surface point (u around, v from top to bottom). */
export function ball(around = 24, rings = 16, shape?: (p: THREE.Vector3, u: number, v: number) => void, front = 0): THREE.BufferGeometry {
  const rows: THREE.Vector3[][] = []
  const along: number[] = []
  for (let i = 0; i <= rings; i++) {
    const phi = Math.PI * i / rings
    const n = i === 0 || i === rings ? 1 : around
    rows.push(Array.from({ length: n }, (_, k) => {
      const p = new THREE.Vector3().setFromSphericalCoords(1, phi, around360(k, n, front))
      shape?.(p, k / n, i / rings)
      return p
    }))
    along.push(i / rings)
  }
  return loft(rows, along)
}

/** Lumpy ball for fur, snow and coal. */
export function lump(around: number, rings: number, amount: number, frequency: number, seed = 0) {
  return ball(around, rings, (p) => {
    p.multiplyScalar(1 + amount * noise(p.x * frequency + seed, p.y * frequency, p.z * frequency))
  })
}

/** Turned profile of [radius, y] points; `shape` receives the point and its angle (0 = front, +z). */
export function turned(
  profile: [number, number][], around: number, rings: number,
  shape?: (p: THREE.Vector3, angle: number, t: number) => void, front = 0,
): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)))
  const rows: THREE.Vector3[][] = []
  const along: number[] = []
  for (let i = 0; i <= rings; i++) {
    const t = i / rings
    const { x, y } = curve.getPoint(t)
    const pole = (i === 0 || i === rings) && x < 1e-4
    rows.push(Array.from({ length: pole ? 1 : around }, (_, k) => {
      const angle = around360(k, around, front)
      const p = new THREE.Vector3(Math.sin(angle) * Math.max(0, x), y, Math.cos(angle) * Math.max(0, x))
      shape?.(p, angle, t)
      return p
    }))
    along.push(t)
  }
  return loft(rows, along)
}

export interface TubeOptions {
  around?: number
  rings?: number
  loop?: boolean
  /** Cross-section along the `side` direction and across it. */
  flat?: [number, number]
  side?: Vec3
  /** Length of the rounded ends in radii. */
  cap?: number
  /** Radius multiplier (t along the path, angle around it). */
  shape?: (t: number, angle: number) => number
}

/** Tapered tube with rounded ends through `points`; radii are given per point. */
export function tube(points: Vec3[], radii: number | number[], options: TubeOptions = {}): THREE.BufferGeometry {
  const { around = 12, rings = 20, loop = false, flat = [1, 1], side = [0, 0, 1], cap = 1, shape } = options
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), loop)
  const list = typeof radii === 'number' ? points.map(() => radii) : radii
  const spline = new THREE.SplineCurve(list.map((r) => new THREE.Vector2(r, 0)))
  const rows: THREE.Vector3[][] = []
  const along: number[] = []
  const normal = new THREE.Vector3(...side)
  const binormal = new THREE.Vector3()
  const ring = (t: number, back: number, scale: number) => {
    const center = curve.getPoint(t)
    const tangent = curve.getTangent(t)
    normal.addScaledVector(tangent, -normal.dot(tangent)).normalize()
    binormal.crossVectors(tangent, normal)
    const r = loop ? list[0]! : Math.max(0, spline.getPoint(t).x)
    center.addScaledVector(tangent, back * r * cap)
    rows.push(Array.from({ length: scale === 0 ? 1 : around }, (_, k) => {
      const a = TAU * k / around
      const q = r * scale * (shape ? shape(t, a) : 1)
      return center.clone()
        .addScaledVector(normal, Math.cos(a) * q * flat[0])
        .addScaledVector(binormal, Math.sin(a) * q * flat[1])
    }))
    along.push(t)
  }
  if (loop) {
    for (let i = 0; i < rings; i++) ring(i / rings, 0, 1)
    return loft(rows, along, true)
  }
  const capRings = around > 20 ? 3 : 2
  for (let i = 0; i < capRings; i++) {
    const a = Math.PI / 2 * i / capRings
    ring(0, -Math.cos(a), Math.sin(a))
  }
  for (let i = 0; i <= rings; i++) ring(i / rings, 0, 1)
  for (let i = capRings - 1; i >= 0; i--) {
    const a = Math.PI / 2 * i / capRings
    ring(1, Math.cos(a), Math.sin(a))
  }
  return loft(rows, along)
}

/** Points of a horizontal ellipse, for collars, brims and hems. */
export function hoop(rx: number, rz = rx, y: number | ((angle: number) => number) = 0, count = 16): Vec3[] {
  return Array.from({ length: count }, (_, i) => {
    const a = TAU * i / count
    return [Math.sin(a) * rx, typeof y === 'number' ? y : y(a), Math.cos(a) * rz]
  })
}

/** Smooth skin (surface nets) around the volume where `distance` is negative. */
export function solid(
  distance: (x: number, y: number, z: number) => number, min: Vec3, max: Vec3, step: number,
): THREE.BufferGeometry {
  const size = min.map((v, i) => Math.ceil((max[i]! - v) / step) + 1) as Vec3
  const stride = [1, size[0], size[0] * size[1]]
  const total = size[0] * size[1] * size[2]
  const field = new Float32Array(total)
  const at = (i: number): Vec3 => [
    min[0] + (i % size[0]) * step,
    min[1] + (Math.floor(i / size[0]) % size[1]) * step,
    min[2] + Math.floor(i / stride[2]!) * step,
  ]
  for (let i = 0; i < total; i++) field[i] = distance(...at(i))

  const pos: number[] = []
  const normals: number[] = []
  const vertex = new Map<number, number>()
  const corners = Array.from({ length: 8 }, (_, c) =>
    (c & 1) * stride[0]! + (c >> 1 & 1) * stride[1]! + (c >> 2) * stride[2]!)
  const e = step * 0.2
  const gradient = ([x, y, z]: Vec3) => new THREE.Vector3(
    distance(x + e, y, z) - distance(x - e, y, z),
    distance(x, y + e, z) - distance(x, y - e, z),
    distance(x, y, z + e) - distance(x, y, z - e)).normalize()
  const cell = (i: number): number => {
    const known = vertex.get(i)
    if (known !== undefined) return known
    // Average of the crossings on the cell's edges, then pulled onto the exact surface.
    const sum = new THREE.Vector3()
    let count = 0
    for (let c = 0; c < 8; c++) {
      for (let axis = 0; axis < 3; axis++) {
        if (c >> axis & 1) continue
        const a = field[i + corners[c]!]!, b = field[i + corners[c | 1 << axis]!]!
        if (a < 0 === b < 0) continue
        const p = [c & 1, c >> 1 & 1, c >> 2]
        p[axis] = a / (a - b)
        sum.add(new THREE.Vector3(...p as Vec3))
        count++
      }
    }
    const p = new THREE.Vector3(...at(i)).addScaledVector(sum, step / count)
    for (let k = 0; k < 2; k++) p.addScaledVector(gradient(p.toArray()), -distance(p.x, p.y, p.z))
    pos.push(...p.toArray())
    normals.push(...gradient(p.toArray()).toArray())
    vertex.set(i, pos.length / 3 - 1)
    return pos.length / 3 - 1
  }
  const index: number[] = []
  for (let i = 0; i < total; i++) {
    for (let axis = 0; axis < 3; axis++) {
      const j = i + stride[axis]!
      if (j >= total || field[i]! < 0 === field[j]! < 0) continue
      const b = stride[(axis + 1) % 3]!, c = stride[(axis + 2) % 3]!
      const quad = [cell(i - b - c), cell(i - c), cell(i), cell(i - b)]
      if (field[i]! >= 0) quad.reverse()
      index.push(quad[0]!, quad[1]!, quad[2]!, quad[0]!, quad[2]!, quad[3]!)
    }
  }
  const g = geometry(pos, new Array<number>(pos.length / 3 * 2).fill(0), index)
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return g
}

// ---------- tufts ----------

export interface Lock {
  at: Vec3
  /** Surface normal at the root. */
  out: Vec3
  /** Where the tip points. */
  to: Vec3
  length: number
  width: number
}

/** Position along a tuft and its width there. */
const LOCK_RINGS = [[-0.12, 0.75], [0.3, 1], [0.72, 0.62]] as const

/** Small bent tufts of hair. Their normals lean towards the surface, so the pile shades softly; uv.y runs root to tip. */
export function locks(list: readonly Lock[], softness = 0.75): THREE.BufferGeometry {
  const AROUND = 4
  const pos: number[] = [], normals: number[] = [], uv: number[] = [], index: number[] = []
  const root = new THREE.Vector3(), out = new THREE.Vector3(), to = new THREE.Vector3()
  const side = new THREE.Vector3(), flat = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3()
  for (const lock of list) {
    root.set(...lock.at)
    out.set(...lock.out).normalize()
    to.set(...lock.to).normalize()
    side.crossVectors(to, out)
    if (side.lengthSq() < 1e-4) side.set(out.y, out.z, out.x).cross(out)
    side.normalize()
    flat.crossVectors(side, to).normalize()
    const start = pos.length / 3
    for (const [t, r] of LOCK_RINGS) {
      for (let k = 0; k < AROUND; k++) {
        const a = TAU * k / AROUND
        n.set(0, 0, 0).addScaledVector(side, Math.cos(a)).addScaledVector(flat, Math.sin(a) * 0.7)
        p.copy(root).addScaledVector(to, lock.length * t)
          .addScaledVector(out, lock.length * 0.12 * (1 - (2 * t - 0.6) ** 2)).addScaledVector(n, lock.width * r)
        pos.push(p.x, p.y, p.z)
        n.normalize().lerp(out, softness).normalize()
        normals.push(n.x, n.y, n.z)
        uv.push(k / AROUND, Math.max(0, t))
      }
    }
    p.copy(root).addScaledVector(to, lock.length)
    pos.push(p.x, p.y, p.z)
    n.copy(to).lerp(out, softness).normalize()
    normals.push(n.x, n.y, n.z)
    uv.push(0, 1)
    for (let k = 0; k < AROUND; k++) {
      const a = start + k, b = start + (k + 1) % AROUND
      for (let j = 0; j < LOCK_RINGS.length - 1; j++) {
        const low = j * AROUND, high = low + AROUND
        index.push(a + low, a + high, b + low, b + low, a + high, b + high)
      }
      const last = (LOCK_RINGS.length - 1) * AROUND
      index.push(a + last, start + last + AROUND, b + last)
    }
  }
  const g = geometry(pos, uv, index)
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return g
}

/** Thin round patches laid onto a surface; `project` moves a point onto it and returns the normal. */
export function patches(
  spots: readonly { at: Vec3; r: number }[], lift: number, project: (p: THREE.Vector3) => THREE.Vector3,
): THREE.BufferGeometry {
  const AROUND = 9
  const pos: number[] = [], normals: number[] = [], uv: number[] = [], index: number[] = []
  const put = (p: THREE.Vector3, edge: number) => {
    const n = project(p)
    p.addScaledVector(n, lift * (1 - edge * 1.4))
    pos.push(p.x, p.y, p.z)
    normals.push(n.x, n.y, n.z)
    uv.push(0, edge)
    return n
  }
  spots.forEach(({ at, r }, s) => {
    const center = new THREE.Vector3(...at)
    const start = pos.length / 3
    const n = put(center, 0)
    const side = new THREE.Vector3(n.y, n.z, n.x).cross(n).normalize()
    const up = new THREE.Vector3().crossVectors(n, side)
    for (let k = 0; k < AROUND; k++) {
      const a = TAU * k / AROUND
      const q = r * (1 + 0.09 * Math.sin(a * 2 + s * 1.7) + 0.05 * Math.sin(a * 3 + s))
      put(center.clone().addScaledVector(side, Math.cos(a) * q).addScaledVector(up, Math.sin(a) * q), 1)
      index.push(start, start + 1 + k, start + 1 + (k + 1) % AROUND)
    }
  })
  const g = geometry(pos, uv, index)
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return g
}

/** Evenly scattered pairs in 0..1, the same on every run. */
export const scatter = (count: number, seed = 0): [number, number][] =>
  Array.from({ length: count }, (_, i) => [((i + seed) * 0.7548776662) % 1, ((i + seed) * 0.5698402909) % 1])

/** Merges shapes that share one paint. */
export function join(shapes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(shapes)
  if (!g) throw new Error('figure merge failed')
  return g
}

/** A moved copy of a shape, for use with `join`. */
export const placed = (shape: THREE.BufferGeometry, pos: Vec3, scale: Vec3 | number = 1, rot: Vec3 = [0, 0, 0]) =>
  shape.clone().applyMatrix4(matrix(pos, rot, typeof scale === 'number' ? [scale, scale, scale] : scale))

// ---------- painting and assembly ----------

/** Colour, optionally varied by a function of the part-local point and uv (around, along). */
export type Paint = number | [number, (c: THREE.Color, p: THREE.Vector3, u: number, v: number) => void]

const tint = new THREE.Color()
export const mix = (c: THREE.Color, hex: number, amount: number) => c.lerp(tint.set(hex), clamp(amount, 0, 1))

export class Sculptor {
  private readonly parts = { body: [] as THREE.BufferGeometry[], gold: [] as THREE.BufferGeometry[] }
  private readonly cores: THREE.Vector4[] = []
  private frame = new THREE.Matrix4()

  /** Builds nested parts in their own coordinate frame. */
  within(pos: Vec3, rot: Vec3, scale: number, build: () => void) {
    const outer = this.frame
    this.frame = outer.clone().multiply(matrix(pos, rot, [scale, scale, scale]))
    build()
    this.frame = outer
  }

  add(finish: Finish, shape: THREE.BufferGeometry, paint: Paint, pos: Vec3 = [0, 0, 0], scale: Vec3 | number = 1, rot: Vec3 = [0, 0, 0]) {
    const g = shape.clone()
    const position = g.getAttribute('position')
    const uv = g.getAttribute('uv')
    const colors = new Float32Array(position.count * 3)
    const [base, vary] = typeof paint === 'number' ? [paint] : paint
    const c = new THREE.Color()
    const p = new THREE.Vector3()
    for (let i = 0; i < position.count; i++) {
      c.set(base)
      vary?.(c, p.fromBufferAttribute(position, i), uv.getX(i), uv.getY(i))
      c.toArray(colors, i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    if (finish !== 'gold') {
      const { grain, roughness, sheen, sparkle, scale: repeat } = COATS[finish]
      const constant = (values: number[]) =>
        new THREE.BufferAttribute(Float32Array.from({ length: position.count * 4 }, (_, i) => values[i % 4]!), 4)
      g.setAttribute('grain', constant(grain))
      g.setAttribute('coat', constant([roughness, sheen, sparkle, repeat]))
    }
    g.deleteAttribute('uv')
    g.applyMatrix4(matrix(pos, rot, typeof scale === 'number' ? [scale, scale, scale] : scale).premultiply(this.frame))
    this.parts[finish === 'gold' ? 'gold' : 'body'].push(g)
  }

  /** A ball that is solid inside the figure: triangles buried in it are dropped. */
  core(x: number, y: number, z: number, radius: number) {
    const p = new THREE.Vector3(x, y, z).applyMatrix4(this.frame)
    this.cores.push(new THREE.Vector4(p.x, p.y, p.z, radius * this.frame.getMaxScaleOnAxis() * 0.95))
  }

  /** One mesh for everything painted and one for gold; the geometries belong to the figure. */
  build(mats: Materials, body: THREE.Material): THREE.Group {
    const group = new THREE.Group()
    const merged = [this.parts.body, this.parts.gold].filter((parts) => parts.length).map((parts) => {
      const g = join(parts)
      this.dropBuried(g)
      return g
    })
    shadeCreases(merged[0]!, merged)
    merged.forEach((g, i) => {
      const mesh = new THREE.Mesh(g, i === 0 ? body : mats.gold)
      mesh.castShadow = true
      group.add(mesh)
    })
    return group
  }

  private dropBuried(g: THREE.BufferGeometry) {
    const position = g.getAttribute('position')
    const buried = new Uint8Array(position.count)
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      if (this.cores.some((s) => Math.hypot(x - s.x, y - s.y, z - s.z) < s.w)) buried[i] = 1
    }
    dropTriangles(g, buried)
  }
}

/** Removes the triangles whose corners are all marked. */
function dropTriangles(g: THREE.BufferGeometry, marked: Uint8Array) {
  const index = g.index!
  const visible: number[] = []
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    if (!(marked[a] && marked[b] && marked[c])) visible.push(a, b, c)
  }
  g.setIndex(visible)
}

/** Darkens creases. Light paint keeps more bounced light, blue most of all, so white shades to blue. */
function shadeCreases(g: THREE.BufferGeometry, parts: readonly THREE.BufferGeometry[]) {
  const color = g.getAttribute('color')
  const { open, hidden } = bakeOcclusion(g, parts)
  open.forEach((free, i) => {
    const light = 0.16 + 0.84 * smoothstep(free, 0.02, 0.84)
    const lit = (value: number, bounce: number) => value * light / (1 - (1 - light) * Math.min(1, value) * bounce)
    color.setXYZ(i, lit(color.getX(i), 0.62), lit(color.getY(i), 0.68), lit(color.getZ(i), 0.86))
  })
  dropTriangles(g, hidden)
}

function matrix(pos: Vec3, rot: Vec3, scale: Vec3) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')),
    new THREE.Vector3(...scale))
}
