/**
 * The living picture of one sled golf course: plays back finished shots, lets things react, keeps the
 * ski tracks. Purely visual – results come from sledGolf.ts before a shot is shown, so nothing here
 * (including the Math.random() of the snow particles) can influence the game.
 */
import { mulberry32 } from './contract'
import { courseWidth, cupRadius, hz, inside, maxPull, nearest, shoot, type Course, type Point, type SledEvent } from './sledGolf'
import {
  clipCup, drawBell, drawFir, drawFlag, drawLog, drawPost, drawSled, drawSnowman, drawTrack,
  frontTop, paintFront, paintGround, sparkle, upCourse,
} from './sledGolfArt'
import { fit, ground, pixel, type View } from './sledGolfView'
import { pixelRatio, releaseCanvas } from './stageLoop'

type Shot = ReturnType<typeof shoot>
export interface ShotCues {
  /** A knock, at the moment it is seen. */
  hit: (event: SledEvent) => void
  /** The sled dropped in or came to rest. */
  land: () => void
  /** The scene is ready for the next pull (after the cheering, if there is any). */
  done: () => void
}
interface Particle {
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  age: number; life: number; size: number
  /** Undefined = snow. */
  color?: string
}
interface Hit { at: number; gain: number; side: number }
interface Label { text: string; at: Point; born: number; color: string; size: number }

const CONFETTI = ['#ffffff', '#ffd35c', '#e2394a', '#2fa287', '#dff3ff']
/** Seconds the scene keeps cheering before `done`. */
const CHEER = 1.45
const SIGH = 1
/** How far a full pull draws the sled back, in course units. */
const STRETCH = 26

/** Gold for a gentle pull, red for full power. */
const heat = (power: number) => `hsl(${46 - 46 * power} 88% ${56 - 6 * power}%)`
const clamp01 = (n: number) => Math.max(0, Math.min(1, n))

export class SledScene {
  private view: View = fit(375, 607)
  private base = document.createElement('canvas')
  private front = document.createElement('canvas')
  private hole!: Course
  private sled: Point = { x: 0, y: 0 }
  private heading = 0
  private paths: Point[][] = []
  private pull: Point | null = null
  private guide: Point[] = []
  private shot: { data: Shot; cues: ShotCues; start: number; next: number; drawn: number; offset: Point; pass: number; landed: boolean; over: boolean; last: boolean } | null = null
  /** Rider waves from the cup until the next hole. */
  private cheerFrom = 0
  private things = new Map<string, Hit>()
  private particles: Particle[] = []
  private labels: Label[] = []
  private glints: Point[] = []
  private kick = { at: -9, gain: 0 }
  private rimAt = -9
  private hitAt = -9
  private released: { at: number; pull: Point; from: Point } | null = null
  private flagUp = 0
  private lean = 0
  private wipe: { start: number; swap: (() => void) | null } | null = null
  private now = 0
  /** Shows the finger that demonstrates the pull. */
  demo = false

  constructor(private canvas: HTMLCanvasElement) {}

  get layout() { return this.view }

