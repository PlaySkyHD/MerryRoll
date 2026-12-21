/**
 * Offline sound synthesis as pure functions: every sound is rendered once into
 * a mono Float32Array (no Web Audio, no DOM) and played from a cached buffer.
 *
 * All motifs are original: bells and chimes from inharmonic sine partials,
 * the elf pluck via Karplus-Strong, sleigh bells, paper, die and snow from
 * filtered noise, the fanfare from additive brass tones. Noise uses a seeded
 * PRNG, so rendering is deterministic (unit tested in synth.test.ts).
 */
import { DIE_CONTACTS } from '../board3d/config'
import type { SoundId } from './cues'

export const ALL_SOUNDS: readonly SoundId[] = [
  'dieShake',
  'dieLand',
  'sixBonus',
  'hop',
  'fieldStar',
  'fieldQuestion',
  'fieldAction',
  'fieldElf',
  'fieldSnow',
  'stars',
  'turn',
  'minigameIntro',
  'inputOpen',
  'submitted',
  'tick',
  'timeUp',
  'reveal',
  'lights',
  'giftsStart',
  'giftOpened',
  'finale',
  'pause',
  'resume',
  'phone.turn',
  'phone.inputOpen',
  'phone.sent',
  'phone.duelResult',
  'skill.whoosh',
  'skill.splat',
  'skill.hit',
  'skill.bullseye',
  'skill.miss',
  'skill.clink',
  'skill.cup',
  'skill.bounce',
  'skill.slide',
  'skill.bump',
  'skill.fall',
  'skill.sled',
  'skill.thud',
  'skill.holeIn',
  'skill.finish',
]

const TAU = Math.PI * 2

const TABLE_SIZE = 4096
const SINE = Float32Array.from({ length: TABLE_SIZE + 1 }, (_, i) => Math.sin((TAU * i) / TABLE_SIZE))
/** sin(2π·phase) for phase in [0, 1) via linear table lookup. */
function sine(phase: number): number {
  const x = phase * TABLE_SIZE
  const i = x | 0
  return SINE[i]! + (SINE[i + 1]! - SINE[i]!) * (x - i)
}

/** MIDI note -> Hz. */
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
// Note numbers used below (C4 = 60).
const A3 = 57, A4 = 69, C5 = 72, D5 = 74, E5 = 76, G4 = 67, G5 = 79, A5 = 81, B5 = 83
const C6 = 84, D6 = 86, E6 = 88, G6 = 91, A6 = 93, B6 = 95, C7 = 96, D7 = 98, E7 = 100

