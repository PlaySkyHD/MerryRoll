import { describe, expect, it } from 'vitest'
import { BOARD_DEFAULTS, loadSettings, PHONE_DEFAULTS, saveSettings, type KeyValueStore } from './settings'

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial }
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v
    },
  }
}

describe('sound settings', () => {
  it('defaults to sound on, ambient off (TU-07)', () => {
    expect(loadSettings('board', memoryStore())).toEqual(BOARD_DEFAULTS)
    expect(BOARD_DEFAULTS.enabled).toBe(true)
    expect(BOARD_DEFAULTS.ambient).toBe(false)
    expect(PHONE_DEFAULTS.volume).toBeLessThan(BOARD_DEFAULTS.volume)
  })

  it('round-trips through storage, separately for board and phone', () => {
    const store = memoryStore()
    saveSettings('board', { enabled: false, volume: 0.4, ambient: true }, store)
    expect(loadSettings('board', store)).toEqual({ enabled: false, volume: 0.4, ambient: true })
    expect(loadSettings('phone', store)).toEqual(PHONE_DEFAULTS)
  })

  it('falls back to defaults for broken or out-of-range values', () => {
    expect(loadSettings('board', memoryStore({ 'merryroll.sound.board': '{nope' }))).toEqual(BOARD_DEFAULTS)
    const odd = memoryStore({ 'merryroll.sound.board': JSON.stringify({ enabled: 'yes', volume: 7, ambient: 1 }) })
    expect(loadSettings('board', odd)).toEqual({ ...BOARD_DEFAULTS, volume: 1 })
    const neg = memoryStore({ 'merryroll.sound.board': JSON.stringify({ volume: -2 }) })
    expect(loadSettings('board', neg).volume).toBe(0)
  })

  it('never throws when storage is unavailable', () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    expect(loadSettings('phone', broken)).toEqual(PHONE_DEFAULTS)
    expect(() => saveSettings('phone', PHONE_DEFAULTS, broken)).not.toThrow()
    expect(loadSettings('board', null)).toEqual(BOARD_DEFAULTS)
  })
})
