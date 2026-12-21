import { mulberry32, type SkillProgress } from './contract'

export interface Position {
  x: number
  z: number
}
export interface PathPoint extends Position {
  y: number
}
export interface Game extends SkillProgress {
  mugs: Position[]
  wind: number
}
/** `rim`/`body` belong to a mug, `bounce` is the table, `snow` the ground beside or behind it. */
export interface PongEvent {
  index: number
  kind: 'bounce' | 'rim' | 'body' | 'snow'
  mug?: Position
}
/** Why a throw missed, in words a player can use for the next one. */
export type Miss = 'near' | 'short' | 'long' | 'side'

/** Six throws recommended. Wind is lateral acceleration in table units/s². */
export function startGame(seed: number): Game {
  return {
    wind: (mulberry32(seed)() - 0.5) * 2.4,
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
/** Beyond the mouth the ball still touches the rim within this margin. */
const LIP = 0.12
/** A ball arriving further out than this rattles on the rim before it drops in. */
const CLEAN = 0.4
export const TABLE = { x: 2.6, z: 6.6 }
/** Depth of the snow around the table. */
export const SNOW = -0.9

/**
 * Distance of a toss at rim height for a flick speed. Fingers vary by a share of their speed, not by a
 * fixed amount, so the scale is logarithmic: ±20 % is about half a mug everywhere on the table, and a
 * comfortable flick (800–2000 px/s) covers exactly the rows of mugs.
 */
export function range(speed: number): number {
  const log = (s: number) => 3.4 + 2.7 * Math.log(s / 820)
  return Math.min(8, speed < 450 ? (log(450) * speed) / 450 : log(speed))
}

export interface Sample {
  x: number
  y: number
  t: number
}
const WINDOW = 70
/**
 * Release velocity (px/s, right and up) of a gesture: the strongest 70 ms that end within the last 50 ms.
 * The lift itself often comes one frame late at the same spot; that must not cost strength. Returns
 * nothing for a pause, a tap or a downward swipe.
 */
export function flick(samples: readonly Sample[]): { right: number; up: number } | undefined {
  const last = samples.at(-1)
  const first = samples[0]
  if (!last || !first) return
  const at = (t: number): Sample => {
    let i = samples.length - 1
    while (i > 0 && samples[i - 1]!.t >= t) i--
    const b = samples[i]!
    const a = samples[Math.max(0, i - 1)]!
    const f = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 1
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, t }
  }
  let best = { dx: 0, dy: 0, dt: 1 }
  for (const end of samples) {
    if (last.t - end.t > 50) continue
    const from = at(Math.max(first.t, end.t - WINDOW))
    const dt = Math.max(40, end.t - from.t)
    const dy = from.y - end.y
    if (dy / dt > best.dy / best.dt) best = { dx: end.x - from.x, dy, dt }
  }
  if (best.dy < 10) return
  return { right: (best.dx * 1000) / best.dt, up: (best.dy * 1000) / best.dt }
}

/** Release velocity in CSS px/s (right, up), normalized to phone scale.
 * A clean toss crosses rim height after 0.8 s. Each mug is worth one point. */
export function toss(game: Game, right: number, up: number) {
  let vz = range(Math.hypot(right, up)) / 0.8
  let vx = (vz * right) / Math.max(1, up)
  let vy = 4
  let x = 0,
    y = RIM,
    z = 0
  const path: PathPoint[] = [{ x, y, z }]
  const events: PongEvent[] = []
  let hit: Position | undefined
  /** The ball touched the rim and tipped in: it circles before it drops. */
  let rattle = false
  let miss: Miss | undefined
  let rims = 0
  let touches = 0
  /** Path index from which the throw can no longer score; the rest is only for the eyes. */
  let resolved = -1
  let ends = Infinity
  const strike = (kind: PongEvent['kind'], mug?: Position) => events.push({ index: path.length - 1, kind, mug })
  const resolve = () => {
    if (resolved >= 0) return
    resolved = path.length - 1
    ends = resolved + 0.75 * HZ
  }
  const judge = () => {
    if (miss) return
    const nearest = Math.min(...game.mugs.map((m) => Math.hypot(x - m.x, z - m.z)))
    const front = Math.min(...game.mugs.map((m) => m.z))
    const back = Math.max(...game.mugs.map((m) => m.z))
    if (nearest <= RADIUS + 0.32) miss = 'near'
    else if (z < front - RADIUS) miss = 'short'
    else miss = z > back + RADIUS ? 'long' : 'side'
  }
  while (path.length <= ends) {
    const previous = y
    x += (vx + game.wind / (2 * HZ)) / HZ
    vx += (y > 0 ? game.wind : 0) / HZ
    z += vz / HZ
    if (y > 0 || vy !== 0 || offTable(x, z)) {
      y += (vy - 5 / HZ) / HZ
      vy -= 10 / HZ
    }
    path.push({ x, y: offTable(x, z) || y > 0 ? y : 0, z })

    if (resolved < 0 && previous > RIM && y <= RIM) {
      const near = (reach: number) => game.mugs.find((m) => Math.hypot(x - m.x, z - m.z) <= reach)
      // After two rim strikes the ball has lost its swing and tips in.
      const inside = near(RADIUS + (rims >= 2 ? LIP : 0))
      if (inside) {
        hit = inside
        rattle = Math.hypot(x - inside.x, z - inside.z) > CLEAN
        if (rattle) strike('rim', inside)
        break
      }
      judge()
      const rim = near(RADIUS + LIP)
      if (rim) {
        const d = Math.hypot(x - rim.x, z - rim.z)
        vx = ((x - rim.x) / d) * 1.7 + vx * 0.25
        vz = ((z - rim.z) / d) * 1.7 + vz * 0.25
        vy = 2.1
        rims++
        strike('rim', rim)
      }
    }
    // Mugs are solid from outside.
    if (y < RIM && y >= 0) {
      const wall = game.mugs.find((m) => Math.hypot(x - m.x, z - m.z) < RADIUS + 0.04)
      if (wall) {
        const d = Math.max(0.01, Math.hypot(x - wall.x, z - wall.z))
        const nx = (x - wall.x) / d
        const nz = (z - wall.z) / d
        const into = vx * nx + vz * nz
        x = wall.x + nx * (RADIUS + 0.04)
        z = wall.z + nz * (RADIUS + 0.04)
        path[path.length - 1] = { x, y, z }
        if (into < 0) {
          vx -= 1.4 * into * nx
          vz -= 1.4 * into * nz
          if (into < -0.5) strike('body', wall)
        }
      }
    }
    if (offTable(x, z)) {
      if (y <= 0) {
        judge()
        resolve()
      }
      if (y <= SNOW) {
        strike('snow')
        break
      }
    } else if (y <= 0) {
      judge()
      y = 0
      if (vy < -1) strike('bounce')
      if (touches === 0 && rims === 0) vy = 4.6
      else {
        resolve()
        vy = vy < -3 ? 1.5 : 0
      }
      if (vy || touches === 0) {
        vx *= 0.7
        vz *= 0.7
      }
      touches++
    }
  }
  if (resolved < 0) resolved = path.length - 1
  const points = hit ? 1 : 0
  const next: Game = {
    ...game,
    mugs: game.mugs.filter((mug) => mug !== hit),
    score: game.score + points,
    attempts: [...game.attempts, points],
  }
  return { path, hit, rattle, miss: hit ? undefined : miss, next, events, resolved }
}
export type Shot = ReturnType<typeof toss>

function offTable(x: number, z: number): boolean {
  return Math.abs(x) > TABLE.x || z > TABLE.z
}

/** Hits in a row at the end of the attempts so far (celebration only, never points). */
export function streak(attempts: readonly number[]): number {
  let n = 0
  while (n < attempts.length && attempts[attempts.length - 1 - n]) n++
  return n
}