/** Small seeded PRNG (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

class Track {
  readonly buf: Float32Array
  constructor(
    readonly rate: number,
    seconds: number,
  ) {
    this.buf = new Float32Array(Math.ceil(seconds * rate))
  }

  private span(t0: number, dur: number): [number, number] {
    const start = Math.max(0, Math.floor(t0 * this.rate))
    return [start, Math.min(this.buf.length, start + Math.ceil(dur * this.rate))]
  }

  /** Sine partials with individual exponential decays (bell/glockenspiel). */
  bell(t0: number, freq: number, gain: number, decay: number, partials: Partials = BAR) {
    const attackLen = 0.002 * this.rate
    for (const [ratio, amp, decayScale] of partials) {
      const f = freq * ratio
      if (f > this.rate / 2.2) continue
      const tau = decay * decayScale
      // Until the partial has decayed by ~60 dB.
      const [s, e] = this.span(t0, tau * 7)
      const w = (TAU * f) / this.rate
      // Recursive sine (s[n+1] = 2cos(w)s[n] - s[n-1]) and multiplicative decay: no sin/exp per sample.
      const c = 2 * Math.cos(w)
      let y1 = 0
      let y2 = -Math.sin(w)
      const k = Math.exp(-1 / (tau * this.rate))
      let env = gain * amp
      for (let i = s; i < e; i++) {
        const n = i - s
        const y = c * y1 - y2
        y2 = y1
        y1 = y
        // y2 now holds sin(w * n)
        this.buf[i]! += env * (n < attackLen ? n / attackLen : 1) * y2
        env *= k
      }
    }
  }

  /** Sustained tone with harmonics, attack/release and optional glide and vibrato. */
  tone(
    t0: number,
    freq: number,
    dur: number,
    gain: number,
    o: { harmonics?: number[]; attack?: number; release?: number; glideTo?: number; vibrato?: number; bright?: boolean } = {},
  ) {
    const harmonics = o.harmonics ?? [1]
    const attack = o.attack ?? 0.01
    const release = o.release ?? 0.08
    const [s, e] = this.span(t0, dur + release)
    const total = e - s
    const phases = harmonics.map(() => 0)
    for (let i = s; i < e; i++) {
      const n = i - s
      const t = n / this.rate
      const f0 = o.glideTo ? freq + (o.glideTo - freq) * Math.min(1, t / Math.max(0.01, dur * 0.6)) : freq
      const vib = o.vibrato && t > 0.15 ? 1 + o.vibrato * Math.sin(TAU * 5.2 * t) : 1
      let env = t < attack ? t / attack : t < dur ? 1 : Math.max(0, 1 - (t - dur) / release)
      if (n === total - 1) env = 0
      // Brass: upper harmonics bloom during the attack.
      const bloom = o.bright ? Math.min(1, t / (attack * 2.5)) : 1
      let v = 0
      for (let h = 0; h < harmonics.length; h++) {
        const f = f0 * vib * (h + 1)
        if (f > this.rate / 2.2) continue
        let ph = phases[h]! + f / this.rate
        ph -= Math.floor(ph)
        phases[h] = ph
        v += harmonics[h]! * (h === 0 ? 1 : bloom) * sine(ph)
      }
      this.buf[i]! += gain * env * v
    }
  }

  /** Filtered noise burst. `lp`/`hp` are one-pole cutoffs in Hz; `shape` maps 0..1 progress to an envelope. */
  noise(t0: number, dur: number, gain: number, random: () => number, o: { lp?: number; hp?: number; shape?: (p: number) => number } = {}) {
    const [s, e] = this.span(t0, dur)
    const a = o.lp ? 1 - Math.exp((-TAU * o.lp) / this.rate) : 1
    const b = o.hp ? 1 - Math.exp((-TAU * o.hp) / this.rate) : 0
    const shape = o.shape ?? ((p: number) => (1 - p) ** 2)
    let low = 0
    let hpLow = 0
    for (let i = s; i < e; i++) {
      const p = (i - s) / Math.max(1, e - s)
      low += a * (random() * 2 - 1 - low)
      hpLow += b * (low - hpLow)
      this.buf[i]! += gain * shape(p) * (low - hpLow)
    }
  }

  /** Karplus-Strong plucked string. */
  pluck(t0: number, freq: number, gain: number, dur: number, random: () => number) {
    const period = Math.max(2, Math.round(this.rate / freq))
    const ring = new Float32Array(period)
    for (let i = 0; i < period; i++) ring[i] = random() * 2 - 1
    const [s, e] = this.span(t0, dur)
    let idx = 0
    for (let i = s; i < e; i++) {
      const next = (idx + 1) % period
      const v = ring[idx]!
      ring[idx] = 0.996 * 0.5 * (v + ring[next]!)
      idx = next
      this.buf[i]! += gain * v
    }
  }

  /** One shake of a sleigh-bell cluster: bright inharmonic pings plus a hiss. */
  jingle(t0: number, gain: number, random: () => number) {
    for (let k = 0; k < 4; k++) {
      const f = 2600 + random() * 3200
      this.bell(t0 + random() * 0.025, f, gain * (0.3 + random() * 0.3), 0.06, JINGLE)
    }
    this.noise(t0, 0.09, gain * 0.35, random, { hp: 5000, shape: (p) => (1 - p) ** 3 })
  }

  /** Noise whose low-pass opens and closes over `dur` (a swish through the air): short segments, rising then falling cutoff. */
  swish(t0: number, dur: number, gain: number, random: () => number, from = 500, peak = 3500) {
    const steps = 12
    for (let k = 0; k < steps; k++) {
      const p = k / (steps - 1)
      const lp = from + (peak - from) * Math.sin(Math.PI * Math.min(1, p * 1.3))
      const g = gain * Math.sin(Math.PI * ((k + 0.5) / steps)) ** 1.5
      this.noise(t0 + (k * dur) / steps, (dur / steps) * 1.6, g, random, { lp, hp: 180, shape: (q) => Math.sin(Math.PI * q) })
    }
  }

  /** Wooden clack (die on the table). */
  clack(t0: number, gain: number, random: () => number) {
    this.noise(t0, 0.03, gain, random, { hp: 1500, shape: (p) => (1 - p) ** 4 })
    this.bell(t0, 1150, gain * 0.5, 0.025, [[1, 1, 1], [2.3, 0.4, 0.6]])
    this.tone(t0, 160, 0.03, gain * 0.5, { attack: 0.002, release: 0.04 })
  }

  /** Normalise to `peak`, fade in/out to avoid clicks. */
  finish(peak: number): Float32Array {
    let max = 0
    for (const v of this.buf) max = Math.max(max, Math.abs(v))
    const scale = max > 0 ? peak / max : 0
    const fadeIn = Math.floor(0.002 * this.rate)
    const fadeOut = Math.floor(0.02 * this.rate)
    const len = this.buf.length
    for (let i = 0; i < len; i++) {
      let g = scale
      if (i < fadeIn) g *= i / fadeIn
      if (i >= len - fadeOut) g *= (len - 1 - i) / fadeOut
      this.buf[i] = this.buf[i]! * g
    }
    return this.buf
  }
}

