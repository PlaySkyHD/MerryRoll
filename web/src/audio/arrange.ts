/**
 * Turns a carol into timed notes for the little band (pure, unit tested).
 * Each pass through the tune gets another colour, so repeats stay pleasant.
 */
import { rng } from './dsp'
import type { Instrument } from './instruments'
import type { Song } from './songs'

export interface Note {
  /** Seconds from the start of the song. */
  at: number
  midi: number
  dur: number
  inst: Instrument
  gain: number
}

export interface Arrangement {
  notes: Note[]
  /** Seconds until the next song may follow (last notes ring out). */
  duration: number
}

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

/** `F#4` -> MIDI number; `-` -> null. */
export function midiOf(name: string): number | null {
  if (name === '-') return null
  const m = /^([A-G])([#b]?)(\d)$/.exec(name)
  if (!m) throw new Error(`bad note ${name}`)
  return 12 * (Number(m[3]) + 1) + STEP[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)
}

export interface Melodic {
  beat: number
  beats: number
  midi: number
}

const bars = (s: string) => s.split('|').map((b) => b.trim().split(/\s+/).filter(Boolean))

/** Melody with beats counted from the first full bar (pickup notes are negative). */
export function parseMelody(song: Song): { notes: Melodic[]; barLengths: number[] } {
  const read = (tokens: string[], from: number) => {
    let beat = from
    const out: Melodic[] = []
    for (const token of tokens) {
      const [name, len] = token.split(':')
      const beats = Number(len)
      const midi = midiOf(name!)
      if (midi !== null) out.push({ beat, beats, midi })
      beat += beats
    }
    return { out, length: beat - from }
  }
  const up = song.pickup.split(/\s+/).filter(Boolean)
  const pickup = read(up, -read(up, 0).length)
  const notes = [...pickup.out]
  const barLengths: number[] = []
  bars(song.melody).forEach((tokens, i) => {
    const bar = read(tokens, i * song.beatsPerBar)
    notes.push(...bar.out)
    barLengths.push(bar.length)
  })
  return { notes, barLengths }
}

export interface Harmony {
  beat: number
  beats: number
  root: number
  /** Pitch classes of the chord, root first. */
  tones: number[]
}

export function parseChords(song: Song): Harmony[] {
  const out: Harmony[] = []
  bars(song.chords).forEach((tokens, i) => {
    let beat = i * song.beatsPerBar
    for (const token of tokens) {
      const [name, len] = token.split(':')
      const m = /^([A-G])([#b]?)(m?)(7?)$/.exec(name!)
      if (!m) throw new Error(`bad chord ${name}`)
      const root = (STEP[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12
      const beats = len ? Number(len) : song.beatsPerBar
      const shape = [0, m[3] ? 3 : 4, 7, ...(m[4] ? [10] : [])]
      out.push({ beat, beats, root, tones: shape.map((s) => (root + s) % 12) })
      beat += beats
    }
  })
  return out
}

/** Chord tones from `low` upwards, `count` of them. */
function voicing(h: Harmony, low: number, count: number): number[] {
  const out: number[] = []
  for (let n = low; out.length < count; n++) if (h.tones.includes(n % 12)) out.push(n)
  return out
}

export type Style = 'calm' | 'lively'

/** Lead instrument, octave shift and optional doubling per pass. */
const COLOURS: Record<Style, { lead: Instrument; up: number; double?: Instrument; pad: number; harp: number }[]> = {
  calm: [
    { lead: 'musicbox', up: 12, pad: 0.45, harp: 0.5 },
    { lead: 'flute', up: 12, double: 'celesta', pad: 0.8, harp: 0.75 },
  ],
  lively: [
    { lead: 'celesta', up: 12, double: 'harp', pad: 0.5, harp: 0.7 },
    { lead: 'flute', up: 12, double: 'musicbox', pad: 0.8, harp: 0.8 },
  ],
}

export function arrange(song: Song, style: Style): Arrangement {
  const { notes: melody, barLengths } = parseMelody(song)
  const harmony = parseChords(song)
  const spb = 60 / song.bpm
  const total = barLengths.length * song.beatsPerBar
  const random = rng(song.title.length * 977 + song.bpm)
  const notes: Note[] = []
  const add = (beat: number, midi: number, beats: number, inst: Instrument, gain: number) => {
    // A few milliseconds and a little touch keep it from sounding like a machine.
    const at = Math.max(0, beat * spb + (random() - 0.5) * 0.014)
    notes.push({ at, midi, dur: beats * spb, inst, gain: gain * (0.9 + random() * 0.2) })
  }

  // One bar of introduction on the first chord carries the pickup.
  let start = song.beatsPerBar
  const first = harmony[0]!
  accompany({ ...first, beat: 0, beats: song.beatsPerBar }, 0.6, 0)

  for (const colour of COLOURS[style]) {
    for (const m of melody) {
      const accent = m.beat % song.beatsPerBar === 0 ? 1 : 0.86
      add(start + m.beat, m.midi + colour.up, m.beats * 0.96, colour.lead, 0.8 * accent)
      if (colour.double) add(start + m.beat, m.midi + (colour.double === 'harp' ? 0 : 24), m.beats, colour.double, 0.24 * accent)
    }
    for (const h of harmony) accompany({ ...h, beat: h.beat + start }, colour.harp, colour.pad)
    start += total
  }

  // Ending: the last chord rolled upwards.
  const end = harmony[harmony.length - 1]!
  voicing(end, 48, 7).forEach((n, i) => add(start + i * 0.16, n, 3, 'harp', 0.5))
  add(start + 1.2, voicing(end, 84, 1)[0]!, 3, 'musicbox', 0.4)
  notes.sort((a, b) => a.at - b.at)
  return { notes, duration: start * spb + 4 }

  function accompany(h: Harmony, harp: number, pad: number) {
    const bass = 36 + ((h.root - 0 + 12) % 12)
    const low = bass < 40 ? bass + 12 : bass
    const chord = voicing(h, 55, 4)
    if (pad > 0) for (const n of chord.slice(0, 3)) add(h.beat, n, h.beats, 'strings', 0.3 * pad)
    for (let b = 0; b < h.beats; b++) {
      const inBar = (h.beat + b) % song.beatsPerBar
      const strong = b === 0 || (song.beatsPerBar === 4 && inBar === 2)
      if (strong) add(h.beat + b, inBar === 2 && h.beats === 4 ? low + 7 : low, 1.6, 'bass', b === 0 ? 0.62 : 0.46)
      if (style === 'calm') {
        // Rolling broken chords in quavers.
        const figure = [0, 1, 2, 3, 2, 1, 2, 1]
        for (const half of [0, 1]) {
          if (strong && half === 0) continue
          add(h.beat + b + half / 2, chord[figure[(b * 2 + half) % 8]!]!, 1.5, 'harp', 0.34 * harp)
        }
      } else {
        // Oom-pah with sleigh bells.
        if (inBar % 2 === 1 || (song.beatsPerBar === 3 && inBar === 2)) for (const n of chord.slice(0, 3)) add(h.beat + b, n, 0.5, 'harp', 0.3 * harp)
        add(h.beat + b, 84, 0.3, 'sleigh', inBar === 0 ? 0.3 : 0.2)
        if (song.bpm < 170) add(h.beat + b + 0.5, 84, 0.3, 'sleigh', 0.11)
      }
    }
  }
}
