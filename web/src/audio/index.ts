/**
 * Sound entry point: one output per page (board or phone), the iOS unlock
 * listeners and reactive, persisted settings for Vue components.
 *
 * In tests (navigator.webdriver or `?instant`) the output only records cues in
 * `window.__soundLog`; no AudioContext is ever created (TU-10).
 */
import { ref, type Ref } from 'vue'
import { ALL_SOUNDS } from './synth'
import { isSoundTestMode, RecordingOutput, WebAudioOutput, type LoggedCue, type SoundOutput } from './output'
import { loadSettings, saveSettings, type SoundDevice, type SoundSettings } from './settings'

export { BoardSoundDirector, PhoneSoundDirector } from './director'
export { countdownCue, ROLL_TIMING_3D, ROLL_TIMING_SHORT } from './cues'
export type { SoundOutput } from './output'
export type { SoundSettings } from './settings'

declare global {
  interface Window {
    /** Cues triggered in test mode (Playwright reads it). */
    __soundLog?: LoggedCue[]
    webkitAudioContext?: typeof AudioContext
  }
}

export const BOARD_SOUNDS = ALL_SOUNDS.filter((id) => !id.startsWith('phone.'))
/** Phone: its own cues plus the skill games it plays. The board prewarms the skill games too (hand-over). */
export const PHONE_SOUNDS = ALL_SOUNDS.filter((id) => id.startsWith('phone.') || id.startsWith('skill.'))

let output: SoundOutput | null = null

/** The page-wide sound output (created on first use). */
export function getSoundOutput(): SoundOutput {
  if (output) return output
  if (typeof window === 'undefined') return (output = new RecordingOutput())
  if (isSoundTestMode(navigator, location.search)) {
    const log: LoggedCue[] = (window.__soundLog ??= [])
    output = new RecordingOutput(log)
  } else {
    output = new WebAudioOutput(window.AudioContext ?? window.webkitAudioContext)
  }
  return output
}

let installed = false

/**
 * Unlocks audio on the first tap/key anywhere (capture phase, so it runs inside
 * the gesture before e.g. „Fortsetzen“ or „Würfeln“ navigate), keeps resuming
 * on later gestures and when the tab becomes visible again (TU-08).
 */
export function installSoundUnlock(): void {
  if (installed || typeof document === 'undefined') return
  installed = true
  const unlock = () => getSoundOutput().unlock()
  for (const type of ['pointerup', 'touchend', 'click', 'keydown'] as const) {
    document.addEventListener(type, unlock, { capture: true, passive: true })
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') getSoundOutput().resume()
  })
  window.addEventListener('pageshow', () => getSoundOutput().resume())
}

const settingsRefs: Partial<Record<SoundDevice, Ref<SoundSettings>>> = {}

/** Reactive, persisted settings for `device`; applying them updates the output at once. */
export function useSoundSettings(device: SoundDevice): {
  settings: Ref<SoundSettings>
  update: (patch: Partial<SoundSettings>) => void
} {
  const settings = (settingsRefs[device] ??= ref(loadSettings(device)))
  const out = getSoundOutput()
  out.apply(settings.value)
  if (settings.value.enabled) out.prewarm(device === 'board' ? BOARD_SOUNDS : PHONE_SOUNDS)
  function update(patch: Partial<SoundSettings>) {
    settings.value = { ...settings.value, ...patch }
    saveSettings(device, settings.value)
    out.apply(settings.value)
    if (settings.value.enabled) out.prewarm(device === 'board' ? BOARD_SOUNDS : PHONE_SOUNDS)
  }
  return { settings, update }
}
