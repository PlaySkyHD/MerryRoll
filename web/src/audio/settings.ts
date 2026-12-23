/** Persisted sound settings (localStorage), separate for the board (iPad) and a phone. */

export interface SoundSettings {
  enabled: boolean
  /** Master volume 0..1. */
  volume: number
  /** Quiet fireplace crackle loop (board only). */
  ambient: boolean
  /** Background carols (board only). */
  music: boolean
  /** Loudness of the music relative to the effects, 0..1. */
  musicVolume: number
  /** Loudness of the clock (ticks, time up) relative to the effects, 0..1 (TU-38). */
  clockVolume: number
}

export type SoundDevice = 'board' | 'phone'

export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const BOARD_DEFAULTS: Readonly<SoundSettings> = { enabled: true, volume: 0.7, ambient: false, music: true, musicVolume: 0.5, clockVolume: 0.7 }
/** Phones only give short, quiet cues. */
export const PHONE_DEFAULTS: Readonly<SoundSettings> = { enabled: true, volume: 0.35, ambient: false, music: false, musicVolume: 0.5, clockVolume: 0.7 }

const KEYS: Record<SoundDevice, string> = { board: 'merryroll.sound.board', phone: 'merryroll.sound.phone' }

function defaultStore(): KeyValueStore | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

export function loadSettings(device: SoundDevice, store: KeyValueStore | null = defaultStore()): SoundSettings {
  const unit = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback)
  const defaults = device === 'board' ? BOARD_DEFAULTS : PHONE_DEFAULTS
  try {
    const raw = store?.getItem(KEYS[device])
    if (!raw) return { ...defaults }
    const o = JSON.parse(raw) as Partial<Record<keyof SoundSettings, unknown>>
    return {
      enabled: typeof o.enabled === 'boolean' ? o.enabled : defaults.enabled,
      volume: unit(o.volume, defaults.volume),
      ambient: typeof o.ambient === 'boolean' ? o.ambient : defaults.ambient,
      music: typeof o.music === 'boolean' ? o.music : defaults.music,
      musicVolume: unit(o.musicVolume, defaults.musicVolume),
      clockVolume: unit(o.clockVolume, defaults.clockVolume),
    }
  } catch {
    return { ...defaults }
  }
}

export function saveSettings(device: SoundDevice, s: SoundSettings, store: KeyValueStore | null = defaultStore()): void {
  try {
    store?.setItem(KEYS[device], JSON.stringify(s))
  } catch {
    // Private mode / quota: settings just do not persist.
  }
}

/**
 * Gain of a clock sound (TU-38). The tick is rendered quietly and may grow well beyond the other
 * effects; the bell is already loud, more would only distort.
 */
export function clockGain(sound: 'tick' | 'timeUp', clockVolume: number): number {
  const gain = 3.6 * clockVolume * clockVolume
  return sound === 'tick' ? gain : Math.min(1.25, gain)
}
