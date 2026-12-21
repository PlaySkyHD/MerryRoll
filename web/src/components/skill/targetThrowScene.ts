/**
 * Schneeball-Zielwurf – layout, flight path and drawing (canvas 2D, no state, no rules).
 *
 * The scenery is painted once into cached layers (`paintFar`, `paintNear`, `paintBoard`); everything
 * that moves is drawn per frame from a clock, so 30, 60 and 120 Hz look the same.
 * All lengths are CSS px derived from `geometry()`.
 */
import { mulberry32 } from './contract'
import { PHYSICS, RINGS, type Landing } from './targetThrow'

type Ctx = CanvasRenderingContext2D
export interface Point {
  x: number
  y: number
}

/** Radius of the wooden rim around the rings, in target radii. */
export const RIM = 1.13
const TAU = Math.PI * 2
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
/** Progress 0…1 of something born at `born`; never negative (a birth can lie after the frame's clock). */
export const ageOf = (now: number, born: number, dur: number) => (dur <= 0 ? 1 : clamp((now - born) / dur))
const easeOut = (k: number) => 1 - (1 - k) * (1 - k)

// ---------- Layout ----------
export interface Geometry {
  W: number
  H: number
  /** Target radius and centre. */
  R: number
  cx: number
  cy: number
  /** Where the snowy field meets the hills. */
  horizon: number
  /** Where the target stands on the snow. */
  base: number
  ball: Point & { r: number }
  /** Radius of the ball when it reaches the target. */
  hitR: number
  /** Snowman: feet and head radius. */
  man: Point & { u: number }
  wide: boolean
}

export function geometry(W: number, H: number): Geometry {
  const R = Math.max(40, Math.min(W * 0.3, H * 0.2))
  const cx = W / 2
  const cy = Math.max(R * RIM + 104, H * 0.375)
  const base = Math.max(H * 0.66, cy + R * 1.35)
  const u = R * 0.27
  return {
    W,
    H,
    R,
    cx,
    cy,
    horizon: Math.min(H * 0.55, base - R * 0.3),
    base,
    ball: { x: cx, y: H - Math.max(66, H * 0.125), r: Math.max(20, Math.min(W, H) * 0.066) },
    hitR: R * 0.13,
    man: { x: Math.min(W - u * 1.75, cx + R * 1.55), y: base + u * 1.5, u },
    wide: W > R * 5.2,
  }
}

/** Where a landing lies on the screen (target plane). */
export const toScreen = (g: Geometry, l: { x: number; y: number }): Point => ({ x: g.cx + l.x * g.R, y: g.cy - l.y * g.R })

const DEPTH = 0.8
/**
 * The ball `u` (0…1 in time) into its flight: straight away from the player with perspective (fast and
 * big first, then smaller), a high arc, and the wind bending the path more and more.
 * Ends exactly at the landing point.
 */
export function flightPoint(g: Geometry, from: Point, land: Landing, wind: number, u: number): Point & { r: number; ground: Point } {
  const k = clamp(u)
  const to = toScreen(g, land)
  const far = 1 / (1 + DEPTH)
  const e = (1 - 1 / (1 + DEPTH * k)) / (1 - far)
  const drift = wind * PHYSICS.windDrift * g.R
  const x = from.x + (to.x - drift - from.x) * e + drift * k * k
  const swell = 1 + 0.16 * Math.sin(Math.PI * Math.min(1, k / 0.45))
  return {
    x,
    y: from.y + (to.y - from.y) * e - Math.sin(Math.PI * k) * g.H * 0.09,
    r: (g.ball.r + (g.hitR - g.ball.r) * e) * swell,
    ground: { x, y: g.ball.y + g.ball.r + (g.base - g.ball.y - g.ball.r) * e },
  }
}

export type Impact = 'board' | 'snowman' | 'snow' | 'past'
/** What the ball meets: the board (rings or rim), the snowman, the snow in front (too short), or nothing (flies past). */
export function impactOf(g: Geometry, l: Landing): Impact {
  if (l.distance <= RIM) return 'board'
  const p = toScreen(g, l)
  const { x, y, u } = g.man
  if (Math.hypot(p.x - x, p.y - (y - u * 1.4)) < u * 1.6 || Math.hypot(p.x - x, p.y - (y - u * 3.4)) < u * 1.1) return 'snowman'
  return l.y < -1 ? 'snow' : 'past'
}

// ---------- Helpers ----------
const rnd = mulberry32
function disc(ctx: Ctx, x: number, y: number, r: number, fill?: string | CanvasGradient) {
  if (fill) ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(x, y, Math.max(0, r), 0, TAU)
  ctx.fill()
}
function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill?: string | CanvasGradient) {
  if (fill) ctx.fillStyle = fill
  ctx.beginPath()
  ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, TAU)
  ctx.fill()
}
function poly(ctx: Ctx, pts: readonly (readonly [number, number])[], fill: string | CanvasGradient) {
  ctx.fillStyle = fill
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
  ctx.fill()
}
function glow(ctx: Ctx, x: number, y: number, r: number, rgb: string, a: number) {
  const f = ctx.createRadialGradient(x, y, 0, x, y, r)
  f.addColorStop(0, `rgba(${rgb},${a})`)
  f.addColorStop(0.4, `rgba(${rgb},${a * 0.35})`)
  f.addColorStop(1, `rgba(${rgb},0)`)
  ctx.fillStyle = f
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}
function vertical(ctx: Ctx, y0: number, y1: number, ...stops: [number, string][]) {
  const f = ctx.createLinearGradient(0, y0, 0, y1)
  for (const [k, c] of stops) f.addColorStop(k, c)
  return f
}
/** A snowball: lit from the upper left with blue shade, a rough edge and dimples; `turn` rolls it. */
export function drawBall(ctx: Ctx, x: number, y: number, r: number, turn = 0) {
  if (r <= 0) return
  ctx.save()
  ctx.translate(x, y)
  const f = ctx.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.1, 0, 0, r * 1.05)
  f.addColorStop(0, '#ffffff')
  f.addColorStop(0.55, '#eef4ff')
  f.addColorStop(1, '#93acd8')
  ctx.fillStyle = f
  ctx.beginPath()
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * TAU
    const rr = r * (0.985 + 0.012 * Math.sin((a + turn) * 4) + 0.014 * Math.sin((a + turn) * 11 + 1.3))
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
  }
  ctx.fill()
  // Dimples and lumps move over the front as the ball spins towards the target.
  for (const [lon, lat, s] of [[0.4, -0.45, 0.17], [1.7, 0.3, 0.2], [2.9, -0.15, 0.14], [4, 0.5, 0.17], [5.1, -0.5, 0.15], [5.9, 0.1, 0.12]] as const) {
    const a = lon + turn
    const front = Math.cos(a)
    if (front <= 0.15) continue
    const px = lat * r * 1.25
    const py = Math.sin(a) * r * 0.78
    oval(ctx, px, py, r * s, r * s * front * 0.8, `rgba(120,150,205,${0.42 * front})`)
    oval(ctx, px + r * 0.025, py + r * 0.05, r * s * 0.8, r * s * front * 0.55, `rgba(255,255,255,${0.75 * front})`)
  }
  ctx.restore()
}

// ---------- Cached scenery ----------
const hillY = (g: Geometry, x: number, amp: number, phase: number) =>
  Math.sin((x / g.W) * 5 + phase) * amp + Math.sin((x / g.W) * 11 + phase * 2) * amp * 0.35
