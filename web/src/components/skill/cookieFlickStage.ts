/**
 * Moving picture of Plätzchen-Schnippen: cookies, mouse, flames, particles and aim pearls on top of
 * the still scene. Purely cosmetic; positions and points come from cookieFlick.ts.
 */
import { mulberry32 } from './contract'
import { score, sugarSpill, width, zones, type Cookie, type CookieEvent } from './cookieFlick'
import { dot, drawCookie, drawFlame, drawMouse, drawPaws, font, kindOf, oval, sparkle } from './cookieFlickArt'
import { candles, flatness, lay, project, quad, type View } from './cookieFlickScene'

type Ctx = CanvasRenderingContext2D

export interface Picture {
  cookies: readonly Cookie[]
  moving: boolean
  /** Start position of the next cookie, null when none is left or one is on its way. */
  launch: { x: number; y: number } | null
  /** Finger on the cookie. */
  held: boolean
  /** Direction (radians, 0 = straight ahead) and strength 0..1 of the current finger movement. */
  aim: { angle: number; power: number } | null
  /** Strength of the previous flick as orientation. */
  last: number | null
  /** Shows a newcomer how to flick. */
  demo: boolean
}

interface Particle {
  x: number; y: number; vx: number; vy: number
  size: number; life: number; age: number; colour: string; star: boolean
}
interface Popup { x: number; y: number; text: string; colour: string; born: number; big: boolean }

const clamp = (n: number, low = 0, high = 1) => Math.max(low, Math.min(high, n))
/** 0 → 1 with a little overshoot. */
const spring = (t: number) => t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(9 * t)

const pearls = 8

export class Stage {
  private random = mulberry32(7)
  private particles: Particle[] = []
  private popups: Popup[] = []
  private trail: { x: number; y: number; at: number }[] = []
  private motion: { x: number; y: number; angle: number; spin: number; speed: number }[] = []
  private badges: { points: number; at: number }[] = []
  private glow = zones.map(() => 0)
  private mouse = { x: 200, rise: 0, gasp: 0, joyUntil: 0, chewUntil: 0, holds: -1 }
  private lean = 0
  private power = 0
  private pearlAlpha = 0
  private angle = 0
  private kick = { x: 0, y: 0 }
  private zoom = 0
  private settledAt = 0
  private sprinkled = 0
  private time = 0

  constructor(private seed: number, private still: boolean) {}

  /** The flick itself: spin comes from its sideways part. */
  launched(cookie: number, vx: number, vy: number) {
    this.motion[cookie] = {
      x: Number.NaN, y: 0, angle: 0, speed: 0,
      spin: clamp(vx / Math.max(200, Math.abs(vy)), -1, 1) * 0.022 + (cookie % 2 ? -0.004 : 0.004),
    }
    this.trail = []
    this.kick.y = 3
  }

  /** Impact or fall at its moment. */
  hit(v: View, event: CookieEvent, cookies: readonly Cookie[]) {
    const p = project(v, event.x, event.y, 4)
    if (event.kind === 'fall') {
      this.mouse.holds = event.cookie
      this.mouse.joyUntil = this.time + 1300
      this.mouse.chewUntil = this.time + 4200
      this.burst(p.x, p.y, 12, ['#d98f44', '#a75a24', '#fff3d6'], 110, p.s)
      return
    }
    this.burst(p.x, p.y, Math.round(8 + event.gain * 16), ['#e2a057', '#a75a24', '#fff6e0', '#ffffff'], 60 + event.gain * 170, p.s)
    const c = cookies[event.cookie]
    if (c) {
      const reach = Math.hypot(event.x - c.x, event.y - c.y) || 1
      this.kick.x += (event.x - c.x) / reach * event.gain * 5
      this.kick.y += (event.y - c.y) / reach * event.gain * 5
    }
    // Glancing contact turns both cookies.
    for (const [i, m] of this.motion.entries()) {
      const near = cookies[i]
      if (m && near && Math.hypot(near.x - event.x, near.y - event.y) < 40)
        m.spin = clamp(-m.spin * 0.6 + (event.x - near.x) * (i % 2 ? 0.0011 : -0.0011), -0.05, 0.05)
    }
  }

