/**
 * Schneeball-Zielwurf – pure rules and physics (no DOM, unit tested in targetThrow.test.ts).
 *
 * Model: the player swipes up from the snowball. The swipe's direction (dx per dy) decides the
 * sideways offset, its upward speed decides the height where the ball hits the target plane.
 * A wind per throw (from the seed, same for both duelists) pushes the ball sideways.
 * All distances on the target plane are in target radii (R = 1, centre = 0/0, y up).
 */
import { mulberry32 } from './contract'

/** Rings from the inside out: within radius r the throw scores `points`. Outside the last ring: 0. */
export const RINGS: readonly { r: number; points: number }[] = [
  { r: 0.22, points: 10 },
  { r: 0.48, points: 5 },
  { r: 0.74, points: 3 },
  { r: 1, points: 1 },
]

export const PHYSICS = {
  /** Upward speed (field heights per second) that hits the centre height. */
  idealSpeed: 2.4,
  /** Target radii per (field height per second) of speed error. */
  heightPerSpeed: 1.05,
  /** Target radii per unit of swipe slope (dx/dy). */
  sidePerSlope: 2.6,
  /** Sideways drift in target radii at wind strength 1. */
  windDrift: 0.7,
  /** Swipes slower than this (or not upwards) do not throw at all. */
  minSpeed: 0.6,
  /** Upper bound so absurd flicks still land somewhere drawable. */
  maxSpeed: 8,
  /** Shortest swipe duration taken into account (ms) – guards against zero-length timestamps. */
  minMs: 16,
} as const

/** A swipe in field-height units: dx > 0 right, dy < 0 up (screen coordinates), over `ms` milliseconds. */
export interface Swipe {
  dx: number
  dy: number
  ms: number
}

export interface Landing {
  /** Sideways offset in target radii (positive = right). */
  x: number
  /** Height offset in target radii (positive = above the centre). */
  y: number
  /** Distance from the centre in target radii. */
  distance: number
  points: number
}

/**
 * Wind per throw from the seed, in [-1, 1] rounded to tenths (positive = blows to the right).
 * Never exactly calm so the arrow always means something; identical for both duelists.
 */
export function winds(seed: number, attempts: number): number[] {
  const rng = mulberry32(seed)
  const out: number[] = []
  for (let i = 0; i < attempts; i++) {
    let w = Math.round((rng() * 2 - 1) * 10) / 10
    if (w === 0) w = rng() < 0.5 ? -0.1 : 0.1
    out.push(w)
  }
  return out
}

/** Points for a landing at distance `d` (target radii) from the centre. */
export function pointsAt(distance: number): number {
  for (const ring of RINGS) if (distance <= ring.r) return ring.points
  return 0
}

/** Upward speed of a swipe in field heights per second; ≤ 0 for downward swipes. */
export function swipeSpeed(s: Swipe): number {
  return -s.dy / (Math.max(PHYSICS.minMs, s.ms) / 1000)
}

/** True if the swipe is a throw (upwards and fast enough). Slower swipes are ignored, not counted. */
export function isThrow(s: Swipe): boolean {
  return s.dy < 0 && swipeSpeed(s) >= PHYSICS.minSpeed
}

/** Where the snowball hits the target plane and how many points that is. */
export function landing(s: Swipe, wind: number): Landing {
  const speed = Math.min(PHYSICS.maxSpeed, swipeSpeed(s))
  const slope = s.dx / Math.max(1e-6, -s.dy)
  const x = slope * PHYSICS.sidePerSlope + wind * PHYSICS.windDrift
  const y = (speed - PHYSICS.idealSpeed) * PHYSICS.heightPerSpeed
  const distance = Math.hypot(x, y)
  return { x, y, distance, points: pointsAt(distance) }
}

/** The swipe that hits the centre exactly for this wind (tests, demo). Duration 150 ms. */
export function perfectSwipe(wind: number, ms = 150): Swipe {
  const dy = -(PHYSICS.idealSpeed * ms) / 1000
  const slope = -(wind * PHYSICS.windDrift) / PHYSICS.sidePerSlope
  return { dx: slope * -dy, dy, ms }
}