function hill(ctx: Ctx, g: Geometry, y: number, amp: number, phase: number, fill: string | CanvasGradient) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(0, g.H)
  for (let i = 0; i <= 40; i++) ctx.lineTo((i / 40) * g.W, y + hillY(g, (i / 40) * g.W, amp, phase))
  ctx.lineTo(g.W, g.H)
  ctx.closePath()
  ctx.fill()
}

function fir(ctx: Ctx, x: number, y: number, h: number, dark: string, snow: string) {
  poly(ctx, [[x - h * 0.05, y], [x + h * 0.05, y], [x + h * 0.04, y - h * 0.2], [x - h * 0.04, y - h * 0.2]], '#38261d')
  for (let i = 0; i < 4; i++) {
    const top = y - h * (0.42 + i * 0.193)
    const bottom = y - h * (0.1 + i * 0.185)
    const w = h * (0.33 - i * 0.064)
    ctx.fillStyle = dark
    ctx.beginPath()
    ctx.moveTo(x, top - h * 0.04)
    ctx.quadraticCurveTo(x + w * 0.35, bottom - h * 0.1, x + w, bottom)
    ctx.quadraticCurveTo(x, bottom + h * 0.055, x - w, bottom)
    ctx.quadraticCurveTo(x - w * 0.35, bottom - h * 0.1, x, top - h * 0.04)
    ctx.fill()
    // Snow lies on the lit left shoulder.
    ctx.fillStyle = snow
    ctx.beginPath()
    ctx.moveTo(x, top - h * 0.04)
    ctx.quadraticCurveTo(x - w * 0.35, bottom - h * 0.1, x - w, bottom)
    ctx.quadraticCurveTo(x - w * 0.55, bottom - h * 0.035, x - w * 0.36, bottom - h * 0.045)
    ctx.quadraticCurveTo(x - w * 0.12, bottom - h * 0.03, x + w * 0.1, bottom - h * 0.12)
    ctx.closePath()
    ctx.fill()
  }
}

function cottage(ctx: Ctx, x: number, y: number, w: number, wall: string, church = false) {
  const h = w * 0.55
  glow(ctx, x, y - h * 0.3, w * 1.2, '255,196,110', 0.4)
  if (church) {
    ctx.fillStyle = '#6d5560'
    ctx.fillRect(x - w * 0.72, y - h * 1.9, w * 0.34, h * 1.9)
    poly(ctx, [[x - w * 0.78, y - h * 1.88], [x - w * 0.55, y - h * 3.3], [x - w * 0.32, y - h * 1.88]], '#e6eefc')
    poly(ctx, [[x - w * 0.55, y - h * 3.3], [x - w * 0.32, y - h * 1.88], [x - w * 0.47, y - h * 1.88]], '#a9bfe4')
    disc(ctx, x - w * 0.55, y - h * 1.45, w * 0.07, '#ffdf94')
  }
  ctx.fillStyle = '#6b3a30'
  ctx.fillRect(x + w * 0.16, y - h * 1.85, w * 0.13, h * 0.7)
  ctx.fillStyle = '#f2f7ff'
  ctx.fillRect(x + w * 0.14, y - h * 1.92, w * 0.17, h * 0.13)
  ctx.fillStyle = wall
  ctx.fillRect(x - w * 0.42, y - h, w * 0.84, h)
  ctx.fillStyle = 'rgba(20,20,60,0.22)'
  ctx.fillRect(x + w * 0.1, y - h, w * 0.32, h)
  // Snowy roof with a shaded edge
  poly(ctx, [[x - w * 0.56, y - h * 0.86], [x - w * 0.3, y - h * 1.62], [x + w * 0.3, y - h * 1.62], [x + w * 0.56, y - h * 0.86]], '#eff5ff')
  poly(ctx, [[x - w * 0.56, y - h * 0.86], [x + w * 0.56, y - h * 0.86], [x + w * 0.53, y - h * 0.95], [x - w * 0.53, y - h * 0.95]], '#9fb6de')
  ctx.fillStyle = '#ffd47c'
  for (const dx of [-0.28, 0.16]) ctx.fillRect(x + dx * w, y - h * 0.68, w * 0.14, h * 0.34)
  ctx.fillStyle = '#8c4a2c'
  ctx.fillRect(x - w * 0.07, y - h * 0.58, w * 0.14, h * 0.58)
}

/** Cottages on the hills; also where the chimney smoke rises. */
function cottages(g: Geometry) {
  const w = g.R * 0.4
  const at = g.wide ? [0.07, 0.17, 0.29, 0.68, 0.79, 0.93] : [0.11, 0.9]
  const walls = ['#a8584a', '#c79a5e', '#7f6b8e']
  return at.map((fx, i) => ({
    x: fx * g.W,
    y: g.horizon - g.R * 0.1 + hillY(g, fx * g.W, g.R * 0.1, 2.4) - (g.wide && i % 2 ? g.R * 0.14 : 0) + g.R * 0.08,
    w: w * (g.wide ? 1.15 : 0.95) * (i % 2 ? 0.86 : 1),
    wall: walls[i % 3]!,
    church: g.wide ? i === 1 : i === 1,
  }))
}

/** Sky, moon, hills, village. */
export function paintFar(ctx: Ctx, g: Geometry) {
  const { W, H, R, horizon } = g
  const rng = rnd(77)
  ctx.fillStyle = vertical(ctx, 0, horizon, [0, '#0a1338'], [0.5, '#1b2d68'], [0.85, '#4a5794'], [1, '#8a7fa8'])
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < (g.wide ? 130 : 60); i++) {
    const y = rng() * horizon * 0.8
    disc(ctx, rng() * W, y, 0.5 + rng() * 1.1, `rgba(255,248,225,${(0.9 - (y / horizon) * 0.7) * (0.4 + rng() * 0.6)})`)
  }
  const mx = g.wide ? W * 0.13 : W * 0.1
  const my = g.wide ? H * 0.215 : H * 0.245
  const mr = R * 0.17
  glow(ctx, mx, my, mr * 6, '255,240,205', 0.42)
  disc(ctx, mx, my, mr, '#fff4d6')
  for (const [dx, dy, r] of [[-0.3, -0.2, 0.2], [0.35, 0.25, 0.26], [0.1, -0.5, 0.12]] as const)
    disc(ctx, mx + dx * mr, my + dy * mr, r * mr, 'rgba(214,190,150,0.45)')

  hill(ctx, g, horizon - R * 0.55, R * 0.17, 0.6, vertical(ctx, horizon - R, horizon, [0, '#5b72b0'], [1, '#41568f']))
  // A far, dark forest edge
  for (let i = 0; i < W / (R * 0.13); i++) {
    const x = i * R * 0.13 + rng() * R * 0.05
    fir(ctx, x, horizon - R * 0.26 + hillY(g, x, R * 0.1, 4.2), R * (0.26 + rng() * 0.2), '#1d3560', '#6f8bc4')
  }
  hill(ctx, g, horizon - R * 0.3, R * 0.1, 4.2, vertical(ctx, horizon - R * 0.5, horizon + R * 0.2, [0, '#8ba5d8'], [1, '#5f7dbb']))
  hill(ctx, g, horizon - R * 0.1, R * 0.1, 2.4, vertical(ctx, horizon - R * 0.3, horizon + R * 0.3, [0, '#b6caee'], [1, '#7e9bd2']))
  for (const c of cottages(g)) cottage(ctx, c.x, c.y, c.w, c.wall, c.church)
}