  /** All cookies rest: show what each is worth now. */
  settled(v: View, cookies: readonly Cookie[], before: readonly number[], after: readonly number[]) {
    this.settledAt = this.time
    const shot = after.length - 1
    after.forEach((points, i) => {
      const c = cookies[i]!
      const old = before[i]
      if (old === points) return
      // Near the edge the points appear beside the cookie, so they never hide the mouse's reaction.
      const top = c.y < 120
      const side = (cookies[shot]!.x > width / 2 ? -1 : 1) * (i === shot ? 1 : -1)
      const at = project(v, c.x, Math.max(c.y, 0))
      const p = project(v, c.x + (top ? side * 76 : 0), top ? Math.max(c.y, -8) + 34 : c.y)
      const text = i === shot ? points ? `+${points}` : '0' : `${old} → ${points}`
      const colour = points === 5 ? '#ffd65a' : points > (old ?? 0) ? '#fff4d2' : '#ffb09c'
      this.popups.push({ x: p.x, y: p.y - 34 * p.s, text, colour, born: this.time + (i === shot ? 0 : 180), big: i === shot })
      if (i === shot && points === 5) {
        this.mouse.joyUntil = this.time + 1100
        this.burst(at.x, at.y, 34, ['#ffd65a', '#fff4d2', '#e0474c', '#4a9c74'], 250, p.s, true)
      } else if (i === shot && points) this.burst(at.x, at.y, 6 + points * 3, ['#ffd65a', '#fff4d2'], 120, p.s, true)
    })
  }