  resize(width: number, height: number, dpr = pixelRatio()) {
    this.view = fit(width, height)
    for (const c of [this.canvas, this.base, this.front]) {
      c.width = Math.round(width * dpr)
      c.height = Math.round(height * dpr)
      c.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    const c = this.front.getContext('2d')
    if (c) paintFront(c, this.view)
    if (!this.hole) return
    if (!this.paths.length) this.heading = upCourse(this.view)
    this.repaint()
  }

  setHole(hole: Course) {
    this.hole = hole
    this.sled = hole.start
    this.heading = upCourse(this.view)
    this.paths = []
    this.shot = this.released = this.pull = null
    if (this.wipe) this.wipe.swap = null
    this.cheerFrom = 0
    this.things.clear()
    this.labels = []
    this.particles = []
    this.flagUp = 0
    const random = mulberry32(5)
    this.glints = Array.from({ length: 26 }, (_, i) => {
      const p = hole.ice[0]
      if (i % 2 || !p) return { x: random() * 320, y: random() * 440 }
      const a = random() * 7, r = Math.sqrt(random()) * p.r * 0.9
      return { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r }
    })
    this.repaint()
  }

  private repaint() {
    const c = this.base.getContext('2d')
    if (!c) return
    paintGround(c, this.view, this.hole)
    this.paths.forEach((p, i) => drawTrack(c, this.view, this.hole, p, 1, this.shot && i === this.paths.length - 1 ? this.shot.drawn : p.length))
  }

  /** Course vector → unit direction on the ground as seen, plus its length. */
  private seen(d: Point) {
    const o = ground(this.view, { x: 0, y: 0 }), g = ground(this.view, d)
    const x = g.x - o.x, y = g.y - o.y, n = Math.hypot(x, y) || 1
    return { x: x / n, y: y / n, n }
  }

  setPull(pull: Point | null) {
    this.pull = pull
    if (!pull) return
    const d = this.seen(pull)
    this.heading = Math.atan2(-d.y, -d.x)
    // Only the first stretch of the predicted track: direction, not the whole route (keeps it a skill game).
    this.guide = []
    let distance = 0
    let mark = 6
    const { path } = shoot(this.hole, this.sled, pull)
    for (let i = 1; i < path.length && mark <= 60; i++) {
      const a = path[i - 1]!, b = path[i]!
      const d = Math.hypot(b.x - a.x, b.y - a.y)
      for (; mark <= Math.min(60, distance + d); mark += 9) {
        const f = (mark - distance) / (d || 1)
        this.guide.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f })
      }
      distance += d
    }
  }

  launch(data: Shot, pull: Point, last: boolean, cues: ShotCues, now = performance.now()) {
    const d = this.seen(pull), stretch = STRETCH * Math.min(1, d.n / maxPull)
    this.released = { at: now / 1000, pull, from: this.sled }
    this.pull = null
    this.paths.push(data.path)
    const close = nearest(data.path, this.hole.goal)
    const pass = !data.holed && !data.overshot && close.distance < cupRadius + 14 ? close.index : -1
    this.shot = { data, cues, start: now, next: 0, drawn: 0, offset: { x: d.x * stretch, y: d.y * stretch }, pass, landed: false, over: false, last }
  }

  /** Reduced motion: only the outcome. */
  settle(data: Shot) {
    const c = this.base.getContext('2d')
    this.paths.push(data.path)
    this.sled = data.end
    if (c) drawTrack(c, this.view, this.hole, data.path, 1, data.path.length)
    for (const e of data.events) this.things.set(e.kind + e.target, { at: -99, gain: e.gain, side: 1 })
  }

  label(text: string, at: Point, color = '#fff6d8', size = 24) {
    // The newest word at a spot replaces the older one.
    this.labels = this.labels.filter(l => Math.hypot(l.at.x - at.x, l.at.y - at.y) > 60)
    this.labels.push({ text, at, born: this.now, color, size })
  }

  /** Snow sweeps over the picture; `swap` runs while everything is covered. */
  sweep(swap: () => void, now = performance.now()) {
    this.wipe = { start: now / 1000, swap }
  }

  /** Gives the memory of the prepared layers back. */
  release() {
    releaseCanvas(this.base, this.front)
  }

  /** Something that must run to its end, even if motion is switched off meanwhile. */
  get playing() {
    return !!(this.shot || this.wipe)
  }

  get busy() {
    return !!(this.shot || this.pull || this.wipe || this.particles.length || this.labels.length || this.cheerFrom)
  }

  frame(ms: number) {
    const now = ms / 1000
    const dt = Math.min(0.05, Math.max(0, now - this.now))
    this.now = now
    if (this.wipe?.swap && now - this.wipe.start > 0.26) {
      const { swap } = this.wipe
      this.wipe.swap = null
      swap()
    } else if (this.wipe && now - this.wipe.start > 0.6) this.wipe = null
    this.advance(ms, dt)
    for (const p of this.particles) {
      p.age += dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      p.vz -= (p.color ? 95 : 170) * dt
      const drag = Math.exp(-dt * (p.color ? 1.3 : 2.4))
      p.vx *= drag
      p.vy *= drag
      if (p.z < 0) {
        p.z = 0
        p.vz = p.vx = p.vy = 0
      }
    }
    this.particles = this.particles.filter(p => p.age < p.life)
    this.labels = this.labels.filter(l => now - l.born < 1.5)
    this.draw(false)
  }

  private advance(ms: number, dt: number) {
    const s = this.shot
    if (!s) return
    const { path, events, holed } = s.data
    const elapsed = Math.max(0, ms - s.start) / 1000
    const at = Math.min(path.length - 1, elapsed * hz)
    const i = Math.floor(at)
    if (!s.landed) {
      const a = path[i]!, b = path[Math.min(path.length - 1, i + 1)]!
      this.sled = { x: a.x + (b.x - a.x) * (at - i), y: a.y + (b.y - a.y) * (at - i) }
      const d = this.seen({ x: b.x - a.x, y: b.y - a.y })
      if (d.n > 0.02 && !(holed && i >= path.length - 3)) {
        const turn = Math.atan2(Math.sin(Math.atan2(d.y, d.x) - this.heading), Math.cos(Math.atan2(d.y, d.x) - this.heading))
        this.heading += turn * (1 - Math.exp(-dt / 0.045))
        this.lean += (Math.max(-1, Math.min(1, turn * 1.6)) - this.lean) * Math.min(1, dt * 12)
        const g = ground(this.view, this.sled)
        const deep = inside(this.hole.drift, this.sled), ice = inside(this.hole.ice, this.sled)
        const speed = d.n * hz
        const amount = deep ? speed / 5 : ice ? speed / 60 : speed / 26 + Math.abs(turn) * speed / 6
        for (let n = amount * dt + Math.random(); n >= 1; n--) {
          const side = Math.random() < 0.5 ? -1 : 1
          this.spray(g.x - d.x * 10 - d.y * 9 * side, g.y - d.y * 10 + d.x * 9 * side,
            d.x * speed * 0.25 - d.y * side * 34, d.y * speed * 0.25 + d.x * side * 34, deep ? 70 : 34, deep ? 3.4 : 1.9)
        }
      }
      const c = this.base.getContext('2d')
      if (c && i > s.drawn) drawTrack(c, this.view, this.hole, path, s.drawn + 1, i)
      s.drawn = i
      for (; s.next < events.length && events[s.next]!.index <= i; s.next++) this.react(events[s.next]!, s.cues)
      if (s.pass >= 0 && i >= s.pass) {
        s.pass = -1
        this.label('Knapp!', this.hole.goal)
      }
      if (at >= path.length - 1) {
        s.landed = true
        if (holed) {
          this.cheerFrom = this.now
          this.burst()
        }
        s.cues.land()
      }
    }
    if (s.landed && !s.over && elapsed >= (path.length - 1) / hz + (holed ? CHEER : s.last ? SIGH : 0)) {
      s.over = true
      this.shot = null
      this.lean = 0
      s.cues.done()
    }
  }

  private spray(x: number, y: number, vx: number, vy: number, up: number, size: number, color?: string, life = 0.55) {
    if (this.particles.length > 260) this.particles.shift()
    this.particles.push({
      x, y, z: 1, vx: vx * (0.5 + Math.random()), vy: vy * (0.5 + Math.random()), vz: up * (0.5 + Math.random() * 0.8),
      age: 0, life: life * (0.7 + Math.random() * 0.6), size: size * (0.6 + Math.random() * 0.8), color,
    })
  }

  private react(e: SledEvent, cues: ShotCues) {
    const g = ground(this.view, this.sled)
    const thing = e.kind === 'edge' || e.kind === 'rim' || e.kind === 'log' ? null : this.hole.obstacles[e.target]!
    const o = thing ? ground(this.view, thing) : null
    this.things.set(e.kind + e.target, { at: this.now, gain: e.gain, side: o && o.x < g.x ? -1 : 1 })
    if (e.kind === 'rim') {
      this.rimAt = this.now
      this.label('Zu schnell!', this.hole.goal, '#ffd9a0')
    } else {
      this.kick = { at: this.now, gain: e.gain }
      this.hitAt = this.now
    }
    const n = Math.round(6 + e.gain * 16)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 7
      this.spray(g.x, g.y, Math.cos(a) * 80 * e.gain, Math.sin(a) * 80 * e.gain, 70 * e.gain + 15, 2.6)
    }
    if (e.kind === 'fir' && o && thing) {
      // The branches let go of their snow
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * 7, r = thing.r * (0.3 + Math.random() * 0.8)
        this.spray(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r * 0.8 + 3, Math.cos(a) * 16, Math.sin(a) * 12, 12, 4.4, undefined, 0.95)
        this.particles[this.particles.length - 1]!.z = 18 + Math.random() * thing.r * 2
      }
    }
    cues.hit(e)
  }

  private burst() {
    const g = ground(this.view, this.hole.goal)
    const ace = this.shot!.last && this.paths.length === 1
    for (let i = 0; i < (ace ? 150 : 60); i++) {
      const a = Math.random() * 7, v = 45 + Math.random() * (ace ? 110 : 60)
      this.spray(g.x + Math.cos(a) * 17, g.y + Math.sin(a) * 17, Math.cos(a) * v, Math.sin(a) * v, ace ? 120 : 80, i % 3 ? 2.6 : 2.2, i % 3 ? CONFETTI[i % CONFETTI.length] : undefined, 1.7)
    }
  }

  /** `still` draws the resting picture without any motion. */
  draw(still: boolean) {
    const c = this.canvas.getContext('2d')
    if (!c || !this.hole) return
    const v = this.view, { s, k } = v, t = still ? 0 : this.now
    const g = ground(this.view, this.sled)
    c.save()
    const kicked = still ? 0 : Math.exp(-(t - this.kick.at) * 13) * this.kick.gain
    if (kicked > 0.02) c.translate(Math.sin(t * 90) * kicked * 3.2, Math.cos(t * 77) * kicked * 2.6)
    c.drawImage(this.base, 0, 0, v.width, v.height)
    if (!still) this.drawGlints(c, t)

    const cup = pixel(v, ground(v, this.hole.goal))
    const rim = t - this.rimAt
    if (!still && rim < 0.5) {
      c.beginPath()
      c.ellipse(cup.x, cup.y, (18 + rim * 26) * s, (18 + rim * 26) * s * k, 0, 0, 7)
      c.strokeStyle = `rgba(226,57,74,${1 - rim * 2})`
      c.lineWidth = 3 * s
      c.stroke()
    }
    const cheer = this.cheerFrom ? t - this.cheerFrom : -1
    const near = Math.hypot(this.sled.x - this.hole.goal.x, this.sled.y - this.hole.goal.y) < 62 && !!this.shot
    this.flagUp += ((near ? 1 : 0) - this.flagUp) * 0.16

    this.drawAim(c, t, still)

    // Upright things from far to near
    const list: { y: number; draw: () => void }[] = []
    const swing = (hit: Hit | undefined, speed: number, fade: number) => {
      if (!hit || still) return 0
      const e = t - hit.at
      return Math.sin(e * speed) * Math.exp(-e * fade) * hit.gain * hit.side
    }
    this.hole.obstacles.forEach((o, i) => {
      const q = ground(v, o), p = pixel(v, q), hit = this.things.get(o.kind + i)
      list.push({
        y: q.y,
        draw: () => {
          const age = hit ? (still ? 9 : t - hit.at) : 0
          // Tall things turn see-through while the sled is behind them.
          const behind = o.kind !== 'bell' && cheer < 0
            ? Math.min(1, (o.r + 9 - Math.abs(g.x - q.x)) / 8, (q.y - g.y) / 8, (o.r * 2.7 + 6 - (q.y - g.y)) / 8) : 0
          c.globalAlpha = 1 - 0.55 * clamp01(behind)
          if (o.kind === 'fir') drawFir(c, p.x, p.y, o.r * s, k, hit ? Math.max(0.12, 1 - age * 2.4) : 1, swing(hit, 21, 3.4) * 0.5)
          else if (o.kind === 'snowman') drawSnowman(c, p.x, p.y, o.r * s * 0.95, k, swing(hit, 12, 2.4) * 0.34, still ? 0 : Math.abs(swing(hit, 9, 3)))
          else drawBell(c, p.x, p.y, o.r * s, k, swing(hit, 19, 2) * 0.6, hit && !still ? Math.max(0, 1 - age * 1.7) : 0)
          c.globalAlpha = 1
        },
      })
    })
    this.hole.walls.forEach((w, i) => {
      const a = ground(v, w.a), b = ground(v, w.b), hit = this.things.get('log' + i)
      const dx = b.x - a.x, dy = b.y - a.y
      const at = clamp01(((g.x - a.x) * dx + (g.y - a.y) * dy) / (dx * dx + dy * dy))
      const jolt = swing(hit, 60, 9) * 2.6 * s
      // Ends that run into the bank stop a little short of it, so they do not poke out on the other side.
      const inset = 7 / Math.hypot(dx, dy)
      const end = (p: Point, w0: Point, dir: number) => {
        const f = w0.x <= 0 || w0.x >= courseWidth ? inset * dir : 0
        const q = pixel(v, { x: p.x + dx * f, y: p.y + dy * f })
        return { x: q.x + jolt * 0.4, y: q.y + jolt }
      }
      list.push({ y: a.y + dy * at, draw: () => drawLog(c, end(a, w.a, 1), end(b, w.b, -1), w.r * s, hit ? (still ? 0.5 : Math.max(0.5, 1 - (t - hit.at) * 2)) : 1) })
    })
    list.push({
      y: ground(v, this.hole.goal).y - 1,
      draw: () => {
        if (cheer < 0) drawFlag(c, cup.x, cup.y - this.flagUp * 30 * s, s, t, this.flagUp)
      },
    })
    list.push({ y: g.y, draw: () => (cheer >= 0 ? this.drawCheer(c, cup, t, cheer) : this.drawRider(c, g, t, still)) })
    list.sort((a, b) => a.y - b.y).forEach(o => o.draw())

    for (const p of this.particles) {
      const q = pixel(v, p, p.z), fade = 1 - (p.age / p.life) ** 2
      c.globalAlpha = p.color ? clamp01(fade * 1.6) : 1
      if (p.color) {
        c.save()
        c.translate(q.x, q.y)
        c.rotate(p.age * 7 + p.size * 9)
        if (p.size > 2.3) sparkle(c, 0, 0, p.size * 1.7 * s, p.color)
        else {
          c.fillStyle = p.color
          c.fillRect(-p.size * s, -p.size * s * 0.5, p.size * 2 * s, p.size * s)
        }
        c.restore()
      } else {
        // Snow melts away instead of fading, so the flakes never look like bubbles.
        const r = p.size * s * Math.sqrt(Math.max(0, fade))
        c.fillStyle = '#a9cbe2'
        c.beginPath()
        c.arc(q.x + r * 0.2, q.y + r * 0.3, r, 0, 7)
        c.fill()
        c.fillStyle = '#fff'
        c.beginPath()
        c.arc(q.x, q.y, r, 0, 7)
        c.fill()
      }
    }
    c.globalAlpha = 1

    // Near bank: only its strip of the layer
    const y = Math.max(0, frontTop(v)), dpr = this.front.width / v.width
    c.drawImage(this.front, 0, y * dpr, this.front.width, this.front.height - y * dpr, 0, y, v.width, v.height - y)
    this.drawStrength(c)
    c.restore()
    if (!still) {
      this.drawSnowfall(c, t)
      this.drawLabels(c, t)
      this.drawWipe(c, t)
    }
  }

  private drawRider(c: CanvasRenderingContext2D, g: Point, t: number, still: boolean) {
    const v = this.view
    let { x, y } = g
    let z = 0, squash = 0
    const s = this.shot
    if (this.pull) {
      const d = this.seen(this.pull), stretch = STRETCH * Math.min(1, d.n / maxPull)
      const quiver = d.n > maxPull * 0.85 ? Math.sin(t * 60) * 0.5 : 0
      x += d.x * stretch + d.y * quiver
      y += d.y * stretch - d.x * quiver
      squash = 0.5 * Math.min(1, d.n / maxPull)
    } else if (s && !still) {
      // The band hands the sled over within the first tenth of a second.
      const q = clamp01(1 - (t - s.start / 1000) / 0.1) ** 2
      x += s.offset.x * q
      y += s.offset.y * q
    }
    if (!still) {
      const hop = (t - this.rimAt) / 0.38
      if (hop > 0 && hop < 1) z = Math.sin(hop * Math.PI) * 11
      squash += Math.exp(-(t - this.hitAt) * 11) * 0.9
    }
    const p = pixel(v, { x, y })
    drawSled(c, p.x, p.y, v.s, v.k, t, { heading: this.heading, z, squash: Math.min(1, squash), lean: this.lean })
  }

  /** Drop into the cup, then the rider pops up with the flag. */
  private drawCheer(c: CanvasRenderingContext2D, cup: Point, t: number, e: number) {
    const v = this.view, { s, k } = v
    c.save()
    clipCup(c, cup.x, cup.y, s, k)
    if (e < 0.42) drawSled(c, cup.x, cup.y, s * (1 - e * 0.35), k, t, { heading: this.heading, z: 5 * Math.sin(Math.min(1, e / 0.12) * Math.PI) - 420 * Math.max(0, e - 0.08) ** 2 })
    else {
      const q = e - 0.42
      const z = -5 - 46 * Math.exp(-q * 9) * Math.cos(q * 15)
      drawFlag(c, cup.x + 16 * s, cup.y - (z + 9) * 0.75 * s, s, t, 1)
      drawSled(c, cup.x, cup.y, s * 1.12, k, t, { heading: Math.PI / 2, z, cheer: 1, riderOnly: true, lean: Math.sin(t * 9) * 0.5 })
    }
    c.restore()
  }

  private drawAim(c: CanvasRenderingContext2D, t: number, still: boolean) {
    const v = this.view, { s, k } = v
    const since = this.released ? t - this.released.at : 9
    const pull = this.pull ?? (since < 0.3 && this.released && !still ? this.released.pull : null)
    if (!pull) {
      if (this.demo && !this.shot && !this.cheerFrom && !still) this.drawDemo(c, t)
      return
    }
    const d = this.seen(pull), power = Math.min(1, d.n / maxPull)
    const o = ground(v, this.pull ? this.sled : this.released!.from)
    c.globalAlpha = this.pull ? 1 : 1 - since / 0.3
    const color = heat(power)
    if (this.pull) {
      this.guide.forEach((q, i) => {
        const a = pixel(v, ground(v, q)), r = (3.4 - i * 0.28) * s
        c.beginPath()
        c.ellipse(a.x, a.y, r + 1.3 * s, (r + 1.3 * s) * k, 0, 0, 7)
        c.fillStyle = '#fff'
        c.fill()
        c.beginPath()
        c.ellipse(a.x, a.y, r, r * k, 0, 0, 7)
        c.fillStyle = '#12618a'
        c.fill()
      })
    }
    // Slingshot: two candy posts, the band runs behind the sled
    const snap = this.pull ? STRETCH * power + 20 : Math.cos(since * 60) * 16 * Math.exp(-since * 12)
    const posts = [-1, 1].map(side => pixel(v, { x: o.x - d.x * 5 - d.y * 23 * side, y: o.y - d.y * 5 + d.x * 23 * side }))
    const hold = [-1, 1].map(side => pixel(v, { x: o.x + d.x * snap - d.y * 8 * side, y: o.y + d.y * snap + d.x * 8 * side }, 4))
    for (const [w, col] of [[5.4 - power * 1.4, '#5d1226'], [3.2 - power, color]] as const) {
      c.beginPath()
      c.moveTo(posts[0]!.x, posts[0]!.y - 11 * s)
      c.lineTo(hold[0]!.x, hold[0]!.y)
      c.lineTo(hold[1]!.x, hold[1]!.y)
      c.lineTo(posts[1]!.x, posts[1]!.y - 11 * s)
      c.strokeStyle = col
      c.lineWidth = w * s
      c.lineJoin = c.lineCap = 'round'
      c.stroke()
    }
    for (const p of posts) drawPost(c, p.x, p.y, s)
    c.globalAlpha = 1
  }

  /** Strength: an arc on the snow behind the sled that fills up. */
  private drawStrength(c: CanvasRenderingContext2D) {
    if (!this.pull) return
    const v = this.view, { s, k } = v
    const d = this.seen(this.pull), power = Math.min(1, d.n / maxPull), color = heat(power)
    const p = pixel(v, ground(v, this.sled)), back = Math.atan2(d.y, d.x)
    const arc = (from: number, to: number, w: number, col: string) => {
      c.beginPath()
      c.ellipse(p.x, p.y, 57 * s, 57 * s * k, 0, from, to)
      c.strokeStyle = col
      c.lineWidth = w * s
      c.lineCap = 'round'
      c.stroke()
    }
    arc(back - 0.8, back + 0.8, 7, 'rgba(18,52,84,.55)')
    arc(back - 0.8 * power, back + 0.8 * power, 4.4, color)
    for (let i = 1; i < 4; i++) {
      const a = back - 0.8 + (1.6 * i) / 4
      c.beginPath()
      c.moveTo(p.x + Math.cos(a) * 54.5 * s, p.y + Math.sin(a) * 54.5 * s * k)
      c.lineTo(p.x + Math.cos(a) * 59.5 * s, p.y + Math.sin(a) * 59.5 * s * k)
      c.strokeStyle = 'rgba(255,255,255,.8)'
      c.lineWidth = 0.9 * s
      c.stroke()
    }
  }

  /** First pull of the game: a finger shows the movement. */
  private drawDemo(c: CanvasRenderingContext2D, t: number) {
    const v = this.view, { s } = v
    const e = (t % 2.1) / 2.1, q = clamp01((e - 0.12) / 0.5)
    const slide = q * q * (3 - 2 * q) * 32
    const o = ground(v, this.sled), up = upCourse(v)
    const at = (d: number) => pixel(v, { x: o.x - Math.cos(up) * d, y: o.y - Math.sin(up) * d })
    const a = at(20), b = at(20 + slide)
    c.globalAlpha = clamp01(e * 9) * clamp01((0.86 - e) * 9)
    c.beginPath()
    c.moveTo(a.x, a.y)
    c.lineTo(b.x, b.y)
    c.strokeStyle = 'rgba(18,97,138,.55)'
    c.lineWidth = 7 * s
    c.lineCap = 'round'
    c.stroke()
    const r = Math.max(9, 8 * s)
    c.beginPath()
    c.arc(b.x, b.y, r, 0, 7)
    c.fillStyle = 'rgba(255,246,216,.95)'
    c.fill()
    c.strokeStyle = '#12618a'
    c.lineWidth = r * 0.22
    c.stroke()
    c.globalAlpha = 1
  }

  private drawGlints(c: CanvasRenderingContext2D, t: number) {
    const v = this.view, { s, k } = v
    for (const patch of this.hole.ice) {
      // A gleam wanders across the ice every few seconds.
      const e = (t % 4.5) / 1.3
      if (e > 1) break
      const p = pixel(v, ground(v, patch)), r = patch.r * s
      c.save()
      c.beginPath()
      c.ellipse(p.x, p.y, r, r * k, 0, 0, 7)
      c.clip()
      c.translate(p.x + (e * 3.4 - 1.7) * r, p.y)
      c.transform(1, 0, -0.55, 1, 0, 0)
      c.fillStyle = 'rgba(255,255,255,.4)'
      c.fillRect(-r * 0.16, -r, r * 0.32, 2 * r)
      c.fillRect(r * 0.26, -r, r * 0.08, 2 * r)
      c.restore()
    }
    this.glints.forEach((g, i) => {
      const w = Math.sin(t * (1.1 + (i % 5) * 0.23) + i * 2.4)
      if (w < 0.55) return
      const p = pixel(v, ground(v, g))
      sparkle(c, p.x, p.y, (w - 0.55) * 10 * s, i % 2 ? '#ffffff' : '#f4feff')
    })
  }

  private drawSnowfall(c: CanvasRenderingContext2D, t: number) {
    const v = this.view
    c.fillStyle = 'rgba(255,255,255,.62)'
    c.beginPath()
    const n = v.turned ? 46 : 26
    for (let i = 0; i < n; i++) {
      const speed = 16 + (i % 7) * 6
      const x = (i * 137.5 + Math.sin(t * 0.5 + i) * 18 + t * 6) % (v.width + 20) - 10
      const y = (i * 91.7 + t * speed) % (v.height + 20) - 10
      const r = 0.9 + (i % 4) * 0.45
      c.moveTo(x + r, y)
      c.arc(x, y, r, 0, 7)
    }
    c.fill()
  }

  private drawLabels(c: CanvasRenderingContext2D, t: number) {
    const v = this.view
    for (const l of this.labels) {
      const e = t - l.born, size = Math.max(l.size, l.size * v.s * 0.72)
      const pop = e < 0.16 ? 0.5 + (e / 0.16) * 0.65 : 1 + 0.15 * Math.exp(-(e - 0.16) * 12)
      const p = pixel(v, ground(v, l.at), 46 + 26 * (1 - Math.exp(-e * 3)))
      c.save()
      c.font = `800 ${size}px Georgia, serif`
      const half = c.measureText(l.text).width / 2 + 10
      c.translate(Math.max(half, Math.min(v.width - half, p.x)), Math.max(size + 58, p.y))
      c.scale(pop, pop)
      c.globalAlpha = clamp01((1.5 - e) * 4)
      c.textAlign = 'center'
      c.lineJoin = 'round'
      c.strokeStyle = '#7c1630'
      c.lineWidth = size * 0.26
      c.strokeText(l.text, 0, 0)
      c.fillStyle = l.color
      c.fillText(l.text, 0, 0)
      c.restore()
    }
  }

  private drawWipe(c: CanvasRenderingContext2D, t: number) {
    if (!this.wipe) return
    const { width: w, height: h } = this.view
    const e = (t - this.wipe.start) / 0.6
    // A drift of snow, wider than the screen, rushes through from left to right.
    const r = h / 9
    const left = -w * 1.35 - 3 * r + e * (2.7 * w + 6 * r), right = left + 1.35 * w + 3 * r
    for (const [grow, col] of [[r * 0.35, '#b5d5e8'], [0, '#f7fbff']] as const) {
      c.fillStyle = col
      c.beginPath()
      c.rect(left, 0, right - left, h)
      for (let i = 0; i < 9; i++) {
        const y = (i + 0.5) * r
        c.moveTo(right + r + grow, y)
        c.arc(right, y, r * (0.75 + 0.2 * Math.sin(i * 2.3)) + grow, 0, 7)
        c.moveTo(left + r + grow, y)
        c.arc(left, y, r * (0.75 + 0.2 * Math.cos(i * 1.7)) + grow, 0, 7)
      }
      c.fill('nonzero')
    }
  }
}
