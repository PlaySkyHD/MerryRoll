import { describe, expect, it } from 'vitest'
import { arrange, midiOf, parseChords, parseMelody } from './arrange'
import { baseNote, HOLD, INSTRUMENTS, renderInstrument } from './instruments'
import { hz } from './dsp'
import { SONGS } from './songs'

const ALL = Object.values(SONGS)

describe('carols', () => {
  it('reads note names', () => {
    expect([midiOf('A4'), midiOf('C4'), midiOf('F#4'), midiOf('Bb4'), midiOf('-')]).toEqual([69, 60, 66, 70, null])
    expect(() => midiOf('H4')).toThrow()
  })

  it.each(ALL)('$title: every bar is full and has its chords', (song) => {
    const { barLengths } = parseMelody(song)
    expect(barLengths.map((b) => Math.round(b * 1000) / 1000)).toEqual(barLengths.map(() => song.beatsPerBar))
    const chords = parseChords(song)
    expect(chords.reduce((s, c) => s + c.beats, 0)).toBe(barLengths.length * song.beatsPerBar)
    expect(chords.filter((c) => c.beat % song.beatsPerBar === 0)).toHaveLength(barLengths.length)
  })

  it.each(ALL)('$title: the melody fits its harmony', (song) => {
    const chords = parseChords(song)
    let fits = 0
    let all = 0
    for (const n of parseMelody(song).notes) {
      if (n.beat < 0) continue
      const chord = chords.find((c) => n.beat >= c.beat && n.beat < c.beat + c.beats)!
      all += n.beats
      if (chord.tones.includes(n.midi % 12)) fits += n.beats
    }
    expect(fits / all).toBeGreaterThan(0.72)
  })

  it.each(ALL)('$title: arranged in order, in range and without overlong notes', (song) => {
    for (const style of ['calm', 'lively'] as const) {
      const { notes, duration } = arrange(song, style)
      expect(arrange(song, style)).toEqual({ notes, duration })
      expect(duration).toBeGreaterThan(25)
      expect(duration).toBeLessThan(150)
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i]!
        if (i > 0) expect(n.at).toBeGreaterThanOrEqual(notes[i - 1]!.at)
        expect(n.midi).toBeGreaterThanOrEqual(36)
        expect(n.midi).toBeLessThanOrEqual(105)
        if (INSTRUMENTS[n.inst].held) expect(n.dur).toBeLessThan(HOLD - 0.4)
      }
    }
  })
})

describe('instruments', () => {
  it.each(Object.keys(INSTRUMENTS) as (keyof typeof INSTRUMENTS)[])('%s renders clean samples close to pitch', (inst) => {
    for (const midi of [48, 72, 96]) {
      const base = baseNote(inst, midi)
      expect(Math.abs(base - midi)).toBeLessThanOrEqual(INSTRUMENTS[inst].every / 2)
      const { data, freq } = renderInstrument(inst, base, 16000)
      expect(data.every(Number.isFinite)).toBe(true)
      expect(data.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeGreaterThan(0.6)
      // The player corrects the rest from the reported pitch.
      expect(freq / hz(base)).toBeGreaterThan(0.93)
      expect(freq / hz(base)).toBeLessThan(1.07)
    }
  })
})
