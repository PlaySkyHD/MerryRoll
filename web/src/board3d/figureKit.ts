import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Materials } from './materials'

/** Small modelling kit for the player figures: smooth closed surfaces, painted per vertex, merged per finish. */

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

// ---------- painting and assembly ----------

/** soft = felt, fur, snow, dough; paint = lacquered wood; gloss = eyes, leather, candy. */
export type Finish = 'soft' | 'paint' | 'gloss' | 'gold'

/** Colour, optionally varied by a function of the part-local point and uv (around, along). */
export type Paint = number | [number, (c: THREE.Color, p: THREE.Vector3, u: number, v: number) => void]

const tint = new THREE.Color()
export const mix = (c: THREE.Color, hex: number, amount: number) => c.lerp(tint.set(hex), clamp(amount, 0, 1))

/** Fabric catches a little more light at grazing angles, like felt or fur. */
function softMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 })
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      float fuzz = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, sqrt(diffuseColor.rgb) * 0.9, fuzz * 0.55);`)
  }
  m.customProgramCacheKey = () => 'figure-soft'
  return m
}

export class Sculptor {
  private readonly parts = new Map<Finish, THREE.BufferGeometry[]>()
  private readonly shades: THREE.Vector4[] = []
  private readonly cores = new Set<THREE.Vector4>()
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
    g.deleteAttribute('uv')
    g.applyMatrix4(matrix(pos, rot, typeof scale === 'number' ? [scale, scale, scale] : scale).premultiply(this.frame))
    this.parts.set(finish, [...this.parts.get(finish) ?? [], g])
  }

  /** Declares a round volume that softly darkens the parts facing it (baked contact shading). */
  shade(x: number, y: number, z: number, radius: number): THREE.Vector4 {
    const p = new THREE.Vector3(x, y, z).applyMatrix4(this.frame)
    const shade = new THREE.Vector4(p.x, p.y, p.z, radius * this.frame.getMaxScaleOnAxis())
    this.shades.push(shade)
    return shade
  }

  /** A shade that is solid inside the figure: triangles buried in it are dropped. */
  core(x: number, y: number, z: number, radius: number) {
    this.cores.add(this.shade(x, y, z, radius))
  }

  /** One mesh per finish. Geometries (and the soft material) belong to the figure. */
  build(mats: Materials): THREE.Group {
    const group = new THREE.Group()
    for (const [finish, parts] of this.parts) {
      const g = mergeGeometries(parts)
      if (!g) throw new Error('figure merge failed')
      this.settle(g)
      const mesh = new THREE.Mesh(g, finish === 'gold' ? mats.gold : finish === 'paint' ? mats.figurePaint
        : finish === 'soft' ? softMaterial()
          : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22 }))
      mesh.castShadow = true
      group.add(mesh)
    }
    return group
  }

  private settle(g: THREE.BufferGeometry) {
    const position = g.getAttribute('position')
    const normal = g.getAttribute('normal')
    const color = g.getAttribute('color')
    const to = new THREE.Vector3()
    const n = new THREE.Vector3()
    const buried = new Uint8Array(position.count)
    for (let i = 0; i < position.count; i++) {
      n.fromBufferAttribute(normal, i)
      let dark = 0
      for (const s of this.shades) {
        to.set(s.x, s.y, s.z).sub(n.clone().fromBufferAttribute(position, i))
        const d = to.length()
        if (d < s.w * 0.95 && this.cores.has(s)) buried[i] = 1
        if (d > s.w) dark += Math.max(0, to.dot(n) / d) * (s.w * s.w) / (d * d)
      }
      const light = 1 - 0.75 * Math.min(1, dark)
      color.setXYZ(i, color.getX(i) * light, color.getY(i) * light, color.getZ(i) * light)
    }
    const index = g.index!
    const visible: number[] = []
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
      if (!(buried[a] && buried[b] && buried[c])) visible.push(a, b, c)
    }
    g.setIndex(visible)
  }
}

function matrix(pos: Vec3, rot: Vec3, scale: Vec3) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')),
    new THREE.Vector3(...scale))
}
