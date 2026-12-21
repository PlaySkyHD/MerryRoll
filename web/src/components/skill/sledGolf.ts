import { mulberry32 } from './contract'

/** Maximum shots on a single hole. */
export const strokeCap = 4

/** Null keeps the current hole in play. A hit on the last shot still counts. */
export function points(strokes: number, holed: boolean): number | null {
  if (holed) return Math.max(0, 5 - strokes)
  return strokes >= strokeCap ? 0 : null
}

/** Positions and drag vectors use the same units as the SVG viewBox. */
export interface Point { x: number; y: number }

/** Walls start at the top left. All other objects use their centres. */
export interface Course {
  name: string
  start: Point
  goal: Point
  obstacles: (Point & { kind: 'fir' | 'snowman'; r: number })[]
  walls: (Point & { width: number; height: number })[]
  ice: Point & { r: number }
  drift: Point & { r: number }
}

const sledRadius = 11
const restitution = 0.72
const layouts: Course[] = [
  {
    name: 'Tannenpass',
    start: { x: 95, y: 365 }, goal: { x: 232, y: 64 },
    obstacles: [
      { kind: 'fir', x: 54, y: 80, r: 25 },
      { kind: 'fir', x: 94, y: 111, r: 20 },
      { kind: 'snowman', x: 135, y: 265, r: 21 },
      { kind: 'fir', x: 266, y: 351, r: 24 },
    ],
    walls: [{ x: 0, y: 194, width: 172, height: 16 }],
    ice: { x: 247, y: 200, r: 51 }, drift: { x: 48, y: 270, r: 35 },
  },
  {
    name: 'Frostkurve',
    start: { x: 226, y: 362 }, goal: { x: 87, y: 67 },
    obstacles: [
      { kind: 'fir', x: 266, y: 86, r: 26 },
      { kind: 'fir', x: 53, y: 350, r: 23 },
      { kind: 'snowman', x: 145, y: 152, r: 22 },
      { kind: 'fir', x: 221, y: 280, r: 21 },
    ],
    walls: [{ x: 140, y: 217, width: 180, height: 16 }],
    ice: { x: 97, y: 276, r: 48 }, drift: { x: 228, y: 154, r: 39 },
  },
  {
    name: 'Sternental',
    start: { x: 160, y: 368 }, goal: { x: 156, y: 64 },
    obstacles: [
      { kind: 'fir', x: 53, y: 88, r: 22 },
      { kind: 'fir', x: 266, y: 124, r: 24 },
      { kind: 'snowman', x: 161, y: 245, r: 22 },
      { kind: 'fir', x: 58, y: 368, r: 25 },
    ],
    walls: [{ x: 119, y: 181, width: 83, height: 16 }],
    ice: { x: 68, y: 197, r: 42 }, drift: { x: 257, y: 300, r: 42 },
  },
]

/** Zero-based hole index. A duel normally plays two holes, supports 1–3. */
export function course(seed: number, index: number): Course {
  const random = mulberry32(seed)
  const offset = Math.floor(random() * layouts.length)
  const stride = random() < 0.5 ? 1 : 2
  return layouts[(offset + stride * index) % layouts.length]!
}

/** One sample per 1/120 s, independent of display refresh rate. */
export const hz = 120
/** Pulling farther than this adds no power. */
export const maxPull = 94
/** The sled's centre must be this close to the cup (the dark hole is ~18 wide)… */
export const cupRadius = 15
/** …and slower than this (full power is 470), or it rushes over the cup like a putt that is too hard. */
export const cupSpeed = 260

/**
 * Bounces along a played path (for the thud sound): wherever the direction turns by more than 25°
 * while the sled is still moving. `gain` grows with the speed before the turn (full power ≈ 1).
 */
export function sledEvents(path: readonly Point[]): { index: number; gain: number }[] {
  const out: { index: number; gain: number }[] = []
  // Last real movement (a bounce tick can leave the sled nearly in place).
  let last: { x: number; y: number; len: number } | null = null
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!, c = path[i]!
    const vx = c.x - a.x, vy = c.y - a.y
    const len = Math.hypot(vx, vy)
    if (len < 0.05) continue
    if (last && vx * last.x + vy * last.y < Math.cos((25 * Math.PI) / 180) * len * last.len) {
      out.push({ index: i - 1, gain: Math.min(1, 0.25 + last.len / 4) })
    }
    last = { x: vx, y: vy, len }
  }
  return out
}

/** Resolve the entire shot before rendering. Drag is release minus pointer-down. */
export function shoot(hole: Course, start: Point, drag: Point) {
  const scale = -5 * Math.min(1, maxPull / Math.hypot(drag.x, drag.y))
  let vx = drag.x * scale
  let vy = drag.y * scale
  let { x, y } = start
  const path = [start]
  let overshot = false

  // At most 3.92 units per tick, well below the sled radius of 11.
  function bounce(nx: number, ny: number, overlap: number) {
    if (overlap <= 0) return
    x += nx * overlap
    y += ny * overlap
    const impulse = (1 + restitution) * Math.min(0, vx * nx + vy * ny)
    vx -= impulse * nx
    vy -= impulse * ny
  }
  function repel(cx: number, cy: number, radius: number) {
    const d = Math.hypot(x - cx, y - cy)
    if (d > 0) bounce((x - cx) / d, (y - cy) / d, radius + sledRadius - d)
  }

  while (Math.hypot(vx, vy) > 0) {
    const speed = Math.hypot(vx, vy)
    const inside = (p: Point & { r: number }) => Math.hypot(x - p.x, y - p.y) <= p.r
    const friction = inside(hole.ice) ? 80 : inside(hole.drift) ? 600 : 240
    const ratio = Math.max(0, 1 - friction / hz / speed)
    x += vx * (1 + ratio) / (2 * hz)
    y += vy * (1 + ratio) / (2 * hz)
    vx *= ratio
    vy *= ratio
    bounce(1, 0, sledRadius - x)
    bounce(-1, 0, x + sledRadius - 320)
    bounce(0, 1, sledRadius - y)
    bounce(0, -1, y + sledRadius - 440)

    for (const p of hole.obstacles) repel(p.x, p.y, p.r)
    for (const w of hole.walls) {
      // Nearest point on the box also gives the correct normal at a corner.
      repel(Math.max(w.x, Math.min(x, w.x + w.width)),
        Math.max(w.y, Math.min(y, w.y + w.height)), 0)
    }
    if (Math.hypot(x - hole.goal.x, y - hole.goal.y) <= cupRadius) {
      if (Math.hypot(vx, vy) <= cupSpeed) {
        path.push(hole.goal)
        return { path, end: hole.goal, holed: true, overshot: false }
      }
      overshot = true
    }
    path.push({ x, y })
  }
  return { path, end: { x, y }, holed: false, overshot }
}
