import * as THREE from 'three'
import type { LoopShape } from '../board/layout'
import { at, Batch, closeSeam, randomizer, surface, wobble, type Kit } from './villageKit'

/** Snowy ground with drifts and tracks, firs, shrubs, the frozen pond and the hills behind the village. */

export interface Spot {
  x: number
  z: number
}

const { smoothstep, lerp } = THREE.MathUtils

/** 1 on the loop line, growing outwards. */
function loopRadius(x: number, z: number, loop: LoopShape): number {
  const n = loop.exponent
  return (Math.abs(x / loop.radiusX) ** n + Math.abs(z / loop.radiusZ) ** n) ** (1 / n)
}

function pathDistance(x: number, z: number, path: readonly Spot[]): number {
  let best = Infinity
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i]!
    const b = path[i + 1]!
    const dx = b.x - a.x
    const dz = b.z - a.z
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
    best = Math.min(best, Math.hypot(x - a.x - t * dx, z - a.z - t * dz))
  }
  return best
}

export const POND = { x: -3.55, z: 2.35, rx: 1.12, rz: 0.62 }

/** Rounded kidney outline of the pond, `grow` widens it. */
export function pondEdge(a: number, grow = 0): THREE.Vector3 {
  const r = 1 + 0.07 * Math.sin(2 * a + 0.6) + 0.05 * Math.sin(3 * a)
  return new THREE.Vector3(POND.x + Math.sin(a) * (POND.rx * r + grow), 0, POND.z + Math.cos(a) * (POND.rz * r + grow))
}

/** Trodden paths: between the stalls and the fire, along the houses, and one to the woodpile. */
const PATHS: Spot[][] = [
  [{ x: -3.5, z: 1.35 }, { x: -2.2, z: 1.75 }, { x: -1.3, z: 2.75 }, { x: 1.2, z: 2.75 }, { x: 2.3, z: 1.9 }, { x: 3.5, z: 1.4 }],
  [{ x: 2.3, z: 1.9 }, { x: 3.2, z: 2.4 }, { x: 4.6, z: 2.6 }],
  [{ x: -8, z: -4.9 }, { x: -4.7, z: -5.5 }, { x: 0, z: -5.6 }, { x: 4.7, z: -5.5 }, { x: 8, z: -4.9 }],
  [{ x: -3.9, z: -0.3 }, { x: -4.3, z: -1.2 }, { x: -3.4, z: -2.6 }],
  [{ x: 3.9, z: -0.3 }, { x: 4.3, z: -1.2 }, { x: 3.4, z: -2.6 }],
]

export interface GroundPlan {
  loop: LoopShape
  /** Places kept level so that light pools and buildings sit flat. */
  level: readonly (Spot & { r: number })[]
  /** Soft contact shadows baked into the snow. */
  contact: readonly (Spot & { r: number; strength?: number })[]
}

/** Height of the snow: level inside and around the loop, gentle drifts beyond. */
export function groundHeight(x: number, z: number, plan: Pick<GroundPlan, 'loop' | 'level'>): number {
  const r = loopRadius(x, z, plan.loop)
  let mask = smoothstep(r, 1.17, 1.55) * (z < 0 ? smoothstep(Math.abs(x), 9, 11) + smoothstep(-z, 8, 11) : 1)
  if (mask <= 0) return 0
  for (const l of plan.level) mask *= smoothstep(Math.hypot(x - l.x, z - l.z), l.r * 0.65, l.r * 1.25)
  return Math.min(1, mask) * (0.2 + 0.13 * Math.sin(x * 0.75 + 0.6 * Math.sin(z * 0.8)) + 0.09 * Math.cos(z * 1.3 - x * 0.35))
}

const GRID = { x0: -13, x1: 13, z0: -10.5, z1: 8.5, cols: 92, rows: 66 }
/** Area covered by the track relief (normal map). */
const TRACK_AREA = { x0: -10.5, z0: -7.5, w: 21, d: 15.75 }

