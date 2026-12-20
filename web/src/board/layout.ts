/**
 * Pure board geometry shared by the 3D scene and the 2D fallback.
 *
 * Coordinates: x to the right, z towards the viewer (camera / bottom of the
 * screen). Field 0 (Start) sits front-center; indices increase to the right,
 * then around the back.
 */

export interface LoopShape {
  /** Half width of the loop. */
  radiusX: number
  /** Half depth of the loop. */
  radiusZ: number
  /** Superellipse exponent: 2 = ellipse, larger = more rectangular. */
  exponent: number
}

export interface LoopPoint {
  x: number
  z: number
  /** Heading of the loop direction at this point (radians, atan2(dx, dz)). */
  heading: number
}

export const DEFAULT_LOOP: LoopShape = { radiusX: 7.4, radiusZ: 4.4, exponent: 2.6 }

function superellipse(t: number, shape: LoopShape): { x: number; z: number } {
  const p = 2 / shape.exponent
  const s = Math.sin(t)
  const c = Math.cos(t)
  return {
    x: shape.radiusX * Math.sign(s) * Math.abs(s) ** p,
    z: shape.radiusZ * Math.sign(c) * Math.abs(c) ** p,
  }
}

const cache = new Map<string, LoopPoint[]>()

/**
 * Positions of `count` fields evenly spaced by arc length along the loop.
 * Result is cached per (count, shape) and must not be mutated.
 */
export function loopPoints(count: number, shape: LoopShape = DEFAULT_LOOP): readonly LoopPoint[] {
  if (!Number.isInteger(count) || count < 1) throw new RangeError(`invalid field count ${count}`)
  const key = `${count}:${shape.radiusX}:${shape.radiusZ}:${shape.exponent}`
  const hit = cache.get(key)
  if (hit) return hit

  const samples = 4096
  const pts: { x: number; z: number }[] = []
  const cumulative: number[] = [0]
  for (let i = 0; i <= samples; i++) {
    pts.push(superellipse((i / samples) * Math.PI * 2, shape))
    if (i > 0) {
      const a = pts[i - 1]!
      const b = pts[i]!
      cumulative.push(cumulative[i - 1]! + Math.hypot(b.x - a.x, b.z - a.z))
    }
  }
  const total = cumulative[samples]!

  const result: LoopPoint[] = []
  let j = 0
  for (let k = 0; k < count; k++) {
    const target = (k / count) * total
    while (j < samples && cumulative[j + 1]! < target) j++
    const segLen = cumulative[j + 1]! - cumulative[j]!
    const f = segLen > 0 ? (target - cumulative[j]!) / segLen : 0
    const a = pts[j]!
    const b = pts[j + 1]!
    result.push({
      x: a.x + (b.x - a.x) * f,
      z: a.z + (b.z - a.z) * f,
      heading: Math.atan2(b.x - a.x, b.z - a.z),
    })
  }
  cache.set(key, result)
  return result
}

/** Normalizes any integer index onto 0..size-1. */
export function wrapIndex(index: number, size: number): number {
  return ((index % size) + size) % size
}

/** Forward steps needed to go from `from` to `to` on a loop of `size`. */
export function stepsBetween(from: number, to: number, size: number): number {
  return wrapIndex(to - from, size)
}

/** Field indices visited when hopping `steps` forward from `from` (excluding `from`). */
export function hopPath(from: number, steps: number, size: number): number[] {
  const path: number[] = []
  for (let i = 1; i <= steps; i++) path.push(wrapIndex(from + i, size))
  return path
}

export interface SlotOffset {
  /** Offset to the right (screen x), in units of field size. */
  dx: number
  /** Offset towards the viewer (screen depth), in units of field size. */
  dz: number
}

/**
 * Offsets for `count` figures sharing one field, in a camera-aligned frame.
 * Figures are spread mostly sideways with a slight zig-zag in depth so that no
 * figure hides another from an elevated front camera. Units are relative to a
 * field of size 1 (all offsets stay within radius 0.5).
 */
export function arrangeOnField(count: number): SlotOffset[] {
  switch (count) {
    case 0:
      return []
    case 1:
      return [{ dx: 0, dz: 0 }]
    case 2:
      return [{ dx: -0.2, dz: 0 }, { dx: 0.2, dz: 0 }]
    case 3:
      return [{ dx: -0.27, dz: 0.1 }, { dx: 0, dz: -0.12 }, { dx: 0.27, dz: 0.1 }]
    case 4:
      return [
        { dx: -0.33, dz: 0.1 },
        { dx: -0.11, dz: -0.12 },
        { dx: 0.11, dz: 0.1 },
        { dx: 0.33, dz: -0.12 },
      ]
    default: {
      // 5+ (the game has 5 seats): zig-zag line.
      const out: SlotOffset[] = []
      const span = 0.88
      for (let i = 0; i < count; i++) {
        out.push({ dx: -span / 2 + (span * i) / (count - 1), dz: i % 2 === 0 ? 0.12 : -0.14 })
      }
      return out
    }
  }
}

/** Uniform scale applied to figures when crowded on one field. */
export function crowdScale(count: number): number {
  if (count <= 1) return 1
  if (count === 2) return 0.9
  if (count === 3) return 0.8
  return 0.68
}

export interface FigureSlot {
  seat: number
  field: number
  /** Position within the field's group, ordered by seat. */
  slot: number
  /** Number of figures on that field. */
  count: number
  offset: SlotOffset
}

/** Assigns every seat a slot on its field. Deterministic: groups ordered by seat. */
export function figureSlots(players: readonly { seat: number; position: number }[]): Map<number, FigureSlot> {
  const byField = new Map<number, number[]>()
  for (const p of players) {
    const list = byField.get(p.position) ?? []
    list.push(p.seat)
    byField.set(p.position, list)
  }
  const result = new Map<number, FigureSlot>()
  for (const [field, seats] of byField) {
    seats.sort((a, b) => a - b)
    const offsets = arrangeOnField(seats.length)
    seats.forEach((seat, slot) => {
      result.set(seat, { seat, field, slot, count: seats.length, offset: offsets[slot]! })
    })
  }
  return result
}
