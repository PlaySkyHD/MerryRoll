import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { HaloSpec, PoolSpec } from './glow'
import type { Glow } from './villageBake'

/**
 * Building blocks of the village. Every static part is painted with vertex
 * colors and collected per material in a batch, so the whole village needs only
 * a handful of draw calls no matter how many different props stand around.
 */

export type Tint = THREE.ColorRepresentation | ((x: number, y: number, z: number, out: THREE.Color) => void)

/** Seeded pseudo random numbers (Park-Miller). */
export function randomizer(seed: number): () => number {
  let s = Math.max(1, Math.floor(seed)) % 2147483647
  for (let i = 0; i < 3; i++) s = (s * 16807) % 2147483647
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

/** Smooth wave in about -1..1, for soft irregular edges. */
export function wobble(a: number, seed: number): number {
  return 0.6 * Math.sin(a * 2.3 + seed * 1.7) + 0.4 * Math.sin(a * 5.1 + seed * 3.1)
}

export function at(x: number, y: number, z: number, yaw = 0, scale = 1, parent?: THREE.Matrix4): THREE.Matrix4 {
  const m = new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(scale, scale, scale)).setPosition(x, y, z)
  return parent ? m.premultiply(parent) : m
}

export function point(m: THREE.Matrix4, x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z).applyMatrix4(m)
}

/** How texture coordinates are derived: by dominant face, from above in world space, or kept. */
type Projection = 'faces' | 'top' | 'keep'

export class Batch {
  private readonly parts: THREE.BufferGeometry[] = []
  constructor(private readonly projection: Projection, private readonly uvScale = 1) {}

  add(geo: THREE.BufferGeometry, tint: Tint, m?: THREE.Matrix4): void {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute
    const nor = geo.getAttribute('normal') as THREE.BufferAttribute
    const n = pos.count
    if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i))
    const colors = new Float32Array(n * 3)
    const c = new THREE.Color()
    if (typeof tint !== 'function') c.set(tint)
    for (let i = 0; i < n; i++) {
      if (typeof tint === 'function') tint(pos.getX(i), pos.getY(i), pos.getZ(i), c)
      c.toArray(colors, i * 3)
    }
    if (this.projection === 'faces') {
      const uv = new Float32Array(n * 2)
      for (let i = 0; i < n; i++) {
        const ax = Math.abs(nor.getX(i))
        const ay = Math.abs(nor.getY(i))
        const az = Math.abs(nor.getZ(i))
        uv[i * 2] = (ax > ay && ax > az ? pos.getZ(i) : pos.getX(i)) * this.uvScale
        uv[i * 2 + 1] = (ay >= ax && ay >= az ? pos.getZ(i) : pos.getY(i)) * this.uvScale
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    }
    if (m) geo.applyMatrix4(m)
    if (this.projection === 'top') {
      const uv = new Float32Array(n * 2)
      for (let i = 0; i < n; i++) {
        uv[i * 2] = pos.getX(i) * this.uvScale
        uv[i * 2 + 1] = (pos.getY(i) - pos.getZ(i)) * this.uvScale
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    for (const name of Object.keys(geo.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(name)) geo.deleteAttribute(name)
    }
    this.parts.push(geo)
  }

  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts)
    for (const p of this.parts) p.dispose()
    if (!g) throw new Error('merge failed')
    return g
  }

  mesh(material: THREE.Material, name: string, shadow = true): THREE.Mesh {
    const mesh = new THREE.Mesh(this.build(), material)
    mesh.name = name
    mesh.castShadow = shadow
    mesh.receiveShadow = true
    return mesh
  }
}

/** Rising puffs: chimney smoke, steam above the mugs, sparks above the fire. */
export interface PlumeSpec {
  position: THREE.Vector3
  kind: 'smoke' | 'steam' | 'spark'
}

/** Front door: frame of its hinge (leaf towards +x, street towards +z). */
export interface DoorSpec {
  hinge: THREE.Matrix4
  color: number
}

