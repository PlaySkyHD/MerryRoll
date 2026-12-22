/**
 * Everything that moves in Kugel-Pong, drawn on one canvas above the static backdrop. Reads the
 * precomputed throw (`toss`) by time and never influences it; all looks are functions of time.
 */
import { HZ, RADIUS, RIM, TABLE, type Game, type PongEvent, type Position, type Shot } from './baublePong'
import { CANDLES, hutAt, type PongView } from './baublePongView'
import { pixelRatio } from './stageLoop'

/** Ball drops in (0–0.34 s), mug hops and sparkles (0.3–0.6 s), then lifts away and fades (0.62–1.1 s). */
const HIT_TIME = 1.1
/** A ball that touched the rim circles this long before it drops in. */
const RATTLE_TIME = 0.36
const SNOW_TIME = 0.55
const MUG_UNITS = 30 / RADIUS
/** Size of the flying ball; the one in the hand is drawn as large as the camera sees it. */
const FLYING = 0.57
/** Centre of the flying ball above the point the physics tracks. */
const LIFT = 0.22

export interface Flight {
  shot: Shot
  start: number
  /** Where the finger let go, relative to the resting ball (scene units). */
  from: { x: number; y: number }
  /** Gold trail while a series runs. */
  gold: boolean
}
export interface Hand {
  /** Ball follows the finger (scene units). */
  x: number
  y: number
  held: boolean
  /** Direction in degrees and strength 0–1 of the current movement. */
  aim: number
  power: number
}
interface Effect {
  kind: 'dust' | 'chips' | 'snow' | 'note' | 'confetti'
  born: number
  life: number
  x: number
  y: number
  s: number
  text?: string
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
/** Fixed pseudo-random number per index, only for looks. */
const hash = (i: number) => {
  const v = Math.sin(i * 127.1) * 43758.5453
  return v - Math.floor(v)
}
const TAU = Math.PI * 2

export const flightTime = (f: Flight) =>
  (f.shot.path.length - 1) / HZ +
  (f.shot.hit ? HIT_TIME + (f.shot.rattle ? RATTLE_TIME : 0) : f.shot.events.at(-1)?.kind === 'snow' ? SNOW_TIME : 0)

const MOUTH = typeof Path2D === 'undefined' ? null : new Path2D('M-80 -200H80V0H29A29 10 0 0 1 -29 0H-80Z')

function sprite(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const el = document.createElement('canvas')
  el.width = Math.max(1, Math.ceil(w))
  el.height = Math.max(1, Math.ceil(h))
  const c = el.getContext('2d')
  if (c) paint(c)
  return el
}
const glow = (inner: string, outer: string) =>
  sprite(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, inner)
    g.addColorStop(1, outer)
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
  })

function flake(c: CanvasRenderingContext2D) {
  c.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6
    const p = (x: number, y: number) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)] as const
    c.moveTo(0, 0)
    c.lineTo(...p(0, -12))
    c.moveTo(...p(-3, -8))
    c.lineTo(...p(0, -5))
    c.lineTo(...p(3, -8))
  }
  c.lineWidth = 1.8
  c.lineCap = 'round'
  c.stroke()
}
function star(c: CanvasRenderingContext2D, r: number) {
  c.beginPath()
  for (let i = 0; i < 8; i++) {
    const d = i % 2 ? r * 0.3 : r
    c.lineTo(Math.sin((i * TAU) / 8) * d, -Math.cos((i * TAU) / 8) * d)
  }
  c.fill()
}

