/**
 * Small push-in of the board camera on special moments (pure, no three.js).
 * The camera moves along its ray to the anchor, so the anchor (active figure
 * or die) keeps its place on the screen and everything else spreads around it.
 */

export const PUSH_SECONDS = 1.1
/** Share of the distance covered at most. */
export const PUSH_DEPTH = 0.045

export interface Extents {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

/** 0..1..0 over PUSH_SECONDS: quickly in, slowly back, no jerk at either end. */
export function pushLevel(age: number): number {
  const u = age / PUSH_SECONDS
  if (!(u > 0) || u >= 1) return 0
  return Math.sin(Math.PI * u ** 0.75) ** 2
}

/**
 * Largest push up to `wanted` that keeps `board` inside `free` when it grows
 * around `anchor` (all in normalised screen coordinates, x and y).
 */
export function pushDepth(anchor: { x: number; y: number }, board: Extents, free: Extents, wanted = PUSH_DEPTH): number {
  const side = (from: number, edge: number, limit: number) => {
    const reach = Math.abs(edge - from)
    return reach < 1e-6 ? Infinity : Math.abs(limit - from) / reach
  }
  const zoom = Math.min(
    side(anchor.x, board.minX, Math.min(board.minX, free.minX)),
    side(anchor.x, board.maxX, Math.max(board.maxX, free.maxX)),
    side(anchor.y, board.minY, Math.min(board.minY, free.minY)),
    side(anchor.y, board.maxY, Math.max(board.maxY, free.maxY)),
  )
  return Math.max(0, Math.min(wanted, 1 - 1 / zoom))
}
