import type { BoardView, LastRoll } from '../types/views'

/**
 * Returns the roll the board should animate when `next` replaces `prev`, or
 * null. A roll is animated exactly once per turn id; the first view after
 * (re)connect is never animated (the board jumps to the state instead).
 */
export function rollToAnimate(prev: BoardView | null, next: BoardView): LastRoll | null {
  if (!prev || !next.lastRoll) return null
  if (prev.lastRoll?.turnId === next.lastRoll.turnId) return null
  return next.lastRoll
}
