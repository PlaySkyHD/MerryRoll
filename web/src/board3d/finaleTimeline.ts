import { mulberry32 } from '../components/skill/contract'

/**
 * The ceremony at the end of the evening as a fixed timeline (pure, no
 * three.js): shared by the 3D board, its sounds and the guard timer.
 * All times are seconds since the start of the ceremony.
 */
export const FINALE = {
  /** The camera has come down to the tree. */
  arrive: 3.2,
  /** The winners land in front of the tree, the star flares up, the villagers cheer. */
  climax: 3,
  /** End of the ceremony: the results panel opens. */
  end: 10.8,
} as const

/** Extra time before the guard opens the results without waiting for the board. */
export const FINALE_GUARD_MS = FINALE.end * 1000 + 1500

export type BurstKind = 'peony' | 'ring' | 'willow' | 'star' | 'snowflake'

export interface Rocket {
  /** Leaves the ground. */
  launch: number
  /** Opens at (x, y, z). */
  burst: number
  x: number
  y: number
  z: number
  kind: BurstKind
  /** Linear display colours 0..1. */
  color: readonly [number, number, number]
  accent: readonly [number, number, number]
  radius: number
  seed: number
}

type Tone = readonly [number, number, number]
const GOLD: Tone = [1, 0.7, 0.24]
const RED: Tone = [1, 0.2, 0.17]
const GREEN: Tone = [0.24, 0.9, 0.36]
const ICE: Tone = [0.45, 0.75, 1]
const WHITE: Tone = [1, 0.94, 0.82]
const VIOLET: Tone = [0.8, 0.42, 1]

const RISE = 0.85
/** A burst has died down after this time. */
export const BURST_SECONDS = 2.6

/** [burst time, x, y, kind, colour, accent, radius] – composed around the title in the upper middle. */
type Entry = readonly [number, number, number, BurstKind, Tone, Tone, number]
const CEREMONY: readonly Entry[] = [
  [3.7, -6.2, 7.4, 'peony', RED, GOLD, 2.7],
  [4.3, 6.2, 7.7, 'peony', GREEN, WHITE, 2.7],
  [4.9, -8.8, 6.6, 'ring', ICE, WHITE, 2.1],
  [5.25, 8.9, 6.9, 'ring', VIOLET, GOLD, 2.1],
  [5.9, -6.0, 7.5, 'star', GOLD, WHITE, 2.5],
  [6.55, 6.0, 7.3, 'snowflake', ICE, WHITE, 2.6],
  [7.15, -8.4, 7.6, 'peony', VIOLET, WHITE, 2.4],
  [7.5, 8.3, 7.7, 'peony', RED, GOLD, 2.4],
  [8.45, -8.0, 7.6, 'willow', GOLD, WHITE, 3.1],
  [8.6, 7.9, 7.7, 'willow', GOLD, WHITE, 3.1],
  [8.95, -5.0, 8.1, 'peony', RED, WHITE, 2.7],
  [9.1, 5.2, 8.1, 'peony', GREEN, WHITE, 2.7],
  [9.35, 0.3, 6.6, 'willow', GOLD, WHITE, 3.4],
]
/** One small rocket every now and then behind the results, repeated for ever. */
export const CALM_PERIOD = 26
const CALM: readonly Entry[] = [
  [4, -6.8, 7.4, 'peony', GOLD, WHITE, 1.3],
  [10.5, 6.4, 7.6, 'ring', ICE, WHITE, 1.2],
  [17, 2.6, 7.9, 'star', GOLD, WHITE, 1.3],
  [22, -4.2, 7.7, 'snowflake', ICE, WHITE, 1.3],
]

function plan(entries: readonly Entry[], seed: number): Rocket[] {
  const rnd = mulberry32(seed)
  return entries.map(([burst, x, y, kind, color, accent, radius], i) => ({
    launch: burst - RISE - rnd() * 0.12,
    burst,
    x: x + (rnd() - 0.5) * 0.5,
    y: y - 0.9 + (rnd() - 0.5) * 0.3,
    z: -15 - rnd() * 2,
    kind,
    color,
    accent,
    radius,
    seed: seed * 100 + i,
  }))
}

export const CEREMONY_ROCKETS: readonly Rocket[] = plan(CEREMONY, 24)
export const CALM_ROCKETS: readonly Rocket[] = plan(CALM, 12)

/** True while any rocket of `rockets` is in the air or burning at time `t`. */
export function burning(rockets: readonly Rocket[], t: number): boolean {
  return rockets.some((r) => t > r.launch && t < r.burst + BURST_SECONDS)
}

/** Coloured light the bursts throw on the snow at time `t`; `out` is reused. */
export function flashAt(rockets: readonly Rocket[], t: number, out: [number, number, number]): [number, number, number] {
  out[0] = out[1] = out[2] = 0
  for (const r of rockets) {
    const age = t - r.burst
    if (age <= 0 || age > BURST_SECONDS) continue
    const level = (r.radius / 2.7) * Math.min(1, age / 0.07) * Math.exp(-age * 2.4)
    for (let i = 0; i < 3; i++) out[i]! += r.color[i]! * level
  }
  return out
}
