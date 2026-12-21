import { mulberry32 } from './contract'
import type { SkillProgress } from './contract'

export interface Cookie {
  x: number
  y: number
  vx: number
  vy: number
  fall?: number
}

export const zones = [
  { end: 64, points: 5 },
  { end: 134, points: 3 },
  { end: 211, points: 2 },
  { end: 292, points: 1 },
]

/** Rescore all centres after every flick. Bumps can change earlier attempts. */
export function score(cookies: Cookie[]): SkillProgress {
  const attempts = cookies.map(({ y }) =>
    y < 0 ? 0 : zones.find(zone => y < zone.end)?.points ?? 0,
  )
  return { attempts, score: attempts.reduce((a, b) => a + b, 0) }
}

export const fps = 120

export const radius = 30
export const width = 400
export const height = 540

function edges(c: Cookie) {
  if (c.y < 0) {
    c.vx = c.vy = 0
    c.fall = Math.min(1, (c.fall ?? 0) + 1 / 36)
    return
  }
  if (c.x < radius || c.x > width - radius) {
    c.x = Math.max(radius, Math.min(width - radius, c.x))
    c.vx *= -0.65
  }
  if (c.y > height - radius) {
    c.y = height - radius
    c.vy *= -0.65
  }
}

function collide(a: Cookie, b: Cookie) {
  if (a.y < 0 || b.y < 0) return
  const dx = b.x - a.x
  const dy = b.y - a.y
  const distance = Math.hypot(dx, dy)
  if (distance >= 2 * radius) return
  const nx = distance ? dx / distance : 0
  const ny = distance ? dy / distance : 1
  const overlap = radius - distance / 2
  a.x -= nx * overlap
  a.y -= ny * overlap
  b.x += nx * overlap
  b.y += ny * overlap

  // Equal masses, restitution 0.8. Leave tangential motion unchanged.
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
  if (closing <= 0) return
  const impulse = closing * 0.9
  a.vx -= impulse * nx
  a.vy -= impulse * ny
  b.vx += impulse * nx
  b.vy += impulse * ny
}

/** The same low-friction patch for both players and every shot. */
export function sugarSpill(seed: number) {
  const random = mulberry32(seed)
  return { x: 120 + random() * 160, y: 345 + random() * 28, radius: 48 }
}

function slide(c: Cookie, spill: ReturnType<typeof sugarSpill>) {
  const speed = Math.hypot(c.vx, c.vy)
  if (!speed) return
  const drag = Math.hypot(c.x - spill.x, c.y - spill.y) <= spill.radius ? 560 : 1000
  const dt = Math.min(1 / fps, speed / drag)
  const remaining = Math.max(0, 1 - drag / fps / speed)
  c.x += c.vx * dt * (1 + remaining) / 2
  c.y += c.vy * dt * (1 + remaining) / 2
  c.vx = c.vx * remaining || 0
  c.vy = c.vy * remaining || 0
}

/** Compute fixed-step snapshots up to rest, independent of display timing. */
export function simulate(shot: Cookie[], seed: number): Cookie[][] {
  const spill = sugarSpill(seed)
  const frames = [shot]
  let current = shot
  while (current.some(c => c.vx || c.vy || (c.y < 0 && c.fall !== 1))) {
    current = current.map(c => ({ ...c }))
    current.forEach(c => slide(c, spill))
    current.forEach((a, i) => {
      for (let j = 0; j < i; j++) collide(a, current[j]!)
    })
    current.forEach(edges)
    frames.push(current)
  }
  return frames
}

export type CookieEvent = { frame: number; kind: 'bump' | 'bounce' | 'fall'; gain: number }

/**
 * Sound moments of a simulated flick: cookies knocking together, a cookie bouncing off the side
 * or back rail and a cookie tipping over the far edge. Friction slows a cookie by at most
 * ~8 per frame, so a larger velocity change is a hit; `gain` grows with it.
 */
export function cookieEvents(frames: readonly Cookie[][]): CookieEvent[] {
  const out: CookieEvent[] = []
  for (let f = 1; f < frames.length; f++) {
    const prev = frames[f - 1]!, now = frames[f]!
    const seen = new Set<CookieEvent['kind']>()
    now.forEach((c, i) => {
      const p = prev[i]
      if (!p) return
      if (c.y < 0 && p.y >= 0) seen.add('fall')
      if (c.y < 0) return
      const dv = Math.hypot(c.vx - p.vx, c.vy - p.vy)
      if (dv <= 25) return
      const wall = c.x <= radius || c.x >= width - radius || c.y >= height - radius
      const kind = wall ? 'bounce' : 'bump'
      if (seen.has(kind)) return
      seen.add(kind)
      out.push({ frame: f, kind, gain: Math.min(1, 0.3 + dv / 900) })
    })
    if (seen.has('fall')) out.push({ frame: f, kind: 'fall', gain: 1 })
  }
  return out
}

export interface Sample {
  x: number
  y: number
  t: number
}

/** Convert the last 80 ms of board-space motion to a bounded launch velocity. */
export function flick(samples: Sample[]) {
  const end = samples.at(-1)
  if (!end || samples.length < 2) return null
  let i = samples.length - 2
  while (i > 0 && end.t - samples[i]!.t < 80) i--
  const start = samples[i]!
  const next = samples[i + 1]!
  const dt = Math.min(80, end.t - start.t)
  if (dt <= 0) return null
  const fraction = end.t - start.t > 80 ? (end.t - 80 - start.t) / (next.t - start.t) : 0
  const dx = end.x - start.x - fraction * (next.x - start.x)
  const dy = end.y - start.y - fraction * (next.y - start.y)
  const distance = Math.hypot(dx, dy)
  if (dy > -8 || -dy / dt < 0.1) return null
  const speed = Math.min(1150, 500 + 400 * distance / dt)
  return { vx: speed * dx / distance, vy: speed * dy / distance }
}
