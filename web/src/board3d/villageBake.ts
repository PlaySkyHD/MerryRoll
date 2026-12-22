import * as THREE from 'three'
import type { PoolSpec } from './glow'

/**
 * Light baked into vertex colors once at start: ambient occlusion from a coarse
 * density grid of the village, warm spill from windows and lamps, and a cooler,
 * darker tone on faces turned away. Costs nothing while the game runs.
 */

export interface Glow {
  position: THREE.Vector3
  /** Direction a window shines to; absent for lamps, which shine all around. */
  facing?: THREE.Vector3
  reach: number
  power: number
}

const CELL = 0.13
const BOX = { x: -11.7, y: -0.26, z: -9.6, nx: 180, ny: 32, nz: 124 }

interface Level {
  cell: number
  nx: number
  ny: number
  nz: number
  /** 0..255, saturating. */
  data: Uint8ClampedArray
}

/** 14 directions: axes and cube corners. */
const DIRECTIONS: THREE.Vector3[] = []
for (const x of [-1, 0, 1]) {
  for (const y of [-1, 0, 1]) {
    for (const z of [-1, 0, 1]) {
      const n = Math.abs(x) + Math.abs(y) + Math.abs(z)
      if (n === 1 || n === 3) DIRECTIONS.push(new THREE.Vector3(x, y, z).normalize())
    }
  }
}
/** Distance along a cone, grid level sampled there, and how much a full cell blocks. */
const FAR = [0.16, 0.44, 0.85]
const LEVEL = [0, 1, 2]
const BLOCK = [0.78 / 255, 1.25 / 255, 1.56 / 255]

const { smoothstep } = THREE.MathUtils

export class LightBake {
  private readonly levels: Level[]
  private readonly bins = new Map<number, Glow[]>()

  constructor(occluders: readonly THREE.BufferGeometry[], glows: readonly Glow[]) {
    const base: Level = { cell: CELL, nx: BOX.nx, ny: BOX.ny, nz: BOX.nz, data: new Uint8ClampedArray(BOX.nx * BOX.ny * BOX.nz) }
    for (const g of occluders) splat(g, base)
    // The ground itself.
    for (let k = 0; k < BOX.nz; k++) base.data.fill(255, k * BOX.ny * BOX.nx, (k * BOX.ny + 2) * BOX.nx)
    const half = shrink(base)
    this.levels = [base, half, shrink(half)]
    for (const g of glows) {
      const { x, z } = g.position
      for (let i = Math.floor(x - g.reach); i <= Math.floor(x + g.reach); i++) {
        for (let j = Math.floor(z - g.reach); j <= Math.floor(z + g.reach); j++) {
          const key = i * 1000 + j
          const list = this.bins.get(key)
          if (list) list.push(g)
          else this.bins.set(key, [g])
        }
      }
    }
  }

  /** Share of open surroundings, 0..1. */
  openness(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    // Start clear of the own surface.
    const ox = x + nx * 0.15
    const oy = y + ny * 0.15
    const oz = z + nz * 0.15
    let sum = 0
    let total = 0
    for (let i = 0; i < DIRECTIONS.length; i++) {
      const d = DIRECTIONS[i]!
      const w = d.x * nx + d.y * ny + d.z * nz
      if (w < 0.25) continue
      let light = 1
      for (let s = 0; s < 3 && light > 0.02; s++) {
        const far = FAR[s]!
        light *= Math.max(0, 1 - density(this.levels[LEVEL[s]!]!, ox + d.x * far, oy + d.y * far, oz + d.z * far) * BLOCK[s]!)
      }
      sum += w * light
      total += w
    }
    return total ? sum / total : 1
  }

