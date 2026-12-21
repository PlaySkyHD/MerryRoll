import { mulberry32 } from './contract'

/** Maximum shots on a single hole. */
export const strokeCap = 4

/** Null keeps the current hole in play. A hit on the last shot still counts. */
export function points(strokes: number, holed: boolean): number | null {
  if (holed) return Math.max(0, 5 - strokes)
  return strokes >= strokeCap ? 0 : null
}

/** Positions and drag vectors use course units; the view (sledGolfView.ts) maps them to the screen. */
export interface Point { x: number; y: number }
export type Patch = Point & { r: number }
export type Obstacle = Patch & { kind: 'fir' | 'snowman' | 'bell' }
/** A capsule: every point closer than `r` to the segment a–b is solid. */
export interface Wall { a: Point; b: Point; r: number }

export const courseWidth = 320
export const courseHeight = 440

export interface Course {
  name: string
  /** One short tip, valid mirrored and turned as well. */
  tip: string
  start: Point
  goal: Point
  obstacles: Obstacle[]
  walls: Wall[]
  ice: Patch[]
  drift: Patch[]
}

export const sledRadius = 11
const restitution = 0.72
/** Bells spring the sled back with a little extra speed. */
const bellRestitution = 1.12

const log = (ax: number, ay: number, bx: number, by: number): Wall => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, r: 8 })

/** One wall to get around. */
const passes: Course[] = [
  {
    name: 'Tannenpass', tip: 'Über die Bande am Stamm vorbei',
    start: { x: 95, y: 365 }, goal: { x: 232, y: 64 },
    obstacles: [
      { kind: 'fir', x: 54, y: 80, r: 25 },
      { kind: 'fir', x: 94, y: 111, r: 20 },
      { kind: 'snowman', x: 135, y: 265, r: 21 },
      { kind: 'fir', x: 266, y: 351, r: 24 },
    ],
    walls: [log(0, 202, 164, 202)],
    ice: [{ x: 247, y: 200, r: 51 }], drift: [{ x: 48, y: 270, r: 35 }],
  },
  {
    name: 'Frostkurve', tip: 'Das Eis trägt dich weit',
    start: { x: 226, y: 362 }, goal: { x: 87, y: 67 },
    obstacles: [
      { kind: 'fir', x: 266, y: 86, r: 26 },
      { kind: 'fir', x: 53, y: 350, r: 23 },
      { kind: 'snowman', x: 145, y: 152, r: 22 },
      { kind: 'fir', x: 221, y: 280, r: 21 },
    ],
    walls: [log(148, 225, 320, 225)],
    ice: [{ x: 97, y: 276, r: 48 }], drift: [{ x: 228, y: 154, r: 39 }],
  },
  {
    name: 'Sternental', tip: 'Außen herum geht’s auch',
    start: { x: 160, y: 368 }, goal: { x: 156, y: 64 },
    obstacles: [
      { kind: 'fir', x: 53, y: 88, r: 22 },
      { kind: 'fir', x: 266, y: 124, r: 24 },
      { kind: 'snowman', x: 161, y: 245, r: 22 },
      { kind: 'fir', x: 58, y: 368, r: 25 },
    ],
    walls: [log(127, 189, 194, 189)],
    ice: [{ x: 68, y: 197, r: 42 }], drift: [{ x: 257, y: 300, r: 42 }],
  },
]

/** Bells, gates and zigzags. */
const adventures: Course[] = [
  {
    // A narrow gate between two bells, off the direct line.
    name: 'Glockentor', tip: 'Glocken federn dich zurück',
    start: { x: 72, y: 370 }, goal: { x: 252, y: 66 },
    obstacles: [
      { kind: 'bell', x: 106, y: 212, r: 17 },
      { kind: 'bell', x: 200, y: 212, r: 17 },
      { kind: 'fir', x: 62, y: 92, r: 24 },
      { kind: 'fir', x: 262, y: 338, r: 25 },
    ],
    walls: [log(0, 212, 86, 212), log(220, 212, 320, 212)],
    ice: [{ x: 160, y: 122, r: 38 }], drift: [{ x: 270, y: 150, r: 34 }],
  },
  {
    // Two slanted logs: across the ice, then back.
    name: 'Zickzackgraben', tip: 'Im Zickzack zum Ziel',
    start: { x: 100, y: 384 }, goal: { x: 70, y: 62 },
    obstacles: [
      { kind: 'bell', x: 236, y: 220, r: 20 },
      { kind: 'snowman', x: 196, y: 88, r: 21 },
      { kind: 'fir', x: 276, y: 52, r: 23 },
    ],
    walls: [log(0, 310, 140, 286), log(320, 172, 200, 148)],
    ice: [{ x: 170, y: 218, r: 44 }], drift: [{ x: 54, y: 176, r: 36 }],
  },
  {
    // A frozen lake with a bell in the middle, deep snow guards the hole.
    name: 'Spiegelsee', tip: 'Glattes Eis, dann tiefer Schnee',
    start: { x: 160, y: 376 }, goal: { x: 160, y: 62 },
    obstacles: [
      { kind: 'bell', x: 160, y: 214, r: 20 },
      { kind: 'snowman', x: 58, y: 112, r: 21 },
      { kind: 'snowman', x: 262, y: 112, r: 21 },
      { kind: 'fir', x: 40, y: 352, r: 24 },
      { kind: 'fir', x: 280, y: 352, r: 24 },
    ],
    walls: [],
    ice: [{ x: 160, y: 214, r: 80 }], drift: [{ x: 160, y: 114, r: 29 }],
  },
]
export const layouts: readonly Course[] = [...passes, ...adventures]

