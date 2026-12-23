import { describe, expect, it } from 'vitest'
import { CEREMONY_ROCKETS, FINALE } from '../board3d/finaleTimeline'
import { finaleCues } from './cues'
import { BoardSoundDirector } from './director'
import { ROLL_TIMING_3D } from './cues'
import { RecordingOutput } from './output'

describe('sounds of the ceremony (TU-32)', () => {
  it('bangs once per rocket, just after its light, and cheers when the winners land', () => {
    const cues = finaleCues(false)
    const bangs = cues.filter((c) => c.sound === 'firework')
    expect(bangs).toHaveLength(CEREMONY_ROCKETS.length)
    bangs.forEach((c, i) => {
      expect(c.at - CEREMONY_ROCKETS[i]!.burst).toBeGreaterThan(0)
      expect(c.at - CEREMONY_ROCKETS[i]!.burst).toBeLessThan(0.15)
    })
    expect(cues.find((c) => c.sound === 'cheer')!.at).toBe(FINALE.climax)
    for (const c of cues) {
      expect(c.at).toBeLessThan(FINALE.end)
      expect(c.gain ?? 1).toBeLessThanOrEqual(1)
    }
  })

  it('brings its own fanfare only when watched again (the first one comes with the view)', () => {
    expect(finaleCues(false).some((c) => c.sound === 'finale')).toBe(false)
    expect(finaleCues(true).filter((c) => c.sound === 'finale')).toHaveLength(1)
  })

  it('stays silent when muted', () => {
    const out = new RecordingOutput()
    const director = new BoardSoundDirector(out, () => ROLL_TIMING_3D)
    out.apply({ enabled: false, volume: 1, ambient: false, music: true, musicVolume: 1, clockVolume: 1 })
    director.finale(true)
    expect(out.log).toEqual([])
    out.apply({ enabled: true, volume: 1, ambient: false, music: true, musicVolume: 1, clockVolume: 1 })
    director.finale(false)
    expect(out.log).toHaveLength(finaleCues(false).length)
  })
})
