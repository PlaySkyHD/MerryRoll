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
