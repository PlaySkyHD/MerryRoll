/**
 * The band for the background music: each instrument is rendered at a few
 * base notes and transposed slightly for the notes in between.
 */
import { hz, rng, Track } from './dsp'

export type Instrument = 'musicbox' | 'celesta' | 'harp' | 'flute' | 'strings' | 'bass' | 'sleigh'

export interface InstrumentSpec {
  /** Distance of base notes in semitones. */
  every: number
  /** Position in the stereo picture, -1..1. */
  pan: number
  /** Loudness relative to the others. */
  level: number
  /** Held notes are released after their length; others ring out. */
  held: boolean
  release: number
}

export const INSTRUMENTS: Readonly<Record<Instrument, InstrumentSpec>> = {
  musicbox: { every: 5, pan: 0.12, level: 0.62, held: false, release: 0 },
  celesta: { every: 5, pan: 0.22, level: 0.6, held: false, release: 0 },
  harp: { every: 4, pan: -0.32, level: 1.25, held: false, release: 0 },
  flute: { every: 4, pan: 0.05, level: 0.38, held: true, release: 0.16 },
  strings: { every: 5, pan: -0.1, level: 0.62, held: true, release: 0.7 },
  bass: { every: 5, pan: 0, level: 0.62, held: false, release: 0 },
  sleigh: { every: 12, pan: 0.4, level: 0.8, held: false, release: 0 },
}

export interface Sample {
  data: Float32Array
  /** Exact pitch of the recording in Hz. */
  freq: number
}

/** The base note whose sample is used for `midi`. */
export function baseNote(inst: Instrument, midi: number): number {
  const { every } = INSTRUMENTS[inst]
  return Math.round(midi / every) * every
}

/** Longest a held note can sound. */
export const HOLD = 4.5

export function renderInstrument(inst: Instrument, base: number, rate: number): Sample {
  const freq = hz(base)
  const r = rng(base * 131 + inst.length)
  switch (inst) {
    case 'musicbox': {
      const t = new Track(rate, 2.6)
      t.bell(0, freq, 1, 0.55, [[1, 1, 1], [2.0, 0.12, 0.7], [3.01, 0.1, 0.4], [6.2, 0.08, 0.12]])
      t.noise(0, 0.006, 0.12, r, { hp: 3000 })
      return { data: t.finish(0.8), freq }
    }
    case 'celesta': {
      const t = new Track(rate, 2.2)
      t.bell(0, freq, 1, 0.42, [[1, 1, 1], [2, 0.28, 0.6], [4, 0.1, 0.25]])
      return { data: t.finish(0.8), freq }
    }
    case 'harp': {
      const t = new Track(rate, 2.4)
      const real = t.string(0, freq, 1, 2.4, r)
      return { data: t.finish(0.8), freq: real }
    }
    case 'flute': {
      const t = new Track(rate, HOLD)
      t.tone(0, freq, HOLD - 0.3, 0.8, { harmonics: [1, 0.24, 0.09, 0.03], attack: 0.07, release: 0.25, vibrato: 0.004 })
      t.noise(0, HOLD, 0.035, r, { lp: freq * 3, hp: freq, shape: (p) => Math.min(1, p * 40) * (1 - p) })
      return { data: t.finish(0.8), freq }
    }
    case 'strings': {
      const t = new Track(rate, HOLD)
      t.strings(0, [base], HOLD - 0.6, 1, { attack: 0.35, release: 0.55 })
      return { data: t.finish(0.8), freq }
    }
    case 'bass': {
      const t = new Track(rate, 1.6)
      t.bell(0, freq, 1, 0.38, [[1, 1, 1], [2, 0.5, 0.6], [3, 0.22, 0.4], [4, 0.1, 0.25]])
      return { data: t.finish(0.8), freq }
    }
    case 'sleigh': {
      const t = new Track(rate, 0.3)
      t.jingle(0, 1, r)
      return { data: t.finish(0.8), freq }
    }
  }
}