/** The snowy field with everything standing on it (except target and snowman). Transparent above. */
export function paintNear(ctx: Ctx, g: Geometry) {
  const { W, H, R, cx, base, horizon } = g
  const rng = rnd(4711)
  const treeAt = g.wide ? [0.015, 0.115, 0.235, 0.335, 0.655, 0.86, 0.985] : [0.01, 0.2, 0.79, 0.99]
  for (const [i, fx] of treeAt.entries())
    fir(ctx, fx * W, horizon + R * (0.1 + (i % 3) * 0.05), R * (0.72 + rng() * 0.35) * (g.wide ? 1.05 : 0.8), '#12474a', '#dbe9fd')

  ctx.fillStyle = vertical(ctx, horizon, H, [0, '#dce8fc'], [0.3, '#b4c9ed'], [0.68, '#86a2d6'], [1, '#5d7bb9'])
  ctx.beginPath()
  ctx.moveTo(0, H)
  ctx.lineTo(0, horizon + R * 0.12)
  ctx.bezierCurveTo(W * 0.2, horizon - R * 0.04, W * 0.38, horizon + R * 0.16, W * 0.55, horizon + R * 0.07)
  ctx.bezierCurveTo(W * 0.75, horizon - R * 0.04, W * 0.88, horizon + R * 0.14, W, horizon + R * 0.04)
  ctx.lineTo(W, H)
  ctx.closePath()
  ctx.fill()

  // Soft drifts
  for (const [fx, fy, rx, ry, a] of [[0.12, 0.3, 0.42, 0.045, 0.4], [0.85, 0.42, 0.46, 0.05, 0.35], [0.24, 0.62, 0.5, 0.05, 0.22], [0.92, 0.8, 0.5, 0.06, 0.16], [0.02, 0.92, 0.4, 0.06, 0.14]] as const) {
    const y = horizon + fy * (H - horizon)
    ctx.fillStyle = vertical(ctx, y - ry * H, y + ry * H, [0, `rgba(255,255,255,${a})`], [1, 'rgba(255,255,255,0)'])
    ctx.beginPath()
    ctx.ellipse(fx * W, y + ry * H * 0.4, rx * W, ry * H, 0, Math.PI, TAU)
    ctx.quadraticCurveTo(fx * W, y + ry * H * 1.2, (fx - rx) * W, y + ry * H * 0.4)
    ctx.fill()
  }
  // Warm lamp light on the snow around the target
  ctx.save()
  ctx.translate(cx, base + R * 0.1)
  ctx.scale(1, 0.24)
  glow(ctx, 0, 0, R * 2.1, '255,214,140', 0.75)
  ctx.restore()

  // The throwing lane: trodden snow between candy-cane posts with a rope, narrowing towards the target
  const lane = (k: number, side: number): Point => {
    const e = 1 - 1 / (1 + 1.9 * k)
    const e1 = 1 - 1 / 2.9
    const near = Math.min(W * 0.5, R * 1.95)
    return { x: cx + side * (near + (R * 0.98 - near) * (e / e1)), y: H * 1.03 + (base + R * 0.02 - H * 1.03) * (e / e1) }
  }
  poly(ctx, [0, 1].flatMap((k) => (k ? [lane(1, 1), lane(0, 1)] : [lane(0, -1), lane(1, -1)])).map((p) => [p.x, p.y] as const), 'rgba(236,243,255,0.26)')
  const steps = rnd(9)
  for (let i = 0; i < 13; i++) {
    const k = i / 13
    const a = lane(k, -1)
    const b = lane(k, 1)
    const m = 0.5 + (i % 2 ? 0.17 : -0.17) + (steps() - 0.5) * 0.08
    const s = (b.x - a.x) * 0.035
    oval(ctx, a.x + (b.x - a.x) * m, a.y, s * 0.72, s * 0.5, 'rgba(70,98,160,0.26)')
    oval(ctx, a.x + (b.x - a.x) * m, a.y + s * 0.18, s * 0.6, s * 0.36, 'rgba(225,236,255,0.4)')
  }
  for (const side of [-1, 1]) {
    const posts = [0.16, 0.46, 1].map((k) => lane(k, side))
    const size = (p: Point) => R * 0.11 + ((p.y - base) / (H - base)) * R * 0.24
    for (let i = 0; i + 1 < posts.length; i++) {
      const [a, b] = [posts[i]!, posts[i + 1]!]
      const [ta, tb] = [a.y - size(a) * 2.1, b.y - size(b) * 2.1]
      ctx.strokeStyle = '#8f2336'
      ctx.lineWidth = Math.max(1.5, size(a) * 0.12)
      ctx.beginPath()
      ctx.moveTo(a.x, ta)
      ctx.quadraticCurveTo((a.x + b.x) / 2, Math.max(ta, tb) + size(a) * 0.35, b.x, tb)
      ctx.stroke()
    }
    for (const p of posts.reverse()) candyPost(ctx, p.x, p.y, size(p))
  }
  if (g.wide) {
    stall(ctx, cx - R * 2.35, base + R * 0.12, R * 1.45)
    bigTree(ctx, Math.min(W - R * 0.75, cx + R * 2.72), base + R * 0.18, R * 1.95)
  }
  // Glitter
  for (let i = 0; i < (g.wide ? 90 : 34); i++) {
    const y = horizon + R * 0.3 + rng() * (H - horizon)
    const s = 0.7 + rng() * 1.7
    const x = rng() * W
    poly(ctx, [[x, y - s * 2], [x + s * 0.5, y], [x, y + s * 2], [x - s * 0.5, y]], `rgba(255,255,255,${0.25 + rng() * 0.5})`)
  }
}

function candyPost(ctx: Ctx, x: number, y: number, s: number) {
  const h = s * 2.3
  const w = s * 0.32
  oval(ctx, x + s * 0.3, y, s * 0.7, s * 0.14, 'rgba(50,75,140,0.35)')
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x - w / 2, y - h, w, h, w / 2)
  ctx.clip()
  ctx.fillStyle = '#fdf3e2'
  ctx.fillRect(x - w, y - h, w * 2, h)
  for (let i = -1; i < 9; i++) {
    const t = y - h + (i * h) / 6
    poly(ctx, [[x - w, t + w * 1.1], [x + w, t], [x + w, t + h / 12], [x - w, t + h / 12 + w * 1.1]], '#b92b3c')
  }
  ctx.fillStyle = 'rgba(30,30,80,0.22)'
  ctx.fillRect(x + w * 0.16, y - h, w, h)
  ctx.restore()
  oval(ctx, x, y - h, w * 0.85, w * 0.5, '#ffffff')
  oval(ctx, x, y + s * 0.02, s * 0.45, s * 0.15, '#eef4ff')
}

function gift(ctx: Ctx, x: number, y: number, w: number, color: string, ribbon: string) {
  ctx.fillStyle = color
  ctx.fillRect(x - w / 2, y - w * 0.8, w, w * 0.8)
  ctx.fillStyle = 'rgba(0,0,30,0.18)'
  ctx.fillRect(x + w * 0.15, y - w * 0.8, w * 0.35, w * 0.8)
  ctx.fillStyle = ribbon
  ctx.fillRect(x - w * 0.08, y - w * 0.8, w * 0.16, w * 0.8)
  oval(ctx, x - w * 0.16, y - w * 0.88, w * 0.17, w * 0.1)
  oval(ctx, x + w * 0.16, y - w * 0.88, w * 0.17, w * 0.1)
}