export function groundGeometry(plan: GroundPlan): THREE.BufferGeometry {
  const { cols, rows } = GRID
  // Only the outermost ring of the fine grid reaches out to the horizon.
  const stretch = (i: number, n: number, a: number, b: number) => (i === 0 ? a - 32 : i === n ? b + 32 : lerp(a, b, (i - 1) / (n - 2)))
  const g = surface(cols, rows, (u, v, out) => {
    const x = stretch(Math.round(u * cols), cols, GRID.x0, GRID.x1)
    const z = stretch(Math.round(v * rows), rows, GRID.z0, GRID.z1)
    out.set(x, Math.abs(x) > 14 || z < -11 || z > 9 ? 0 : groundHeight(x, z, plan), z)
  })
  const pos = g.getAttribute('position')
  const uv = g.getAttribute('uv')
  const uv1 = new Float32Array(pos.count * 2)
  const colors = new Float32Array(pos.count * 3)
  const lit = new THREE.Color(0xdbe5fa)
  const mid = new THREE.Color(0x8597c4)
  const dark = new THREE.Color(0x1a274d)
  const trodden = new THREE.Color(0xa99fae)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    uv.setXY(i, x / 4, -z / 4)
    uv1[i * 2] = (x - TRACK_AREA.x0) / TRACK_AREA.w
    uv1[i * 2 + 1] = 1 - (z - TRACK_AREA.z0) / TRACK_AREA.d
    const e = Math.hypot(x / 9.6, (z - 0.3) / 6.4)
    if (e < 1) c.copy(lit)
    else if (e < 1.5) c.copy(lit).lerp(mid, (e - 1) / 0.5)
    else c.copy(mid).lerp(dark, Math.min(1, (e - 1.5) / 0.9))
    // Broad soft variation, brighter crests on the drifts.
    c.multiplyScalar(0.95 + 0.05 * wobble(x * 0.5 + z * 0.3, 2) + pos.getY(i) * 0.35)
    for (const [k, path] of PATHS.entries()) {
      const d = pathDistance(x, z, path) + 0.08 * wobble(x + z * 1.7, 3)
      c.lerp(trodden, (k < 3 ? 0.42 : 0.26) * (1 - smoothstep(d, 0.12, 0.62)))
    }
    for (const s of plan.contact) {
      const d = Math.hypot(x - s.x, z - s.z)
      if (d < s.r * 1.6) c.multiplyScalar(1 - (s.strength ?? 0.35) * (1 - smoothstep(d, s.r * 0.5, s.r * 1.6)))
    }
    // Compress the snow under the ring of tiles.
    const r = loopRadius(x, z, plan.loop)
    const distance = r === 0 ? Infinity : (Math.abs(r - 1) * Math.hypot(x, z)) / r
    c.multiplyScalar(0.72 + 0.28 * smoothstep(distance, 0.35, 1.15))
    c.toArray(colors, i * 3)
  }
  g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2))
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g
}