/** Box of a mug sprite in mug units. */
const BOX = { x: -64, y: -20, w: 128, h: 78 }
function paintMug(c: CanvasRenderingContext2D, green: boolean, left: boolean) {
  const body = new Path2D('M-32 0L-28 33Q-26 48 0 48T28 33L32 0Z')
  c.save()
  if (left) c.scale(-1, 1)
  c.strokeStyle = green ? '#00594e' : '#ac162c'
  c.lineWidth = 7
  c.stroke(new Path2D('M28 9C54 -2 48 32 25 29'))
  c.strokeStyle = 'rgba(255,255,255,.22)'
  c.lineWidth = 2
  c.stroke(new Path2D('M31 7C50 1 47 24 34 27'))
  c.restore()
  c.fillStyle = green ? '#008574' : '#da2239'
  c.fill(body)
  const glaze = c.createLinearGradient(-32, 0, 32, 0)
  glaze.addColorStop(0, 'rgba(33,10,33,.5)')
  glaze.addColorStop(0.32, 'rgba(255,255,255,.24)')
  glaze.addColorStop(0.6, 'rgba(255,255,255,0)')
  glaze.addColorStop(1, 'rgba(38,4,36,.5)')
  c.fillStyle = glaze
  c.fill(body)
  c.strokeStyle = '#ffd888'
  c.lineWidth = 2
  c.stroke(new Path2D('M-28 32Q0 47 28 32'))
  c.save()
  c.translate(0, 26)
  c.scale(0.85, 0.85)
  c.strokeStyle = '#fff4cc'
  flake(c)
  c.restore()
  c.fillStyle = '#ffda91'
  for (const x of [-19, 19]) {
    c.beginPath()
    c.arc(x, 24, 2, 0, TAU)
    c.fill()
  }
  c.beginPath()
  c.ellipse(0, 0, 31, 12, 0, 0, TAU)
  c.fillStyle = '#351421'
  c.fill()
  c.strokeStyle = '#fff1cd'
  c.lineWidth = 4
  c.stroke()
  const cocoa = c.createRadialGradient(-6, 1, 2, 0, 3, 26)
  cocoa.addColorStop(0, '#a4552f')
  cocoa.addColorStop(1, '#5f2519')
  c.fillStyle = cocoa
  c.beginPath()
  c.ellipse(0, 3, 26, 7, 0, 0, TAU)
  c.fill()
  c.strokeStyle = '#d98048'
  c.lineWidth = 2
  c.stroke(new Path2D('M-21 1Q-12 -4 0 -3'))
  c.rotate((-12 * Math.PI) / 180)
  for (const [x, y, w, h] of [[6, -4, 8, 6], [13, 2, 7, 5]] as const) {
    c.fillStyle = '#c9a183'
    c.beginPath()
    c.roundRect(x, y + 1.4, w, h, 2)
    c.fill()
    c.fillStyle = '#fff1cc'
    c.beginPath()
    c.roundRect(x, y, w, h, 2)
    c.fill()
  }
}

