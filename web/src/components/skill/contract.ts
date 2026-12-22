/**
 * Contract between the skill-duel shell (phone / iPad hand-over) and the
 * individual skill games. Each game is a self-contained Vue component
 * `<Name>Game.vue` plus pure, tested physics/scoring in `<name>.ts`.
 *
 * Rules every game follows:
 * - Deterministic from `seed` (wind, obstacle layout, cup order …): both
 *   duellists get the same conditions. Use `mulberry32(seed)` below, never Math.random.
 * - Fixed number of `attempts` (shots/throws/flicks); the score is an integer >= 0,
 *   higher is better (golf-like games convert strokes to points).
 * - Emits `progress` after every attempt and `finish` once, after the last attempt.
 * - Touch-first (pointer events, flick/swipe), works from iPhone SE (375×667 CSS px)
 *   up to the iPad (1366×1024) by filling its container; no page scroll while playing.
 * - `instant` (tests, reduced motion) skips animations but keeps the rules.
 * - German UI text, no external assets, no new npm dependencies.
 */
export type SkillGameId = 'targetThrow' | 'cookieFlick' | 'baublePong' | 'sledGolf'

export interface SkillGameProps {
  seed: number
  attempts: number
  /** Disable input (e.g. waiting for the server). */
  disabled?: boolean
  instant?: boolean
  /** Duel stage on the iPad (TU-33): shows replayed shots, takes no input and draws only while something moves. */
  spectator?: boolean
}

/** Input of one shot: exactly the numbers the physics takes, so the same seed gives the same shot anywhere. */
export interface SkillShot {
  attempt: number
  /** Shot within the attempt (sled golf: stroke on the hole), else 0. */
  step: number
  input: number[]
}

/** Exposed by every game for the duel stage. `instantly` = no flight, no sound, only the outcome. */
export interface SkillReplay {
  replay(shot: SkillShot, instantly: boolean): void
}

export interface SkillProgress {
  /** Score so far. */
  score: number
  /** Points of each finished attempt, in order. */
  attempts: number[]
}

/** Events: `progress(p: SkillProgress)` after each attempt, `finish(p: SkillProgress)` once at the end. */
export interface SkillGameEmits {
  (e: 'progress', p: SkillProgress): void
  (e: 'finish', p: SkillProgress): void
  /** Right after the release of a shot. */
  (e: 'shot', s: SkillShot): void
  /** The next shot may start (duel stage: next replay). */
  (e: 'ready'): void
  /** Spectator only: the picture broke, show the plain score instead. */
  (e: 'fail'): void
}

/** Small deterministic PRNG (returns floats in [0, 1)). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