/** Normal map with footprints, trodden snow, sled runners and hare tracks, computed from a small height field. */
export function trackTexture(sled: readonly Spot[]): THREE.CanvasTexture {
  const W = 1024
  const H = 768
  const S = W / TRACK_AREA.w
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = '#808080'
  g.fillRect(0, 0, W, H)
  const px = (p: Spot) => [(p.x - TRACK_AREA.x0) * S, (p.z - TRACK_AREA.z0) * S] as const
  const rnd = randomizer(77)

  const print = (x: number, z: number, heading: number, len: number, wide: number, alpha: number) => {
    const [a, b] = px({ x, z })
    g.save()
    g.translate(a, b)
    g.rotate(-heading)
    g.fillStyle = `rgba(190,190,190,${alpha * 0.5})`
    g.beginPath()
    g.ellipse(0, 0, wide * S * 0.95, len * S * 0.85, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = `rgba(20,20,20,${alpha})`
    g.beginPath()
    g.ellipse(0, 0, wide * S * 0.5, len * S * 0.5, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }
  /** Walks along a path and leaves alternating prints. */
  const walk = (path: readonly Spot[], step: number, side: number, len: number, alpha: number) => {
    let left = 1
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i]!
      const b = path[i + 1]!
      const dist = Math.hypot(b.x - a.x, b.z - a.z)
      const heading = Math.atan2(b.x - a.x, b.z - a.z)
      for (let d = 0; d < dist; d += step) {
        const t = d / dist
        left = -left
        const ox = Math.cos(heading) * side * left + (rnd() - 0.5) * 0.04
        const oz = -Math.sin(heading) * side * left + (rnd() - 0.5) * 0.04
        print(lerp(a.x, b.x, t) + ox, lerp(a.z, b.z, t) + oz, heading + (rnd() - 0.5) * 0.4, len, len * 0.52, alpha)
      }
    }
  }
  const line = (path: readonly Spot[], offset: number) => {
    const pts = path.map((p, i) => {
      const q = path[Math.min(path.length - 1, i + 1)]!
      const o = path[Math.max(0, i - 1)]!
      const h = Math.atan2(q.x - o.x, q.z - o.z)
      return px({ x: p.x + Math.cos(h) * offset, z: p.z - Math.sin(h) * offset })
    })
    for (const [width, tone] of [[9, 'rgba(180,180,180,0.5)'], [4.5, 'rgba(40,40,40,0.8)']] as const) {
      g.strokeStyle = tone
      g.lineWidth = width
      g.lineJoin = 'round'
      g.beginPath()
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.stroke()
    }
  }
  // Paths: many overlapping prints read as trodden snow.
  for (const [k, path] of PATHS.entries()) {
    for (let pass = 0; pass < (k < 3 ? 4 : 1); pass++) walk(path, 0.27 + pass * 0.05, 0.08 + pass * 0.075, 0.2, 0.5)
  }
  walk([{ x: 8.9, z: 7.4 }, { x: 8.1, z: 6.2 }, { x: 7.5, z: 5.5 }], 0.34, 0.09, 0.2, 0.7)
  walk([{ x: -3.6, z: 5.15 }, { x: -1.5, z: 5.75 }, { x: 1.2, z: 5.6 }, { x: 3.4, z: 6.1 }, { x: 5, z: 7 }], 0.36, 0.09, 0.2, 0.7)
  line(sled, -0.17)
  line(sled, 0.17)
  // A hare crossed the meadow behind the tree.
  const hare = [{ x: -5.6, z: -0.2 }, { x: -5.2, z: -2.1 }, { x: -1.8, z: -2.9 }, { x: 1.5, z: -2.7 }]
  for (let i = 0; i < hare.length - 1; i++) {
    const a = hare[i]!
    const b = hare[i + 1]!
    const n = Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 0.42)
    const h = Math.atan2(b.x - a.x, b.z - a.z)
    for (let j = 0; j < n; j++) {
      const x = lerp(a.x, b.x, j / n)
      const z = lerp(a.z, b.z, j / n)
      for (const [f, s, l] of [[0.09, 0.05, 0.11], [0.09, -0.05, 0.11], [-0.04, 0.012, 0.06], [-0.13, -0.012, 0.06]] as const) {
        print(x + Math.sin(h) * f + Math.cos(h) * s, z + Math.cos(h) * f - Math.sin(h) * s, h, l, l * 0.5, 0.75)
      }
    }
  }

  const image = g.getImageData(0, 0, W, H)
  const src = image.data
  let height = new Float32Array(W * H)
  for (let i = 0; i < height.length; i++) height[i] = src[i * 4]! / 255
  // Soften the edges like settled powder.
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(height)
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x
        next[i] = (4 * height[i]! + 2 * (height[i - 1]! + height[i + 1]! + height[i - W]! + height[i + W]!)
          + height[i - W - 1]! + height[i - W + 1]! + height[i + W - 1]! + height[i + W + 1]!) / 16
      }
    }
    height = next
  }
  const depth = 3.2
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1
      const nx = edge ? 0 : (height[i - 1]! - height[i + 1]!) * depth
      const ny = edge ? 0 : (height[i + W]! - height[i - W]!) * depth
      const l = 127.5 / Math.hypot(nx, ny, 1)
      src[i * 4] = 127.5 + nx * l
      src[i * 4 + 1] = 127.5 + ny * l
      src[i * 4 + 2] = 127.5 + l
    }
  }
  g.putImageData(image, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.channel = 1
  tex.anisotropy = 4
  return tex
}

const NEEDLE_DARK = new THREE.Color(0x0f3a26)
const NEEDLE_TIP = new THREE.Color(0x2f7a4c)

/**
 * One fir in a single geometry: drooping, lobed skirts of branches, each with a
 * soft cushion of snow that follows the branches and leaves green tips free.
 */