/** Fairground stall with prizes, lit from inside (wide screens only). */
function stall(ctx: Ctx, x: number, y: number, w: number) {
  const h = w * 0.98
  oval(ctx, x + w * 0.08, y, w * 0.66, w * 0.08, 'rgba(50,75,140,0.35)')
  glow(ctx, x, y - h * 0.5, w * 1.05, '255,198,110', 0.42)
  ctx.fillStyle = vertical(ctx, y - h, y, [0, '#ffdb93'], [0.7, '#d98f45'])
  ctx.fillRect(x - w * 0.46, y - h * 0.86, w * 0.92, h * 0.86)
  // Shelves
  ctx.fillStyle = '#7a4526'
  ctx.fillRect(x - w * 0.46, y - h * 0.52, w * 0.92, h * 0.03)
  gift(ctx, x - w * 0.28, y - h * 0.52, w * 0.14, '#a32638', '#ffdb8a')
  gift(ctx, x + w * 0.02, y - h * 0.52, w * 0.12, '#1e6c55', '#fff1d0')
  gift(ctx, x + w * 0.28, y - h * 0.52, w * 0.15, '#3a4f93', '#ffdb8a')
  for (const [dx, c] of [[-0.12, '#c9a23b'], [0.15, '#b92b3c']] as const) disc(ctx, x + dx * w, y - h * 0.57, w * 0.05, c)
  // Counter with planks
  ctx.fillStyle = vertical(ctx, y - h * 0.36, y, [0, '#96592f'], [1, '#6a3b20'])
  ctx.fillRect(x - w * 0.5, y - h * 0.34, w, h * 0.34)
  ctx.fillStyle = 'rgba(50,24,12,0.45)'
  for (let i = 1; i < 7; i++) ctx.fillRect(x - w * 0.5 + (i * w) / 7, y - h * 0.31, 1.5, h * 0.31)
  ctx.fillStyle = '#b97a45'
  ctx.fillRect(x - w * 0.53, y - h * 0.37, w * 1.06, h * 0.055)
  for (const [dx, dy] of [[-0.3, 0], [-0.21, 0], [-0.12, 0], [-0.255, 0.075], [-0.165, 0.075], [-0.21, 0.15]] as const)
    drawBall(ctx, x + dx * w, y - h * 0.41 - dy * w, w * 0.048)
  ctx.fillStyle = '#5b3019'
  for (const s of [-1, 1]) ctx.fillRect(x + s * w * 0.48 - w * 0.02, y - h * 0.98, w * 0.04, h)
  // Striped awning with scallops, snow on top
  const n = 8
  const top = y - h * 1.2
  const mid = y - h * 0.9
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? '#fbeed6' : '#a32638'
    const a = x - w * 0.6 + (i * w * 1.2) / n
    const b = a + (w * 1.2) / n
    const ta = x - w * 0.46 + (i * w * 0.92) / n
    poly(ctx, [[ta, top], [ta + (w * 0.92) / n, top], [b, mid], [a, mid]], c)
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc((a + b) / 2, mid - 0.5, (b - a) / 2, 0, Math.PI)
    ctx.fill()
  }
  ctx.fillStyle = 'rgba(30,20,70,0.16)'
  ctx.fillRect(x - w * 0.6, mid - h * 0.05, w * 1.2, h * 0.05)
  snowCap(ctx, x - w * 0.5, x + w * 0.5, top + h * 0.03, w * 0.07)
}

function snowCap(ctx: Ctx, x0: number, x1: number, y: number, t: number) {
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(x0, y)
  ctx.bezierCurveTo(x0, y - t * 1.5, x1, y - t * 1.7, x1, y)
  const n = 5
  for (let i = n; i > 0; i--) {
    const a = x0 + ((x1 - x0) * i) / n
    const b = x0 + ((x1 - x0) * (i - 1)) / n
    ctx.quadraticCurveTo((a + b) / 2, y + t * (i % 2 ? 1.3 : 0.6), b, y)
  }
  ctx.fill()
}

function bigTree(ctx: Ctx, x: number, y: number, h: number) {
  glow(ctx, x, y - h * 0.5, h * 0.8, '255,205,120', 0.3)
  oval(ctx, x + h * 0.06, y, h * 0.36, h * 0.05, 'rgba(50,75,140,0.35)')
  fir(ctx, x, y, h, '#125048', '#e6f0ff')
  const colors = ['#ffd977', '#d23c4c', '#ffe9b5', '#f0b23c']
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 5 - row; i++) {
      const w = h * (0.26 - row * 0.055)
      const k = 5 - row > 1 ? i / (4 - row) : 0.5
      const px = x + (k * 2 - 1) * w
      const py = y - h * (0.14 + row * 0.187) + Math.sin(k * Math.PI) * h * 0.03
      glow(ctx, px, py, h * 0.05, '255,215,130', 0.7)
      disc(ctx, px, py, h * 0.017, colors[(row + i) % 4]!)
    }
  const sy = y - h * 1.02
  glow(ctx, x, sy, h * 0.2, '255,225,140', 0.8)
  star(ctx, x, sy, h * 0.065, '#ffe08a')
  gift(ctx, x - h * 0.24, y + h * 0.03, h * 0.13, '#a32638', '#ffdb8a')
  gift(ctx, x + h * 0.2, y + h * 0.045, h * 0.16, '#3a4f93', '#fff1d0')
}

function star(ctx: Ctx, x: number, y: number, r: number, fill: string, turn = 0) {
  poly(
    ctx,
    Array.from({ length: 10 }, (_, i) => {
      const a = turn - Math.PI / 2 + (i * Math.PI) / 5
      const rr = i % 2 ? r * 0.45 : r
      return [x + Math.cos(a) * rr, y + Math.sin(a) * rr] as const
    }),
    fill,
  )
}

// ---------- Target ----------
/** Half size of the board sprite in target radii. */
export const BOARD_HALF = 1.4
const RING_COLORS = [
  ['#ffd768', '#e2a126'],
  ['#2b8a62', '#176548'],
  ['#fff6e0', '#efdcb8'],
  ['#c03345', '#8f2035'],
] as const

