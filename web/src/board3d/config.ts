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
 * The die's toss: it flies in, bounces (`rebound` = height of the hop after
 * that contact, 0 = it stays down) and then tips over its edges along the
 * ground (`DIE_ROLL_ENDS`, each a quarter turn ending on the next face).
 * Times are seconds from the start; the sound's clacks follow `DIE_CONTACTS`.
 */
export const DIE_BOUNCES = [
  { at: 0.45, rebound: 0.55 },
  { at: 0.86, rebound: 0.18 },
  { at: 1.08, rebound: 0 },
] as const

/** Contacts after each tip over an edge, after the last bounce. */
export const DIE_ROLL_ENDS = [1.36, 1.66] as const

/** Every ground contact of the toss, in order; the last one shows the rolled face. */
export const DIE_CONTACTS: readonly number[] = [...DIE_BOUNCES.map((b) => b.at), ...DIE_ROLL_ENDS]

/** Total roll animation length in seconds for `steps` hops (normal motion). */
export function rollDuration(steps: number, reducedMotion: boolean): number {
  if (reducedMotion) return TIMING.reducedMove + TIMING.rearrange
  return TIMING.dieToss + TIMING.dieHold + steps * TIMING.hop + TIMING.rearrange
}