export function firGeometry(tiers: number, seed: number): THREE.BufferGeometry {
  const batch = new Batch('faces', 1.4)
  batch.add(new THREE.CylinderGeometry(0.08, 0.12, 0.4, 6).translate(0, 0.2, 0), 0x4a2f22)
  const height = 2.35
  const rnd = randomizer(seed * 7 + 3)
  for (let t = 0; t < tiers; t++) {
    const f = t / tiers
    const R = 0.86 * (1 - f) ** 0.85 + 0.1
    const top = lerp(1.15, height, (t + 0.35) / (tiers - 0.65))
    const drop = lerp(0.98, 0.66, f)
    const lobes = Math.max(5, 8 - t)
    const cols = lobes * 4
    const turn = seed + t * 1.3
    // Every branch has its own length and its own load of snow.
    const branch = Array.from({ length: lobes }, () => 0.86 + rnd() * 0.28)
    const load = Array.from({ length: lobes }, () => 0.72 + rnd() * 0.3)
    const pick = (list: number[], u: number) => list[Math.round(u * lobes) % lobes]!
    const shape = (u: number, s: number, lift: number, out: THREE.Vector3) => {
      const a = u * Math.PI * 2
      const wave = Math.cos(lobes * a)
      const tip = wave > 0.99 ? 1 : wave < -0.99 ? -1 : 0.45 + 0.5 * wave // rounded tips, narrow notches
      const long = 1 + (pick(branch, u) - 1) * Math.max(0, tip)
      const r = R * s ** 0.82 * (1 + 0.17 * s * s * tip) * lerp(1, long, s)
      const y = top - drop * s ** 1.15 - 0.1 * s ** 3 * tip * (R + 0.3) * long + 0.09 * s * (0.5 + 0.5 * tip) * R + lift
      out.set(Math.sin(a + turn) * r, y, Math.cos(a + turn) * r)
    }
    const green = surface(cols, 2, (u, v, out) => shape(u, v ** 0.8, 0, out))
    batch.add(closeSeam(green, cols), (x, _y, z, out) => out.copy(NEEDLE_DARK).lerp(NEEDLE_TIP, smoothstep(Math.hypot(x, z) / R, 0.55, 1.15)))
    const rows = [0, 0.42, 0.84, 0.87]
    const snow = surface(cols, rows.length - 1, (u, v, out) => {
      const i = Math.round(v * (rows.length - 1))
      // Long tongues on the branches, short ones between them.
      const tip = Math.sqrt(0.5 + 0.5 * Math.cos(lobes * u * Math.PI * 2))
      const reach = lerp(0.6, pick(load, u) * 1.1, tip)
      const s = Math.min(0.95, rows[i]! * (i > 1 ? reach : 1))
      shape(u, s, [0.05, 0.09, 0.075, -0.02][i]! * (0.6 + 0.5 * R), out)
    })
    batch.add(closeSeam(snow, cols), (x, _y, z, out) => out.set(0xf4f7ff).lerp(SNOW_RIM, smoothstep(Math.hypot(x, z) / R, 0.6, 0.98)))
  }
  return batch.build()
}
const SNOW_RIM = new THREE.Color(0xbccbee)

/** Low evergreen shrub under a cap of snow, with a few red berries. */
export function shrub(k: Kit, x: number, y: number, z: number, size: number, seed: number) {
  const rnd = randomizer(seed * 13 + 1)
  const m = at(x, y, z, rnd() * 6, size)
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + rnd()
    const d = i ? 0.2 : 0
    const r = 0.2 + rnd() * 0.07
    const bx = Math.sin(a) * d
    const bz = Math.cos(a) * d
    k.paint.add(
      new THREE.IcosahedronGeometry(r, 1).scale(1, 0.85, 1).translate(bx, 0.15, bz),
      (_x, py, _z, out) => out.copy(NEEDLE_DARK).lerp(NEEDLE_TIP, smoothstep(py, 0, 0.35)),
      m,
    )
    k.heap(r * 1.6, r * 0.62, r * 1.6, bx, 0.17 + r * 0.36, bz, m, seed + i, 10)
    for (const o of [-0.9, 0, 0.8]) {
      const berry = new THREE.OctahedronGeometry(0.028).translate(bx + Math.sin(a + o) * r, 0.17 + 0.03 * o, bz + Math.cos(a + o) * r)
      k.paint.add(berry, 0xc22532, m)
    }
  }
}

