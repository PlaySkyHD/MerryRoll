/**
 * Offline sound synthesis as pure functions: every sound is rendered once into
 * a mono Float32Array (no Web Audio, no DOM) and played from a cached buffer.
 *
 * All motifs are original: bells and chimes from inharmonic sine partials,
 * the elf pluck via Karplus-Strong, sleigh bells, paper, die and snow from
 * filtered noise, the fanfare from additive brass tones. Noise uses a seeded
 * PRNG, so rendering is deterministic (unit tested in synth.test.ts).
 */
import type { SoundId } from './cues'
import { A3, A4, A5, A6, B5, B6, BRASS, C5, C6, C7, CHURCH, D5, D6, D7, E5, E6, E7, G4, G5, G6, hz, rng, SOFT, TAU, Track } from './dsp'

export const ALL_SOUNDS: readonly SoundId[] = [
  'dieShake',
  'dieLand',
  'dieTap',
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
  'rocket',
  'firework',
  'cheer',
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

/** Renders one sound as mono samples at `rate`. */
export function renderSound(id: SoundId, rate: number): Float32Array {
  const r = rng(1 + ALL_SOUNDS.indexOf(id) * 7919)
  switch (id) {
    case 'dieShake': {
      // Rattle in the closed hand, getting quicker towards the throw, then the swish of the arm.
      const t = new Track(rate, 0.62)
      let at = 0
      for (let i = 0; i < 9; i++) {
        t.clack(at, 0.35 + r() * 0.35, r)
        at += 0.062 - i * 0.004 + r() * 0.012
      }
      t.swish(0.32, 0.28, 0.5, r, 500, 2600)
      return t.finish(0.45)
    }
    case 'dieLand': {
      const t = new Track(rate, 0.4)
      t.clack(0, 1, r)
      t.crunch(0.004, 0.55, r)
      t.tone(0, 95, 0.04, 0.6, { attack: 0.002, release: 0.12, glideTo: 60 })
      return t.finish(0.75)
    }
    case 'dieTap': {
      const t = new Track(rate, 0.12)
      t.clack(0, 1, r)
      return t.finish(0.5)
    }
    case 'sixBonus': {
      const t = new Track(rate, 1.9)
      ;[C6, E6, G6, C7, E7].forEach((n, i) => t.bell(i * 0.065, hz(n), 0.6, 0.35))
      t.strings(0.2, [C5, E5, G5], 0.7, 0.22, { attack: 0.08, release: 0.6 })
      t.shimmer(0.26, 1.2, 0.35, r)
      for (let i = 0; i < 4; i++) t.jingle(0.3 + i * 0.1, 0.25, r)
      return t.finish(0.6)
    }
    case 'hop': {
      // Little spring up, boots back down in the snow. Rises step by step (cue pitch).
      const t = new Track(rate, 0.32)
      t.bell(0, hz(C5), 0.7, 0.07, [[1, 1, 1], [3.9, 0.25, 0.35]])
      t.crunch(0.01, 0.55, r)
      return t.finish(0.38)
    }
    case 'fieldStar': {
      const t = new Track(rate, 2.4)
      t.bell(0, hz(E6), 0.9, 0.5)
      t.bell(0.11, hz(G6), 0.75, 0.5)
      t.bell(0.22, hz(C7), 0.85, 0.65)
      t.strings(0.05, [C5, G5], 0.7, 0.14, { release: 0.7 })
      t.shimmer(0.2, 1.4, 0.3, r)
      for (let i = 0; i < 9; i++) t.bell(0.32 + i * 0.08 + r() * 0.03, hz(E7) * (0.9 + r() * 0.5), 0.13 - i * 0.01, 0.16)
      return t.finish(0.75)
    }
    case 'fieldQuestion': {
      // A curious clarinet-like "hm?" answered by a high ping.
      const t = new Track(rate, 1.5)
      const reed = [1, 0.08, 0.45, 0.05, 0.2, 0.03, 0.08]
      t.tone(0, hz(G4), 0.13, 0.45, { harmonics: reed, attack: 0.02, release: 0.08 })
      t.tone(0.17, hz(B5 - 12), 0.13, 0.45, { harmonics: reed, attack: 0.02, release: 0.08 })
      t.tone(0.34, hz(C5), 0.38, 0.5, { harmonics: reed, attack: 0.02, release: 0.22, glideTo: hz(D5 + 1), vibrato: 0.006 })
      t.bell(0.72, hz(B6), 0.35, 0.3)
      return t.finish(0.6)
    }
    case 'fieldAction': {
      const t = new Track(rate, 2.4)
      t.drum(0, 98, 0.7, 0.25, r)
      t.bell(0, hz(D5), 0.9, 0.55, CHURCH)
      t.bell(0.16, hz(A5), 0.6, 0.5, CHURCH)
      t.bell(0.18, hz(D6), 0.35, 0.35)
      return t.finish(0.75)
    }
    case 'fieldElf': {
      // Tiptoe pizzicato, a giggle of bells on the cap.
      const t = new Track(rate, 1.6)
      ;[G4, B5 - 12, D5, G5, D5, G5].forEach((n, i) => t.pluck(i * 0.105, hz(n), i === 3 ? 0.9 : 0.6, 0.45, r))
      ;[0.66, 0.74, 0.82, 0.92].forEach((at, i) => t.bell(at, hz(G6 + [0, 4, 2, 7][i]!), 0.4, 0.09))
      t.jingle(0.92, 0.4, r)
      t.jingle(1.02, 0.25, r)
      return t.finish(0.65)
    }
    case 'fieldSnow': {
      // A gust comes and goes; two frosty notes hang in the air.
      const t = new Track(rate, 2.4)
      t.swish(0, 1.5, 0.5, r, 350, 1900)
      t.swish(0.25, 1.1, 0.25, r, 900, 5000)
      t.tone(0.1, 620, 1.0, 0.05, { harmonics: SOFT, attack: 0.4, release: 0.5, glideTo: 880, vibrato: 0.02 })
      t.bell(0.55, hz(B6), 0.4, 0.5, [[1, 1, 1], [2.01, 0.3, 0.7]])
      t.bell(0.85, hz(G6 - 1), 0.4, 0.6, [[1, 1, 1], [2.01, 0.3, 0.7]])
      return t.finish(0.6)
    }
    case 'stars': {
      const t = new Track(rate, 1.3)
      ;[B5, E6, B6].forEach((n, i) => t.bell(i * 0.075, hz(n), 0.7 + i * 0.1, 0.25 + i * 0.08))
      t.shimmer(0.12, 0.8, 0.2, r)
      return t.finish(0.6)
    }
    case 'turn': {
      const t = new Track(rate, 0.7)
      t.bell(0, hz(G5), 0.8, 0.25, [[1, 1, 1], [2, 0.2, 0.5], [3, 0.05, 0.3]])
      return t.finish(0.45)
    }
    case 'minigameIntro': {
      // Curtain up: drum roll into a bright little fanfare.
      const t = new Track(rate, 3.2)
      for (let i = 0; i < 12; i++) t.drum(i * 0.05, 98, 0.12 + i * 0.03, 0.12, r)
      t.shimmer(0, 0.62, 0.3, r, 1)
      const brass = (at: number, notes: number[], dur: number) => {
        for (const n of notes) t.tone(at, hz(n), dur, 0.2, { harmonics: BRASS, attack: 0.025, release: 0.12, bright: true })
      }
      brass(0.62, [G4, C5], 0.1)
      brass(0.78, [G4, C5], 0.1)
      brass(0.94, [C5, E5], 0.14)
      brass(1.16, [E5, G5, C6], 0.6)
      t.drum(0.62, 131, 0.6, 0.25, r)
      t.drum(1.16, 65.4, 1, 0.5, r)
      ;[C6, E6, G6, C7].forEach((n, i) => t.bell(1.16 + i * 0.07, hz(n), 0.35, 0.5))
      t.shimmer(1.16, 1.6, 0.35, r)
      for (let i = 0; i < 6; i++) t.jingle(1.16 + i * 0.12, 0.3 - i * 0.03, r)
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
      // Swelling roll, a breath of silence, then the full warm chord.
      const t = new Track(rate, 3.6)
      for (let i = 0; i < 30; i++) t.drum(i * 0.034, 82, 0.06 + (i / 30) ** 2 * 0.4, 0.09, r)
      t.shimmer(0.2, 0.85, 0.4, r, 1)
      t.drum(1.14, 65.4, 1, 0.6, r)
      t.strings(1.14, [C5 - 12, G4, C5, E5], 1.1, 0.4, { attack: 0.03, release: 0.8 })
      for (const n of [C5, E5, G5]) t.bell(1.14, hz(n), 0.35, 0.6, CHURCH)
      ;[C6, G6, C7].forEach((n, i) => t.bell(1.2 + i * 0.09, hz(n), 0.3, 0.5))
      t.shimmer(1.14, 1.8, 0.4, r)
      return t.finish(0.78)
    }
    case 'lights': {
      const t = new Track(rate, 3)
      ;[C6, D6, E6, G6, A6, C7, D7, E7].forEach((n, i) => t.bell(i * 0.16, hz(n), 0.45 + i * 0.03, 0.45))
      t.strings(0, [C5 - 12, G4], 1.5, 0.12, { attack: 0.9, release: 0.8 })
      t.strings(0.7, [C5, E5, G5], 1.0, 0.16, { attack: 0.5, release: 0.9 })
      t.shimmer(1.25, 1.5, 0.3, r)
      return t.finish(0.62)
    }
    case 'giftsStart': {
      // The sleigh draws near: bells in a trot, louder and louder, then it is here.
      const t = new Track(rate, 3.6)
      for (let i = 0; i < 18; i++) t.jingle(i * 0.105 + (i % 2 ? 0.014 : 0), (0.25 + (i / 18) * 0.65) * (i % 4 === 0 ? 1 : 0.65), r)
      t.swish(1.2, 0.7, 0.35, r, 500, 3800)
      t.strings(1.9, [C5 - 12, G4, C5, E5], 0.9, 0.35, { attack: 0.05, release: 0.6 })
      ;[C6, E6, G6].forEach((n, i) => t.bell(1.9 + i * 0.1, hz(n), 0.6, 0.6))
      return t.finish(0.72)
    }
    case 'giftOpened': {
      // Ribbon, tearing paper, lid off – and a glow from the box.
      const t = new Track(rate, 2.5)
      t.swish(0, 0.2, 0.35, r, 1500, 6000)
      for (let i = 0; i < 16; i++) t.noise(0.18 + i * 0.024 + r() * 0.012, 0.03 + r() * 0.04, 0.25 + r() * 0.45, r, { hp: 1500 + r() * 1500, lp: 8000 })
      t.tone(0.62, 180, 0.03, 0.6, { attack: 0.003, release: 0.08, glideTo: 420 })
      ;[G5, C6, E6, G6, C7].forEach((n, i) => t.bell(0.7 + i * 0.075, hz(n), 0.5, 0.5))
      t.strings(0.7, [C5, E5, G5], 0.8, 0.22, { release: 0.7 })
      t.shimmer(0.75, 1.4, 0.3, r)
      return t.finish(0.68)
    }
    case 'finale': {
      const t = new Track(rate, 7)
      const brass = (at: number, n: number, dur: number, g = 0.3) =>
        t.tone(at, hz(n), dur, g, { harmonics: BRASS, attack: 0.04, release: 0.14, vibrato: 0.004, bright: true })
      const chord = (at: number, notes: number[], dur: number) => {
        for (const n of notes) brass(at, n, dur, 0.17)
        t.strings(at, notes, dur, 0.3, { attack: 0.05, release: 0.3 })
      }
      // Original fanfare: call, answer over F and G, broad C major with bells.
      brass(0, G4, 0.13)
      brass(0.18, G4, 0.13)
      brass(0.36, C5, 0.3)
      brass(0.72, E5, 0.14)
      brass(0.9, G5, 0.45)
      t.drum(0.36, 65.4, 0.8, 0.4, r)
      t.drum(0.9, 98, 0.7, 0.35, r)
      chord(1.5, [65, 69, C5, 77], 0.5)
      t.drum(1.5, 87.3, 0.8, 0.35, r)
      chord(2.12, [G4, 71, D5, G5], 0.5)
      t.drum(2.12, 98, 0.8, 0.35, r)
      for (let i = 0; i < 9; i++) t.drum(2.36 + i * 0.045, 98, 0.15 + i * 0.05, 0.1, r)
      t.shimmer(2.0, 0.78, 0.35, r, 1)
      chord(2.8, [C5 - 12, G4, C5, E5, G5, C6], 2.1)
      t.drum(2.8, 65.4, 1.1, 0.8, r)
      t.shimmer(2.8, 2.6, 0.5, r)
      ;[C6, E6, G6, C7, G6, E6, C7, E7].forEach((n, i) => t.bell(3.0 + i * 0.17, hz(n), 0.3, 0.6))
      t.bell(2.8, hz(C5), 0.5, 1.0, CHURCH)
      t.bell(4.1, hz(G4), 0.4, 1.0, CHURCH)
      for (let i = 0; i < 18; i++) t.jingle(2.8 + i * 0.12, 0.28, r)
      return t.finish(0.85)
    }
    case 'rocket': {
      // Hiss from the ground and a thin whistle that climbs and thins out.
      const t = new Track(rate, 1)
      t.noise(0, 0.85, 0.5, r, { lp: 4200, hp: 900, shape: (p) => Math.min(1, p * 14) * (1 - p) ** 1.4 })
      t.tone(0.06, 720, 0.72, 0.16, { harmonics: SOFT, attack: 0.08, release: 0.14, glideTo: 1750, vibrato: 0.012 })
      return t.finish(0.4)
    }
    case 'firework': {
      // Soft thump far above the roofs, then crackling embers and a little glitter.
      const t = new Track(rate, 2.2)
      t.tone(0, 105, 0.05, 0.9, { attack: 0.003, release: 0.3, glideTo: 48 })
      t.noise(0, 0.5, 0.7, r, { lp: 900, hp: 60, shape: (p) => (1 - p) ** 3 })
      t.noise(0.01, 0.16, 0.3, r, { lp: 5000, hp: 1200, shape: (p) => (1 - p) ** 3 })
      let at = 0.22
      for (let i = 0; i < 46; i++) {
        const p = i / 46
        t.noise(at, 0.006 + r() * 0.008, (0.16 + r() * 0.3) * (1 - p) ** 0.8, r, { hp: 2200 + r() * 1800, shape: (q) => (1 - q) ** 3 })
        at += 0.012 + r() * 0.05
      }
      for (let i = 0; i < 5; i++) t.bell(0.2 + i * 0.13 + r() * 0.05, hz(E7) * (0.85 + r() * 0.5), 0.05, 0.14)
      return t.finish(0.6)
    }
    case 'cheer': {
      // A dozen small voices call „hey“ and clap; sleigh bells underneath.
      const t = new Track(rate, 3)
      const voice = [1, 0.7, 0.9, 0.55, 0.3, 0.12, 0.06]
      for (let i = 0; i < 12; i++) {
        const at = 0.02 + r() * 0.22
        const f = 290 * 2 ** (r() * 0.95)
        const long = 0.35 + r() * 0.4
        t.tone(at, f * 0.86, long, 0.1, { harmonics: voice, attack: 0.05, release: 0.35, glideTo: f * (1.05 + r() * 0.12), vibrato: 0.018 })
        if (i % 3 === 0) t.tone(at + 0.95 + r() * 0.2, f, 0.25, 0.07, { harmonics: voice, attack: 0.05, release: 0.35, glideTo: f * 1.12, vibrato: 0.02 })
      }
      t.noise(0, 1.3, 0.1, r, { lp: 2600, hp: 500, shape: (p) => Math.min(1, p * 8) * (1 - p) ** 1.5 })
      for (let i = 0; i < 60; i++) t.noise(0.3 + r() * 2.2, 0.014, (0.08 + r() * 0.14) * (1 - i / 90), r, { lp: 3400, hp: 700, shape: (q) => (1 - q) ** 3 })
      for (let i = 0; i < 12; i++) t.jingle(0.1 + i * 0.17, 0.13 - i * 0.006, r)
      return t.finish(0.5)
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