/** Everything the builders contribute to, by material and effect. */
export class Kit {
  readonly paint = new Batch('faces', 1.4)
  readonly snow = new Batch('top', 0.25)
  readonly ice = new Batch('faces')
  readonly glass = new Batch('keep')
  readonly lamp = new Batch('keep')
  /** Snow lying on the ground (no shadow of its own). */
  readonly drift = new Batch('top', 0.25)
  /** Warm sources baked into the vertex colors around them. */
  readonly glows: Glow[] = []
  readonly halos: HaloSpec[] = []
  readonly pools: PoolSpec[] = []
  readonly plumes: PlumeSpec[] = []
  readonly doors: DoorSpec[] = []
  readonly bulbs: THREE.Vector3[] = []

  box(w: number, h: number, d: number, x: number, y: number, z: number, tint: Tint, m?: THREE.Matrix4, rx = 0, rz = 0): void {
    this.paint.add(boxGeo(w, h, d, x, y, z, rx, rz), tint, m)
  }

  /** Beam between two points, square cross-section. */
  beam(a: THREE.Vector3, b: THREE.Vector3, thick: number, tint: Tint, m?: THREE.Matrix4): void {
    this.paint.add(strut(new THREE.BoxGeometry(thick, a.distanceTo(b), thick), a, b), tint, m)
  }

  rod(a: THREE.Vector3, b: THREE.Vector3, radius: number, tint: Tint, m?: THREE.Matrix4, sides = 7): void {
    this.paint.add(strut(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), sides), a, b), tint, m)
  }

  /** Soft pile of snow; `x, y, z` is the middle of its flat underside. */
  heap(w: number, h: number, d: number, x: number, y: number, z: number, m?: THREE.Matrix4, seed = 1, segments = 12): void {
    this.snow.add(heapGeometry(w, h, d, seed, segments).translate(x, y, z), snowTint(y, y + h), m)
  }

  icicle(x: number, y: number, z: number, length: number, m?: THREE.Matrix4): void {
    const g = new THREE.ConeGeometry(0.014 + length * 0.075, length, 4, 1, true).rotateX(Math.PI).translate(x, y - length / 2, z)
    this.ice.add(g, 0xd6e8ff, m)
  }

  /** Swag of fairy lights hanging from `a` to `b` (world space). */
  swag(a: THREE.Vector3, b: THREE.Vector3, sag: number, spacing = 0.2): void {
    const curve = new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, 0.5).setY((a.y + b.y) / 2 - 2 * sag), b)
    this.paint.add(new THREE.TubeGeometry(curve, 10, 0.012, 3), 0x1a2a1e)
    const n = Math.max(2, Math.round(curve.getLength() / spacing))
    for (let i = 0; i < n; i++) {
      const p = curve.getPoint((i + 0.5) / n)
      this.bulbs.push(p.setY(p.y - 0.035))
    }
  }
}

export function boxGeo(w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d)
  if (rx) g.rotateX(rx)
  if (rz) g.rotateZ(rz)
  return g.translate(x, y, z)
}

function strut(g: THREE.BufferGeometry, a: THREE.Vector3, b: THREE.Vector3): THREE.BufferGeometry {
  const dir = b.clone().sub(a).normalize()
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir))
  const mid = a.clone().add(b).multiplyScalar(0.5)
  return g.translate(mid.x, mid.y, mid.z)
}

const SNOW_LIT = new THREE.Color(0xf6f8ff)
const SNOW_LOW = new THREE.Color(0xa9bbe6)

/** Snow turns bluish towards its lower rim, which makes the layer look thick. */
export function snowTint(low: number, high: number): Tint {
  return (_x, y, _z, out) => {
    out.copy(SNOW_LOW).lerp(SNOW_LIT, THREE.MathUtils.smoothstep(y, low, low + (high - low) * 0.6))
  }
}