/** Frozen pond with skating marks inside a soft bank of snow. */
export function buildPond(k: Kit) {
  const seg = 40
  const ice = surface(seg, 4, (u, v, out) => {
    const a = u * Math.PI * 2
    const e = pondEdge(a, 0.06)
    out.set(lerp(POND.x, e.x, v), 0.016, lerp(POND.z, e.z, v))
  })
  const deep = new THREE.Color(0x4d7fb5)
  const rim = new THREE.Color(0xd4e8fb)
  k.ice.add(ice, (x, _y, z, out) => {
    const d = Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz)
    out.copy(deep).lerp(rim, smoothstep(d, 0.45, 1.05))
  })
  // Bank: rises softly outside, falls steeply to the ice.
  const bank = surface(seg, 5, (u, v, out) => {
    const a = u * Math.PI * 2
    const i = Math.round(v * 5)
    const bump = 0.8 + 0.35 * wobble(a * 2, 4)
    const e = pondEdge(a, [-0.02, 0.02, 0.09, 0.18, 0.28, 0.4][i]!)
    out.set(e.x, [0.01, 0.06, 0.1, 0.085, 0.04, -0.01][i]! * bump, e.z)
  })
  k.snow.add(closeSeam(bank, seg), (_x, y, _z, out) => out.set(y < 0.02 ? 0xc9d6f4 : 0xf6f8ff))
  // Loops left by skates.
  for (const [cx, cz, r, from, len] of [[-0.36, 0.06, 0.27, 0.4, 5.4], [-0.2, 0.75, 0.95, 2.5, 1.5], [0.5, 0.5, 0.75, 2.7, 1.2], [0.55, 0.02, 0.16, 1, 3.4]] as const) {
    k.ice.add(
      surface(22, 1, (u, v, out) => {
        const a = from + u * len
        const w = r + (v - 0.5) * 0.018
        out.set(POND.x + cx + Math.sin(a) * w * 1.25, 0.021, POND.z + cz + Math.cos(a) * w * 0.8)
      }),
      0xf4faff,
    )
  }
  // Dry reeds at the back edge.
  const rnd = randomizer(9)
  for (let i = 0; i < 9; i++) {
    const e = pondEdge(Math.PI * 0.86 + i * 0.075, 0.02 + rnd() * 0.08)
    const h = 0.26 + rnd() * 0.2
    const tip = new THREE.Vector3(e.x + (rnd() - 0.5) * 0.12, h, e.z + (rnd() - 0.5) * 0.08)
    k.rod(e, tip, 0.009, 0xa98d5c, undefined, 4)
    if (i % 2 === 0) k.rod(tip, tip.clone().add(new THREE.Vector3(0, 0.1, 0)), 0.022, 0x6e4527, undefined, 6)
  }
}

/** Rolling hills with dark forest edges; mostly swallowed by the fog. */
export function hillsGeometry(): THREE.BufferGeometry {
  const batch = new Batch('top', 0.12)
  const crest = (x: number, row: number) => 1.9 + row * 1.5 + 1.2 * Math.sin(x * 0.19 + row * 2) + 0.7 * Math.sin(x * 0.43 + row)
  const rnd = randomizer(21)
  for (const row of [0, 1]) {
    const z = -17 - row * 6
    batch.add(
      surface(40, 6, (u, v, out) => {
        const x = (u - 0.5) * 64
        const s = Math.sin((v * Math.PI) / 2)
        out.set(x, crest(x, row) * (s === 0 ? 1 : Math.cos((v * Math.PI) / 2) ** 0.8), z + s * 4.5)
      }),
      row ? 0x7f90c0 : 0x9aaad6,
    )
    for (let i = 0; i < 46; i++) {
      const x = (rnd() - 0.5) * 56
      const h = 0.8 + rnd() * 0.9
      const d = rnd()
      const y = crest(x, row) * Math.cos((d * 0.6 * Math.PI) / 2) ** 0.8 - 0.3
      const cone = new THREE.ConeGeometry(h * 0.33, h, 6, 1, true).translate(x, y + h / 2, z + Math.sin((d * 0.6 * Math.PI) / 2) * 4.5)
      batch.add(cone, (_x, cy, _z, out) => out.set(cy > y + h * 0.75 ? 0xa8b8dc : 0x1f4a3c))
    }
  }
  return batch.build()
}
