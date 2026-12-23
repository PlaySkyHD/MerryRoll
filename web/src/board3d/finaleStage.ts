import type { Pose } from './motion'

/**
 * Who stands where in the finale, how they get there, how they cheer and where
 * the camera looks from (pure, no three.js). The first three ranks stand on the
 * podium, everybody else beside it, all between the presents and the front fields.
 */

export interface StageSpot {
  x: number
  /** Height of the step the figure stands on, 0 = in the snow. */
  y: number
  z: number
  scale: number
  winner: boolean
  /** Number on the step, null = beside the podium. */
  step: number | null
}

/** 1 = winner; ties share a rank. */
export interface SeatRank {
  seat: number
  rank: number
}

/** Footprint of a figure of scale 1. */
export const FIGURE_RADIUS = 0.58

/** Steps of the podium (TU-35), all of the same footprint. */
export const STEP = { width: 1.14, depth: 1.1 } as const
export const STEP_HEIGHT: Readonly<Record<number, number>> = { 1: 1.22, 2: 0.97, 3: 0.78 }
const STEP_SCALE: Readonly<Record<number, number>> = { 1: 0.88, 2: 0.84, 3: 0.82 }
const GROUND_SCALE = 0.76
/** Places by rank: middle, left, right, then further out. */
const COLUMNS = [0, -1, 1, -2, 2] as const
const STEP_Z = 2.6
/** Beside the podium; a little back, so the arms stay clear of the steps. */
const GROUND: Readonly<Record<number, readonly [number, number]>> = { 0: [0, 3.2], 1: [1.16, 3.0], 2: [2.28, 2.85] }

/**
 * Spots for all seats by rank (1 = winner, ties share a rank): the first
 * three on the podium as 2 - 1 - 3, everybody else beside it on the side they come
 * from (`side`, x of their field). Without ranks all stand in the snow.
 */
export function arrangeFinale(seats: readonly number[], rankOf: (seat: number) => number | undefined, side: (seat: number) => number = (s) => s): Map<number, StageSpot> {
  const out = new Map<number, StageSpot>()
  const rank = (seat: number) => rankOf(seat) ?? 99
  const risen = seats.filter((s) => rank(s) in STEP_HEIGHT).sort((a, b) => rank(a) - rank(b) || a - b).slice(0, COLUMNS.length)
  risen.forEach((seat, i) => {
    const r = rank(seat)
    out.set(seat, { x: COLUMNS[i]! * STEP.width, y: STEP_HEIGHT[r]!, z: STEP_Z, scale: STEP_SCALE[r]!, winner: r === 1, step: r })
  })
  const rest = seats.filter((s) => !out.has(s)).sort((a, b) => side(a) - side(b) || a - b)
  const free = COLUMNS.slice(risen.length, risen.length + rest.length).sort((a, b) => a - b)
  rest.slice(0, free.length).forEach((seat, i) => {
    const [x, z] = GROUND[Math.abs(free[i]!)]!
    out.set(seat, { x: Math.sign(free[i]!) * x, y: 0, z, scale: GROUND_SCALE, winner: false, step: null })
  })
  return out
}

/** Fields crossed per hop on the way to the front. */
const STRIDE = 2

/**
 * Fields touched on the way from `field` to the front of the board, along the
 * loop and on the shorter side; the last hop leads from there to the spot at `x`.
 */
export function gatherRoute(field: number, x: number, count: number): number[] {
  const at = ((field % count) + count) % count
  // Signed distance to the start field, positive = right-hand side.
  let d = at > count / 2 ? at - count : at
  if (d === count / 2 && x < 0) d = -d
  const exit = d === 0 ? 0 : Math.sign(d) * Math.min(Math.abs(d), Math.abs(x) > 1.6 ? 2 : 1)
  const route: number[] = []
  while (d !== exit) {
    const step = Math.min(STRIDE, Math.abs(d - exit))
    d -= Math.sign(d) * step
    route.push((d + count) % count)
  }
  return route
}

export const GATHER_HOP = 0.3
export const GATHER_LEAP = 0.55
/** Everybody has set off after this time. */
const FIRST_START = 0.25