/** Indexed grid from a parametric surface; `closed` joins the first and last column. */
export function surface(cols: number, rows: number, f: (u: number, v: number, out: THREE.Vector3) => void): THREE.BufferGeometry {
  const pos = new Float32Array((cols + 1) * (rows + 1) * 3)
  const p = new THREE.Vector3()
  const index: number[] = []
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      f(c / cols, r / rows, p)
      p.toArray(pos, (r * (cols + 1) + c) * 3)
      if (r < rows && c < cols) {
        const i = r * (cols + 1) + c
        index.push(i, i + cols + 1, i + 1, i + 1, i + cols + 1, i + cols + 2)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Smooths the normals across the seam of a surface that wraps around in `u`. */
export function closeSeam(g: THREE.BufferGeometry, cols: number): THREE.BufferGeometry {
  const n = g.getAttribute('normal') as THREE.BufferAttribute
  for (let i = 0; i < n.count; i += cols + 1) {
    const j = i + cols
    const v = new THREE.Vector3(n.getX(i) + n.getX(j), n.getY(i) + n.getY(j), n.getZ(i) + n.getZ(j)).normalize()
    n.setXYZ(i, v.x, v.y, v.z)
    n.setXYZ(j, v.x, v.y, v.z)
  }
  return g
}

const boxy = (a: number, e: number) => Math.sign(a) * Math.abs(a) ** e

/** Pillow-like mound with a slightly irregular rounded-rectangle outline. */
export function heapGeometry(w: number, h: number, d: number, seed: number, segments = 12, square = 0.62): THREE.BufferGeometry {
  const rows = segments > 9 ? 4 : 3
  const g = surface(segments, rows, (u, v, out) => {
    const a = u * Math.PI * 2
    const t = (v * Math.PI) / 2
    const r = Math.sin(t) ** 0.8 * (1 + 0.07 * wobble(Math.cos(a) * 2 + Math.sin(a), seed))
    out.set((boxy(Math.sin(a), square) * r * w) / 2, h * Math.cos(t) ** 0.8, (boxy(Math.cos(a), square) * r * d) / 2)
  })
  return closeSeam(g, segments)
}

export interface RoofShape {
  /** Length along the ridge (x) including overhang. */
  length: number
  /** Horizontal distance from the ridge to the eaves including overhang. */
  reach: number
  /** Drop per unit away from the ridge. */
  slope: number
}

/** Thick rounded snow on a saddle roof (ridge along x at y = 0), with an uneven lower edge. */
export function roofSnow(r: RoofShape, thickness: number, seed: number, cover = 1): THREE.BufferGeometry {
  const round = 0.1
  return surface(22, 14, (a, b, out) => {
    // Denser samples at the rim, where the pillow bends down.
    const u = Math.sin((a - 0.5) * Math.PI)
    const v = Math.sin((b - 0.5) * Math.PI)
    const x = (u * r.length) / 2 * (1 + 0.018 * wobble(v * 3, seed + 2))
    const wave = wobble(x * 1.9 + Math.sign(v) * 2, seed)
    const edge = Math.abs(v)
    const z = v * r.reach * (cover + Math.abs(v) ** 4 * wave * (cover < 1 ? 0.07 : 0.035))
    const base = -(Math.sqrt(z * z + round * round) - round) * r.slope
    const dome = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 7)) * Math.sqrt(Math.max(0, 1 - Math.abs(v) ** 5))
    // Snow creeps downhill: thin on the ridge, a heavy lip at the eaves that sags over the edge.
    const creep = 0.78 + 0.5 * THREE.MathUtils.smoothstep(edge, 0.25, 0.85)
    const sag = cover < 1 ? 0 : 0.075 * THREE.MathUtils.smoothstep(edge, 0.86, 1) * (0.7 + 0.5 * wave)
    out.set(x, base - 0.015 - sag + thickness * dome * creep * (1 + 0.3 * wobble(x * 2 + z * 3, seed + 5)), z)
  })
}

export function roofSnowTint(r: RoofShape, thickness: number): Tint {
  return (x, y, z, out) => {
    const lift = (y + Math.abs(z) * r.slope) / thickness
    out.copy(SNOW_LOW).lerp(SNOW_LIT, THREE.MathUtils.smoothstep(lift, 0, 0.75))
    // Bluer down the slope, with soft wind-blown patches: the roof keeps its volume from afar.
    const down = Math.abs(z) / r.reach
    out.lerp(SNOW_LOW, 0.5 * down ** 1.5 + 0.12 + 0.12 * wobble(x * 1.7 + z * 2.6, 3))
  }
}