export class PongScene {
  hand: Hand = { x: 0, y: 0, held: false, aim: 0, power: 0 }
  flights: Flight[] = []
  /** The next ball lies ready since this moment; null = no ball in the hand. */
  readyAt: number | null = 0
  disabled = false
  /** Arrow that shows how to flick. */
  hint = true
  private readonly c: CanvasRenderingContext2D | null
  private view: PongView | null = null
  private game: Game | null = null
  private effects: Effect[] = []
  private wobbles = new Map<string, { born: number; dir: number }>()
  /** Marks on the cloth: last landing spot and rings of emptied mugs. */
  private spot: Position | null = null
  private rings: Position[] = []
  private cheerAt = -Infinity
  private mugs = new Map<string, HTMLCanvasElement>()
  private readonly warm = glow('rgba(255,238,153,.95)', 'rgba(255,172,70,0)')
  private readonly mist = glow('rgba(255,250,240,.9)', 'rgba(255,250,240,0)')

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d')
  }

  resize(view: PongView, w: number, h: number, ratio = pixelRatio()) {
    this.view = view
    // No more pixels than the iPad can refill every frame.
    const dpr = Math.min(ratio, Math.sqrt(3.6e6 / (w * h)))
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    this.mugs.clear()
  }

  start(game: Game) {
    this.game = game
    this.flights = []
    this.effects = []
    this.wobbles.clear()
    this.spot = null
    this.rings = []
    this.cheerAt = -Infinity
    this.readyAt = 0
  }

  update(game: Game) {
    const gone = this.game?.mugs.filter((m) => !game.mugs.includes(m)) ?? []
    this.rings.push(...gone)
    this.game = game
  }

  /** A contact of the ball, at the moment it is seen. */
  touch(e: PongEvent, shot: Shot, now: number) {
    const v = this.view
    const p = shot.path[e.index]
    if (!v || !p) return
    const at = v.project(p.x, e.kind === 'bounce' ? 0 : p.y, p.z)
    if (e.kind === 'bounce') {
      // The first contact is the one to learn from.
      if (e === shot.events.find((o) => o.kind === 'bounce')) this.spot = { x: p.x, z: p.z }
      this.effects.push({ kind: 'dust', born: now, life: 0.45, ...at })
    } else if (e.kind === 'snow') {
      // Behind the table only what flies above its edge can be seen.
      const hidden = p.z > TABLE.z && Math.abs(p.x) < TABLE.x
      this.effects.push({ kind: 'snow', born: now, life: 0.6, x: at.x, y: hidden ? v.ground(TABLE.z) : at.y, s: hidden ? at.s * 1.5 : at.s })
    } else this.effects.push({ kind: 'chips', born: now, life: 0.4, ...at })
    if (e.mug) this.wobbles.set(key(e.mug), { born: now, dir: p.x < e.mug.x ? -1 : 1 })
  }

  note(text: string, p: { x: number; y: number; z: number }, now: number) {
    const v = this.view
    if (!v) return
    const at = v.project(p.x, Math.max(0, p.y), Math.min(p.z, TABLE.z))
    // Always fully readable, also when the ball left the picture.
    const half = text.length * 5.5 + 12
    this.effects.push({ kind: 'note', born: now, life: 1.1, text, s: at.s, x: Math.max(half, Math.min(v.width - half, at.x)), y: Math.max(130, at.y - 34) })
  }

  cheer(now: number, big: boolean) {
    this.cheerAt = now
    if (big) this.effects.push({ kind: 'confetti', born: now, life: 3.4, x: 0, y: 0, s: 1 })
  }

  /** Little camera push at an impact (1 = none). */
  kick(now: number): number {
    let k = 0
    for (const f of this.flights) {
      const t = (now - f.start) / 1000 - (f.shot.path.length - 1) / HZ - (f.shot.rattle ? RATTLE_TIME : 0) - 0.3
      if (f.shot.hit && t > 0 && t < 0.25) k = Math.max(k, Math.sin((Math.PI * t) / 0.25) * 0.012)
    }
    for (const w of this.wobbles.values()) {
      const t = (now - w.born) / 1000
      if (t < 0.16) k = Math.max(k, Math.sin((Math.PI * t) / 0.16) * 0.006)
    }
    return 1 + k
  }

  draw(now: number, still: boolean) {
    const { c, view: v, game } = this
    if (!c || !v || !game) return
    const t = still ? 2 : now / 1000
    const k = this.canvas.width / v.width
    c.setTransform(k, 0, 0, k, 0, 0)
    c.clearRect(0, 0, v.width, v.height)
    this.lights(c, v, t, now)
    this.snow(c, v, t, game.wind, still, 0)
    this.marks(c, v, game)

    this.flights = this.flights.filter((f) => (now - f.start) / 1000 <= flightTime(f))
    this.effects = this.effects.filter((e) => (now - e.born) / 1000 <= e.life)
    const balls = still ? [] : this.flights.map((f) => ({ f, ...this.locate(f, now) }))
    for (const b of balls) this.shadow(c, v, b.p)

    // Painter's order: whatever is behind a mug is drawn before it.
    const order = [...game.mugs].sort((a, b) => b.z - a.z)
    const pending = balls.filter((b) => b.after < 0 || !b.f.shot.hit)
    const behind = (m?: Position) => {
      for (let i = pending.length - 1; i >= 0; i--) {
        const { p } = pending[i]!
        const reach = p.y >= RIM - 0.02 ? RADIUS + LIFT : 0
        if (m && p.z - reach <= m.z) continue
        this.flying(c, v, pending[i]!)
        pending.splice(i, 1)
      }
    }
    for (const m of order) {
      behind(m)
      const b = balls.find((o) => o.f.shot.hit === m && o.after >= 0)
      this.mug(c, v, m, now, still, b)
      if (!b) this.steam(c, v, m, t, game.wind)
    }
    behind()
    for (const b of balls) if (b.after >= 0 && b.f.shot.hit) this.sparkles(c, v, b.f, b.after)

    if (this.readyAt !== null) this.ready(c, v, still ? 9 : (now - this.readyAt) / 1000, t, still)
    // Words last: nothing may cover them.
    const last = (e: Effect) => (e.kind === 'note' ? 1 : 0)
    if (!still) for (const e of [...this.effects].sort((a, b) => last(a) - last(b))) this.effect(c, v, e, (now - e.born) / 1000 / e.life)
    this.snow(c, v, t, game.wind, still, 1)
  }

  /** Interpolated ball position, and seconds since the path ended (negative while flying). */
  private locate(f: Flight, now: number) {
    const { path } = f.shot
    const time = Math.max(0, (now - f.start) / 1000)
    const index = time * HZ
    const i = Math.min(path.length - 1, Math.floor(index))
    const a = path[i]!
    const b = path[Math.min(path.length - 1, i + 1)]!
    const r = Math.min(1, index - i)
    const p = { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r, z: a.z + (b.z - a.z) * r }
    return { p, time, after: time - (path.length - 1) / HZ }
  }

  private lights(c: CanvasRenderingContext2D, v: PongView, t: number, now: number) {
    const cheer = (now - this.cheerAt) / 1000
    v.bulbs.forEach((b, i) => {
      const run = cheer < 1.6 ? Math.max(0, Math.sin(cheer * 14 - i * 1.1)) * (1 - cheer / 1.6) : 0
      const on = 0.62 + 0.3 * Math.sin(t * (0.9 + hash(i) * 0.9) + i * 2.4) + run * 0.6
      const r = 15 + run * 12
      c.globalAlpha = clamp01(on)
      c.drawImage(this.warm, b.x - r, b.y - r, r * 2, r * 2)
      c.globalAlpha = 1
      c.fillStyle = '#fff3ac'
      c.beginPath()
      c.ellipse(b.x, b.y, 3.3, 5, 0, 0, TAU)
      c.fill()
      c.fillStyle = '#123a3a'
      c.fillRect(b.x - 2, b.y - 7.5, 4, 3.5)
    })
    c.fillStyle = '#fff'
    for (let i = 0; i < 9; i++) {
      c.globalAlpha = Math.max(0, Math.sin(t * 0.8 + i * 1.9)) * 0.9
      c.save()
      c.translate(hash(i + 3) * v.width, 12 + hash(i + 40) * v.height * 0.15)
      star(c, 4.5)
      c.restore()
    }
    const hut = hutAt(v)
    c.globalAlpha = 0.5 + 0.1 * Math.sin(t * 5) + 0.07 * Math.sin(t * 13.7)
    for (const x of [-21, 21]) c.drawImage(this.warm, hut.x + x - 17, hut.y - 24, 34, 34)
    // Chimney smoke leans with the wind.
    const wind = this.game!.wind
    for (let i = 0; i < 5; i++) {
      const a = (t * 0.16 + i / 5) % 1
      const r = 5 + a * 13
      c.globalAlpha = 0.34 * Math.min(1, a * 6) * (1 - a)
      c.drawImage(this.mist, hut.x + 22 + a * a * wind * 46 + Math.sin(a * 7 + i) * 3 - r, hut.y - 64 - a * 44 - r, r * 2, r * 2)
    }
    CANDLES.forEach((q, i) => {
      const flick = Math.sin(t * 9 + i * 4) * 0.5 + Math.sin(t * 15.3 + i) * 0.3
      const p = v.project(q.x, 0, q.z)
      const s = p.s / 89
      const top = p.y - q.h * p.s - 6 * s
      c.globalAlpha = 0.42 + flick * 0.05
      c.drawImage(this.warm, p.x - 130 * s, p.y - 60 * s, 260 * s, 150 * s)
      c.globalAlpha = 0.8 + flick * 0.12
      c.drawImage(this.warm, p.x - 46 * s, top - 60 * s, 92 * s, 92 * s)
      c.globalAlpha = 1
      c.save()
      c.translate(p.x, top)
      c.transform(s, 0, -(wind * 0.22 + flick * 0.07), s * (1 + flick * 0.08), 0, 0)
      for (const [color, f] of [['#ff9d2e', 1], ['#ffe27a', 0.68], ['#fffbe0', 0.36]] as const) {
        c.fillStyle = color
        c.beginPath()
        c.moveTo(0, 2)
        c.bezierCurveTo(-13 * f, -4 * f, -8 * f, -20 * f, 0, -34 * f)
        c.bezierCurveTo(8 * f, -20 * f, 13 * f, -4 * f, 0, 2)
        c.fill()
      }
      c.restore()
    })
    c.globalAlpha = 1
  }

  /** Falling snow; its slant is the wind. Layer 1 = a few large flakes in front of everything. */
  private snow(c: CanvasRenderingContext2D, v: PongView, t: number, wind: number, still: boolean, layer: 0 | 1) {
    const n = layer ? Math.round(v.width / 60) : Math.round(v.width / 6.5)
    c.fillStyle = '#fff'
    for (let i = 0; i < n; i++) {
      const j = i + layer * 500
      const depth = layer ? 1 : 0.25 + hash(j) * 0.5
      const fall = layer ? 74 : 26 + depth * 52
      const w = v.width + 40
      const x = (((hash(j + 9) * w + t * wind * 70 * depth + (still ? 0 : Math.sin(t * 1.1 + j) * 6)) % w) + w) % w
      c.globalAlpha = layer ? 0.55 : 0.35 + depth * 0.5
      c.beginPath()
      c.arc(x - 20, ((hash(j + 77) * v.height + t * fall) % (v.height + 12)) - 6, layer ? 2.8 : 0.7 + depth * 1.5, 0, TAU)
      c.fill()
    }
    c.globalAlpha = 1
  }

  private marks(c: CanvasRenderingContext2D, v: PongView, game: Game) {
    for (const r of this.rings) {
      const p = v.project(r.x, 0, r.z)
      c.strokeStyle = 'rgba(168,98,58,.6)'
      c.lineWidth = 0.06 * p.s
      c.beginPath()
      c.ellipse(p.x, p.y - 0.05 * p.s, 0.46 * p.s, 0.17 * p.s, 0, 0.3, TAU - 0.35)
      c.stroke()
    }
    if (this.spot && this.flights.length === 0) {
      const p = v.project(this.spot.x, 0, this.spot.z)
      c.strokeStyle = 'rgba(255,226,160,.75)'
      c.lineWidth = 1.6
      c.setLineDash([4, 4])
      c.beginPath()
      c.ellipse(p.x, p.y, 0.24 * p.s, 0.1 * p.s, 0, 0, TAU)
      c.stroke()
      c.setLineDash([])
    }
    for (const m of game.mugs) {
      const p = v.project(m.x, 0, m.z)
      c.fillStyle = 'rgba(40,10,24,.5)'
      c.beginPath()
      c.ellipse(p.x + 0.06 * p.s, p.y + 0.06 * p.s, 0.68 * p.s, 0.22 * p.s, 0, 0, TAU)
      c.fill()
    }
  }

  private shadow(c: CanvasRenderingContext2D, v: PongView, p: { x: number; y: number; z: number }) {
    if (p.z > TABLE.z || Math.abs(p.x) > TABLE.x || p.y < 0) return
    const g = v.project(p.x, 0, p.z)
    const high = clamp01(p.y / 1.6)
    c.fillStyle = `rgba(6,6,24,${0.78 - high * 0.3})`
    c.beginPath()
    c.ellipse(g.x, g.y, g.s * (0.21 + high * 0.1), g.s * (0.085 + high * 0.04), 0, 0, TAU)
    c.fill()
  }

  private flying(c: CanvasRenderingContext2D, v: PongView, b: { f: Flight; p: { x: number; y: number; z: number }; time: number; after: number }) {
    const { f, p, time, after } = b
    const { path, events } = f.shot
    // From the hand (large, where the finger let go) into the flight.
    const out = clamp01(time / 0.22)
    const ease = out * (2 - out)
    const place = (q: { x: number; y: number; z: number }, e: number) => {
      const s = v.project(q.x, q.y, q.z)
      return { x: s.x + f.from.x * (1 - e), y: s.y - LIFT * s.s * e + f.from.y * (1 - e), s: s.s }
    }
    const at = place(p, ease)
    const size = (at.s / 89) * (1 + (FLYING - 1) * ease)
    c.save()
    const snowed = events.at(-1)?.kind === 'snow'
    if (p.z > TABLE.z && p.y < 0.02 && Math.abs(p.x) < TABLE.x) {
      // Dropped behind the far edge: the table hides it.
      c.beginPath()
      c.rect(0, 0, v.width, v.ground(TABLE.z) - 4)
      c.clip()
    }
    let alpha = 1
    if (snowed) alpha = 1 - clamp01((after - 0.25) / 0.3)
    else if (!f.shot.hit) alpha = clamp01(-after / 0.22)

    if (time < (path.length - 1) / HZ && p.y > 0.05) {
      for (let i = 18; i >= 1; i--) {
        const q = path[Math.floor(time * HZ) - i * 2]
        if (!q) continue
        const s = place(q, clamp01((time - (i * 2) / HZ) / 0.22))
        c.globalAlpha = (1 - i / 19) * (f.gold ? 0.3 : 0.14)
        c.fillStyle = f.gold ? '#ffd257' : '#ffd9c0'
        c.beginPath()
        c.arc(s.x, s.y, 34 * (s.s / 89) * FLYING * (0.95 - i * 0.04), 0, TAU)
        c.fill()
      }
    }
    c.globalAlpha = alpha
    c.translate(at.x, at.y)
    // Stretch at the start, squash at the last contact.
    let squash = time < 0.12 ? -0.14 * Math.sin((Math.PI * time) / 0.12) : 0
    for (const e of events) {
      const d = time - e.index / HZ
      if (d >= 0 && d < 0.11 && e.kind !== 'snow') squash = 0.16 * (1 - d / 0.11)
    }
    c.scale(size * (1 + squash * 0.6), size * (1 - squash))
    const rolled = Math.min(time, 1.4) * 9
    ball(c, rolled, (p.x - path[0]!.x) * 0.5)
    // One glint as it passes the top of the arc.
    const glint = Math.sin(Math.PI * clamp01((time - 0.28) / 0.3))
    if (glint > 0) {
      c.fillStyle = '#fff'
      c.translate(-14, -18)
      c.rotate(time * 3)
      star(c, 26 * glint)
    }
    c.restore()
    c.globalAlpha = 1
  }

  private mug(c: CanvasRenderingContext2D, v: PongView, m: Position, now: number, still: boolean, b?: { f: Flight; after: number; time: number }) {
    const p = v.project(m.x, RIM, m.z)
    const u = (RADIUS * p.s) / 30
    const k = (this.canvas.width / v.width) * u
    const id = key(m)
    let img = this.mugs.get(id)
    if (!img) {
      img = sprite(BOX.w * k, BOX.h * k, (g) => {
        g.scale(k, k)
        g.translate(-BOX.x, -BOX.y)
        paintMug(g, m.z === 4.55, m.x < 0)
      })
      this.mugs.set(id, img)
    }
    c.save()
    c.translate(p.x, p.y)
    c.scale(u, u)
    const w = this.wobbles.get(id)
    const age = w ? (now - w.born) / 1000 : 9
    if (w && age < 0.9 && !still) {
      // Rocks on its base.
      c.translate(0, 46)
      c.rotate(w.dir * 0.13 * Math.exp(-4.5 * age) * Math.sin(age * 24))
      c.translate(0, -46)
    }
    if (!b) {
      c.drawImage(img, BOX.x, BOX.y, BOX.w, BOX.h)
      c.restore()
      return
    }
    const rattle = b.f.shot.rattle ? RATTLE_TIME : 0
    const t = b.after - rattle
    const hop = t > 0.3 && t < 0.56 ? Math.sin((Math.PI * (t - 0.3)) / 0.26) : 0
    const away = clamp01((t - 0.62) / 0.48)
    c.translate(0, -hop * 9 - away * away * 46)
    c.scale(1 + hop * 0.1, 1 + hop * 0.1)
    c.globalAlpha = 1 - away
    c.drawImage(img, BOX.x, BOX.y, BOX.w, BOX.h)

    // The ball sinks into the mouth: the front lip hides it (clip = everything above the rim + the inner opening).
    const end = b.f.shot.path.at(-1)!
    const dx = (end.x - m.x) * MUG_UNITS
    const angle = Math.atan2(end.z - m.z, end.x - m.x)
    const spin = Math.min(b.time, 1.4) * 9
    let x: number
    let y: number
    if (t < 0) {
      // Circles inside the rim, losing height and radius.
      const q = 1 + t / rattle
      const a = angle + Math.sign(dx || 1) * -q * 5.2
      const r = 25 * (1 - q * 0.55)
      x = Math.cos(a) * r
      y = -12 - Math.sin(a) * r * 0.36 - Math.abs(Math.sin(q * 9)) * 4 * (1 - q)
    } else {
      const q = clamp01(t / 0.34)
      const from = rattle ? Math.cos(angle - Math.sign(dx || 1) * 5.2) * 11 : Math.max(-14, Math.min(14, dx))
      x = from * (1 - q) + Math.sin(t * 46) * 4 * (1 - q)
      y = -13 + q * q * 52
    }
    if (t < 0.36) {
      c.save()
      if (MOUTH) c.clip(MOUTH)
      c.translate(x, y)
      c.scale((FLYING * MUG_UNITS) / 89, (FLYING * MUG_UNITS) / 89)
      ball(c, spin, 0)
      c.restore()
    }
    // Cocoa drops jump out as the ball goes under.
    const drop = (t - 0.2) / 0.5
    if (drop > 0 && drop < 1) {
      c.strokeStyle = '#a4552f'
      c.lineWidth = 2.4
      c.globalAlpha = (1 - drop) * 0.9
      c.beginPath()
      c.ellipse(0, 3, 8 + drop * 18, 2 + drop * 5, 0, 0, TAU)
      c.stroke()
      for (let i = 0; i < 11; i++) {
        const vx = (hash(i + 5) - 0.5) * 92
        const up = 74 + hash(i + 50) * 62
        c.globalAlpha = 1 - drop * drop
        c.fillStyle = i % 4 ? '#84401f' : '#fff1cc'
        c.beginPath()
        c.ellipse(vx * drop, 1 - up * drop + 120 * drop * drop, 2.2 + hash(i) * 2.4, 2.8 + hash(i) * 2.6, vx * 0.01, 0, TAU)
        c.fill()
      }
    }
    if (t > 0.3) {
      c.globalAlpha = 1 - clamp01((t - 0.78) / 0.3)
      label(c, '+1', 0, -34 - clamp01((t - 0.3) / 0.6) * 30, 30)
    }
    c.restore()
    c.globalAlpha = 1
  }

  private run(shot: Shot): number {
    const a = shot.next.attempts
    return a.length - 1 - a.lastIndexOf(0)
  }

  private steam(c: CanvasRenderingContext2D, v: PongView, m: Position, t: number, wind: number) {
    const p = v.project(m.x, RIM, m.z)
    for (let i = 0; i < 4; i++) {
      const a = (t * 0.34 + i / 4 + hash(m.x * 7 + m.z)) % 1
      const w = (0.13 + a * 0.2) * p.s
      const h = w * 1.7
      c.globalAlpha = 0.42 * Math.sin(Math.PI * a)
      c.drawImage(this.mist, p.x + (Math.sin(a * 6 + i * 2 + m.x) * 0.13 + a * a * wind * 0.38) * p.s - w, p.y - a * 0.92 * p.s - h, w * 2, h * 2)
    }
    c.globalAlpha = 1
  }

  private sparkles(c: CanvasRenderingContext2D, v: PongView, f: Flight, after: number) {
    const t = after - (f.shot.rattle ? RATTLE_TIME : 0)
    if (t < 0.3) return
    const run = this.run(f.shot)
    const m = f.shot.hit!
    const p = v.project(m.x, RIM, m.z)
    if (run > 1) {
      // In front of the mug, where neither the wind sign nor the +1 is.
      const grow = Math.min(1, (t - 0.3) * 9)
      c.save()
      c.globalAlpha = 1 - clamp01((t - 0.85) / 0.25)
      c.translate(p.x, p.y + 1.3 * p.s)
      c.scale(grow, grow)
      label(c, `${run} in Folge!`, 0, 0, 20 + run * 1.5)
      c.restore()
    }
    const q = (t - 0.3) / 0.5
    if (q > 1) return
    c.globalAlpha = 0.6 * (1 - q)
    c.drawImage(this.warm, p.x - 70, p.y - 70, 140, 140)
    c.globalAlpha = 1 - q * q
    const n = 12 + Math.min(4, run - 1) * 4
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU
      const d = 10 + (1 - (1 - q) * (1 - q)) * ((i % 2 ? 78 : 50) + (run - 1) * 7)
      c.save()
      c.translate(p.x + Math.sin(a) * d, p.y - Math.cos(a) * d + q * q * 14)
      c.rotate(a + q)
      c.fillStyle = i % 3 || run < 2 ? '#fff2a1' : '#ff9a76'
      star(c, 9 * (1 - q * 0.5))
      c.restore()
    }
    c.globalAlpha = 1
  }

  /** The ball in the hand: breathes, follows the finger, shows direction and strength. */
  private ready(c: CanvasRenderingContext2D, v: PongView, age: number, t: number, still: boolean) {
    const o = v.project(0, RIM, 0)
    const { hand } = this
    const pop = age < 0.3 ? Math.max(0, 1 + 2.2 * (age / 0.3 - 1) ** 3 + 1.2 * (age / 0.3 - 1) ** 2) : 1
    const breathe = still || hand.held ? 0 : Math.sin(t * 2.2) * 2.5
    const x = o.x + hand.x
    const y = o.y + hand.y - breathe
    c.globalAlpha = this.disabled ? 0.55 : 1
    c.fillStyle = 'rgba(30,6,20,.45)'
    c.beginPath()
    c.ellipse(x, v.ground(0) - 24, o.s * (hand.held ? 0.34 : 0.4) * pop, o.s * 0.13 * pop, 0, 0, TAU)
    c.fill()
    if (!this.disabled && this.hint) {
      c.save()
      c.translate(x, y)
      c.rotate((hand.aim * Math.PI) / 180)
      const len = hand.held ? 26 + hand.power * 70 : 48 + (still ? 0 : Math.sin(t * 3) * 4)
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.strokeStyle = hand.held ? '#ffd257' : '#ffe0a4'
      c.lineWidth = hand.held ? 4 + hand.power * 4 : 4
      c.setLineDash([2, 10])
      c.lineDashOffset = still ? 0 : -t * 26
      c.beginPath()
      c.moveTo(0, -60)
      c.lineTo(0, -58 - len)
      c.stroke()
      c.setLineDash([])
      c.beginPath()
      c.moveTo(-10, -54 - len)
      c.lineTo(0, -65 - len)
      c.lineTo(10, -54 - len)
      c.stroke()
      c.restore()
    }
    c.save()
    c.translate(x, y)
    const s = (o.s / 89) * pop * (hand.held ? 1.05 : 1)
    c.scale(s, s)
    c.rotate((hand.aim * Math.PI) / 520)
    ball(c, 0, 0)
    c.restore()
    c.globalAlpha = 1
  }

  private effect(c: CanvasRenderingContext2D, v: PongView, e: Effect, q: number) {
    const s = e.s / 89
    const fade = 1 - q
    if (e.kind === 'note') {
      c.globalAlpha = 1 - clamp01((q - 0.7) / 0.3)
      const grow = Math.min(1, q * 8)
      c.save()
      c.translate(e.x, e.y - Math.min(1, q * 3) * 16)
      c.scale(grow, grow)
      label(c, e.text!, 0, 0, 22)
      c.restore()
    } else if (e.kind === 'dust') {
      c.globalAlpha = fade * 0.8
      c.strokeStyle = '#ffe0b0'
      c.lineWidth = 3 * fade
      c.beginPath()
      c.ellipse(e.x, e.y, (18 + q * 34) * s, (7 + q * 14) * s, 0, 0, TAU)
      c.stroke()
      c.fillStyle = '#ffd9a0'
      for (let i = 0; i < 8; i++) {
        const vx = (hash(i + 20) - 0.5) * 130 * s
        c.beginPath()
        c.arc(e.x + vx * q, e.y - (50 + hash(i) * 50) * s * q * (1 - q) * 2, 2.6 * s * fade + 0.6, 0, TAU)
        c.fill()
      }
    } else if (e.kind === 'chips') {
      c.globalAlpha = fade
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + 0.4
        c.save()
        c.translate(e.x + Math.cos(a) * q * 62 * s, e.y - 12 * s + Math.sin(a) * q * 40 * s + q * q * 30 * s)
        c.fillStyle = i % 2 ? '#fff6d8' : '#ffcf5e'
        star(c, (i % 3 ? 8 : 13) * s * fade)
        c.restore()
      }
    } else if (e.kind === 'snow') {
      c.save()
      if (e.y < v.ground(TABLE.z) + 40 && Math.abs(e.x - v.center) < v.tableHalf(v.ground(TABLE.z))) {
        c.beginPath()
        c.rect(0, 0, v.width, v.ground(TABLE.z) - 4)
        c.clip()
      }
      for (let i = 0; i < 18; i++) {
        const vx = (hash(i + 31) - 0.5) * 170 * s
        const up = (110 + hash(i + 8) * 170) * s
        c.globalAlpha = fade
        c.fillStyle = i % 3 ? '#ffffff' : '#cdeaf5'
        c.beginPath()
        c.arc(e.x + vx * q, e.y - up * q + 150 * s * q * q, (4 + hash(i) * 8) * s * (1 - q * 0.4), 0, TAU)
        c.fill()
      }
      c.restore()
    } else {
      const secs = q * e.life
      const colors = ['#ffd257', '#fa273b', '#14a08d', '#fff1cd']
      for (let i = 0; i < 90; i++) {
        const side = i % 2 ? 1 : -1
        const vx = -side * (30 + hash(i) * v.width * 0.42)
        const up = 220 + hash(i + 7) * 330
        const x = v.center + side * v.center + vx * (1 - Math.exp(-secs * 1.6)) * 1.3 + Math.sin(secs * 4 + i) * 7
        const y = v.height * 0.62 - up * (1 - Math.exp(-secs * 2.2)) + 78 * secs * secs * (0.55 + hash(i + 3) * 0.5)
        c.save()
        c.globalAlpha = clamp01((1 - q) * 3)
        c.translate(x, y)
        c.rotate(secs * (3 + hash(i + 2) * 5) + i)
        c.scale(1, Math.cos(secs * 8 + i))
        c.fillStyle = colors[i % 4]!
        if (i % 5 === 0) star(c, 9)
        else c.fillRect(-4.5, -3, 9, 6)
        c.restore()
      }
    }
    c.globalAlpha = 1
  }
}

