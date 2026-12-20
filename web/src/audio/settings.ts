/** Persisted sound settings (localStorage), separate for the board (iPad) and a phone. */

export interface SoundSettings {
  enabled: boolean
  /** Master volume 0..1. */
  volume: number
  /** Quiet fireplace crackle loop (board only). */
  ambient: boolean
}

export type SoundDevice = 'board' | 'phone'

export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const BOARD_DEFAULTS: Readonly<SoundSettings> = { enabled: true, volume: 0.7, ambient: false }
/** Phones only give short, quiet cues. */
export const PHONE_DEFAULTS: Readonly<SoundSettings> = { enabled: true, volume: 0.35, ambient: false }

const KEYS: Record<SoundDevice, string> = { board: 'merryroll.sound.board', phone: 'merryroll.sound.phone' }

function defaultStore(): KeyValueStore | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

export function loadSettings(device: SoundDevice, store: KeyValueStore | null = defaultStore()): SoundSettings {
  const defaults = device === 'board' ? BOARD_DEFAULTS : PHONE_DEFAULTS
  try {
    const raw = store?.getItem(KEYS[device])
    if (!raw) return { ...defaults }
    const o = JSON.parse(raw) as Partial<Record<keyof SoundSettings, unknown>>
    return {
      enabled: typeof o.enabled === 'boolean' ? o.enabled : defaults.enabled,
      volume: typeof o.volume === 'number' && Number.isFinite(o.volume) ? Math.min(1, Math.max(0, o.volume)) : defaults.volume,
      ambient: typeof o.ambient === 'boolean' ? o.ambient : defaults.ambient,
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