/** Wooden board with rings, centred on 0/0. */
export function paintBoard(ctx: Ctx, R: number) {
  const rng = rnd(12)
  ctx.save()
  // Planks, slightly uneven at the edge
  ctx.beginPath()
  ctx.arc(0, 0, R * RIM, 0, TAU)
  ctx.fillStyle = '#4c2917'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, -R * 0.015, R * (RIM - 0.02), 0, TAU)
  ctx.clip()
  for (let i = 0; i < 9; i++) {
    const y = -R * RIM + (i * R * RIM * 2) / 9
    ctx.fillStyle = ['#a9693a', '#9a5c31', '#b27445'][i % 3]!
    ctx.fillRect(-R * RIM, y, R * RIM * 2, (R * RIM * 2) / 9)
    ctx.fillStyle = 'rgba(60,28,12,0.6)'
    ctx.fillRect(-R * RIM, y, R * RIM * 2, Math.max(1, R * 0.014))
    ctx.strokeStyle = 'rgba(80,40,18,0.35)'
    ctx.lineWidth = Math.max(0.7, R * 0.007)
    for (let j = 0; j < 3; j++) {
      const yy = y + R * (0.06 + j * 0.06)
      ctx.beginPath()
      ctx.moveTo(-R * RIM, yy)
      ctx.bezierCurveTo(-R * 0.4, yy + R * (rng() - 0.5) * 0.06, R * 0.4, yy + R * (rng() - 0.5) * 0.06, R * RIM, yy)
      ctx.stroke()
    }
  }
  ctx.restore()
  for (let i = RINGS.length - 1; i >= 0; i--) {
    const r = RINGS[i]!.r * R
    const [a, b] = RING_COLORS[i]!
    disc(ctx, 0, 0, r, vertical(ctx, -r, r, [0, a], [1, b]))
    ctx.strokeStyle = i === 3 ? '#5f1625' : '#fff1cf'
    ctx.lineWidth = Math.max(1.5, R * 0.017)
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, TAU)
    ctx.stroke()
  }
  // Painted wood: faint plank joints and brush strokes through the colours
  ctx.save()
  ctx.beginPath()
  ctx.arc(0, 0, R, 0, TAU)
  ctx.clip()
  ctx.fillStyle = 'rgba(50,20,10,0.13)'
  for (let i = 1; i < 9; i++) ctx.fillRect(-R, -R * RIM + (i * R * RIM * 2) / 9, R * 2, Math.max(1, R * 0.012))
  ctx.fillStyle = vertical(ctx, -R, R, [0, 'rgba(255,240,200,0.16)'], [0.45, 'rgba(255,240,200,0)'], [1, 'rgba(20,10,60,0.16)'])
  ctx.fillRect(-R, -R, R * 2, R * 2)
  ctx.restore()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const font = (px: number) => `800 ${Math.max(11, px)}px ui-rounded, system-ui, sans-serif`
  ctx.font = font(R * 0.21)
  ctx.fillStyle = '#5b2412'
  ctx.fillText('10', 0, R * 0.012)
  ctx.font = font(R * 0.155)
  for (let i = 1; i < RINGS.length; i++) {
    const r = ((RINGS[i]!.r + RINGS[i - 1]!.r) / 2) * R
    ctx.fillStyle = i === 2 ? '#7a2030' : '#fff6e0'
    for (const s of [-1, 1]) ctx.fillText(String(RINGS[i]!.points), 0, s * r + R * 0.01)
  }
  // Nails
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2
    disc(ctx, Math.cos(a) * R * 1.06, Math.sin(a) * R * 1.06, R * 0.02, '#e9c07a')
  }
  // Snow on the upper edge, hanging down a little
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  const n = 72
  const [a0, a1] = [-Math.PI * 0.88, -Math.PI * 0.12]
  const rim = (i: number, dr: (k: number, t: number) => number) => {
    const k = i / n
    const a = a0 + (a1 - a0) * k
    const rr = R * (RIM + dr(k, Math.sin(k * Math.PI) ** 0.7))
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
  }
  for (let i = 0; i <= n; i++) rim(i, (k, t) => t * (0.11 + 0.012 * Math.sin(k * 31)))
  for (let i = n; i >= 0; i--) rim(i, (k, t) => -t * (0.03 + 0.045 * Math.abs(Math.sin(k * 25))))
  ctx.fill()
  ctx.strokeStyle = 'rgba(150,178,225,0.75)'
  ctx.lineWidth = R * 0.018
  ctx.beginPath()
  ctx.arc(0, 0, R * (RIM + 0.01), a0 + 0.3, a1 - 0.3)
  ctx.stroke()
}

/** Easel behind the board and its shadow on the snow. */
export function drawStand(ctx: Ctx, g: Geometry) {
  const { R, cx, cy, base } = g
  oval(ctx, cx + R * 0.1, base + R * 0.05, R * 1.05, R * 0.13, 'rgba(48,70,135,0.4)')
  const w = R * 0.085
  for (const s of [-1, 1]) {
    poly(ctx, [[cx + s * R * 0.34 - w, cy], [cx + s * R * 0.34 + w, cy], [cx + s * R * 0.72 + w, base + R * 0.05], [cx + s * R * 0.72 - w, base + R * 0.05]], '#8b522b')
    poly(ctx, [[cx + s * R * 0.34 + w * 0.2, cy], [cx + s * R * 0.34 + w, cy], [cx + s * R * 0.72 + w, base + R * 0.05], [cx + s * R * 0.72 + w * 0.2, base + R * 0.05]], '#5f351b')
    oval(ctx, cx + s * R * 0.72, base + R * 0.06, R * 0.2, R * 0.065, '#f4f8ff')
  }
  const by = cy + (base - cy) * 0.93
  ctx.fillStyle = '#74431f'
  ctx.fillRect(cx - R * 0.68, by - R * 0.05, R * 1.36, R * 0.075)
}

/** Pennant on top of the target: direction and strength of the wind. `room` = space above the centre. */
export function drawFlag(ctx: Ctx, g: Geometry, wind: number, t: number, room: number) {
  const { R, cx, cy } = g
  const foot = cy - R * (RIM + 0.03)
  const top = foot - Math.min(R * 0.5, room - R * RIM - (R > 140 ? 70 : 58))
  ctx.strokeStyle = '#e4b659'
  ctx.lineWidth = Math.max(2.5, R * 0.03)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(cx, foot)
  ctx.lineTo(cx, top)
  ctx.stroke()
  disc(ctx, cx, top, R * 0.035, '#ffe08a')
  const dir = wind < 0 ? -1 : 1
  const force = Math.abs(wind)
  const len = R * 0.62
  const h = R * 0.23
  // A weak wind lets the flag hang, a strong one stretches it.
  const droop = (1 - clamp(0.25 + force)) * 1.1
  const at = (k: number, side: number): [number, number] => {
    const wave = Math.sin(t * (4 + force * 9) - k * 5) * R * 0.045 * k
    return [
      cx + dir * k * len * Math.cos(droop),
      top + R * 0.03 + h / 2 + k * len * Math.sin(droop) + wave + side * (h / 2) * (1 - k * 0.92),
    ]
  }
  const edge = (side: number) => Array.from({ length: 9 }, (_, i) => at(i / 8, side))
  poly(ctx, [...edge(-1), ...edge(1).reverse()], '#c22d41')
  const band = (a: number, b: number) => poly(ctx, [at(a, -1), at(b, -1), at(b, 1), at(a, 1)], '#ffe3a0')
  band(0.2, 0.34)
  band(0.56, 0.66)
}

/** Fairy lights across the scene, pushed sideways by the wind. */
export function drawGarland(ctx: Ctx, g: Geometry, wind: number, t: number, bulb: CanvasImageSource, shake: number) {
  const { W, H, R } = g
  const y0 = H * (g.wide ? 0.075 : 0.13)
  const spans = g.wide ? 4 : 2
  const size = clamp(R * 0.032, 3, 6)
  for (let s = 0; s < spans; s++) {
    const a = (s / spans) * W
    const w = W / spans
    const sway = wind * R * 0.14 + Math.sin(t * (1.1 + Math.abs(wind)) + s) * R * (0.02 + Math.abs(wind) * 0.05 + shake * 0.08)
    const sag = R * (g.wide ? 0.5 : 0.36)
    const p = (k: number): Point => {
      const q = 4 * k * (1 - k)
      return { x: a + k * w + q * sway, y: y0 + q * (sag - Math.abs(sway) * 0.25) }
    }
    ctx.strokeStyle = '#4a5387'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    for (let i = 0; i <= 16; i++) ctx.lineTo(p(i / 16).x, p(i / 16).y)
    ctx.stroke()
    const n = Math.max(5, Math.round(w / (R * 0.34)))
    for (let i = 0; i < n; i++) {
      const q = p((i + 0.5) / n)
      const x = q.x + wind * size * 0.8
      const y = q.y + size * 1.3
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 2.2 + i * 2.3 + s)
      ctx.drawImage(bulb, x - size * 5, y - size * 5, size * 10, size * 10)
      ctx.globalAlpha = 1
      oval(ctx, x, y, size * 0.72, size, ['#ffe49a', '#ff9a86', '#fff3d0', '#a8e6bd'][(i + s) % 4]!)
    }
  }
}
export function paintBulbGlow(ctx: Ctx, size: number) {
  glow(ctx, size / 2, size / 2, size / 2, '255,214,130', 0.75)
}