  private burst(x: number, y: number, count: number, colours: string[], speed: number, s: number, star = false) {
    if (this.still) return
    for (let i = 0; i < count && this.particles.length < 160; i++) {
      const a = this.random() * Math.PI * 2, v = speed * (0.3 + this.random() * 0.9) * s
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - speed * 0.45 * s,
        size: (star ? 5 : 1.6) * (0.6 + this.random()) * s, life: 0.45 + this.random() * (star ? 0.7 : 0.35), age: 0,
        colour: colours[i % colours.length]!, star,
      })
    }
  }

  /** CSS transform for both canvases: small knock and a slow lean-in while a cookie creeps to rest. */
  camera(): string {
    if (this.still) return ''
    return `translate(${this.kick.x.toFixed(2)}px, ${this.kick.y.toFixed(2)}px) scale(${(1 + this.zoom * 0.035).toFixed(4)})`
  }

  draw(ctx: Ctx, v: View, picture: Picture, now: number) {
    const dt = clamp((now - this.time) / 1000, 0, 0.05)
    this.time = now
    ctx.clearRect(0, 0, v.w, v.h)
    ctx.lineCap = ctx.lineJoin = 'round'
    const { cookies, moving } = picture
    this.follow(picture, dt)
    this.drawFlames(ctx, v, now)
    this.drawGlow(ctx, v, picture, dt)
    this.drawSugarGlints(ctx, v, now)

    // Behind the far edge: mouse and falling cookies sink away behind the candy stripes.
    ctx.save()
    const lip = project(v, 0, -9).y
    ctx.beginPath()
    ctx.rect(0, 0, v.w, lip)
    ctx.clip()
    this.drawMouseAt(ctx, v, picture, now)
    cookies.forEach((c, i) => { if (c.y < 0 && (c.fall ?? 0) >= 0.4 && c.fall! < 1) this.drawFalling(ctx, v, c, i) })
    ctx.restore()
    const paws = project(v, this.mouse.x, -7)
    ctx.save()
    ctx.translate(paws.x, paws.y)
    ctx.scale(paws.s, paws.s)
    if (!(this.mouse.holds >= 0 || now < this.mouse.joyUntil)) drawPaws(ctx)
    ctx.restore()

    this.drawTrail(ctx, v, now)
    const order = cookies.map((_, i) => i).sort((a, b) => cookies[a]!.y - cookies[b]!.y)
    for (const i of order) {
      const c = cookies[i]!
      if (c.y >= 0) this.drawResting(ctx, v, c, i, moving, now)
      else if ((c.fall ?? 0) < 0.4) this.drawFalling(ctx, v, c, i)
    }
    this.drawLaunch(ctx, v, picture, now, dt)
    this.drawBadges(ctx, v, picture, now)
    this.drawParticles(ctx, dt)
    this.drawPopups(ctx, v, now)
  }

  /** Spin, trail, sugar spray, camera and mouse follow the cookies between two pictures. */
  private follow({ cookies, moving }: Picture, dt: number) {
    const spill = sugarSpill(this.seed)
    cookies.forEach((c, i) => {
      const m = this.motion[i] ??= { x: c.x, y: c.y, angle: 0, spin: 0, speed: 0 }
      if (Number.isNaN(m.x)) { m.x = c.x; m.y = c.y }
      const way = Math.hypot(c.x - m.x, c.y - m.y)
      m.angle += way * m.spin
      if (way > 0.5 && !m.spin) m.spin = i % 2 ? 0.012 : -0.012
      m.speed = Math.hypot(c.vx, c.vy)
      m.x = c.x
      m.y = c.y
    })
    const shot = cookies.at(-1)
    const speed = shot ? Math.hypot(shot.vx, shot.vy) : 0
    if (moving && shot && shot.y >= 0 && speed > 20) {
      this.trail.push({ x: shot.x, y: shot.y, at: this.time })
      if (Math.hypot(shot.x - spill.x, shot.y - spill.y) < spill.radius && speed > 90 && this.time - this.sprinkled > 22 && this.view) {
        this.sprinkled = this.time
        const p = project(this.view, shot.x, shot.y + 14, 4)
        this.burst(p.x, p.y, 4, ['#ffffff', '#dcebf5'], 40 + speed * 0.13, p.s)
      }
    }
    while (this.trail[0] && this.time - this.trail[0].at > 420) this.trail.shift()

    const near = moving && shot && shot.y >= 0 && shot.y < 250
    const target = near ? clamp(1 - speed / 330) : 0
    this.zoom += (target - this.zoom) * Math.min(1, dt * (target ? 3 : 5))
    const calm = Math.exp(-dt * 16)
    this.kick.x *= calm
    this.kick.y *= calm

    const danger = moving && shot && shot.y >= 0 && shot.y < 110 ? clamp((110 - shot.y) / 90) : 0
    this.mouse.gasp += (danger - this.mouse.gasp) * Math.min(1, dt * 10)
    const eaten = this.mouse.holds >= 0 ? cookies[this.mouse.holds] : undefined
    const goal = moving && shot && speed > 0 ? shot.x : eaten && this.time < this.mouse.chewUntil ? eaten.x : this.mouse.x
    const step = clamp(clamp(goal, 40, width - 40) - this.mouse.x, -420 * dt, 420 * dt)
    this.mouse.x += this.still ? 0 : step * 0.7
    // A new flick: the mouse finishes its snack.
    if (moving && this.mouse.holds >= 0 && this.mouse.holds < cookies.length - 1 && cookies[cookies.length - 1]!.y > 300) this.mouse.holds = -1
  }

  private view: View | null = null
  resized(v: View) {
    this.view = v
    this.particles = []
    this.popups = []
  }

  private drawFlames(ctx: Ctx, v: View, now: number) {
    for (const [i, c] of candles(v).entries()) {
      const t = this.still ? 0 : now / 1000 + i * 2.1
      const flicker = Math.sin(t * 9) * 0.5 + Math.sin(t * 14.3) * 0.3 + Math.sin(t * 3.1) * 0.4
      const r = (v.wide ? 170 : 105) * c.s * (1 + flicker * 0.05)
      const halo = ctx.createRadialGradient(c.px, c.py - 10 * c.s, 0, c.px, c.py, r)
      halo.addColorStop(0, '#ffd98acc')
      halo.addColorStop(0.16, '#ffb75452')
      halo.addColorStop(1, '#ff9a3000')
      ctx.fillStyle = halo
      ctx.fillRect(c.px - r, c.py - r, r * 2, r * 2)
      ctx.save()
      ctx.translate(c.px, c.py + 2 * c.s)
      ctx.scale(c.s, c.s)
      drawFlame(ctx, flicker)
      ctx.restore()
    }
  }

  /** The zone under a sliding cookie lights up, stronger the slower it gets. */
  private drawGlow(ctx: Ctx, v: View, { cookies, moving }: Picture, dt: number) {
    const live = zones.map(() => 0)
    if (moving)
      for (const c of cookies) {
        const speed = Math.hypot(c.vx, c.vy)
        const i = c.y < 0 || !speed ? -1 : zones.findIndex(z => c.y < z.end)
        if (i >= 0) live[i] = Math.max(live[i]!, clamp(1.15 - speed / 520, 0.15))
      }
    zones.forEach((zone, i) => {
      const g = this.glow[i]! + (live[i]! - this.glow[i]!) * Math.min(1, dt * (live[i]! ? 14 : 3))
      this.glow[i] = g
      if (g < 0.02) return
      const top = zones[i - 1]?.end ?? 0
      quad(ctx, v, 0, top + 2, width, zone.end - 3)
      ctx.fillStyle = `rgba(255,214,110,${0.24 * g})`
      ctx.fill()
      ctx.strokeStyle = `rgba(255,240,190,${0.95 * g})`
      ctx.lineWidth = 3.4 * v.unit
      ctx.stroke()
    })
  }

  private drawSugarGlints(ctx: Ctx, v: View, now: number) {
    if (this.still) return
    const spill = sugarSpill(this.seed)
    for (let i = 0; i < 5; i++) {
      const phase = (now / 1900 + i / 5) % 1
      const a = i * 2.4 + Math.floor(now / 1900 + i / 5) * 1.7, d = 12 + (i * 13) % 30
      const p = project(v, spill.x + Math.cos(a) * d, spill.y + Math.sin(a) * d)
      ctx.globalAlpha = Math.sin(phase * Math.PI)
      sparkle(ctx, p.x, p.y, 7 * p.s * Math.sin(phase * Math.PI), '#7fb4d8')
    }
    ctx.globalAlpha = 1
  }

  private drawMouseAt(ctx: Ctx, v: View, { cookies, moving, launch }: Picture, now: number) {
    const m = this.mouse
    const p = project(v, m.x, -20)
    const shot = cookies.at(-1)
    const look = moving && shot ? shot : launch ?? { x: 200, y: 300 }
    const joy = now < m.joyUntil ? 0.5 + 0.5 * Math.abs(Math.sin(now / 95)) : 0
    const holds = m.holds >= 0 && (cookies[m.holds]?.fall ?? 0) >= 0.85
    const chew = holds && now < m.chewUntil ? Math.abs(Math.sin(now / 90)) : 0
    // Up on its toes to show the catch
    m.rise += ((holds ? 1 : 0) - m.rise) * (this.still ? 1 : 0.15)
    ctx.save()
    ctx.translate(p.x, p.y + ((this.still ? 0 : Math.sin(now / 700) * 0.8) - this.mouse.rise * 13) * p.s)
    ctx.scale(p.s, p.s)
    drawMouse(ctx, {
      lookX: clamp((look.x - m.x) / 90, -1, 1), lookY: clamp(look.y / 200, 0.2, 1),
      gasp: m.gasp, joy: this.still ? 0 : joy, chew: this.still ? 0 : chew, blink: !this.still && now % 3700 < 130,
      holds: holds ? kindOf(m.holds) : undefined,
    })
    ctx.restore()
  }

  private shadow(ctx: Ctx, v: View, x: number, y: number, lift: number) {
    const p = project(v, x, y)
    const r = (31 + lift * 0.35) * p.s
    ctx.globalAlpha = 0.42 - lift * 0.008
    oval(ctx, p.x - (3 + lift * 0.5) * p.s, p.y + (9 + lift * 0.35) * p.s, r, r * flatness(v, p.s) * 0.96, '#3a1206')
    ctx.globalAlpha = 1
  }

  private drawResting(ctx: Ctx, v: View, c: Cookie, i: number, moving: boolean, now: number) {
    const m = this.motion[i]!
    const p = project(v, c.x, c.y)
    let flat = flatness(v, p.s), rise = 0
    const since = (now - this.settledAt) / 1000
    // Hanging over the edge: rock for a moment.
    if (!moving && !this.still && c.y < 17 && since < 1.3) {
      const rock = Math.sin(since * 17) * (1 - since / 1.3)
      flat *= 1 - 0.12 * Math.abs(rock)
      rise = rock * 2.4
    }
    this.shadow(ctx, v, c.x, c.y, 0)
    ctx.save()
    ctx.translate(p.x, p.y - rise * p.s)
    drawCookie(ctx, kindOf(i), { scale: p.s, flat, angle: m.angle })
    ctx.restore()
  }

  /** First tips over the edge, then drops behind it. */
  private drawFalling(ctx: Ctx, v: View, c: Cookie, i: number) {
    const f = c.fall ?? 0
    const tip = clamp(f / 0.4), drop = clamp((f - 0.4) / 0.6)
    const p = project(v, c.x, -4 - tip * 22, tip * 5)
    ctx.save()
    ctx.translate(p.x + Math.sin(f * 14) * 2.5 * p.s, p.y + drop * drop * 62 * p.s)
    ctx.rotate(Math.sin(f * 9) * 0.12)
    drawCookie(ctx, kindOf(i), {
      scale: p.s * (1 - drop * 0.12), flat: 0.93 - 0.6 * tip + drop * 0.25, angle: this.motion[i]?.angle ?? 0,
    })
    ctx.restore()
  }

  /** Track in the flour behind the flicked cookie. */
  private drawTrail(ctx: Ctx, v: View, now: number) {
    if (this.still) return
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1]!, b = this.trail[i]!
      const age = (now - b.at) / 420
      if (age >= 1) continue
      const p = project(v, a.x, a.y), q = project(v, b.x, b.y)
      ctx.strokeStyle = `rgba(255,248,228,${0.3 * (1 - age)})`
      ctx.lineWidth = 50 * (1 - age * 0.55) * q.s
      ctx.lineCap = 'butt'
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(q.x, q.y)
      ctx.stroke()
    }
    ctx.lineCap = 'round'
  }

  private drawLaunch(ctx: Ctx, v: View, { launch, held, aim, last, cookies, demo }: Picture, now: number, dt: number) {
    const ease = this.still ? 1 : Math.min(1, dt * 22)
    if (aim) {
      this.angle += (aim.angle - this.angle) * ease
      this.power += (aim.power - this.power) * ease
    } else if (launch) {
      this.angle += -this.angle * Math.min(1, ease * 0.5)
      this.power = 0
    }
    // The released arrow stays visible for a moment.
    this.pearlAlpha += ((launch ? 1 : 0) - this.pearlAlpha) * (this.still ? 1 : Math.min(1, dt * (launch ? 8 : 2.6)))
    this.lean += ((held ? 1 : 0) - this.lean) * ease
    const from = launch ?? this.from
    this.from = from
    if (this.pearlAlpha > 0.03) {
      ctx.globalAlpha = this.pearlAlpha
      for (let i = 0; i < pearls; i++) {
        const d = 50 + i * 13
        const p = project(v, from.x + Math.sin(this.angle) * d, from.y - Math.cos(this.angle) * d, 2)
        const lit = clamp(this.power * pearls - i + (this.power > 0 ? 0.35 : 0))
        const wave = launch && !held && !this.still ? clamp(1 - Math.abs(((now / 190) % (pearls + 5)) - i) / 1.6) : 0
        const r = (3.5 + i * 0.32 + lit * 1.6 + wave * 1.1) * p.s
        dot(ctx, p.x - p.s, p.y + 2.2 * p.s, r + 0.8 * p.s, '#54200c80')
        dot(ctx, p.x, p.y, r, lit > 0.3 ? ['#ffe27a', '#ffc94a', '#ff9d3c', '#ee3f3f'][Math.min(3, Math.floor(i / 2))]! : wave > 0.3 ? '#fff' : '#f7e3bd')
        dot(ctx, p.x + r * 0.28, p.y - r * 0.32, r * 0.3, '#fffffff0')
      }
      if (last !== null && launch) {
        const d = 50 + clamp(last * pearls - 0.5, 0, pearls - 1) * 13
        const p = project(v, from.x + Math.cos(this.angle) * 13 + Math.sin(this.angle) * d, from.y - Math.cos(this.angle) * d, 2)
        ctx.fillStyle = '#8f2430'
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x + 9 * p.s, p.y - 6 * p.s)
        ctx.lineTo(p.x + 9 * p.s, p.y + 6 * p.s)
        ctx.fill()
        ctx.font = `800 ${Math.max(11, 13 * p.s)}px ${font}`
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.lineWidth = 3 * p.s
        ctx.strokeStyle = '#fff3d6e0'
        ctx.strokeText('zuletzt', p.x + 13 * p.s, p.y)
        ctx.fillText('zuletzt', p.x + 13 * p.s, p.y)
      }
      ctx.globalAlpha = 1
    }
    if (!launch) return
    const beat = this.still || held ? 0 : (Math.sin(now / 330) + 1) / 2
    lay(ctx, v, launch.x, launch.y, c => {
      c.strokeStyle = `rgba(255,250,232,${0.65 + beat * 0.3})`
      c.lineWidth = 4
      c.setLineDash([0.1, 8.05])
      c.beginPath()
      c.arc(0, 0, 41 + beat * 2, 0, Math.PI * 2)
      c.stroke()
      c.setLineDash([])
    })
    const lift = 3 + this.lean * 11
    const x = launch.x + Math.sin(this.angle) * this.lean * 7, y = launch.y - Math.cos(this.angle) * this.lean * 7 * (aim ? 1 : 0)
    this.shadow(ctx, v, x, y, lift)
    const p = project(v, x, y, lift)
    ctx.save()
    ctx.translate(p.x, p.y)
    drawCookie(ctx, kindOf(cookies.length), { scale: p.s * (1 + this.lean * 0.07), flat: flatness(v, p.s) })
    ctx.restore()
    // First use: a fingertip shows the movement.
    if (demo && !cookies.length && !held && !this.still) {
      const t = (now / 1800) % 1
      if (t < 0.6) {
        const go = clamp((t - 0.12) / 0.38)
        const f = project(v, launch.x, launch.y - go * go * 120, 4)
        ctx.globalAlpha = Math.sin(clamp(t / 0.6) * Math.PI) * 0.85
        dot(ctx, f.x, f.y, 15 * f.s, '#ffffff80')
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 2.5 * f.s
        ctx.stroke()
        ctx.globalAlpha = 1
      }
    }
  }
  private from = { x: 200, y: 478 }

  /** Little price tags; they flip while a cookie is pushed into another zone. */
  private drawBadges(ctx: Ctx, v: View, { cookies, moving }: Picture, now: number) {
    const live = score(cookies as Cookie[]).attempts
    const count = moving ? cookies.length - 1 : cookies.length
    for (let i = 0; i < count; i++) {
      const c = cookies[i]!, points = live[i]!
      const badge = this.badges[i]
      if (!badge || badge.points !== points) this.badges[i] = { points, at: now }
      if (c.y < 0) continue
      const pop = this.still ? 1 : spring((now - this.badges[i]!.at) / 450)
      const p = project(v, Math.min(c.x + 23, width - 6), c.y + 18, 6)
      const r = Math.max(11, 12.5 * p.s) * pop
      if (r < 1) continue
      oval(ctx, p.x - 1, p.y + 2.5, r + 1, r + 1, '#3a120680')
      dot(ctx, p.x, p.y, r, '#fff5da')
      dot(ctx, p.x, p.y, r * 0.84, { 5: '#b3202f', 3: '#14604a', 2: '#b0621f', 1: '#8a5a30' }[points] ?? '#66707c')
      ctx.fillStyle = '#fffaec'
      ctx.font = `900 ${r * 1.3}px ${font}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(points), p.x, p.y + r * 0.08)
    }
  }

  private drawParticles(ctx: Ctx, dt: number) {
    this.particles = this.particles.filter(p => (p.age += dt) < p.life)
    for (const p of this.particles) {
      p.vy += 420 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      ctx.globalAlpha = clamp((1 - p.age / p.life) * 2)
      if (p.star) sparkle(ctx, p.x, p.y, p.size, p.colour)
      else dot(ctx, p.x, p.y, p.size, p.colour)
    }
    ctx.globalAlpha = 1
  }

  private drawPopups(ctx: Ctx, v: View, now: number) {
    this.popups = this.popups.filter(p => now - p.born < 1500)
    for (const p of this.popups) {
      const t = (now - p.born) / 1500
      if (t < 0) continue
      const size = (p.big ? 46 : 32) * Math.min(v.unit, 1.6) * (this.still ? 1 : Math.max(0.01, spring(t * 4)))
      ctx.globalAlpha = clamp((1 - t) * 3.5)
      ctx.font = `900 ${size}px ${font}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const half = ctx.measureText(p.text).width / 2 + 8
      const x = clamp(p.x, half, v.w - half), y = Math.max(size * 0.7, p.y - (this.still ? 0 : t * 26 * v.unit))
      ctx.lineWidth = size * 0.22
      ctx.strokeStyle = '#3d0f16'
      ctx.strokeText(p.text, x, y)
      ctx.fillStyle = p.colour
      ctx.fillText(p.text, x, y)
    }
    ctx.globalAlpha = 1
  }
}

