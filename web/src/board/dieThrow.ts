/**
 * Rigid-body throw of the die, simulated ahead of time (no three.js, shared by
 * the 3D board and its sounds). A rounded cube falls, bounces, slides and
 * tumbles under gravity and friction until it lies still at the origin.
 *
 * The server decides the value: the throw itself does not know it, the board
 * re-labels the faces so the right one ends up on top (see board3d/dieToss).
 *
 * Only + − × ÷ and sqrt are used, which IEEE 754 defines exactly: a seed gives
 * the same throw in every browser. THROW_SEEDS are picked by a search
 * (dieThrow.test.ts states the criteria).
 */
import { mulberry32 } from '../components/skill/contract'

/** Edge length of the die on the board. */
export const DIE_SIZE = 0.74
/** Corner radius of die mesh and simulated body. */
export const DIE_RADIUS = DIE_SIZE * 0.2

const GRAVITY = 36
const RESTITUTION = 0.3
/** Packed snow swallows some of the roll (per second of contact). */
const SNOW_DRAG = 3.6
const FRICTION = 0.42
/** Slower contacts do not bounce. */
const BOUNCE_SPEED = 0.85
/** Corners this close to the ground count as resting on it. */
const SLOP = 0.0015
const DT = 1 / 960
/** Every n-th step is kept (120 poses per second). */
const KEEP = 8
export const THROW_RATE = 1 / (DT * KEEP)
const MAX_SECONDS = 3
const INERTIA = (DIE_SIZE * DIE_SIZE) / 6

export type Quat = [x: number, y: number, z: number, w: number]
export type Vec = [x: number, y: number, z: number]

export interface Impact {
  /** Seconds after the release. */
  at: number
  /** 0..1, relative to a hard first contact. */
  power: number
  x: number
  z: number
}

export interface DieThrow {
  /** Seconds from the release until the die lies still. */
  duration: number
  /** Poses at THROW_RATE; positions relative to the resting place on the ground. */
  positions: Vec[]
  rotations: Quat[]
  /** Velocities at the release, to lead into the throw smoothly. */
  velocity: Vec
  spin: Vec
  impacts: Impact[]
}

function rotate(q: Quat, v: Vec): Vec {
  const [x, y, z, w] = q
  const tx = 2 * (y * v[2] - z * v[1])
  const ty = 2 * (z * v[0] - x * v[2])
  const tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]
}