/** Smoke from the chimneys leans with the wind. */
export function drawSmoke(ctx: Ctx, g: Geometry, wind: number, t: number) {
  for (const [i, c] of cottages(g).entries())
    for (let k = 0; k < 7; k++) {
      const u = (t * 0.13 + k / 7 + i * 0.13) % 1
      const x = c.x + c.w * 0.22 + wind * u * u * g.R * 0.7 + Math.sin(u * 7 + i) * c.w * 0.04
      disc(ctx, x, c.y - c.w * 1.08 - u * c.w * 0.9, c.w * (0.06 + u * 0.15), `rgba(225,228,245,${0.17 * Math.sin(Math.PI * u)})`)
    }
}

// ---------- Snow in the air ----------
/** Falling snow in three depths; strong wind drives it sideways and adds blowing streaks. */
export function makeSnow(count: number) {
  const rng = rnd(0x5bd1)
  const flakes = Array.from({ length: count }, () => ({ x: rng(), y: rng(), d: 0.35 + rng() * rng() * 1.1, p: rng() * TAU }))
  const mod = (v: number) => v - Math.floor(v)
  let blown = 0
  return {
    step(dt: number, wind: number) {
      blown += dt * wind
      for (const f of flakes) f.y = mod(f.y + dt * (0.05 + f.d * 0.07))
    },
    draw(ctx: Ctx, g: Geometry, wind: number, t: number) {
      const unit = Math.min(g.W, 700)
      for (const f of flakes) {
        const x = mod(f.x + (blown * f.d * 0.42 * unit) / g.W + Math.sin(t * 0.8 + f.p) * 0.008) * g.W
        const r = f.d * (g.wide ? 2.3 : 1.8)
        ctx.fillStyle = `rgba(255,255,255,${0.35 + Math.min(0.5, f.d * 0.45)})`
        oval(ctx, x, f.y * g.H, r * (1 + Math.abs(wind) * 0.7), r)
      }
      const force = Math.abs(wind)
      if (force < 0.25) return
      ctx.lineCap = 'round'
      for (let i = 0; i < (g.wide ? 7 : 4); i++) {
        const u = mod(t * (0.16 + force * 0.24) + i * 0.37)
        const span = g.W * 1.4
        const len = Math.min(g.W * 0.45, g.R * (0.7 + force * 1.1))
        const x = wind > 0 ? -g.W * 0.2 + u * span : g.W * 1.2 - u * span
        const y = g.H * (0.2 + mod(i * 0.29) * 0.62)
        const s = Math.sign(wind)
        ctx.strokeStyle = `rgba(255,255,255,${0.34 * force * Math.sin(Math.PI * u)})`
        ctx.lineWidth = 1.5 + (i % 3)
        ctx.beginPath()
        ctx.moveTo(x - s * len, y)
        ctx.bezierCurveTo(x - s * len * 0.6, y - g.R * 0.09, x - s * len * 0.3, y + g.R * 0.09, x, y - g.R * 0.02)
        ctx.stroke()
      }
    },
  }
}

// ---------- Splat ----------
export interface Splat {
  on: Impact
  /** Board: relative to the target centre. Snowman: relative to its feet. Otherwise screen. */
  x: number
  y: number
  r: number
  born: number
  edge: number[]
  chunks: { a: number; d: number; r: number; slide: number; delay: number }[]
}
export function makeSplat(on: Impact, x: number, y: number, r: number, born: number, seed: number): Splat {
  const rng = rnd(seed)
  return {
    on,
    x,
    y,
    r,
    born,
    edge: Array.from({ length: 19 }, () => 0.86 + rng() ** 2 * 0.5),
    chunks: Array.from({ length: 11 }, () => ({ a: rng() * TAU, d: 0.95 + rng() * 1.05, r: 0.09 + rng() * 0.2, slide: 0.4 + rng() * 1.8, delay: rng() })),
  }
}

function blob(ctx: Ctx, x: number, y: number, r: number, edge: readonly number[], flat: number, fill: string) {
  const n = edge.length
  const at = (i: number): [number, number] => {
    const a = ((i % n) / n) * TAU
    const rr = r * edge[i % n]!
    return [x + Math.cos(a) * rr, y + Math.sin(a) * rr * flat]
  }
  ctx.fillStyle = fill
  ctx.beginPath()
  for (let i = 0; i < n; i++) {
    const [ax, ay] = at(i)
    const [bx, by] = at(i + 1)
    if (!i) ctx.moveTo((ax + bx) / 2, (ay + by) / 2)
    const [cx, cy] = at(i + 2)
    ctx.quadraticCurveTo(bx, by, (bx + cx) / 2, (by + cy) / 2)
  }
  ctx.fill()
}

/** Snow that sticks: bursts open, then the loose chunks slide down a bit. `now` in ms; Infinity = at rest. */
export function drawSplat(ctx: Ctx, s: Splat, now: number) {
  if (now < s.born) return
  const open = easeOut(ageOf(now, s.born, 130))
  const slid = easeOut(ageOf(now, s.born + 180, 1900))
  const flat = s.on === 'board' || s.on === 'snowman' ? 0.95 : 0.36
  const r = s.r * (0.35 + 0.65 * open)
  blob(ctx, s.x + r * 0.06, s.y + r * 0.16, r, s.edge, flat, 'rgba(38,48,105,0.36)')
  blob(ctx, s.x, s.y, r, s.edge, flat, '#d3e0f6')
  blob(ctx, s.x - r * 0.06, s.y - r * 0.09 * flat, r * 0.88, s.edge, flat, '#ffffff')
  // Lumps of packed snow
  for (const [dx, dy, k] of [[0.3, 0.28, 0.3], [-0.32, 0.2, 0.24], [0.05, -0.3, 0.27]] as const) {
    oval(ctx, s.x + dx * r, s.y + (dy + 0.07) * r * flat, k * r, k * r * flat, '#cfddf5')
    oval(ctx, s.x + (dx - 0.04) * r, s.y + dy * r * flat, k * r * 0.95, k * r * 0.9 * flat, '#ffffff')
  }
  if (flat < 0.5) return
  for (const c of s.chunks) {
    const x = s.x + Math.cos(c.a) * c.d * s.r * open
    const y = s.y + Math.sin(c.a) * c.d * s.r * open * 0.9
    const cr = c.r * s.r
    const low = Math.sin(c.a) > -0.3 ? slid * c.slide * s.r * 0.75 : 0
    if (low > 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'
      ctx.lineWidth = cr * 1.1
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, y + low)
      ctx.stroke()
    }
    disc(ctx, x + cr * 0.12, y + low + cr * 0.2, cr, 'rgba(38,48,105,0.3)')
    disc(ctx, x, y + low, cr, '#ffffff')
  }
}