/** [frequency ratio, amplitude, decay scale] – glockenspiel bar. */
type Partials = readonly (readonly [number, number, number])[]
const BAR: Partials = [
  [1, 1, 1],
  [2.76, 0.32, 0.45],
  [5.4, 0.14, 0.25],
  [8.93, 0.05, 0.15],
]
/** Church/hand bell: hum, prime, minor third, fifth, octave. */
const CHURCH: Partials = [
  [0.5, 0.45, 1.6],
  [1, 1, 1],
  [1.19, 0.4, 0.8],
  [1.5, 0.3, 0.6],
  [2, 0.35, 0.5],
  [2.74, 0.12, 0.3],
]
const JINGLE: Partials = [
  [1, 1, 1],
  [1.47, 0.6, 0.8],
  [2.09, 0.3, 0.6],
]
const BRASS = [1, 0.75, 0.55, 0.4, 0.28, 0.18, 0.11, 0.07]
const SOFT = [1, 0.25, 0.08]

/** Renders one sound as mono samples at `rate`. */
export function renderSound(id: SoundId, rate: number): Float32Array {
  const r = rng(1 + ALL_SOUNDS.indexOf(id) * 7919)
  switch (id) {
    case 'dieShake': {
      const t = new Track(rate, 0.5)
      for (let i = 0; i < 7; i++) t.clack(i * 0.055 + r() * 0.02, 0.5 - i * 0.05, r)
      return t.finish(0.45)
    }
    case 'dieLand': {
      // One clack per ground contact of the 3D toss (bounces, then tips over an edge), each softer.
      const first = DIE_CONTACTS[0]!
      const last = DIE_CONTACTS[DIE_CONTACTS.length - 1]! - first
      const t = new Track(rate, last + 0.35)
      DIE_CONTACTS.forEach((at, i) => t.clack(at - first, [1, 0.55, 0.32, 0.22, 0.15][i] ?? 0.1, r))
      return t.finish(0.7)
    }
    case 'sixBonus': {
      const t = new Track(rate, 1.1)
      ;[C6, E6, G6, C7].forEach((n, i) => t.bell(i * 0.06, hz(n), 0.6, 0.25))
      return t.finish(0.5)
    }
    case 'hop': {
      const t = new Track(rate, 0.2)
      t.tone(0, 540, 0.02, 0.6, { attack: 0.003, release: 0.09, glideTo: 380 })
      t.noise(0, 0.04, 0.2, r, { lp: 1800, shape: (p) => (1 - p) ** 3 })
      return t.finish(0.3)
    }
    case 'fieldStar': {
      const t = new Track(rate, 1.8)
      t.bell(0, hz(E6), 0.9, 0.45)
      t.bell(0.13, hz(B6), 0.8, 0.5)
      for (let i = 0; i < 6; i++) t.bell(0.2 + i * 0.07, hz(E7) * (1 + r() * 0.3), 0.12, 0.12)
      return t.finish(0.75)
    }
    case 'fieldQuestion': {
      const t = new Track(rate, 1.0)
      t.tone(0, hz(G5), 0.16, 0.5, { harmonics: SOFT, attack: 0.01, release: 0.12 })
      t.tone(0.2, hz(B5), 0.35, 0.5, { harmonics: SOFT, attack: 0.01, release: 0.3, glideTo: hz(D6), vibrato: 0.006 })
      return t.finish(0.6)
    }
    case 'fieldAction': {
      const t = new Track(rate, 1.9)
      t.bell(0, hz(D5), 1, 0.45, CHURCH)
      t.bell(0.02, hz(D6), 0.35, 0.3)
      return t.finish(0.75)
    }
    case 'fieldElf': {
      const t = new Track(rate, 1.0)
      ;[G5, B5, D6, G6].forEach((n, i) => t.pluck(i * 0.09, hz(n), 0.7, 0.6, r))
      return t.finish(0.65)
    }
    case 'fieldSnow': {
      const t = new Track(rate, 1.6)
      t.noise(0, 0.9, 0.5, r, { lp: 1400, hp: 250, shape: (p) => Math.sin(Math.PI * p) ** 2 })
      t.tone(0.35, hz(E5), 0.3, 0.35, { harmonics: SOFT, attack: 0.04, release: 0.1 })
      t.tone(0.7, hz(C5) + 6, 0.45, 0.35, { harmonics: SOFT, attack: 0.03, release: 0.35, glideTo: hz(B5 - 12) })
      return t.finish(0.6)
    }
    case 'stars': {
      const t = new Track(rate, 0.9)
      t.bell(0, hz(B5), 0.7, 0.2)
      t.bell(0.08, hz(E6), 0.9, 0.3)
      return t.finish(0.6)
    }
    case 'turn': {
      const t = new Track(rate, 0.7)
      t.bell(0, hz(G5), 0.8, 0.25, [[1, 1, 1], [2, 0.2, 0.5], [3, 0.05, 0.3]])
      return t.finish(0.45)
    }
    case 'minigameIntro': {
      const t = new Track(rate, 2.3)
      ;[C5, E5, G5].forEach((n, i) => t.bell(i * 0.15, hz(n), 0.7, 0.35))
      t.bell(0.45, hz(C6), 0.9, 0.6)
      t.bell(0.45, hz(G5), 0.35, 0.5)
      for (let i = 0; i < 6; i++) t.jingle(i * 0.12, 0.35 - i * 0.03, r)
      return t.finish(0.75)
    }
    case 'inputOpen': {
      const t = new Track(rate, 0.8)
      t.bell(0, hz(A5), 0.7, 0.2, [[1, 1, 1], [2, 0.2, 0.5]])
      t.bell(0.12, hz(E6), 0.8, 0.28, [[1, 1, 1], [2, 0.2, 0.5]])
      return t.finish(0.5)
    }
    case 'submitted': {
      const t = new Track(rate, 0.3)
      t.bell(0, hz(A6), 0.8, 0.06, [[1, 1, 1], [2, 0.15, 0.5]])
      return t.finish(0.3)
    }
    case 'tick': {
      const t = new Track(rate, 0.14)
      t.bell(0, 880, 0.8, 0.02, [[1, 1, 1], [1.58, 0.5, 0.8]])
      t.noise(0, 0.01, 0.3, r, { hp: 2000 })
      return t.finish(0.35)
    }
    case 'timeUp': {
      const t = new Track(rate, 3.2)
      t.bell(0, hz(A3), 1, 0.7, CHURCH)
      t.bell(0, hz(A4), 0.3, 0.4, CHURCH)
      return t.finish(0.8)
    }
    case 'reveal': {
      const t = new Track(rate, 2.4)
      for (let i = 0; i < 28; i++) {
        const at = i * 0.032
        t.noise(at, 0.05, 0.15 + (i / 28) * 0.45, r, { lp: 900, hp: 90, shape: (p) => (1 - p) ** 2 })
      }
      for (const n of [C5, E5, G5]) t.bell(0.95, hz(n), 0.55, 0.45, CHURCH)
      t.bell(0.95, hz(C6), 0.4, 0.4)
      return t.finish(0.75)
    }
    case 'lights': {
      const t = new Track(rate, 2.2)
      ;[C6, D6, E6, G6, A6, C7, D7, E7].forEach((n, i) => t.bell(i * 0.16, hz(n), 0.45 + i * 0.03, 0.3))
      return t.finish(0.6)
    }
    case 'giftsStart': {
      const t = new Track(rate, 2.3)
      for (let i = 0; i < 14; i++) t.jingle(i * 0.11 + (i % 2 ? 0.015 : 0), i % 4 === 0 ? 0.9 : 0.55, r)
      t.bell(1.55, hz(C6), 0.7, 0.4)
      t.bell(1.55, hz(G5), 0.35, 0.35)
      return t.finish(0.7)
    }
    case 'giftOpened': {
      const t = new Track(rate, 1.5)
      for (let i = 0; i < 9; i++) t.noise(i * 0.035 + r() * 0.02, 0.06, 0.3 + r() * 0.3, r, { hp: 1800, lp: 7000 })
      t.bell(0.4, hz(G5), 0.5, 0.35)
      t.bell(0.4, hz(C6), 0.5, 0.35)
      t.bell(0.58, hz(E6), 0.6, 0.45)
      t.bell(0.58, hz(G6), 0.5, 0.45)
      return t.finish(0.65)
    }
    case 'finale': {
      const t = new Track(rate, 4.3)
      const brass = (at: number, n: number, dur: number, g = 0.3) =>
        t.tone(at, hz(n), dur, g, { harmonics: BRASS, attack: 0.04, release: 0.12, vibrato: 0.004, bright: true })
      // Original fanfare motif: G4 G4 C5 . E5 G5 – E5 G5 → C major chord.
      brass(0, G4, 0.13)
      brass(0.18, G4, 0.13)
      brass(0.36, C5, 0.3)
      brass(0.72, E5, 0.14)
      brass(0.9, G5, 0.4)
      brass(1.36, E5, 0.14)
      for (const n of [C5, E5, G5]) brass(1.54, n, 1.3, 0.22)
      t.bell(1.54, hz(C6), 0.5, 0.8)
      ;[C6, E6, G6, C7].forEach((n, i) => t.bell(2.0 + i * 0.12, hz(n), 0.25, 0.45))
      for (let i = 0; i < 10; i++) t.jingle(1.6 + i * 0.12, 0.3, r)
      return t.finish(0.85)
    }
    case 'pause': {
      const t = new Track(rate, 0.9)
      t.tone(0, hz(E5), 0.14, 0.5, { harmonics: SOFT, attack: 0.01, release: 0.1 })
      t.tone(0.2, hz(A4), 0.3, 0.5, { harmonics: SOFT, attack: 0.01, release: 0.3 })
      return t.finish(0.45)
    }
    case 'resume': {
      const t = new Track(rate, 0.9)
      t.tone(0, hz(A4), 0.14, 0.5, { harmonics: SOFT, attack: 0.01, release: 0.1 })
      t.tone(0.2, hz(E5), 0.3, 0.5, { harmonics: SOFT, attack: 0.01, release: 0.3 })
      return t.finish(0.45)
    }
    case 'phone.turn': {
      const t = new Track(rate, 0.7)
      t.bell(0, hz(G5), 0.7, 0.2, [[1, 1, 1], [2, 0.2, 0.5]])
      t.bell(0.13, hz(C6), 0.8, 0.28, [[1, 1, 1], [2, 0.2, 0.5]])
      return t.finish(0.5)
    }
    case 'phone.inputOpen': {
      const t = new Track(rate, 0.5)
      t.bell(0, hz(E6), 0.8, 0.18, [[1, 1, 1], [2, 0.2, 0.5]])
      return t.finish(0.45)
    }
    case 'phone.sent': {
      const t = new Track(rate, 0.18)
      t.bell(0, hz(C7), 0.8, 0.04, [[1, 1, 1]])
      return t.finish(0.3)
    }
    case 'skill.whoosh': {
      const t = new Track(rate, 0.4)
      t.swish(0, 0.32, 0.6, r)
      return t.finish(0.4)
    }
    case 'skill.splat': {
      // Snowball on wood: soft crunchy burst and a muffled thump.
      const t = new Track(rate, 0.45)
      t.noise(0, 0.28, 0.8, r, { lp: 2600, hp: 300, shape: (p) => (1 - p) ** 3 })
      t.noise(0.01, 0.18, 0.4, r, { hp: 3500, shape: (p) => (1 - p) ** 4 })
      t.tone(0, 130, 0.04, 0.7, { attack: 0.002, release: 0.09, glideTo: 80 })
      return t.finish(0.55)
    }
    case 'skill.hit': {
      const t = new Track(rate, 0.8)
      t.bell(0, hz(E6), 0.7, 0.22, [[1, 1, 1], [2, 0.25, 0.5]])
      t.bell(0.09, hz(A6), 0.8, 0.3, [[1, 1, 1], [2, 0.25, 0.5]])
      return t.finish(0.5)
    }
    case 'skill.bullseye': {
      const t = new Track(rate, 1.4)
      ;[C6, E6, G6, C7].forEach((n, i) => t.bell(i * 0.07, hz(n), 0.6 + i * 0.05, 0.3))
      for (let i = 0; i < 6; i++) t.jingle(0.05 + i * 0.08, 0.35 - i * 0.04, r)
      return t.finish(0.6)
    }
    case 'skill.miss': {
      const t = new Track(rate, 0.5)
      t.tone(0, hz(E5), 0.1, 0.4, { harmonics: SOFT, attack: 0.005, release: 0.08 })
      t.tone(0.13, hz(C5), 0.2, 0.4, { harmonics: SOFT, attack: 0.005, release: 0.15, glideTo: hz(A4) })
      return t.finish(0.35)
    }
    case 'skill.clink': {
      // Ceramic rim: bright, inharmonic, very short.
      const t = new Track(rate, 0.4)
      t.bell(0, 2350, 0.8, 0.08, [[1, 1, 1], [1.73, 0.6, 0.7], [2.91, 0.35, 0.5], [4.2, 0.2, 0.3]])
      t.noise(0, 0.012, 0.3, r, { hp: 3000 })
      return t.finish(0.45)
    }
    case 'skill.cup': {
      // Bauble drops into cocoa: clink on the rim, then a deep plop and a little slosh.
      const t = new Track(rate, 0.7)
      t.bell(0, 2350, 0.45, 0.06, [[1, 1, 1], [1.73, 0.6, 0.7], [2.91, 0.3, 0.5]])
      t.tone(0.05, 520, 0.07, 0.9, { attack: 0.003, release: 0.06, glideTo: 170 })
      t.noise(0.08, 0.3, 0.35, r, { lp: 900, hp: 150, shape: (p) => Math.sin(Math.PI * p) * (1 - p) })
      return t.finish(0.6)
    }
    case 'skill.bounce': {
      const t = new Track(rate, 0.2)
      t.clack(0, 0.8, r)
      return t.finish(0.45)
    }
    case 'skill.slide': {
      // Cookie gliding over the wooden table.
      const t = new Track(rate, 0.7)
      t.noise(0, 0.65, 0.6, r, { lp: 1100, hp: 220, shape: (p) => Math.min(1, p * 12) * (1 - p) ** 1.6 })
      return t.finish(0.3)
    }
    case 'skill.bump': {
      // Two cookies knocking together: dull, short, a little crumbly.
      const t = new Track(rate, 0.2)
      t.noise(0, 0.04, 0.8, r, { lp: 2400, hp: 500, shape: (p) => (1 - p) ** 4 })
      t.bell(0, 720, 0.5, 0.03, [[1, 1, 1], [2.2, 0.4, 0.6]])
      return t.finish(0.45)
    }
    case 'skill.fall': {
      const t = new Track(rate, 0.7)
      t.tone(0, hz(G5), 0.42, 0.4, { harmonics: SOFT, attack: 0.01, release: 0.15, glideTo: hz(G4 - 5) })
      t.tone(0.55, 110, 0.03, 0.6, { attack: 0.002, release: 0.08 })
      return t.finish(0.35)
    }
    case 'skill.sled': {
      // Runners hiss over snow, a few sleigh bells on the sled.
      const t = new Track(rate, 0.9)
      t.noise(0, 0.8, 0.5, r, { lp: 5000, hp: 1600, shape: (p) => Math.min(1, p * 10) * (1 - p) ** 2 })
      for (let i = 0; i < 3; i++) t.jingle(i * 0.09, 0.3 - i * 0.07, r)
      return t.finish(0.4)
    }
    case 'skill.thud': {
      // Sled into a fir, snowman or fence: soft thump with a snow puff.
      const t = new Track(rate, 0.35)
      t.tone(0, 150, 0.05, 0.9, { attack: 0.002, release: 0.1, glideTo: 90 })
      t.noise(0, 0.2, 0.45, r, { lp: 2200, hp: 250, shape: (p) => (1 - p) ** 3 })
      return t.finish(0.5)
    }
    case 'skill.holeIn': {
      const t = new Track(rate, 1.3)
      t.tone(0, 300, 0.05, 0.7, { attack: 0.002, release: 0.08, glideTo: 140 })
      ;[G5, C6, E6, G6].forEach((n, i) => t.bell(0.12 + i * 0.08, hz(n), 0.6, 0.3))
      for (let i = 0; i < 4; i++) t.jingle(0.15 + i * 0.09, 0.3, r)
      return t.finish(0.6)
    }
    case 'skill.finish': {
      const t = new Track(rate, 1.3)
      t.bell(0, hz(G5), 0.6, 0.25)
      t.bell(0.12, hz(C6), 0.6, 0.25)
      t.bell(0.24, hz(E6), 0.7, 0.5)
      t.bell(0.24, hz(C6), 0.35, 0.45)
      return t.finish(0.55)
    }
    case 'phone.duelResult': {
      const t = new Track(rate, 0.8)
      t.bell(0, hz(C6), 0.7, 0.2, [[1, 1, 1], [2, 0.2, 0.5]])
      t.bell(0.12, hz(G5), 0.8, 0.3, [[1, 1, 1], [2, 0.2, 0.5]])
      return t.finish(0.5)
    }
  }
}