  warmth(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    const list = this.bins.get(Math.floor(x) * 1000 + Math.floor(z))
    if (!list) return 0
    let sum = 0
    for (let i = 0; i < list.length; i++) {
      const g = list[i]!
      const dx = x - g.position.x
      const dy = y - g.position.y
      const dz = z - g.position.z
      const dd = dx * dx + dy * dy + dz * dz
      if (dd > g.reach * g.reach) continue
      const d = Math.sqrt(dd) + 1e-4
      const hit = Math.max(0, -(dx * nx + dy * ny + dz * nz) / d)
      const edge = (1 - d / g.reach) ** 2
      if (g.facing) {
        const f = g.facing
        const ahead = Math.max(0, (dx * f.x + dy * f.y + dz * f.z) / d)
        const flush = Math.max(0, nx * f.x + ny * f.y + nz * f.z)
        // Glow creeping over the wall around the pane, and light thrown on what lies in front.
        sum += g.power * edge * (1.5 * flush * Math.exp(-(d * d) / 0.06) + 1.5 * (0.2 + ahead) * hit)
      } else {
        sum += (g.power * edge * (0.12 + 0.88 * hit)) / (1 + d * d * 1.6)
      }
    }
    return sum
  }

  /** Multiplies the light into the vertex colors; `depth` scales the occlusion. */
  apply(g: THREE.BufferGeometry, depth = 1, warm = 1, turned = 1): void {
    const p = g.getAttribute('position') as THREE.BufferAttribute
    const n = g.getAttribute('normal') as THREE.BufferAttribute
    const c = g.getAttribute('color') as THREE.BufferAttribute
    const pa = p.array
    const na = n.array
    const ca = c.array
    for (let i = 0; i < pa.length; i += 3) {
      const x = pa[i]!
      const y = pa[i + 1]!
      const z = pa[i + 2]!
      const nx = na[i]!
      const ny = na[i + 1]!
      const nz = na[i + 2]!
      if (z < -9.2) continue
      // Undersides and rear faces are never seen from the front: flat shade will do.
      if (ny < -0.7 || nz < -0.6) {
        for (let j = 0; j < 3; j++) ca[i + j]! *= 0.4 + 0.1 * j
        continue
      }
      const open = 1 - depth * (1 - smoothstep(this.openness(x, y, z, nx, ny, nz), 0.22, 0.94) ** 1.15)
      // Walls darken towards the foot, where snow and damp swallow the light.
      const foot = 1 - depth * 0.42 * (1 - smoothstep(y, 0.02, 0.5)) * smoothstep(0.5 - Math.abs(ny), 0, 0.3)
      // Shade is bluish: red goes first.
      const back = turned * (0.42 * Math.max(0, -nz) + 0.24 * Math.max(0, nx) + 0.3 * Math.max(0, -ny))
      const w = warm * this.warmth(x, y, z, nx, ny, nz)
      ca[i]! *= (0.12 + 0.88 * open) * foot * (1 - back) * (1 + w)
      ca[i + 1]! *= (0.16 + 0.84 * open) * foot * (1 - 0.8 * back) * (1 + 0.52 * w)
      ca[i + 2]! *= (0.28 + 0.72 * open) * (0.25 + 0.75 * foot) * (1 - 0.45 * back) * (1 + 0.08 * w)
    }
    c.needsUpdate = true
  }
}

/** Warm light bouncing off the lit snow in front of doors and lamps. */
export function poolGlows(pools: readonly PoolSpec[]): Glow[] {
  return pools.map((p) => ({ position: new THREE.Vector3(p.x, 0.12, p.z), reach: p.size * 0.5, power: 0.4 }))
}

