import { describe, expect, it } from 'vitest'
import type { BoardView, PlayerView } from '../types/views'
import type { Mood } from './mood'
import { ROLL_TIMING_3D, ROLL_TIMING_SHORT, type SoundId } from './cues'
import { BoardSoundDirector, PhoneSoundDirector } from './director'
import { isSoundTestMode, RecordingOutput } from './output'
import type { SoundOutput } from './output'
import { createMockBoardView } from '../dev/mockBoard'

class MockOutput implements SoundOutput {
  played: { sound: SoundId; at: number }[] = []
  cancelled = 0
  unlock() {}
  resume() {}
  prewarm() {}
  apply() {}
  play(sound: SoundId, at = 0) {
    this.played.push({ sound, at })
  }
  moods: (Mood | null)[] = []
  setMood(mood: Mood | null) {
    this.moods.push(mood)
  }
  cancelScheduled() {
    this.cancelled++
  }
}

function base(): BoardView {
  return { ...createMockBoardView(), phase: 'AwaitRoll', version: 5, turnId: 's1-r1-p0', activeSeat: 0, lastRoll: null }
}

function rolled(prev: BoardView): BoardView {
  return {
    ...prev,
    version: prev.version + 1,
    phase: 'ResolveField',
    lastRoll: { turnId: 's1-r1-p0', seat: 0, value: 2, from: 0, to: 2, isBonus: false },
    fieldCard: { turnId: 's1-r1-p0', kind: 'Snow', cardId: 'x', text: 't', answer: null, alternative: null, snowEffect: 'None', awards: [] },
  }
}

describe('BoardSoundDirector', () => {
  it('is silent on the first view and plays the roll sequence on the next', () => {
    const out = new MockOutput()
    const d = new BoardSoundDirector(out, () => ROLL_TIMING_3D)
    const v = base()
    d.onView(v)
    expect(out.played).toEqual([])
    d.onView(rolled(v))
    expect(out.played.map((p) => p.sound).filter((s) => s !== 'dieTap')).toEqual(['dieShake', 'dieLand', 'hop', 'hop', 'fieldSnow'])
  })

  it('uses the current timing profile', () => {
    const out = new MockOutput()
    const d = new BoardSoundDirector(out, () => ROLL_TIMING_SHORT)
    const v = base()
    d.onView(v)
    d.onView(rolled(v))
    expect(out.played.map((p) => p.sound)).not.toContain('hop')
  })

  it('on skip cancels scheduled hops and plays the pending field sound at once', () => {
    let now = 0
    const out = new MockOutput()
    const d = new BoardSoundDirector(out, () => ROLL_TIMING_3D, () => now)
    const v = base()
    d.onView(v)
    d.onView(rolled(v))
    out.played = []
    now = 500
    d.skip()
    expect(out.cancelled).toBe(1)
    expect(out.played).toEqual([{ sound: 'fieldSnow', at: 0 }])
    // a second skip does not repeat it
    d.skip()
    expect(out.played).toHaveLength(1)
  })

  it('does not replay the field sound when skipping after it already played', () => {
    let now = 0
    const out = new MockOutput()
    const d = new BoardSoundDirector(out, () => ROLL_TIMING_3D, () => now)
    const v = base()
    d.onView(v)
    d.onView(rolled(v))
    out.played = []
    now = 10_000
    d.skip()
    expect(out.played).toEqual([])
  })

  it('forgets the previous view on reset (reconnect stays silent)', () => {
    const out = new MockOutput()
    const d = new BoardSoundDirector(out, () => ROLL_TIMING_3D)
    const v = base()
    d.onView(v)
    d.reset()
    d.onView(rolled(v))
    expect(out.played).toEqual([])
  })
})

describe('PhoneSoundDirector', () => {
  it('prefixes phone sounds', () => {
    const out = new MockOutput()
    const d = new PhoneSoundDirector(out)
    const p = { version: 1, seat: 1, phase: 'AwaitRoll', activeSeat: 0, input: null, mySubmission: null } as unknown as PlayerView
    d.onView(p)
    d.onView({ ...p, version: 2, activeSeat: 1 })
    expect(out.played).toEqual([{ sound: 'phone.turn', at: 0 }])
  })
})

describe('test mode (TU-10)', () => {
  it('detects automation and ?instant', () => {
    expect(isSoundTestMode({ webdriver: true }, '')).toBe(true)
    expect(isSoundTestMode({ webdriver: false }, '?kind=Main&instant=1')).toBe(true)
    expect(isSoundTestMode({ webdriver: false }, '?kind=Main')).toBe(false)
    expect(isSoundTestMode(undefined, '')).toBe(false)
  })

  it('records instead of playing', () => {
    const log: { sound: SoundId; at: number }[] = []
    const out = new RecordingOutput(log)
    out.unlock()
    out.play('dieShake', 0)
    out.play('hop', 1.2)
    out.cancelScheduled()
    expect(log).toEqual([
      { sound: 'dieShake', at: 0 },
      { sound: 'hop', at: 1.2 },
    ])
  })

  it('records nothing while muted', () => {
    const log: { sound: SoundId; at: number }[] = []
    const out = new RecordingOutput(log)
    out.apply({ enabled: false, volume: 0.7, ambient: false, music: false, musicVolume: 0, clockVolume: 0 })
    out.play('finale')
    expect(log).toEqual([])
  })
})