/** Start and landing time of each figure, last place first; the winners land last and together. */
export function gatherTimes(hops: readonly { seat: number; hops: number; rank: number }[], climax: number): Map<number, { start: number; land: number }> {
  const out = new Map<number, { start: number; land: number }>()
  const length = (n: number) => n * GATHER_HOP + GATHER_LEAP
  let last = 0
  const others = hops.filter((h) => h.rank !== 1).sort((a, b) => b.rank - a.rank || a.hops - b.hops || a.seat - b.seat)
  others.forEach((h, i) => {
    const land = Math.max(1.55 + i * 0.3, last + 0.1, FIRST_START + length(h.hops))
    last = land
    out.set(h.seat, { start: land - length(h.hops), land })
  })
  for (const h of hops) if (h.rank === 1) out.set(h.seat, { start: climax - length(h.hops), land: climax })
  return out
}

/** The podium has grown out of the snow before the first figure can leap onto it. */
export const PODIUM_RISE = { from: 0.1, to: 1.15 } as const

/** How far the podium is up at time `t`, 0..1, with a small overshoot. */
export function podiumRise(t: number): number {
  const u = Math.min(1, Math.max(0, (t - PODIUM_RISE.from) / (PODIUM_RISE.to - PODIUM_RISE.from)))
  const v = u - 1
  return 1 + 2.2 * v * v * v + 1.2 * v * v
}

const JUMP = 0.66
const TAU = Math.PI * 2

/**
 * Adds the joy of a figure `t` seconds after it landed on its spot. Winners
 * leap high, stand for a moment and spin on every fourth beat, the others bounce along.
 */
export function cheerPose(p: Pose, t: number, seat: number, winner: boolean, weight: number): Pose {
  if (t <= 0 || weight <= 0) return p
  const beat = winner ? JUMP : JUMP / 1.2
  const clock = (t + seat * 0.13) / beat
  const n = Math.floor(clock)
  const b = clock - n
  // Winners stand still for one beat before the leap with the spin, the others pause every third beat.
  const size = weight * (winner ? (n % 4 === 2 ? 0 : 1) : n % 3 === seat % 3 ? 0 : 0.36)
  if (b < 0.2) {
    p.stretch -= 0.17 * size * Math.sin((b / 0.2) * Math.PI)
    return p
  }
  const f = (b - 0.2) / 0.8
  const arc = 4 * f * (1 - f)
  p.y += 0.62 * size * arc
  p.stretch += 0.12 * size * Math.sin(f * Math.PI)
  const side = n % 2 ? 1 : -1
  p.roll += 0.13 * size * side * Math.sin(f * Math.PI)
  if (winner && n % 4 === 3) p.yaw += TAU * f * f * (3 - 2 * f)
  else p.yaw += 0.3 * size * side * Math.sin(f * Math.PI)
  return p
}

// ---------- camera ----------

export type Triple = [number, number, number]
export interface Shot {
  position: Triple
  target: Triple
}

const ease = (u: number) => {
  const c = Math.min(1, Math.max(0, u))
  return c * c * c * (c * (c * 6 - 15) + 10)
}
export const easeInOut = ease
const lerp = (a: number, b: number, u: number) => a + (b - a) * u
export const mixShot = (a: Shot, b: Shot, u: number): Shot => ({
  position: a.position.map((v, i) => lerp(v, b.position[i]!, u)) as Triple,
  target: a.target.map((v, i) => lerp(v, b.target[i]!, u)) as Triple,
})

/** Narrow windows step back so the whole group stays in the picture. */
const room = (aspect: number) => Math.max(1, 1.12 / Math.max(0.3, aspect))

/** Low view over the group to tree and sky at time `t`: keeps gliding in, with a slow turn. */
export function finaleShot(t: number, aspect: number): Shot {
  const u = Math.min(1, t / 10.8)
  const k = room(aspect)
  return {
    position: [1.3 * Math.sin((u - 0.5) * 2.6), 7.1 - 0.2 * u, lerp(18.4, 16, u) * k],
    target: [0, lerp(3.4, 3.1, u), 0],
  }
}

/** Behind the results: further back, the star and the sky stay visible above the panel. */
export function restShot(aspect: number): Shot {
  return { position: [0, 5.4, 19 * room(aspect)], target: [0, 3.5, 0] }
}