function mirrored(hole: Course): Course {
  const flip = <T extends Point>(p: T): T => ({ ...p, x: courseWidth - p.x })
  return {
    ...hole,
    start: flip(hole.start), goal: flip(hole.goal),
    obstacles: hole.obstacles.map(flip), ice: hole.ice.map(flip), drift: hole.drift.map(flip),
    walls: hole.walls.map(w => ({ ...w, a: flip(w.a), b: flip(w.b) })),
  }
}

/** Zero-based hole index. Holes alternate between the two families, each possibly mirrored. */
export function course(seed: number, index: number): Course {
  const random = mulberry32(seed)
  const offset = Math.floor(random() * 3)
  const stride = random() < 0.5 ? 1 : 2
  const family = (random() < 0.5 ? 0 : 1) + index
  const flips = Math.floor(random() * 64)
  const hole = [passes, adventures][family % 2]![(offset + stride * index) % 3]!
  return (flips >> index) & 1 ? mirrored(hole) : hole
}

/** One sample per 1/120 s, independent of display refresh rate. */
export const hz = 120
/** Pulling farther than this adds no power. */
export const maxPull = 94
/** The sled's centre must be this close to the cup (the dark hole is ~18 wide)… */
export const cupRadius = 15
/** …and slower than this (full power is 470), or it rushes over the cup like a putt that is too hard. */
export const cupSpeed = 260

/** Math.hypot is many times slower, and a shot takes hundreds of samples. */
const length = (dx: number, dy: number) => Math.sqrt(dx * dx + dy * dy)

export const inside = (patches: readonly Patch[], p: Point) =>
  patches.some(c => length(p.x - c.x, p.y - c.y) <= c.r)

/** Something the view and the sound react to. `gain` grows with the impact speed (full power = 1). */
export interface SledEvent {
  /** Path sample at which it happens. */
  index: number
  kind: 'edge' | 'log' | Obstacle['kind'] | 'rim'
  /** Index into `obstacles` or `walls`; -1 for the edge and the rim. */
  target: number
  gain: number
}

/** How close a shot that stayed out came to the cup, and the sample where that was. */
export function nearest(path: readonly Point[], goal: Point) {
  let best = { index: 0, distance: Infinity }
  path.forEach((p, index) => {
    const distance = length(p.x - goal.x, p.y - goal.y)
    if (distance < best.distance) best = { index, distance }
  })
  return best
}

/** Resolve the entire shot before rendering. Drag is release minus pointer-down. */
export function shoot(hole: Course, start: Point, drag: Point) {
  const scale = -5 * Math.min(1, maxPull / length(drag.x, drag.y))
  let vx = drag.x * scale
  let vy = drag.y * scale
  let { x, y } = start
  const path = [start]
  const events: SledEvent[] = []
  let overshot = false

  // At most 4.4 units per tick (after a bell), well below the sled radius of 11.
  function bounce(nx: number, ny: number, overlap: number, kind: SledEvent['kind'], target = -1) {
    if (overlap <= 0) return
    x += nx * overlap
    y += ny * overlap
    const into = -Math.min(0, vx * nx + vy * ny)
    const impulse = (1 + (kind === 'bell' ? bellRestitution : restitution)) * into
    vx += impulse * nx
    vy += impulse * ny
    // Sliding along a surface touches it on every tick; only real knocks count.
    if (into > 12) events.push({ index: path.length, kind, target, gain: Math.min(1, 0.2 + into / 470) })
  }
  function repel(cx: number, cy: number, radius: number, kind: SledEvent['kind'], target: number) {
    const d = length(x - cx, y - cy)
    if (d > 0) bounce((x - cx) / d, (y - cy) / d, radius + sledRadius - d, kind, target)
  }

  while (length(vx, vy) > 0) {
    const speed = length(vx, vy)
    const here = { x, y }
    const friction = inside(hole.ice, here) ? 80 : inside(hole.drift, here) ? 600 : 240
    const ratio = Math.max(0, 1 - friction / hz / speed)
    x += vx * (1 + ratio) / (2 * hz)
    y += vy * (1 + ratio) / (2 * hz)
    vx *= ratio
    vy *= ratio
    bounce(1, 0, sledRadius - x, 'edge')
    bounce(-1, 0, x + sledRadius - courseWidth, 'edge')
    bounce(0, 1, sledRadius - y, 'edge')
    bounce(0, -1, y + sledRadius - courseHeight, 'edge')

    hole.obstacles.forEach((p, i) => repel(p.x, p.y, p.r, p.kind, i))
    hole.walls.forEach((w, i) => {
      const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y
      const t = Math.max(0, Math.min(1, ((x - w.a.x) * dx + (y - w.a.y) * dy) / (dx * dx + dy * dy)))
      repel(w.a.x + t * dx, w.a.y + t * dy, w.r, 'log', i)
    })
    if (length(x - hole.goal.x, y - hole.goal.y) <= cupRadius) {
      if (length(vx, vy) <= cupSpeed) {
        path.push(hole.goal)
        return { path, events, end: hole.goal, holed: true, overshot: false }
      }
      if (!overshot) events.push({ index: path.length, kind: 'rim', target: -1, gain: Math.min(1, speed / 470) })
      overshot = true
    }
    path.push({ x, y })
  }
  return { path, events, end: { x, y }, holed: false, overshot }
}