/** German label of a wind value, e.g. „Wind ← 0,6“ / „Wind 0,3 →“. */
export function windLabel(w: number): string {
  const v = Math.abs(w).toFixed(1).replace('.', ',')
  return w < 0 ? `Wind ← ${v}` : `Wind ${v} →`
}

/** Short verdict for a throw (the points are shown next to it). */
export function throwVerdict(l: Landing): string {
  if (l.points === 10) return 'Volltreffer!'
  if (l.points === 5) return 'Stark!'
  if (l.points === 3) return 'Gut!'
  if (l.points === 1) return 'Gerade so!'
  if (l.distance <= 1.2) return 'Knapp daneben!'
  if (l.y > 1) return 'Zu hoch!'
  if (l.y < -1) return 'Zu kurz!'
  return 'Daneben!'
}

/** Why the ball landed there: strength, wind or aim; the bigger cause first. */
export function throwReason(l: Landing, wind: number): string {
  if (l.points === 10) return Math.abs(wind) >= 0.4 ? 'Den Wind genau ausgeglichen!' : 'Genau richtig!'
  const causes: { size: number; text: string }[] = []
  const strength = l.y > 0 ? 'kräftig' : 'sanft'
  causes.push({ size: Math.abs(l.y), text: Math.abs(l.y) > 0.6 ? `Zu ${strength} gewischt` : `Etwas zu ${strength}` })
  const side = l.x > 0 ? 'rechts' : 'links'
  const drift = wind * PHYSICS.windDrift
  const aimed = l.x - drift
  let text = `Zu weit nach ${side} gezielt`
  if (drift * l.x > 0 && Math.abs(drift) >= Math.abs(aimed)) text = `Der Wind trug ihn nach ${side}`
  else if (drift * l.x < 0 && Math.abs(drift) > 0.2) text = 'Zu weit gegen den Wind gezielt'
  causes.push({ size: Math.abs(l.x), text })
  causes.sort((a, b) => b.size - a.size)
  return causes
    .filter((c, i) => i === 0 || c.size > 0.35)
    .map((c) => c.text)
    .join(' · ')
}

/** Running result in the shape of the skill contract. */
export function progressOf(points: readonly number[]): { score: number; attempts: number[] } {
  return { score: points.reduce((a, b) => a + b, 0), attempts: [...points] }
}

/** Resting this long before the release takes the throw back. */
export const HOLD_MS = 350

/**
 * Velocity of a swipe from pointer samples (time in ms, position in px): uses the samples of the
 * last `windowMs` of movement so a slow start does not hide a fast flick. The release usually repeats
 * the last position; such a stationary tail is ignored – unless the finger rested for `HOLD_MS`, then
 * the player changed their mind and nothing is thrown.
 */
export function swipeFromSamples(
  samples: readonly { t: number; x: number; y: number }[],
  fieldHeightPx: number,
  windowMs = 90,
): Swipe | null {
  if (samples.length < 2 || fieldHeightPx <= 0) return null
  let last = samples.length - 1
  while (last > 0 && samples[last]!.x === samples[last - 1]!.x && samples[last]!.y === samples[last - 1]!.y) last--
  if (last === 0) return { dx: 0, dy: 0, ms: samples[samples.length - 1]!.t - samples[0]!.t }
  if (samples[samples.length - 1]!.t - samples[last]!.t >= HOLD_MS) return { dx: 0, dy: 0, ms: HOLD_MS }
  samples = samples.slice(0, last + 1)
  const end = samples[samples.length - 1]!
  let start = samples[0]!
  for (let i = samples.length - 2; i >= 0; i--) {
    start = samples[i]!
    if (end.t - samples[i]!.t >= windowMs) break
  }
  const ms = end.t - start.t
  return { dx: (end.x - start.x) / fieldHeightPx, dy: (end.y - start.y) / fieldHeightPx, ms }
}