export function simulateThrow(seed: number): DieThrow | null {
  const rnd = mulberry32(seed)
  const range = (a: number, b: number) => a + (b - a) * rnd()
  const p: Vec = [0, range(1.5, 2.2), 0]
  const v: Vec = [-range(3.6, 6.2), range(-1.2, 1.8), 0]
  // Mostly forward tumble, with enough side spin that no two throws look alike.
  const w: Vec = [range(-8, 8), range(-6, 6), range(8, 19)]
  let q: Quat = [range(-1, 1), range(-1, 1), range(-1, 1), range(-1, 1)]
  normalize(q)

  const velocity: Vec = [...v]
  const spin: Vec = [...w]
  const positions: Vec[] = []
  const rotations: Quat[] = []
  const impacts: Impact[] = []
  const inner = DIE_SIZE / 2 - DIE_RADIUS
  const corners: Vec[] = []
  for (const x of [-inner, inner]) for (const y of [-inner, inner]) for (const z of [-inner, inner]) corners.push([x, y, z])

  let still = 0
  let quiet = 1
  const steps = MAX_SECONDS / DT
  for (let step = 0; step < steps; step++) {
    if (step % KEEP === 0) {
      positions.push([...p])
      rotations.push([...q])
    }
    v[1] -= GRAVITY * DT

    // Contacts: lowest points of the rounded corners.
    const arms: Vec[] = []
    const targets: number[] = []
    let deepest = 0
    for (const c of corners) {
      const r = rotate(q, c)
      r[1] -= DIE_RADIUS
      const depth = -(p[1] + r[1])
      if (depth < -SLOP) continue
      deepest = Math.max(deepest, depth)
      const vy = v[1] + w[2] * r[0] - w[0] * r[2]
      arms.push(r)
      targets.push(vy < -BOUNCE_SPEED ? -vy * RESTITUTION : 0)
    }
    if (arms.length > 0) {
      const before = v[1]
      const normal = arms.map(() => 0)
      const tx = arms.map(() => 0)
      const tz = arms.map(() => 0)
      for (let it = 0; it < 6; it++) {
        arms.forEach((r, i) => {
          const vy = v[1] + w[2] * r[0] - w[0] * r[2]
          const kn = 1 / (1 + (r[0] * r[0] + r[2] * r[2]) / INERTIA)
          const n = Math.max(0, normal[i]! + (targets[i]! - vy) * kn)
          push(v, w, r, 0, n - normal[i]!, 0)
          normal[i] = n
          // Coulomb friction against the sliding direction.
          const vx = v[0] + w[1] * r[2] - w[2] * r[1]
          const vz = v[2] + w[0] * r[1] - w[1] * r[0]
          const kt = 1 / (1 + (r[0] * r[0] + r[1] * r[1] + r[2] * r[2]) / INERTIA)
          let nx = tx[i]! - vx * kt
          let nz = tz[i]! - vz * kt
          const size = Math.sqrt(nx * nx + nz * nz)
          const limit = FRICTION * n
          if (size > limit) {
            nx *= limit / size
            nz *= limit / size
          }
          push(v, w, r, nx - tx[i]!, 0, nz - tz[i]!)
          tx[i] = nx
          tz[i] = nz
        })
      }
      p[1] += Math.max(0, deepest - SLOP / 2) * 0.3
      for (let k = 0; k < 3; k++) w[k as 0 | 1 | 2]! *= 1 - SNOW_DRAG * DT
      const kick = v[1] - before
      if (kick > 0.75 && quiet > 0.05) {
        impacts.push({ at: step * DT, power: Math.min(1, kick / 9), x: p[0], z: p[2] })
        quiet = 0
      }
    }
    quiet += DT

    for (let k = 0; k < 3; k++) p[k as 0 | 1 | 2]! += v[k as 0 | 1 | 2] * DT
    const [x, y, z, s] = q
    const h = DT / 2
    q = [
      x + h * (w[0] * s + w[1] * z - w[2] * y),
      y + h * (w[1] * s + w[2] * x - w[0] * z),
      z + h * (w[2] * s + w[0] * y - w[1] * x),
      s - h * (w[0] * x + w[1] * y + w[2] * z),
    ]
    normalize(q)

    const speed = v[0] * v[0] + v[1] * v[1] + v[2] * v[2] + (w[0] * w[0] + w[1] * w[1] + w[2] * w[2]) * INERTIA
    still = speed < 0.006 && arms.length >= 4 ? still + DT : 0
    if (still > 0.03) {
      positions.push([...p])
      rotations.push([...q])
      for (const pos of positions) {
        pos[0] -= p[0]
        pos[2] -= p[2]
      }
      for (const i of impacts) {
        i.x -= p[0]
        i.z -= p[2]
      }
      // Drop the tail in which nothing visible moves; the last kept pose is the final one.
      let last = positions.length - 1
      const end = rotations[last]!
      const close = (i: number) => {
        const [a, b] = [positions[i]!, rotations[i]!]
        const dot = b[0] * end[0] + b[1] * end[1] + b[2] * end[2] + b[3] * end[3]
        return Math.abs(a[0]) + Math.abs(a[1] - p[1]) + Math.abs(a[2]) < 0.012 && 1 - Math.abs(dot) < 0.0001
      }
      while (last > 1 && close(last - 1)) last--
      positions.splice(last, positions.length, [0, DIE_SIZE / 2, 0])
      rotations.splice(last, rotations.length, [...q])
      const duration = (positions.length - 1) / THROW_RATE
      return { duration, positions, rotations, velocity, spin, impacts: impacts.filter((i) => i.at <= duration) }
    }
  }
  return null
}

/** Applies an impulse (per unit mass) at arm `r`. */
function push(v: Vec, w: Vec, r: Vec, x: number, y: number, z: number): void {
  v[0] += x
  v[1] += y
  v[2] += z
  w[0] += (r[1] * z - r[2] * y) / INERTIA
  w[1] += (r[2] * x - r[0] * z) / INERTIA
  w[2] += (r[0] * y - r[1] * x) / INERTIA
}

function normalize(q: Quat): void {
  const n = 1 / Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3])
  for (let i = 0; i < 4; i++) q[i as 0 | 1 | 2 | 3]! *= n
}

/** Lively throws that keep clear of tree, stall, lantern and the front fields. */
export const THROW_SEEDS = [20908, 22604, 23194, 1921, 7624, 20933, 22416, 30307, 23586, 15650, 22200, 37697] as const

const cache = new Map<number, DieThrow>()

/** The throw shown for a roll: varies from roll to roll, equal for board and sound. */
export function dieThrowFor(value: number, from: number): DieThrow {
  const seed = THROW_SEEDS[(value * 5 + from * 7) % THROW_SEEDS.length]!
  let t = cache.get(seed)
  if (!t) {
    t = simulateThrow(seed) ?? undefined
    if (!t) throw new Error(`die throw ${seed} does not settle`)
    cache.set(seed, t)
  }
  return t
}