const key = (m: Position) => `${m.x}|${m.z}`

function label(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number) {
  c.font = `800 ${size}px system-ui, sans-serif`
  c.textAlign = 'center'
  c.lineJoin = 'round'
  c.lineWidth = size * 0.2
  c.strokeStyle = '#4a1020'
  c.strokeText(text, x, y)
  c.fillStyle = '#ffe28a'
  c.fillText(text, x, y)
}

let gloss: CanvasGradient | null = null
let glossOf: CanvasRenderingContext2D | null = null
/** The bauble, radius 34: bands, flake and cap turn with `roll` (rad), the light stays where it is. */
function ball(c: CanvasRenderingContext2D, roll: number, tilt: number) {
  if (!gloss || glossOf !== c) {
    glossOf = c
    gloss = c.createRadialGradient(-12, -20, 0, -12, -20, 56)
    gloss.addColorStop(0, '#ff9881')
    gloss.addColorStop(0.37, '#fa273b')
    gloss.addColorStop(0.78, '#a00625')
    gloss.addColorStop(1, '#500e26')
  }
  c.save()
  c.rotate(tilt)
  const cap = () => {
    // Seen from the side it stands on top, turning towards us it gets shorter and moves over the ball.
    const up = Math.cos(roll)
    c.save()
    c.translate(0, -34 * up)
    c.scale(1, Math.max(0.35, Math.abs(up)) * (up < 0 ? -1 : 1))
    c.strokeStyle = '#ffda7e'
    c.lineWidth = 3
    c.beginPath()
    c.arc(0, -9, 6, 0, TAU)
    c.stroke()
    c.fillStyle = '#fcb944'
    c.strokeStyle = '#ffe8a6'
    c.lineWidth = 2
    c.beginPath()
    c.roundRect(-10, -7, 20, 12, 3)
    c.fill()
    c.stroke()
    c.restore()
  }
  const front = Math.sin(roll) > 0.05
  if (!front) cap()
  c.fillStyle = gloss
  c.beginPath()
  c.arc(0, 0, 34, 0, TAU)
  c.fill()
  c.strokeStyle = '#ff9970'
  c.lineWidth = 1.5
  c.stroke()
  c.strokeStyle = '#ffca67'
  c.lineWidth = 2
  for (const lat of [-0.22, 0.42]) {
    const a = lat + roll
    const w = 33 * Math.cos(lat)
    if (Math.cos(a) < 0.05) continue
    const y = 33 * Math.sin(a) - 9 * Math.cos(a)
    const edge = 33 * Math.sin(lat) * Math.cos(roll)
    c.beginPath()
    c.moveTo(-w, edge)
    c.quadraticCurveTo(0, y * 2 - edge + 18 * Math.cos(a), w, edge)
    c.stroke()
  }
  for (const turn of [0, Math.PI]) {
    const a = roll + 0.32 + turn
    if (Math.cos(a) < 0.1) continue
    c.save()
    c.translate(0, 33 * Math.sin(a))
    c.scale(0.75, 0.75 * Math.cos(a))
    c.strokeStyle = '#fff3c6'
    flake(c)
    c.restore()
  }
  if (front) cap()
  c.restore()
  c.fillStyle = 'rgba(255,255,255,.78)'
  c.beginPath()
  c.ellipse(-15, -19, 9, 4, (-35 * Math.PI) / 180, 0, TAU)
  c.fill()
  c.strokeStyle = 'rgba(255,214,160,.5)'
  c.lineWidth = 2.5
  c.beginPath()
  c.arc(0, 0, 29, 0.35, 1.25)
  c.stroke()
}