/** Spreads the surface of all triangles over the grid so that a wall fills its cells. */
function splat(g: THREE.BufferGeometry, l: Level) {
  const p = g.getAttribute('position').array
  const index = g.index!.array
  const { cell } = l
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t]! * 3
    const b = index[t + 1]! * 3
    const c = index[t + 2]! * 3
    const ax = p[a]!
    const ay = p[a + 1]!
    const az = p[a + 2]!
    const ux = p[b]! - ax
    const uy = p[b + 1]! - ay
    const uz = p[b + 2]! - az
    const vx = p[c]! - ax
    const vy = p[c + 1]! - ay
    const vz = p[c + 2]! - az
    const area = length(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
    // Berries, knobs and icicles throw no shade worth the time.
    if (area < 0.0016) continue
    const longest = Math.max(length(ux, uy, uz), length(vx, vy, vz), length(ux - vx, uy - vy, uz - vz))
    const n = Math.max(1, Math.ceil(longest / cell))
    const weight = (255 * area) / (n * n * cell * cell)
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n - i; j++) {
        // Both halves of the small parallelogram; the last column has only one.
        for (let k = 0; k < (j < n - i - 1 ? 2 : 1); k++) {
          const u = (i + (k ? 2 : 1) / 3) / n
          const v = (j + (k ? 2 : 1) / 3) / n
          deposit(l, ax + ux * u + vx * v, ay + uy * u + vy * v, az + uz * u + vz * v, weight)
        }
      }
    }
  }
}

const length = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z)

function deposit(l: Level, x: number, y: number, z: number, w: number) {
  const gx = (x - BOX.x) / l.cell - 0.5
  const gy = (y - BOX.y) / l.cell - 0.5
  const gz = (z - BOX.z) / l.cell - 0.5
  const i = Math.floor(gx)
  const j = Math.floor(gy)
  const k = Math.floor(gz)
  if (i < 0 || j < 0 || k < 0 || i >= l.nx - 1 || j >= l.ny - 1 || k >= l.nz - 1) return
  const fx = gx - i
  const fy = gy - j
  const fz = gz - k
  const at = (k * l.ny + j) * l.nx + i
  const row = l.nx
  const layer = l.nx * l.ny
  const d = l.data
  const a = w * (1 - fy) * (1 - fz)
  const b = w * fy * (1 - fz)
  const c = w * (1 - fy) * fz
  const e = w * fy * fz
  d[at]! += a * (1 - fx)
  d[at + 1]! += a * fx
  d[at + row]! += b * (1 - fx)
  d[at + row + 1]! += b * fx
  d[at + layer]! += c * (1 - fx)
  d[at + layer + 1]! += c * fx
  d[at + layer + row]! += e * (1 - fx)
  d[at + layer + row + 1]! += e * fx
}

function density(l: Level, x: number, y: number, z: number): number {
  const gx = (x - BOX.x) / l.cell - 0.5
  const gy = (y - BOX.y) / l.cell - 0.5
  const gz = (z - BOX.z) / l.cell - 0.5
  const i = Math.floor(gx)
  const j = Math.floor(gy)
  const k = Math.floor(gz)
  if (i < 0 || j < 0 || k < 0 || i >= l.nx - 1 || j >= l.ny - 1 || k >= l.nz - 1) return 0
  const fx = gx - i
  const fy = gy - j
  const fz = gz - k
  const d = l.data
  const at = (k * l.ny + j) * l.nx + i
  const up = at + l.nx
  const deep = l.nx * l.ny
  const near = (d[at]! * (1 - fx) + d[at + 1]! * fx) * (1 - fy) + (d[up]! * (1 - fx) + d[up + 1]! * fx) * fy
  const far = (d[at + deep]! * (1 - fx) + d[at + deep + 1]! * fx) * (1 - fy) + (d[up + deep]! * (1 - fx) + d[up + deep + 1]! * fx) * fy
  return near * (1 - fz) + far * fz
}

/** Next coarser level: mean of eight cells. */
function shrink(l: Level): Level {
  const [nx, ny, nz] = [l.nx >> 1, l.ny >> 1, l.nz >> 1]
  const data = new Uint8ClampedArray(nx * ny * nz)
  const d = l.data
  const layer = l.nx * l.ny
  for (let k = 0, o = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      let at = (2 * k * l.ny + 2 * j) * l.nx
      for (let i = 0; i < nx; i++, o++, at += 2) {
        const b = at + l.nx
        data[o] = (d[at]! + d[at + 1]! + d[b]! + d[b + 1]! + d[at + layer]! + d[at + layer + 1]! + d[b + layer]! + d[b + layer + 1]!) / 8
      }
    }
  }
  return { cell: l.cell * 2, nx, ny, nz, data }
}
