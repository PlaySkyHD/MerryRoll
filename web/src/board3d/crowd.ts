/**
 * Arrangement of several figures sharing one field in the 3D scene (pure, no
 * three.js). The front figure (the active player if present, else the lowest
 * seat) stands slightly in front, the others on a shallow arc behind it, so
 * all five stay distinguishable from the elevated front camera.
 * Offsets are world units relative to the field center (x right, z towards
 * the camera); they stay within a 1.38 × 1.16 tile.
 */

export interface CrowdPlacement {
  dx: number
  dz: number
  scale: number
}

/** Base figure scale for `count` figures on one field. */
export function crowdBaseScale(count: number): number {
  if (count <= 1) return 1
  if (count === 2) return 0.84
  if (count === 3) return 0.76
  if (count === 4) return 0.68
  return 0.62
}

/**
 * Placements for the seats on one field (in the given order). `frontSeat` is
 * placed in front; if it is not among `seats`, the first seat is.
 */
export function arrangeCrowd(seats: readonly number[], frontSeat: number | null): Map<number, CrowdPlacement> {
  const out = new Map<number, CrowdPlacement>()
  const n = seats.length
  if (n === 0) return out
  if (n === 1) {
    out.set(seats[0]!, { dx: 0, dz: 0, scale: 1 })
    return out
  }
  const base = crowdBaseScale(n)
  const front = frontSeat !== null && seats.includes(frontSeat) ? frontSeat : seats[0]!
  const others = seats.filter((s) => s !== front)
  if (n === 2) {
    out.set(front, { dx: -0.2, dz: 0.16, scale: base * 1.06 })
    out.set(others[0]!, { dx: 0.24, dz: -0.14, scale: base })
    return out
  }
  out.set(front, { dx: 0, dz: 0.3, scale: base * 1.08 })
  // Others on an elliptical arc behind, left to right.
  const m = others.length
  const rx = n >= 5 ? 0.5 : 0.44
  const rz = 0.33
  const spread = m === 2 ? 0.6 : 0.84
  others.forEach((seat, k) => {
    const t = k / (m - 1)
    const angle = Math.PI * (0.5 + spread / 2 - spread * t)
    out.set(seat, { dx: Math.cos(angle) * rx, dz: -Math.sin(angle) * rz + 0.02, scale: base })
  })
  return out
}
