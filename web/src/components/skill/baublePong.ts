import { mulberry32, type SkillProgress } from './contract'

interface Position {
  x: number
  z: number
}
interface Game extends SkillProgress {
  mugs: Position[]
  wind: number
}

/** Six throws recommended. Wind is lateral acceleration in table units/s². */
export function startGame(seed: number): Game {
  return {
    wind: (mulberry32(seed)() - 0.5) * 1.6,
    mugs: [
      { x: -1.35, z: 5.7 },
      { x: 0, z: 5.7 },
      { x: 1.35, z: 5.7 },
      { x: -0.675, z: 4.55 },
      { x: 0.675, z: 4.55 },
      { x: 0, z: 3.4 },
    ],
    attempts: [],
    score: 0,
  }
}

/** Playback samples per second. Rendering never drives collision detection. */
export const HZ = 120
/** Table units shared by projection and collision detection. */
export const RIM = 0.7
export const RADIUS = 0.56

/** Release velocity in CSS px/s (right, up), normalized to phone scale.
 * A clean toss crosses rim height after 0.8 s. Each mug is worth one point. */
export function toss(game: Game, right: number, up: number) {
  const speed = Math.hypot(right, up)
  const range = Math.min(8, speed < 600 ? speed * 0.005 : 3 + (speed - 600) * 0.003)
  let vz = range / 0.8
  let vx = (vz * right) / Math.max(1, up)
  let vy = 4
  let x = 0,
    y = RIM,
    z = 0
  const path = [{ x, y, z }]
  let hit: Position | undefined
  /** Path indices of table bounces and rim strikes (for the sounds). */
  const events: { index: number; kind: 'bounce' | 'rim' }[] = []
  let deflected = false
  let bounced = false
  while (true) {
    const previous = y
    x += (vx + game.wind / (2 * HZ)) / HZ
    vx += game.wind / HZ
    z += vz / HZ
    y += (vy - 5 / HZ) / HZ
    vy -= 10 / HZ
    path.push({ x, y: Math.max(0, y), z })
    if (!deflected && previous > RIM && y <= RIM) {
      hit = game.mugs.find((mug) => Math.hypot(x - mug.x, z - mug.z) <= RADIUS)
      if (hit) break
      const rim = game.mugs.find((m) => Math.hypot(x - m.x, z - m.z) <= RADIUS + 0.12)
      if (rim) {
        vx = (x - rim.x) * 4
        vz = (z - rim.z) * 4
        vy = 1.6
        deflected = true
        events.push({ index: path.length - 1, kind: 'rim' })
      }
    }
    if (y <= 0) {
      if (bounced || deflected || z > 6.6 || Math.abs(x) > 2.5) break
      bounced = true
      events.push({ index: path.length - 1, kind: 'bounce' })
      y = 0
      vy = 4.1
      vx *= 0.7
      vz *= 0.7
    }
  }
  const points = hit ? 1 : 0
  const next = {
    ...game,
    mugs: game.mugs.filter((mug) => mug !== hit),
    score: game.score + points,
    attempts: [...game.attempts, points],
  }
  return { path, hit, next, events }
}
