import type { Pose } from './motion'

/**
 * Who stands where in the finale, how they get there, how they cheer and where
 * the camera looks from (pure, no three.js). The winners stand in the middle
 * and in front, everybody else on the wings, all between the presents and the
 * front fields.
 */

export interface StageSpot {
  x: number
  z: number
  scale: number
  winner: boolean
}

/** Footprint of a figure of scale 1. */
export const FIGURE_RADIUS = 0.58

const WINNERS: readonly (readonly [number, number])[][] = [
  [[0, 3.2]],
  [[-0.86, 3.2], [0.86, 3.2]],
  [[0, 3.25], [-1.2, 3.05], [1.2, 3.05]],
  [[-0.6, 3.25], [0.6, 3.25], [-1.78, 2.9], [1.78, 2.9]],
  [[0, 3.3], [-1.1, 3.1], [1.1, 3.1], [-2.15, 2.65], [2.15, 2.65]],
]
const WINNER_SCALE = [1.06, 0.96, 0.9, 0.86, 0.8]
const OTHER_SCALE = 0.76
/** Places of the others per number of winners, enough for five figures. */
const OTHERS: readonly (readonly [number, number])[][] = [
  [[-1.28, 2.75], [1.28, 2.75], [-2.2, 2.3], [2.2, 2.3]],
  [[-1.95, 2.55], [1.95, 2.55], [0, 2.42]],
  [[-2.25, 2.35], [2.25, 2.35]],
  [[0, 2.42]],
  [],
]

/**
 * Spots for all seats. Within winners and others everybody keeps to the side
 * they come from (`side`, x of their field), so nobody crosses the others' way.
 */
export function arrangeFinale(seats: readonly number[], winners: readonly number[], side: (seat: number) => number = (s) => s): Map<number, StageSpot> {
  const out = new Map<number, StageSpot>()
  const known = seats.filter((s) => winners.includes(s)).slice(0, 5)
  const count = known.length
  const place = (group: readonly number[], spots: readonly (readonly [number, number])[], scale: number, winner: boolean) => {
    const order = [...group].sort((a, b) => side(a) - side(b) || a - b)
    const used = spots.slice(0, order.length).sort((a, b) => a[0] - b[0])
    order.forEach((seat, i) => out.set(seat, { x: used[i]![0], z: used[i]![1], scale, winner }))
  }
  if (count > 0) place(known, WINNERS[count - 1]!, WINNER_SCALE[count - 1]!, true)
  const rest = seats.filter((s) => !out.has(s))
  // Nobody known as winner: everybody stands in the row of five.
  if (count === 0) place(rest.slice(0, 5), WINNERS[4]!, WINNER_SCALE[4]!, false)
  else place(rest, OTHERS[count - 1]!, OTHER_SCALE, false)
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

/** Start and landing time of each figure; the winners land last and together. */
export function gatherTimes(hops: readonly { seat: number; hops: number; winner: boolean }[], climax: number): Map<number, { start: number; land: number }> {
  const out = new Map<number, { start: number; land: number }>()
  const length = (n: number) => n * GATHER_HOP + GATHER_LEAP
  const others = hops.filter((h) => !h.winner).sort((a, b) => a.hops - b.hops || a.seat - b.seat)
  others.forEach((h, i) => {
    const land = Math.max(1.9 + i * 0.22, FIRST_START + length(h.hops))
    out.set(h.seat, { start: land - length(h.hops), land })
  })
  for (const h of hops) if (h.winner) out.set(h.seat, { start: climax - length(h.hops), land: climax })
  return out
}

const JUMP = 0.66
const TAU = Math.PI * 2

/**
 * Adds the joy of a figure `t` seconds after it landed on its spot. Winners
 * leap high and spin on every fourth jump, the others bounce along.
 */
export function cheerPose(p: Pose, t: number, seat: number, winner: boolean, weight: number): Pose {
  if (t <= 0 || weight <= 0) return p
  const beat = winner ? JUMP : JUMP / 1.2
  const clock = (t + seat * 0.13) / beat
  const n = Math.floor(clock)
  const b = clock - n
  // The others pause every third beat.
  const size = weight * (winner ? 1 : n % 3 === seat % 3 ? 0 : 0.36)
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
    position: [1.3 * Math.sin((u - 0.5) * 2.6), 5.9 - 0.2 * u, lerp(18.4, 16, u) * k],
    target: [0, lerp(3.4, 3.1, u), 0],
  }
}

/** Behind the results: further back, the star and the sky stay visible above the panel. */
export function restShot(aspect: number): Shot {
  return { position: [0, 5.4, 19 * room(aspect)], target: [0, 3.5, 0] }
}