/** Decaying stereo noise for a ConvolverNode (warm small-room reverb). */
export function renderImpulse(rate: number, seconds: number): [Float32Array, Float32Array] {
  const out: [Float32Array, Float32Array] = [new Float32Array(Math.round(seconds * rate)), new Float32Array(Math.round(seconds * rate))]
  out.forEach((ch, c) => {
    const r = rng(4242 + c * 17)
    const a = 1 - Math.exp((-TAU * 4500) / rate)
    let low = 0
    for (let i = 0; i < ch.length; i++) {
      low += a * (r() * 2 - 1 - low)
      ch[i] = low * Math.exp((-5 * i) / ch.length) ** 1.2
    }
  })
  return out
}

/** Seamless loop of a quiet fireplace: low rumble plus random crackles. */
export function renderAmbient(rate: number): Float32Array {
  const seconds = 8
  const fade = 0.5
  const t = new Track(rate, seconds + fade)
  const r = rng(99)
  t.noise(0, seconds + fade, 0.25, r, { lp: 180, shape: () => 1 })
  let at = 0
  while (at < seconds + fade) {
    at += 0.04 + r() * 0.3
    const big = r() < 0.12
    t.noise(at, big ? 0.012 : 0.004, big ? 0.9 : 0.25 + r() * 0.35, r, { hp: big ? 900 : 2200, shape: (p) => (1 - p) ** 3 })
  }
  // Crossfade the tail into the head so the loop has no seam.
  const n = Math.round(seconds * rate)
  const f = Math.round(fade * rate)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = t.buf[i]!
  for (let i = 0; i < f; i++) {
    const g = i / f
    out[i] = t.buf[i]! * g + t.buf[n + i]! * (1 - g)
  }
  let max = 0
  for (const v of out) max = Math.max(max, Math.abs(v))
  const scale = max > 0 ? 0.5 / max : 0
  for (let i = 0; i < n; i++) out[i] = out[i]! * scale
  return out
}