/** Loose snow flying off at the impact (screen position), for about 0.7 s. */
export function drawBurst(ctx: Ctx, x: number, y: number, r: number, age: number, seed: number, gold = false) {
  const T = gold ? 1100 : 700
  if (age < 0 || age >= T) return
  const s = age / 1000
  const fade = 1 - age / T
  const rng = rnd(seed)
  if (age < 220) {
    ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - age / 220)})`
    ctx.lineWidth = r * 0.25 * (1 - age / 220)
    ctx.beginPath()
    ctx.arc(x, y, r * (1 + age / 90), 0, TAU)
    ctx.stroke()
  }
  for (let i = 0; i < 18; i++) {
    const a = rng() * TAU
    const v = r * (4 + rng() * 9)
    disc(ctx, x + Math.cos(a) * v * s, y + Math.sin(a) * v * s - r * 3 * s + r * 22 * s * s, r * (0.08 + rng() * 0.2) * (0.4 + 0.6 * fade), `rgba(255,255,255,${0.95 * fade})`)
  }
  if (!gold) return
  const colors = ['#ffe08a', '#ffc94d', '#fff3cf', '#e2566a', '#7fd6a4']
  for (let i = 0; i < 26; i++) {
    const a = rng() * TAU
    const v = r * (9 + rng() * 16)
    ctx.globalAlpha = Math.min(1, fade * 1.6)
    star(ctx, x + Math.cos(a) * v * easeOut(s / 1.1) * 0.8, y + Math.sin(a) * v * easeOut(s / 1.1) * 0.8 + r * 9 * s * s, r * (0.16 + rng() * 0.3), colors[i % 5]!, a + s * 5)
  }
  ctx.globalAlpha = 1
}

// ---------- Snowman ----------
export type Mood = 'watch' | 'cheer' | 'glad' | 'duck' | 'hit'
/**
 * The snowman beside the target. `look` = what he watches, `ms` = time in this mood (Infinity = its
 * final pose without motion), `t` = seconds for idle motion.
 */
export function drawSnowman(ctx: Ctx, g: Geometry, mood: Mood, ms: number, t: number, look: Point, wind: number, splats: readonly Splat[], now: number) {
  const { x, y, u } = g.man
  const still = ms === Infinity
  const s = ms / 1000
  let hop = 0
  let squash = still ? 0 : Math.sin(t * 2.2) * 0.012
  let arms = still ? 0 : Math.sin(t * 1.7) * 0.05
  let lean = 0
  if (mood === 'cheer') {
    arms = 1 + (still ? 0 : Math.sin(s * 17) * 0.13)
    if (s < 1.35) {
      const k = (s / 0.45) % 1
      hop = Math.sin(Math.PI * k) * u * 0.75
      squash += k < 0.12 || k > 0.9 ? 0.1 : -0.05
      lean = Math.sin(s * 7) * 0.05
    }
  } else if (mood === 'glad') {
    arms = 0.6 + (still ? 0 : Math.sin(s * 12) * 0.1 * Math.max(0, 1 - s))
    if (s < 0.4) hop = Math.sin((Math.PI * s) / 0.4) * u * 0.35
  } else if (mood === 'duck' || mood === 'hit') {
    const k = still ? 0 : mood === 'duck' ? Math.sin(Math.PI * clamp(s / 0.7)) : Math.exp(-s * 5) * Math.cos(s * 22)
    squash = k * 0.24
    arms = mood === 'duck' ? 0.55 * k - 0.1 : 0.35
    lean = mood === 'hit' ? k * 0.12 : 0
  }
  oval(ctx, x + u * 0.25, y + u * 0.02, u * 1.75, u * 0.32, 'rgba(48,70,135,0.42)')
  ctx.save()
  ctx.translate(x, y - hop)
  ctx.rotate(lean)
  ctx.scale(1 + squash * 0.7, 1 - squash)

  const ball = (cy: number, r: number) => {
    const f = ctx.createRadialGradient(-r * 0.45, cy - r * 0.5, r * 0.1, 0, cy, r * 1.05)
    f.addColorStop(0, '#ffffff')
    f.addColorStop(0.6, '#edf3ff')
    f.addColorStop(1, '#9db5e0')
    disc(ctx, 0, cy, r, f)
  }
  const arm = (side: number) => {
    const a = side < 0 ? 0.32 + arms * 0.85 : 0.1 + arms
    const [sx, sy] = [side * u * 0.95, -u * 1.95]
    const [ex, ey] = [sx + side * Math.cos(a) * u * 1.05, sy - Math.sin(a) * u * 1.25]
    ctx.strokeStyle = '#5d3920'
    ctx.lineCap = 'round'
    ctx.lineWidth = u * 0.13
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.quadraticCurveTo(sx + side * u * 0.5, sy - Math.sin(a) * u * 0.25 + u * 0.12, ex, ey)
    ctx.stroke()
    // Mitten
    ctx.save()
    ctx.translate(ex, ey)
    ctx.rotate(side * (Math.PI / 2 - a))
    oval(ctx, -side * u * 0.2, -u * 0.08, u * 0.1, u * 0.18, '#1d6a53')
    oval(ctx, 0, -u * 0.2, u * 0.23, u * 0.3, '#24805f')
    ctx.fillStyle = '#fff1cf'
    ctx.beginPath()
    ctx.roundRect(-u * 0.2, -u * 0.02, u * 0.4, u * 0.14, u * 0.07)
    ctx.fill()
    ctx.restore()
  }
  arm(1)
  ball(-u * 1.3, u * 1.42)
  oval(ctx, 0, -u * 0.02, u * 1.3, u * 0.2, '#e8f0ff')
  arm(-1)
  for (const cy of [-1.75, -1.2, -0.65]) disc(ctx, u * 0.05, cy * u, u * 0.11, '#2a2a3d')
  for (const p of splats) if (p.on === 'snowman' && p.y > -u * 2.5) drawSplat(ctx, p, now)

  const hy = -u * 3.35
  ball(hy, u)
  // Scarf with a tail in the wind
  const tail = wind * 0.9 + (still ? 0 : Math.sin(t * (3 + Math.abs(wind) * 6)) * 0.14)
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#8f2035'
  ctx.lineWidth = u * 0.34
  ctx.beginPath()
  ctx.moveTo(u * 0.45, -u * 2.5)
  ctx.quadraticCurveTo(u * 0.55 + tail * u * 0.2, -u * 2, u * 0.5 + tail * u * 0.95, -u * (1.75 + Math.abs(tail) * 0.45))
  ctx.stroke()
  ctx.strokeStyle = '#bf2f42'
  ctx.lineWidth = u * 0.38
  ctx.beginPath()
  ctx.ellipse(0, -u * 2.75, u * 0.78, u * 0.3, 0, 0.1, Math.PI - 0.1)
  ctx.stroke()
  ctx.strokeStyle = '#ffdf9a'
  ctx.lineWidth = u * 0.09
  for (const k of [-0.5, 0, 0.5]) {
    ctx.beginPath()
    ctx.moveTo(k * u * 0.95 - u * 0.03, -u * (2.62 - Math.abs(k) * 0.2))
    ctx.lineTo(k * u * 0.95 + u * 0.05, -u * (2.28 - Math.abs(k) * 0.2))
    ctx.stroke()
  }

  // Face: turns towards what he watches
  const d = Math.max(1, Math.hypot(look.x - x, look.y - (y + hy)))
  const fx = ((look.x - x) / d) * u * 0.3
  const fy = ((look.y - (y + hy)) / d) * u * 0.18
  const wide = mood === 'hit' || (mood === 'duck' && s < 0.9)
  const blink = !still && mood === 'watch' && t % 3.7 < 0.12
  const joy = mood === 'cheer' || (mood === 'glad' && s < 1.2)
  for (const side of [-1, 1]) {
    const [ex, ey] = [fx + side * u * 0.34, hy - u * 0.16 + fy]
    if (joy) {
      ctx.strokeStyle = '#23233a'
      ctx.lineWidth = u * 0.11
      ctx.beginPath()
      ctx.arc(ex, ey + u * 0.08, u * 0.16, Math.PI * 1.1, Math.PI * 1.9)
      ctx.stroke()
    } else {
      oval(ctx, ex, ey, u * (wide ? 0.17 : 0.13), blink ? u * 0.025 : u * (wide ? 0.21 : 0.17), '#23233a')
      if (!blink) disc(ctx, ex + fx * 0.14 - u * 0.03, ey + fy * 0.2 - u * 0.06, u * 0.05, '#ffffff')
    }
    oval(ctx, fx + side * u * 0.56, hy + u * 0.2 + fy, u * 0.16, u * 0.1, 'rgba(240,120,120,0.45)')
  }
  const my = hy + u * 0.36 + fy
  if (joy) {
    ctx.fillStyle = '#6d1f2e'
    ctx.beginPath()
    ctx.arc(fx, my, u * 0.27, 0, Math.PI)
    ctx.closePath()
    ctx.fill()
    oval(ctx, fx, my + u * 0.18, u * 0.14, u * 0.06, '#e8848c')
  } else if (wide) oval(ctx, fx, my + u * 0.12, u * 0.12, u * 0.15, '#6d1f2e')
  else {
    ctx.strokeStyle = '#23233a'
    ctx.lineWidth = u * 0.075
    ctx.beginPath()
    ctx.arc(fx, my - u * 0.16, u * 0.34, 0.45, Math.PI - 0.45)
    ctx.stroke()
  }
  const nose = [fx * 2.1 - u * 0.1, hy + u * 0.16 + fy * 2.4] as const
  poly(ctx, [[fx - u * 0.02, hy - u * 0.02 + fy], [fx + u * 0.06, hy + u * 0.2 + fy], [nose[0] - u * 0.32, nose[1]]], '#f08a2c')
  poly(ctx, [[fx + u * 0.02, hy + u * 0.1 + fy], [fx + u * 0.06, hy + u * 0.2 + fy], [nose[0] - u * 0.32, nose[1]]], '#c9621a')
  for (const p of splats) if (p.on === 'snowman' && p.y <= -u * 2.5) drawSplat(ctx, p, now)

  // Hat; flies up a little when he hops, gets a load of snow after a miss
  const lift = mood === 'cheer' && s < 1.35 ? Math.sin(Math.PI * ((s / 0.45 + 0.85) % 1)) * u * 0.35 : 0
  ctx.translate(-u * 0.05, hy - u * 0.72 - lift)
  ctx.rotate(-0.1 + (still ? 0 : lift * 0.006))
  ctx.fillStyle = vertical(ctx, -u * 1.05, 0, [0, '#2c8a69'], [1, '#165843'])
  ctx.beginPath()
  ctx.moveTo(-u * 0.58, 0)
  ctx.lineTo(-u * 0.66, -u * 0.98)
  ctx.quadraticCurveTo(0, -u * 1.12, u * 0.66, -u * 0.98)
  ctx.lineTo(u * 0.58, 0)
  ctx.fill()
  poly(ctx, [[-u * 0.595, -u * 0.12], [-u * 0.62, -u * 0.38], [u * 0.62, -u * 0.38], [u * 0.595, -u * 0.12]], '#e9b949')
  oval(ctx, 0, 0, u * 0.98, u * 0.17, '#1a6950')
  oval(ctx, 0, -u * 0.03, u * 0.94, u * 0.12, '#2c8a69')
  for (const [hx, hyy] of [[-0.42, -0.25], [-0.3, -0.32], [-0.31, -0.17]] as const) disc(ctx, hx * u, hyy * u, u * 0.085, '#c22d41')
  // Load of snow: falls onto the hat 0.25 s after the miss
  const load = mood === 'duck' ? (still ? 1 : clamp((s - 0.12) / 0.22)) : 0
  if (load > 0) {
    const top = -u * 0.98 - (1 - load) * u * 2.6
    oval(ctx, 0, top - u * 0.12, u * 0.72, u * 0.3, '#ffffff')
    disc(ctx, -u * 0.28, top - u * 0.26, u * 0.27, '#ffffff')
    disc(ctx, u * 0.16, top - u * 0.32, u * 0.32, '#ffffff')
    if (load === 1) for (const [k, l] of [[-0.55, 0.32], [0.05, 0.2], [0.5, 0.36]] as const) oval(ctx, k * u, top + u * 0.05, u * 0.13, u * l, '#ffffff')
  } else oval(ctx, 0, -u * 1.02, u * 0.5, u * 0.075, '#ffffff')
  ctx.restore()
}

// ---------- Ball in play ----------
/** Snow dust along the last part of the path. */
export function drawTrail(ctx: Ctx, at: (u: number) => Point & { r: number }, u: number) {
  for (let i = 1; i <= 16; i++) {
    const v = u - i * 0.021
    if (v <= 0) break
    const p = at(v)
    const k = 1 - i / 17
    const a = i * 2.4
    const off = p.r * (0.15 + i * 0.05)
    disc(ctx, p.x + Math.cos(a) * off, p.y + Math.sin(a) * off + i * 0.7, p.r * (0.1 + 0.2 * k), `rgba(255,255,255,${0.75 * k})`)
  }
}

/** Frosty trace of the finger, broad at the tip; `fade` 1 = fresh. */
export function drawSwipe(ctx: Ctx, pts: readonly Point[], width: number, fade: number) {
  if (pts.length < 2 || fade <= 0) return
  ctx.lineCap = 'round'
  for (const [w, c, a] of [[1, '190,225,255', 0.3], [0.4, '255,255,255', 0.85]] as const)
    for (let i = 1; i < pts.length; i++) {
      const k = i / (pts.length - 1)
      ctx.strokeStyle = `rgba(${c},${a * k * fade})`
      ctx.lineWidth = Math.max(0.5, width * w * k)
      ctx.beginPath()
      ctx.moveTo(pts[i - 1]!.x, pts[i - 1]!.y)
      ctx.lineTo(pts[i]!.x, pts[i]!.y)
      ctx.stroke()
    }
}

/** Dotted arrow from the ball in the direction of the swipe (direction only, no landing prediction). */
export function drawAim(ctx: Ctx, from: Point, r: number, slope: number, t: number, strong: boolean) {
  const a = Math.atan2(-1, slope)
  const n = 4
  for (let i = 0; i < n; i++) {
    const k = (i + (t * 1.3) % 1) / n
    const d = r * (1.45 + k * 1.7)
    ctx.save()
    ctx.translate(from.x + Math.cos(a) * d, from.y + Math.sin(a) * d)
    ctx.rotate(a + Math.PI / 2)
    ctx.globalAlpha = Math.sin(Math.PI * k) * (strong ? 1 : 0.8)
    ctx.strokeStyle = strong ? '#fff0b8' : '#ffffff'
    ctx.lineWidth = r * 0.13
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const w = r * (0.42 - k * 0.12)
    ctx.beginPath()
    ctx.moveTo(-w, w * 0.6)
    ctx.lineTo(0, 0)
    ctx.lineTo(w, w * 0.6)
    ctx.stroke()
    ctx.restore()
  }
}
