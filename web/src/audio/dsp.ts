/**
 * Building blocks for all synthesised audio: oscillators, noise, plucks, bells.
 * Pure and deterministic, no DOM and no Web Audio.
 */
export const TAU = Math.PI * 2

const TABLE_SIZE = 4096
const SINE = Float32Array.from({ length: TABLE_SIZE + 1 }, (_, i) => Math.sin((TAU * i) / TABLE_SIZE))
/** sin(2π·phase) for phase in [0, 1) via linear table lookup. */
function sine(phase: number): number {
  const x = phase * TABLE_SIZE
  const i = x | 0
  return SINE[i]! + (SINE[i + 1]! - SINE[i]!) * (x - i)
}

/** MIDI note -> Hz. */
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
// Note numbers used below (C4 = 60).
export const A3 = 57, A4 = 69, C5 = 72, D5 = 74, E5 = 76, G4 = 67, G5 = 79, A5 = 81, B5 = 83
export const C6 = 84, D6 = 86, E6 = 88, G6 = 91, A6 = 93, B6 = 95, C7 = 96, D7 = 98, E7 = 100

/** Small seeded PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export class Track {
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

  /** Warm plucked string (nylon, harp): softened excitation. Returns the exact pitch it sounds at. */
  string(t0: number, freq: number, gain: number, dur: number, random: () => number): number {
    // The averaging filter delays by half a sample.
    const period = Math.max(2, Math.round(this.rate / freq - 0.5))
    const ring = new Float32Array(period)
    let low = 0
    for (let i = 0; i < period; i++) {
      low += 0.45 * (random() * 2 - 1 - low)
      ring[i] = low
    }
    let mean = 0
    for (const v of ring) mean += v / period
    for (let i = 0; i < period; i++) ring[i]! -= mean
    const loss = Math.exp(-3 / (freq * dur))
    const [s, e] = this.span(t0, dur)
    let idx = 0
    for (let i = s; i < e; i++) {
      const next = (idx + 1) % period
      const v = ring[idx]!
      ring[idx] = loss * 0.5 * (v + ring[next]!)
      idx = next
      // Finger leaves the string within a few milliseconds.
      this.buf[i]! += gain * v * Math.min(1, (i - s) / (0.004 * this.rate))
    }
    return this.rate / (period + 0.5)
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

  /** Timpani stroke: pitched skin with a soft mallet thud. */
  drum(t0: number, freq: number, gain: number, decay: number, random: () => number) {
    this.bell(t0, freq, gain, decay, SKIN)
    this.noise(t0, 0.06, gain * 0.5, random, { lp: 500, shape: (p) => (1 - p) ** 3 })
  }

  /** Bright shimmer (cymbal, glitter): `swell` 0 = struck, 1 = rises to the end. */
  shimmer(t0: number, dur: number, gain: number, random: () => number, swell = 0) {
    this.noise(t0, dur, gain, random, { hp: 5200, shape: (p) => (swell ? p ** 2.5 * Math.min(1, (1 - p) * 12) : Math.min(1, p * 60) * (1 - p) ** 3) })
  }

  /** Bowed chord: every note as three slightly detuned voices. */
  strings(t0: number, notes: readonly number[], dur: number, gain: number, o: { attack?: number; release?: number } = {}) {
    for (const n of notes) {
      for (const cents of [-7, 0, 6]) {
        this.tone(t0, hz(n + cents / 100), dur, gain / 3, { harmonics: BOWED, attack: o.attack ?? 0.12, release: o.release ?? 0.4, vibrato: 0.003 })
      }
    }
  }

  /** One boot in fresh snow: a dull step with a crunch of grains. */
  crunch(t0: number, gain: number, random: () => number) {
    this.tone(t0, 120, 0.02, gain * 0.7, { attack: 0.002, release: 0.06, glideTo: 80 })
    for (let k = 0; k < 7; k++) this.noise(t0 + k * 0.011 + random() * 0.006, 0.018, gain * (0.25 + random() * 0.5) * (1 - k / 9), random, { lp: 5200, hp: 1400 })
  }

  /** Wooden clack (die on the table). */
  clack(t0: number, gain: number, random: () => number) {
    this.noise(t0, 0.02, gain * 0.7, random, { hp: 1800, shape: (p) => (1 - p) ** 5 })
    // Uneven wood modes: the block, its edge and the plate under it.
    this.bell(t0, 890 * (0.97 + random() * 0.06), gain * 0.65, 0.022, [[1, 1, 1], [1.62, 0.7, 0.8], [2.74, 0.4, 0.5], [4.4, 0.15, 0.3]])
    this.tone(t0, 170, 0.02, gain * 0.55, { attack: 0.002, release: 0.05, glideTo: 120 })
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
export type Partials = readonly (readonly [number, number, number])[]
export const BAR: Partials = [
  [1, 1, 1],
  [2.76, 0.32, 0.45],
  [5.4, 0.14, 0.25],
  [8.93, 0.05, 0.15],
]
/** Church/hand bell: hum, prime, minor third, fifth, octave. */
export const CHURCH: Partials = [
  [0.5, 0.45, 1.6],
  [1, 1, 1],
  [1.19, 0.4, 0.8],
  [1.5, 0.3, 0.6],
  [2, 0.35, 0.5],
  [2.74, 0.12, 0.3],
]
export const JINGLE: Partials = [
  [1, 1, 1],
  [1.47, 0.6, 0.8],
  [2.09, 0.3, 0.6],
]
export const BRASS = [1, 0.75, 0.55, 0.4, 0.28, 0.18, 0.11, 0.07]
export const SOFT = [1, 0.25, 0.08]
export const BOWED = [1, 0.5, 0.33, 0.2, 0.13, 0.08, 0.04]
const SKIN: Partials = [
  [1, 1, 1],
  [1.5, 0.5, 0.7],
  [1.98, 0.3, 0.5],
  [2.44, 0.15, 0.35],
]
