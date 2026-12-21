/** Below ~26 fps on average counts as stutter; the 30 fps cap of iPad low power mode does not. */
const SLOW_FRAME = 0.038
/** Seconds per measurement; two slow ones in a row lower the resolution. */
const WINDOW = 2
/** Longer gaps are pauses (background tab, dialog), not rendering. */
const PAUSE = 1
const STEP = 0.25
const MIN_RATIO = 1

export interface QualityGuard {
  /** Reports the interval since the last frame; returns a new, lower pixel ratio or null. */
  frame(seconds: number): number | null
}

/** Lowers the pixel ratio step by step when the board keeps stuttering. Never goes back up, to avoid flicker. */
export function createQualityGuard(initial: number): QualityGuard {
  let ratio = initial
  let elapsed = 0
  let frames = 0
  let slowWindows = 0
  return {
    frame(seconds) {
      if (ratio <= MIN_RATIO || seconds > PAUSE) return null
      elapsed += seconds
      frames++
      if (elapsed < WINDOW) return null
      slowWindows = elapsed / frames > SLOW_FRAME ? slowWindows + 1 : 0
      elapsed = 0
      frames = 0
      if (slowWindows < 2) return null
      slowWindows = 0
      ratio = Math.max(MIN_RATIO, ratio - STEP)
      return ratio
    },
  }
}
