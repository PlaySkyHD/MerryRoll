/**
 * Sound effects of the skill games. Plays through the page-wide sound output, so the
 * device's sound settings (on/off, volume) apply; in tests the cues only land in
 * `window.__soundLog`. Games call `sfx()` at their own moments (throw, hit, bounce …).
 */
import { getSoundOutput } from '../../audio'
import type { SkillSound } from '../../audio/cues'

export function sfx(sound: SkillSound, gain = 1, at = 0): void {
  getSoundOutput().play(`skill.${sound}`, at, Math.max(0, Math.min(1, gain)))
}

/** Results may always be heard; everything else only if the last stage sound is a moment ago. */
const RESULTS: Partial<Record<SkillSound, number>> = { bullseye: 0.5, holeIn: 0.5, cup: 0.45, hit: 0.35, splat: 0.4 }
const GAP_MS = 160
let last = -Infinity
let lastResult = -Infinity

/** Restrained version for the two duel stages on the iPad: quieter, and two games at once never pile up. */
export function stageSfx(sound: SkillSound, gain = 1, at = 0, now = performance.now()): void {
  const result = RESULTS[sound]
  const due = now + at * 1000
  if (due - (result ? lastResult : last) < GAP_MS) return
  if (result) lastResult = due
  last = Math.max(last, due)
  sfx(sound, gain * (result ?? 0.25), at)
}
