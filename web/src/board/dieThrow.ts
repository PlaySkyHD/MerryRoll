/**
 * Rigid-body throw of the die, simulated ahead of time (no three.js, shared by
 * the 3D board and its sounds). A rounded cube falls, bounces, slides and
 * tumbles under gravity and friction until it lies still at the origin.
 *
 * The server decides the value: the throw itself does not know it, the board
 * re-labels the faces so the right one ends up on top (see board3d/dieToss).
 *
 * Only + − × ÷ and sqrt are used, which IEEE 754 defines exactly: a seed gives
 * the same throw in every browser. THROWS are picked by a search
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

/** One way to throw the die: simulated motion, resting place on the board and side it comes in from. */
export interface ThrowPlan {
  seed: number
  /** Resting place: open snow between two front fields, so no figure hides the result. */
  x: number
  z: number
  /** Where the throw comes from (angle from +x towards +z, radians). */
  from: number
}

/**
 * Lively throws that keep clear of tree, stalls, fire, lanterns, residents and
 * the front fields, in groups of `THROWS_PER_PLACE`. Neighbouring groups lie
 * on opposite sides: the die is thrown from where it lies to the other side.
 */
export const THROWS_PER_PLACE = 6
export const THROWS: readonly ThrowPlan[] = [
  // right of the middle, from the pond
  { seed: 23138, x: 0.99, z: 2.34, from: 3.15 },
  { seed: 20908, x: 0.96, z: 2.34, from: 2.84 },
  { seed: 49814, x: 0.86, z: 2.34, from: 2.64 },
  { seed: 892, x: 0.9, z: 2.34, from: 3.51 },
  { seed: 11991, x: 1.05, z: 2.34, from: 2.74 },
  { seed: 13043, x: 0.94, z: 2.34, from: 3.43 },
  // left of the middle, from the fire
  { seed: 29130, x: -1, z: 2.34, from: 0.22 },
  { seed: 38351, x: -0.8, z: 2.3, from: 0.16 },
  { seed: 5427, x: -0.83, z: 2.34, from: -0.52 },
  { seed: 7861, x: -1.08, z: 2.34, from: -0.01 },
  { seed: 8366, x: -0.88, z: 2.34, from: 0.34 },
  { seed: 32697, x: -1.06, z: 2.34, from: 0.18 },
  // far right, from the pond
  { seed: 11435, x: 2.14, z: 2.11, from: 2.85 },
  { seed: 42756, x: 1.96, z: 2.15, from: 2.96 },
  { seed: 39895, x: 2.11, z: 2.29, from: 2.92 },
  { seed: 53899, x: 1.93, z: 1.96, from: 2.86 },
  { seed: 43883, x: 1.92, z: 2.34, from: 2.92 },
  { seed: 5947, x: 2.13, z: 2.14, from: 3.04 },
  // far left, from the fire
  { seed: 57029, x: -2.14, z: 2.34, from: 0.19 },
  { seed: 37918, x: -2.27, z: 2.34, from: 0.32 },
  { seed: 29087, x: -2.26, z: 2.22, from: -0.02 },
  { seed: 52291, x: -2.18, z: 2.24, from: 0.25 },
  { seed: 30371, x: -2.24, z: 2.31, from: -0.01 },
  { seed: 49160, x: -2.33, z: 2.34, from: 0.19 },
]
/** Where the die lies before the first roll. */
export const FIRST_PLACE = { x: -0.95, z: 2.15 }

const SEATS = 5
const ROUNDS_PER_STAGE = 2

/** Running number of a turn from its id `s{stage}-r{round}-p{seat}`. */
function turnNumber(turnId: string): number {
  const m = /^s(\d+)-r(\d+)-p(\d+)/.exec(turnId)
  return m ? ((Number(m[1]) - 1) * ROUNDS_PER_STAGE + Number(m[2]) - 1) * SEATS + Number(m[3]) : 0
}

const cache = new Map<number, DieThrow>()

/**
 * The throw shown for a roll: another place and another motion every turn, but
 * the same for board, sound and a reloaded page.
 */
export function dieThrowFor(roll: { turnId: string; value: number }): ThrowPlan & { thrown: DieThrow } {
  const turn = turnNumber(roll.turnId)
  const places = THROWS.length / THROWS_PER_PLACE
  const variant = (roll.value + Math.floor(turn / places)) % THROWS_PER_PLACE
  const plan = THROWS[(turn % places) * THROWS_PER_PLACE + variant]!
  let thrown = cache.get(plan.seed)
  if (!thrown) {
    thrown = simulateThrow(plan.seed) ?? undefined
    if (!thrown) throw new Error(`die throw ${plan.seed} does not settle`)
    cache.set(plan.seed, thrown)
  }
  return { ...plan, thrown }
}
