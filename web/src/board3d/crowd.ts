import type { Figure } from '../types/views'

/**
 * Arrangement of several figures sharing one field in the 3D scene (pure, no
 * three.js). The front figure (the active player if present, else the lowest
 * seat) stands in front, the others on an arc behind it, so all five stay
 * distinguishable from the elevated front camera.
 * Offsets are world units relative to the field center (x right, z towards
 * the camera); they stay within a 1.38 × 1.16 tile.
 */

export interface CrowdPlacement {
  dx: number
  dz: number
  scale: number
}

/**
 * Optional exposure rank per seat: lower ranks get the most exposed spots
 * (outer ends of the arc, right before left), higher ranks the spots partly
 * covered by the front figure. Ties fall back to the seat number.
 */
export type CrowdRank = (seat: number) => number

/**
 * Exposure rank per figure: low, wide silhouettes (reindeer in profile,
 * gingerbread, snowman) need the open outer spots; Santa and the elf are tall
 * enough to show above the front figure.
 */
export const FIGURE_CROWD_RANK: Readonly<Record<Figure, number>> = {
  reindeer: 0,
  gingerbread: 1,
  snowman: 2,
  santa: 3,
  elf: 4,
}

/**
 * A lone figure stands a little behind the tile center, so the flat field
 * symbol in front of its feet stays readable below the figure.
 */
export const SINGLE_DZ = -0.2

/** Base figure scale for `count` figures on one field. */
export function crowdBaseScale(count: number): number {
  if (count <= 1) return 1
  if (count === 2) return 0.76
  if (count === 3) return 0.64
  if (count === 4) return 0.56
  return 0.5
}

/**
 * Placements for the seats on one field. `frontSeat` is placed in front; if
 * it is not among `seats`, the lowest seat is. The others fill the arc behind
 * it, the lowest `rank` (default: seat order) on the most visible spots.
 */
export function arrangeCrowd(
  seats: readonly number[],
  frontSeat: number | null,
  rank: CrowdRank = () => 0,
): Map<number, CrowdPlacement> {
  const out = new Map<number, CrowdPlacement>()
  const n = seats.length
  if (n === 0) return out
  if (n === 1) {
    out.set(seats[0]!, { dx: 0, dz: SINGLE_DZ, scale: 1 })
    return out
  }
  const base = crowdBaseScale(n)
  const sorted = [...seats].sort((a, b) => a - b)
  const front = frontSeat !== null && sorted.includes(frontSeat) ? frontSeat : sorted[0]!
  const others = sorted.filter((s) => s !== front).sort((a, b) => rank(a) - rank(b) || a - b)
  if (n === 2) {
    out.set(front, { dx: -0.26, dz: 0.18, scale: base * 1.06 })
    out.set(others[0]!, { dx: 0.28, dz: -0.18, scale: base })
    return out
  }
  out.set(front, { dx: 0, dz: 0.34, scale: base * 1.08 })
  // Spots on an elliptical arc behind the front figure, left to right; the
  // outer ends are wide and shallow so they stay clear of the front figure.
  const m = others.length
  const rx = 0.5
  const rz = 0.4
  const spread = m === 2 ? 0.7 : 0.9
  const spots = Array.from({ length: m }, (_, k) => {
    const angle = Math.PI * (0.5 + spread / 2 - (spread * k) / (m - 1))
    return { dx: round(Math.cos(angle) * rx), dz: round(-Math.sin(angle) * rz + 0.04) }
  })
  // Most exposed first: outermost, and right before left (the reindeer looks right).
  spots.sort((a, b) => Math.abs(b.dx) - Math.abs(a.dx) || b.dx - a.dx)
  others.forEach((seat, k) => out.set(seat, { ...spots[k]!, scale: base }))
  return out
}

function round(v: number): number {
  return Math.round(v * 1000) / 1000
}
