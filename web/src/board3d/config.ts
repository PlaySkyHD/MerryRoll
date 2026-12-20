/** Pure scene configuration helpers (no three.js import, unit-testable). */

/** Hard cap for the renderer pixel ratio (iPad budget). */
export const MAX_PIXEL_RATIO = 2
/** Default cap if the caller does not request a specific ratio. */
export const DEFAULT_PIXEL_RATIO_CAP = 1.5

/**
 * Pixel ratio for the renderer: by default min(devicePixelRatio, 1.5); an
 * explicit request is honoured but never above 2 and never below 0.5.
 */
export function resolvePixelRatio(devicePixelRatio: number, requested?: number): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1
  const wanted = requested ?? Math.min(dpr, DEFAULT_PIXEL_RATIO_CAP)
  return Math.min(MAX_PIXEL_RATIO, Math.max(0.5, wanted))
}

/** Durations in seconds for the roll animation. */
export const TIMING = {
  dieToss: 1.7,
  dieHold: 0.35,
  hop: 0.3,
  rearrange: 0.25,
  reducedMove: 0.3,
} as const

/**
 * The die's ground contacts during the toss (seconds from the start) and the
 * height it bounces back up to after each of them (0 = stays down). The last
 * contact lands on the rolled face; the sound's clacks follow these times.
 */
export const DIE_BOUNCES = [
  { at: 0.5, rebound: 0.95 },
  { at: 1.02, rebound: 0.38 },
  { at: 1.38, rebound: 0.12 },
  { at: 1.58, rebound: 0 },
] as const

/** Total roll animation length in seconds for `steps` hops (normal motion). */
export function rollDuration(steps: number, reducedMotion: boolean): number {
  if (reducedMotion) return TIMING.reducedMove + TIMING.rearrange
  return TIMING.dieToss + TIMING.dieHold + steps * TIMING.hop + TIMING.rearrange
}
