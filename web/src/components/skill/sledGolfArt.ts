/**
 * Drawings of the sled golf scene (canvas 2D). Everything here works in CSS pixels; `u` is the number
 * of pixels per course unit. Light comes from the upper left, shadows fall to the lower right.
 */
import { mulberry32 } from './contract'
import { courseHeight, inside, type Course, type Point } from './sledGolf'
import { bank, ground, pixel, type View } from './sledGolfView'

type Ctx = CanvasRenderingContext2D
const TAU = Math.PI * 2
const shade = 'rgba(38, 84, 128, .3)'

function oval(c: Ctx, x: number, y: number, rx: number, ry: number, fill?: string | CanvasGradient) {
  c.beginPath()
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, TAU)
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
}
function line(c: Ctx, pts: readonly Point[], color: string, width: number) {
  c.beginPath()
  pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)))
  c.strokeStyle = color
  c.lineWidth = width
  c.lineCap = c.lineJoin = 'round'
  c.stroke()
}
function ramp(c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: string[]) {
  const g = c.createLinearGradient(x0, y0, x1, y1)
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s))
  return g
}
function glow(c: Ctx, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'))
  c.fillStyle = g
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
}
export function sparkle(c: Ctx, x: number, y: number, r: number, color = '#fff') {
  c.beginPath()
  for (let i = 0; i < 8; i++) {
    const d = i % 2 ? r * 0.2 : r
    c.lineTo(x + Math.sin((i * TAU) / 8) * d, y - Math.cos((i * TAU) / 8) * d)
  }
  c.fillStyle = color
  c.fill()
}

/* ---------------------------------- obstacles ---------------------------------- */

/** `r` is the solid footprint in px, `snow` 1…0 what still lies on the branches, `lean` sways the top. */
export function drawFir(c: Ctx, x: number, y: number, r: number, k: number, snow = 1, lean = 0, night = false) {
  oval(c, x + r * 0.45, y + r * 0.25, r * 1.25, r * 0.85 * k, night ? 'rgba(6,24,48,.38)' : shade)
  c.save()
  c.translate(x, y)
  c.fillStyle = '#5b3226'
  c.fillRect(-r * 0.16, -r * 0.1, r * 0.32, r * 0.72)
  const green = night ? ['#1f6a6b', '#0d4350', '#082c3e'] : ['#2fa287', '#0f7566', '#07494f']
  const white = night ? ['#cfe6f2', '#7fa9c6'] : ['#ffffff', '#b8d8ea']
  for (let i = 0; i < 4; i++) {
    const w = r * [1.12, 0.94, 0.72, 0.48][i]!
    const base = r * [0.42, -0.28, -0.92, -1.48][i]!
    const tip = base - r * [1.3, 1.2, 1.08, 0.98][i]!
    const dx = lean * r * (0.1 + i * 0.17)
    c.save()
    c.translate(dx, 0)
    // Shadow below each skirt gives the tree its depth.
    c.beginPath()
    c.moveTo(0, tip)
    c.quadraticCurveTo(w * 0.35, base - r * 0.35, w, base)
    for (let j = 0; j < 4; j++) c.quadraticCurveTo(w * (0.75 - j * 0.5), base + r * (0.3 - (j % 3 ? 0 : 0.1)), w * (0.5 - j * 0.5), base + r * (j === 3 ? 0 : 0.08))
    c.quadraticCurveTo(-w * 0.35, base - r * 0.35, 0, tip)
    c.fillStyle = ramp(c, -w, 0, w, 0, green)
    c.fill()
    if (snow > 0.03) {
      const h = (base - tip) * (0.3 + 0.42 * snow)
      const e = w * (h / (base - tip)) * (0.72 + 0.12 * snow)
      c.beginPath()
      c.moveTo(0, tip - r * 0.05)
      c.quadraticCurveTo(e * 0.3, tip + h * 0.6, e, tip + h)
      c.quadraticCurveTo(e * 0.72, tip + h * 1.22, e * 0.42, tip + h * 0.94)
      c.quadraticCurveTo(e * 0.1, tip + h * 1.32, -e * 0.24, tip + h * 0.95)
      c.quadraticCurveTo(-e * 0.7, tip + h * 1.24, -e, tip + h)
      c.quadraticCurveTo(-e * 0.3, tip + h * 0.6, 0, tip - r * 0.05)
      c.fillStyle = ramp(c, -e, 0, e, 0, [white[0]!, white[0]!, white[1]!])
      c.fill()
    }
    if (!night) {
      oval(c, -w * 0.55, base - r * 0.02, r * 0.09, r * 0.09, '#ffc94f')
      oval(c, w * 0.42, base + r * 0.07, r * 0.09, r * 0.09, '#e2394a')
    }
    c.restore()
  }
  if (!night) sparkle(c, lean * r * 0.65, -r * 2.5, r * 0.32, '#ffd76a')
  c.restore()
}

export function drawSnowman(c: Ctx, x: number, y: number, r: number, k: number, tilt = 0, hop = 0) {
  oval(c, x + r * 0.5, y + r * 0.25, r * 1.3, r * 0.85 * k, shade)
  c.save()
  c.translate(x, y + r * 0.35)
  c.rotate(tilt)
  const ball = (cy: number, br: number) => {
    const g = c.createRadialGradient(-br * 0.4, cy - br * 0.5, br * 0.1, 0, cy, br * 1.05)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.6, '#eef7fc')
    g.addColorStop(1, '#a5c8df')
    oval(c, 0, cy, br, br * 0.95, g)
  }
  ball(-r * 0.5, r)
  const arm = (d: number) => {
    line(c, [{ x: d * r * 0.55, y: -r * 1.5 }, { x: d * r * 1.35, y: -r * (2 + hop * 0.5) }], '#6b3a26', r * 0.12)
    line(c, [{ x: d * r * 1.1, y: -r * (1.83 + hop * 0.34) }, { x: d * r * 1.12, y: -r * (2.15 + hop * 0.5) }], '#6b3a26', r * 0.09)
  }
  arm(-1)
  arm(1)
  ball(-r * 1.5, r * 0.72)
  for (const by of [-1.55, -1.2]) oval(c, 0, by * r, r * 0.08, r * 0.08, '#1c3148')
  ball(-r * 2.28, r * 0.54)
  // Scarf
  c.fillStyle = '#b3203a'
  c.beginPath()
  c.moveTo(-r * 0.52, -r * 2.02)
  c.quadraticCurveTo(0, -r * 1.72, r * 0.52, -r * 2.02)
  c.lineTo(r * 0.5, -r * 1.82)
  c.lineTo(r * 0.56, -r * 1.2)
  c.lineTo(r * 0.28, -r * 1.16)
  c.lineTo(r * 0.24, -r * 1.68)
  c.quadraticCurveTo(-r * 0.2, -r * 1.6, -r * 0.52, -r * 1.82)
  c.fill()
  line(c, [{ x: r * 0.3, y: -r * 1.32 }, { x: r * 0.54, y: -r * 1.35 }], '#ffd76a', r * 0.07)
  oval(c, -r * 0.18, -r * 2.38, r * 0.07, r * 0.09, '#1c3148')
  oval(c, r * 0.18, -r * 2.38, r * 0.07, r * 0.09, '#1c3148')
  c.fillStyle = '#f68a2c'
  c.beginPath()
  c.moveTo(-r * 0.05, -r * 2.3)
  c.lineTo(-r * 0.42, -r * 2.16)
  c.lineTo(0, -r * 2.16)
  c.fill()
  // Hat
  c.translate(0, -r * (2.62 + hop * 0.55))
  c.rotate(-0.1 + hop * 0.35)
  oval(c, 0, 0, r * 0.62, r * 0.17, '#172a44')
  c.fillStyle = ramp(c, -r * 0.4, 0, r * 0.4, 0, ['#38567c', '#172a44'])
  c.fillRect(-r * 0.38, -r * 0.68, r * 0.76, r * 0.68)
  oval(c, 0, -r * 0.68, r * 0.38, r * 0.1, '#45658c')
  c.fillStyle = '#b3203a'
  c.fillRect(-r * 0.38, -r * 0.24, r * 0.76, r * 0.18)
  c.restore()
}

/** Golden sleigh bell on a striped cushion. `ring` 1…0 after a hit. */
export function drawBell(c: Ctx, x: number, y: number, r: number, k: number, swing = 0, ring = 0) {
  oval(c, x + r * 0.4, y + r * 0.35, r * 1.2, r * k, shade)
  if (ring > 0) glow(c, x, y - r * 0.6, r * 2.6, `rgba(255,214,110,${0.7 * ring})`)
  // Cushion: the solid footprint
  for (const [lift, fill] of [[0, '#7c1630'], [0.36, '#c22a45']] as const) oval(c, x, y - r * lift, r, r * k, fill)
  c.save()
  oval(c, x, y - r * 0.36, r, r * k)
  c.clip()
  for (let i = 0; i < 6; i++) {
    c.beginPath()
    c.moveTo(x, y - r * 0.36)
    c.arc(x, y - r * 0.36, r * 1.2, (i * TAU) / 6, ((i + 0.5) * TAU) / 6)
    c.fillStyle = '#fff1d2'
    c.fill()
  }
  c.restore()
  c.save()
  c.translate(x, y - r * 0.45)
  c.rotate(swing)
  const g = c.createRadialGradient(-r * 0.3, -r * 0.95, r * 0.05, 0, -r * 0.6, r * 0.85)
  g.addColorStop(0, '#fffbe0')
  g.addColorStop(0.35, '#ffd35c')
  g.addColorStop(0.8, '#d98a1f')
  g.addColorStop(1, '#8d4c14')
  oval(c, 0, -r * 0.6, r * 0.72, r * 0.72, g)
  line(c, [{ x: -r * 0.7, y: -r * 0.62 }, { x: r * 0.7, y: -r * 0.62 }], '#a9651a', r * 0.1)
  line(c, [{ x: 0, y: -r * 0.32 }, { x: 0, y: -r * 0.02 }], '#5a2f12', r * 0.13)
  oval(c, -r * 0.27, -r * 0.34, r * 0.1, r * 0.1, '#5a2f12')
  oval(c, r * 0.27, -r * 0.34, r * 0.1, r * 0.1, '#5a2f12')
  c.beginPath()
  c.arc(0, -r * 1.42, r * 0.16, 0, TAU)
  c.strokeStyle = '#d98a1f'
  c.lineWidth = r * 0.12
  c.stroke()
  c.restore()
  if (ring > 0) {
    c.strokeStyle = `rgba(255,236,170,${ring})`
    c.lineWidth = r * 0.12
    for (const q of [1.5, 2.1]) {
      oval(c, x, y - r * 0.4, r * (q + (1 - ring) * 0.9), r * k * (q + (1 - ring) * 0.9))
      c.stroke()
    }
  }
}

/** Snowed-in log between two screen points; r in px. */
export function drawLog(c: Ctx, a: Point, b: Point, r: number, snow = 1) {
  const at = (z: number, dx = 0) => [{ x: a.x + dx, y: a.y - z }, { x: b.x + dx, y: b.y - z }]
  line(c, at(-r * 0.6, r * 0.7), shade, 2 * r)
  line(c, at(0), '#4b2419', 2 * r)
  line(c, at(r * 0.5), '#7a3f27', 1.95 * r)
  line(c, at(r * 0.95), '#a9623a', 1.55 * r)
  const len = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len
  // Bark
  for (let d = r; d < len - r; d += r * 2.3) {
    const p = { x: a.x + ux * d, y: a.y + uy * d - r * 0.35 }
    line(c, [p, { x: p.x + ux * r, y: p.y + uy * r }], 'rgba(56,24,16,.55)', r * 0.16)
  }
  // Snow on top, uneven along the log
  if (snow <= 0) return
  c.fillStyle = '#9fc4dc'
  for (const [dz, col] of [[1.35, '#a9cbe0'], [1.62, '#ffffff']] as const) {
    c.fillStyle = col
    c.beginPath()
    for (let d = 0, i = 0; d <= len; d += r * 0.55, i++) {
      if ((i * 7) % 11 === 3 || (snow < 0.6 && (i * 5) % 7 < 3)) continue
      const q = r * (0.62 + 0.16 * Math.sin(i * 1.9)) * (0.55 + 0.45 * snow)
      const x = a.x + ux * d, y = a.y + uy * d - r * dz
      c.moveTo(x + q, y)
      c.arc(x, y, q, 0, TAU)
    }
    c.fill()
  }
}

/* ---------------------------------- cup and flag ---------------------------------- */

export function drawCup(c: Ctx, x: number, y: number, u: number, k: number) {
  glow(c, x, y, 46 * u, 'rgba(255,206,104,.5)')
  oval(c, x, y, 23 * u, 23 * u * k, '#fffdf4')
  oval(c, x, y + 1.6 * u, 20 * u, 20 * u * k, '#b9d3e4')
  c.lineWidth = 2.4 * u
  oval(c, x, y, 18 * u, 18 * u * k)
  c.strokeStyle = '#e9a93a'
  c.stroke()
  oval(c, x, y, 17 * u, 17 * u * k, ramp(c, 0, y - 17 * u * k, 0, y + 17 * u * k, ['#0a1a30', '#12304d', '#3c6b8b']))
}

/** The part of the picture where something inside the cup stays visible: above the rim and in the opening. */
export function clipCup(c: Ctx, x: number, y: number, u: number, k: number) {
  c.beginPath()
  c.rect(x - 90 * u, y - 200 * u, 180 * u, 200 * u)
  c.ellipse(x, y, 16.5 * u, 16.5 * u * k, 0, 0, Math.PI)
  c.clip()
}

export function drawFlag(c: Ctx, x: number, y: number, u: number, time: number, excited = 0) {
  line(c, [{ x: x + 2 * u, y: y + u }, { x: x + 20 * u, y: y + 9 * u }], 'rgba(38,84,128,.28)', 2.2 * u)
  line(c, [{ x, y }, { x, y: y - 58 * u }], '#6a3420', 3 * u)
  line(c, [{ x: x - 0.6 * u, y: y - 2 * u }, { x: x - 0.6 * u, y: y - 57 * u }], '#c98650', 1.1 * u)
  const n = 9, len = 30 * u, amp = (2.2 + excited * 2.6) * u, f = 4.2 + excited * 5
  const wave = (i: number) => Math.sin(time * f - i * 0.75) * amp * (i / n)
  c.beginPath()
  for (let i = 0; i <= n; i++) c.lineTo(x + (len * i) / n, y - 56 * u + wave(i) + (i / n) * 5 * u)
  for (let i = n; i >= 0; i--) c.lineTo(x + (len * i) / n, y - 35 * u + wave(i) - (i / n) * 5 * u)
  c.closePath()
  c.fillStyle = ramp(c, x, 0, x + len, 0, ['#e23a4c', '#b81f39', '#dd3549', '#a4152f'])
  c.fill()
  sparkle(c, x + 11 * u, y - 45.5 * u + wave(3), 6 * u, '#ffe08a')
  oval(c, x, y - 59 * u, 2.8 * u, 2.8 * u, '#ffc64b')
}

/* ---------------------------------- sled ---------------------------------- */

export interface SledPose {
  /** Direction on the ground as seen on the screen (radians, 0 = right, clockwise). */
  heading: number
  /** Height above the ground and squash of the rider, in course units. */
  z?: number
  squash?: number
  /** Sideways lean of the rider, -1…1. */
  lean?: number
  /** Both arms up. */
  cheer?: number
  riderOnly?: boolean
}
/** Drawn a little larger than the solid circle so it reads well on a small phone. */
const SLED_SCALE = 1.42
/** Short and chubby, so the nose hardly pokes into things it hits. */
const SHORT = 0.82

export function drawSled(c: Ctx, x: number, y: number, unit: number, k: number, time: number, pose: SledPose) {
  const u = unit * SLED_SCALE
  const fx = Math.cos(pose.heading), fy = Math.sin(pose.heading)
  const z0 = (pose.z ?? 0) / SLED_SCALE
  const squash = pose.squash ?? 0, lean = pose.lean ?? 0, cheer = pose.cheer ?? 0
  /** Local forward / right / up → px. */
  const at = (f: number, r: number, z: number): Point => ({
    x: x + (fx * f * SHORT - fy * r) * u,
    y: y + ((fy * f * SHORT + fx * r) * k - (z + z0) * 0.75) * u,
  })
  const quad = (z: number, f0: number, f1: number, r: number, fill: string) => {
    c.beginPath()
    for (const [f, q] of [[f0, -r], [f1 - 2, -r], [f1, -r + 2.5], [f1, r - 2.5], [f1 - 2, r], [f0, r]] as const) {
      const p = at(f, q, z)
      c.lineTo(p.x, p.y)
    }
    c.closePath()
    c.fillStyle = fill
    c.fill()
  }
  const away = fy < 0.15
  if (!pose.riderOnly) {
    const g = 1 / (1 + Math.max(0, z0) * 0.06)
    c.save()
    c.translate(x + (3 + z0 * 0.5) * u, y + (2.5 + Math.max(0, z0) * 0.3) * u)
    c.scale(1, k)
    c.rotate(pose.heading)
    oval(c, 0, 0, 16 * u * g, 11.5 * u * g, 'rgba(32,72,116,.36)')
    c.restore()
    const runner = (r: number) => {
      const pts = [[-16, 0], [-8, 0], [6, 0], [13, 0.6], [17, 3], [18.5, 6.5], [16.5, 9]] as const
      line(c, pts.map(([f, z]) => at(f, r, z)), '#7b3d1f', 3 * u)
      line(c, pts.map(([f, z]) => at(f, r, z + 0.5)), '#ffcf6b', 1.5 * u)
    }
    const near = fx >= 0 ? 1 : -1
    runner(-8.5 * near)
    for (const f of [-10, 8]) for (const r of [-8.5, 8.5]) line(c, [at(f, r, 0), at(f, r * 0.9, 6)], '#8d4a26', 1.8 * u)
    runner(8.5 * near)
    quad(4.8, -16, 14, 9, '#6f1026')
    quad(7, -16, 14, 9, '#d42f45')
    for (const r of [-3, 3]) line(c, [at(-15, r, 7.1), at(12.5, r, 7.1)], '#8f1830', 0.9 * u)
    line(c, [at(-16, -8.6, 7.2), at(-16, 8.6, 7.2)], '#ffcf6b', 1.6 * u)
    line(c, [at(16.5, -8.5, 9), at(16.5, 8.5, 9)], '#b8682f', 2.2 * u)
  }

  const sway = Math.sin(time * 2.4) * 0.25
  const top = (z: number) => 8 + (z - 8) * (1 - squash * 0.35)
  const side = (z: number) => lean * (z - 8) * 0.28
  const neck = at(-3, side(19), top(19))
  const head = at(-2.4, side(26) + sway * 0.6, top(26))
  const limbs = () => {
    for (const d of [-1, 1]) {
      if (!pose.riderOnly) {
        line(c, [at(-2, d * 4, 9), at(8, d * 4.6, 10)], '#24425f', 4.6 * u)
        const boot = at(9, d * 4.6, 10.5)
        oval(c, boot.x, boot.y, 2.9 * u, 2.9 * u, '#5b2c1f')
      }
      const hand = cheer
        ? at(-3 + 3 * (1 - cheer), d * (9 + Math.sin(time * 14 + d) * 1.4), 18 + 14 * cheer)
        : at(8, d * 5, top(14))
      line(c, [at(-3, d * 5.4 + side(17), top(17)), hand], '#1c7a64', 4 * u)
      oval(c, hand.x, hand.y, 2.4 * u, 2.4 * u, '#fff1d2')
    }
    if (!pose.riderOnly && !cheer) line(c, [at(8, -5, top(14)), at(16.5, -5, 9.5), at(16.5, 5, 9.5), at(8, 5, top(14))], '#ffe6ad', 0.9 * u)
  }
  const scarf = () => {
    const pts: Point[] = []
    for (let i = 0; i <= 6; i++) pts.push(at(-5 - i * 2.5, Math.sin(time * 9 - i * 0.9) * i * 0.42 + side(19), top(19) - i * 0.35))
    line(c, pts, '#c98a1c', 3.6 * u)
    line(c, pts, '#ffcc55', 2.2 * u)
  }
  if (away) limbs()
  else scarf()
  // Coat
  const belly = at(-3, side(13), top(13.5))
  const g = c.createRadialGradient(belly.x - 3 * u, belly.y - 4 * u, u, belly.x, belly.y, 9.5 * u)
  g.addColorStop(0, '#39ad8d')
  g.addColorStop(1, '#0c574e')
  oval(c, belly.x, belly.y, 7.6 * u * (1 + squash * 0.18), 7.8 * u * (1 - squash * 0.2), g)
  oval(c, neck.x, neck.y, 5 * u, 2.9 * u, '#ffcc55')
  if (away) scarf()
  // Head: hat from behind, face when it looks this way
  oval(c, head.x, head.y, 6.1 * u, 6.1 * u, '#f3bd95')
  if (fy > -0.55) {
    const ex = fx * 3.2 * u, ey = Math.max(0, fy) * 1.2 * u + 0.8 * u
    const wide = 2.3 * u * Math.max(0.35, Math.abs(fy))
    for (const d of [-1, 1]) oval(c, head.x + ex + d * wide, head.y + ey, 0.85 * u, 1.05 * u, '#26313f')
    oval(c, head.x + ex, head.y + ey + 1.6 * u, 1.1 * u, 0.9 * u, '#e58c70')
    c.beginPath()
    c.arc(head.x + ex * 0.9, head.y + ey + 2.2 * u, 1.7 * u, 0.3, Math.PI - 0.3)
    c.strokeStyle = '#8c3b2e'
    c.lineWidth = 0.8 * u
    c.stroke()
  } else {
    c.beginPath()
    c.arc(head.x, head.y, 6 * u, 0.1, Math.PI - 0.1)
    c.fillStyle = '#7a4326'
    c.fill()
  }
  c.beginPath()
  c.moveTo(head.x - 6.6 * u, head.y - 0.6 * u)
  c.bezierCurveTo(head.x - 6.4 * u, head.y - 10 * u, head.x + 6.4 * u, head.y - 10 * u, head.x + 6.6 * u, head.y - 0.6 * u)
  c.fillStyle = ramp(c, head.x - 6 * u, 0, head.x + 6 * u, 0, ['#c93650', '#8c1a33'])
  c.fill()
  line(c, [{ x: head.x - 5.8 * u, y: head.y - 1.2 * u }, { x: head.x, y: head.y - 0.3 * u }, { x: head.x + 5.8 * u, y: head.y - 1.2 * u }], '#fff1d2', 3 * u)
  const bob = { x: head.x - (fx * 1.2 + fy * lean) * u, y: head.y - 9 * u }
  oval(c, bob.x, bob.y, 3 * u, 3 * u, '#fff1d2')
  oval(c, bob.x - 0.8 * u, bob.y - 0.8 * u, 1.5 * u, 1.5 * u, '#fff')
  if (!away || cheer) limbs()
}

/** Striped post of the slingshot. */
export function drawPost(c: Ctx, x: number, y: number, u: number) {
  oval(c, x + 1.5 * u, y + u, 4 * u, 2 * u, shade)
  line(c, [{ x, y }, { x, y: y - 14 * u }], '#fff1d2', 4 * u)
  for (let i = 0; i < 3; i++) line(c, [{ x: x - 1.3 * u, y: y - (2 + i * 4.6) * u }, { x: x + 1.3 * u, y: y - (4 + i * 4.6) * u }], '#c22a45', 1.9 * u)
  oval(c, x, y - 15 * u, 2.6 * u, 2.6 * u, '#ffc64b')
}

/* ---------------------------------- tracks ---------------------------------- */

/** Two runner grooves along the path points; ice only gets fine scratches, deep snow a wide furrow. */
export function drawTrack(c: Ctx, v: View, hole: Course, path: readonly Point[], from: number, to: number) {
  const { s } = v
  for (let i = Math.max(1, from); i <= to && i < path.length; i++) {
    const a = path[i - 1]!, b = path[i]!
    const d = Math.hypot(b.x - a.x, b.y - a.y)
    if (d < 0.02 || d > 6 || Math.hypot(b.x - hole.goal.x, b.y - hole.goal.y) < 21) continue
    const n = { x: (-(b.y - a.y) / d) * 7.5, y: ((b.x - a.x) / d) * 7.5 }
    const ice = inside(hole.ice, b), deep = inside(hole.drift, b)
    const w = (deep ? 5 : ice ? 1.2 : 3) * s
    for (const side of [-1, 1]) {
      const p = pixel(v, ground(v, { x: a.x + n.x * side, y: a.y + n.y * side }))
      const q = pixel(v, ground(v, { x: b.x + n.x * side, y: b.y + n.y * side }))
      const stroke = (dx: number, dy: number, color: string, width: number, cap: CanvasLineCap) => {
        c.beginPath()
        c.moveTo(p.x + dx, p.y + dy)
        c.lineTo(q.x + dx, q.y + dy)
        c.strokeStyle = color
        c.lineWidth = width
        c.lineCap = cap
        c.stroke()
      }
      if (ice) {
        stroke(0, 0, 'rgba(255,255,255,.85)', w, 'butt')
        continue
      }
      // The lit edge lies beside the groove, on the side away from the light.
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1
      let ex = -(q.y - p.y) / len, ey = (q.x - p.x) / len
      if (ex + ey * 2 < 0) [ex, ey] = [-ex, -ey]
      stroke(ex * w * 0.62, ey * w * 0.62, '#fff', w * 0.6, 'butt')
      stroke(0, 0, deep ? '#7ba8cb' : '#8db5d3', w * 0.72, 'round')
    }
  }
}

/* ---------------------------------- landscape ---------------------------------- */

const lift = 9

function field(c: Ctx, v: View, grow: number, up: number, reverse = false) {
  const x = v.ox - grow * v.s, y = v.oy - grow * v.s * v.k - up * 0.75 * v.s
  const w = (v.cols + 2 * grow) * v.s, h = (v.rows + 2 * grow) * v.s * v.k
  const r = (12 + grow) * v.s
  if (reverse) {
    // Opposite winding cuts the field out of the bank.
    c.moveTo(x + r, y)
    c.arcTo(x, y, x, y + r, r)
    c.lineTo(x, y + h - r)
    c.arcTo(x, y + h, x + r, y + h, r)
    c.lineTo(x + w - r, y + h)
    c.arcTo(x + w, y + h, x + w, y + h - r, r)
    c.lineTo(x + w, y + r)
    c.arcTo(x + w, y, x + w - r, y, r)
    c.closePath()
  } else {
    c.moveTo(x + r, y)
    c.arcTo(x + w, y, x + w, y + h, r)
    c.arcTo(x + w, y + h, x, y + h, r)
    c.arcTo(x, y + h, x, y, r)
    c.arcTo(x, y, x + w, y, r)
    c.closePath()
  }
}

function drawBank(c: Ctx, v: View) {
  const { s } = v
  c.beginPath()
  field(c, v, bank, lift)
  field(c, v, 0, lift, true)
  c.fillStyle = ramp(c, 0, v.oy - 20 * s, 0, v.oy + v.rows * s * v.k + 12 * s, ['#f6fbff', '#dcecf7', '#ffffff'])
  c.fill()
  c.save()
  c.clip()
  // Lumpy snow
  const random = mulberry32(9)
  const total = 2 * (v.cols + v.rows)
  for (let d = 0; d < total; d += 7) {
    const o = -bank * (0.2 + random() * 0.7)
    const p = d < v.cols ? { x: d, y: o } : d < v.cols + v.rows ? { x: v.cols - o, y: d - v.cols }
      : d < 2 * v.cols + v.rows ? { x: d - v.cols - v.rows, y: v.rows - o } : { x: o, y: d - 2 * v.cols - v.rows }
    const q = pixel(v, p, lift), r = (3 + random() * 5) * s
    oval(c, q.x + r * 0.2, q.y + r * 0.35, r, r * 0.8, 'rgba(150,190,216,.42)')
    oval(c, q.x, q.y, r, r * 0.75, '#fff')
  }
  c.restore()
  c.beginPath()
  field(c, v, 0, lift)
  c.strokeStyle = 'rgba(255,255,255,.9)'
  c.lineWidth = 1.4 * s
  c.stroke()
}

/** Forest, banks, field, ice and deep snow: everything that never moves. */
export function paintGround(c: Ctx, v: View, hole: Course) {
  const { s, k } = v
  c.fillStyle = ramp(c, 0, 0, 0, v.height, ['#0d2443', '#1d4a6b', '#2c6680', '#16405d'])
  c.fillRect(0, 0, v.width, v.height)
  const random = mulberry32(77)
  // Rolling dusk snow
  for (let i = 0; i < 26; i++) {
    const r = (30 + random() * 80) * s
    oval(c, random() * v.width, random() * v.height, r * 1.5, r * 0.4, 'rgba(120,180,205,.09)')
  }
  forest(c, v, false)

  // Bank
  c.save()
  c.shadowColor = 'rgba(4,18,40,.6)'
  c.shadowBlur = 22 * s
  c.shadowOffsetY = 9 * s
  c.beginPath()
  field(c, v, bank, 0)
  c.fillStyle = '#6f9dbd'
  c.fill()
  c.restore()
  drawBank(c, v)

  // Inner faces, then the field itself
  c.beginPath()
  field(c, v, 0, lift)
  c.save()
  c.clip()
  const top = v.oy - lift * 0.75 * s
  c.fillStyle = ramp(c, 0, top, 0, v.oy, ['#a9cde4', '#7dabca'])
  c.fillRect(v.ox, top, v.cols * s, v.rows * s * k)
  c.beginPath()
  field(c, v, 0, 0)
  c.clip()
  const mid = pixel(v, { x: v.cols * 0.45, y: v.rows * 0.42 })
  const g = c.createRadialGradient(mid.x, mid.y, 20 * s, mid.x, mid.y, 300 * s)
  g.addColorStop(0, '#f1f8fc')
  g.addColorStop(0.55, '#dfedf7')
  g.addColorStop(1, '#bcd7e9')
  c.fillStyle = g
  c.fillRect(v.ox, v.oy, v.cols * s, v.rows * s * k)
  // Gentle hollows and groomed lines
  for (let i = 0; i < 22; i++) {
    const p = pixel(v, { x: random() * v.cols, y: random() * v.rows }), r = (18 + random() * 34) * s
    oval(c, p.x, p.y, r * 1.4, r * 0.5, i % 2 ? 'rgba(255,255,255,.4)' : 'rgba(140,186,216,.13)')
  }
  for (let i = -4; i < 26; i++) {
    const a = pixel(v, { x: -10, y: i * 22 }), b = pixel(v, { x: v.cols + 10, y: i * 22 - 60 }), m = pixel(v, { x: v.cols / 2, y: i * 22 - 5 })
    c.beginPath()
    c.moveTo(a.x, a.y)
    c.quadraticCurveTo(m.x, m.y, b.x, b.y)
    c.strokeStyle = 'rgba(116,166,202,.13)'
    c.lineWidth = 1.4 * s
    c.stroke()
  }
  for (let i = 0; i < 130; i++) {
    const p = pixel(v, { x: random() * v.cols, y: random() * v.rows })
    oval(c, p.x, p.y, (0.5 + random()) * s, (0.4 + random() * 0.7) * s, i % 3 ? 'rgba(255,255,255,.9)' : 'rgba(120,168,204,.5)')
  }
  // Shadow of the left bank
  c.fillStyle = ramp(c, v.ox, 0, v.ox + 16 * s, 0, ['rgba(64,116,158,.42)', 'rgba(64,116,158,0)'])
  c.fillRect(v.ox, v.oy, 16 * s, v.rows * s * k)
  c.fillStyle = ramp(c, 0, v.oy, 0, v.oy + 12 * s, ['rgba(64,116,158,.36)', 'rgba(64,116,158,0)'])
  c.fillRect(v.ox, v.oy, v.cols * s, 12 * s)
  for (const p of hole.ice) paintIce(c, v, pixel(v, ground(v, p)), p.r * s)
  for (const p of hole.drift) paintDrift(c, v, pixel(v, ground(v, p)), p.r * s)
  c.restore()
  const cup = pixel(v, ground(v, hole.goal))
  drawCup(c, cup.x, cup.y, s, k)
  lights(c, v)
}

function paintIce(c: Ctx, v: View, p: Point, r: number) {
  const { s, k } = v
  oval(c, p.x, p.y, r + 3 * s, (r + 3 * s) * k, '#fff')
  oval(c, p.x, p.y + 1.2 * s, r + 0.6 * s, (r + 0.4 * s) * k, '#6fb3d2')
  oval(c, p.x, p.y, r, r * k, ramp(c, p.x - r, p.y - r * k, p.x + r, p.y + r * k, ['#b9f1fa', '#6fcfe6', '#3ea6cc', '#8fe0f0']))
  c.save()
  oval(c, p.x, p.y, r, r * k)
  c.clip()
  c.translate(p.x, p.y)
  c.scale(r, r * k)
  // Mirrored light
  for (const [x, w, a] of [[-0.55, 0.26, 0.42], [-0.12, 0.09, 0.34], [0.42, 0.34, 0.22]] as const) {
    c.beginPath()
    c.moveTo(x, 1.1)
    c.lineTo(x + w, 1.1)
    c.lineTo(x + w + 0.75, -1.1)
    c.lineTo(x + 0.75, -1.1)
    c.fillStyle = `rgba(255,255,255,${a})`
    c.fill()
  }
  c.restore()
  // Cracks
  const crack = (pts: number[][]) => line(c, pts.map(([x, y]) => ({ x: p.x + x! * r, y: p.y + y! * r * k })), 'rgba(255,255,255,.75)', 0.9 * s)
  crack([[-0.7, 0.35], [-0.42, 0.22], [-0.3, 0.38], [-0.05, 0.25]])
  crack([[-0.42, 0.22], [-0.38, 0.02]])
  crack([[0.75, -0.2], [0.5, -0.12], [0.36, -0.3]])
  crack([[0.5, -0.12], [0.46, 0.1], [0.58, 0.28]])
}

function paintDrift(c: Ctx, v: View, p: Point, r: number) {
  const { k } = v
  const cloud = (dx: number, dy: number, q: number, squeeze = 1) => {
    c.beginPath()
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * TAU
      const w = q * (0.95 + 0.055 * Math.abs(Math.sin(a * 4.5 + 0.6)) + 0.02 * Math.sin(a * 3))
      c.lineTo(p.x + dx + Math.cos(a) * w, p.y + dy + Math.sin(a) * w * k * squeeze)
    }
  }
  cloud(r * 0.1, r * 0.14, r * 1.02)
  c.fillStyle = 'rgba(70,126,170,.5)'
  c.fill()
  cloud(0, 0, r)
  c.fillStyle = ramp(c, 0, p.y - r * k, 0, p.y + r * k, ['#e6f2fa', '#c3dbec', '#8fb8d6'])
  c.fill()
  // Heaped layers, each a bit higher and smaller
  for (const [dx, dy, q, low] of [[-0.03, -0.09, 0.93, '#bcd7e9'], [-0.2, -0.2, 0.58, '#cfe3f0'], [0.33, -0.05, 0.47, '#cfe3f0'], [-0.12, 0.28, 0.42, '#d3e6f2'], [0.12, -0.42, 0.36, '#dcebf5']] as const) {
    cloud(dx * r, dy * r, q * r, 0.88)
    const cy = p.y + dy * r
    c.fillStyle = ramp(c, 0, cy - q * r * k, 0, cy + q * r * k, ['#ffffff', '#ffffff', '#f6fbfe', low])
    c.fill()
  }
  const random = mulberry32(Math.round(p.x))
  for (let i = 0; i < 16; i++) {
    const a = random() * TAU, d = Math.sqrt(random()) * r * 0.8
    oval(c, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * k, r * 0.022, r * 0.018, 'rgba(110,160,198,.6)')
  }
}

/** String of lights along the far bank, its posts carry the candy stripes. */
function lights(c: Ctx, v: View) {
  const n = v.turned ? 6 : 4
  const y = -bank * 0.55
  const post = (i: number) => pixel(v, { x: (v.cols * i) / n, y }, lift)
  const high = 20 * v.s
  for (let i = 0; i < n; i++) {
    const a = post(i), b = post(i + 1)
    c.beginPath()
    c.moveTo(a.x, a.y - high)
    c.quadraticCurveTo((a.x + b.x) / 2, a.y - high + 17 * v.s, b.x, b.y - high)
    c.strokeStyle = '#12304a'
    c.lineWidth = 1.2 * v.s
    c.stroke()
    for (let j = 1; j < 5; j++) {
      const t = j / 5, x = a.x + (b.x - a.x) * t, by = a.y - high + 34 * v.s * t * (1 - t) + 2.4 * v.s
      glow(c, x, by, 11 * v.s, 'rgba(255,196,92,.55)')
      oval(c, x, by, 1.9 * v.s, 2.6 * v.s, ['#fff0b0', '#ffb0a0', '#fff0b0', '#b9f0d2'][(i + j) % 4])
    }
  }
  for (let i = 0; i <= n; i++) {
    const p = post(i)
    line(c, [p, { x: p.x, y: p.y - high }], '#fff1d2', 3.6 * v.s)
    for (let j = 0; j < 4; j++) line(c, [{ x: p.x - 1.1 * v.s, y: p.y - (2 + j * 4.8) * v.s }, { x: p.x + 1.1 * v.s, y: p.y - (4.4 + j * 4.8) * v.s }], '#c22a45', 1.8 * v.s)
    oval(c, p.x, p.y - high, 2.6 * v.s, 2.6 * v.s, '#ffc64b')
  }
}

/** Night firs around the course; the near ones belong to the front layer. */
function forest(c: Ctx, v: View, near: boolean) {
  const random = mulberry32(near ? 21 : 12)
  const { s } = v
  const far = v.oy - (bank + lift) * s
  const edge = v.oy + (v.rows * v.k + bank) * s
  const step = 27 * s
  const from = near ? edge + 40 * s : far * 0.45
  const to = near ? v.height + 60 * s : far + 6 * s
  for (let y = from, row = 0; y <= to; y += 20 * s, row++) {
    for (let x = -10 * s + (row % 2) * step * 0.5; x < v.width + 20 * s; x += step) {
      const r = (13 + random() * 6) * s
      drawFir(c, x + (random() - 0.5) * 10 * s, y + (random() - 0.5) * 7 * s, r, v.k, 0.75 + random() * 0.25, 0, true)
    }
  }
  if (near || v.ox < 40) return
  // Narrow margins left and right on wide screens
  for (let y = far; y < edge + 30 * s; y += 22 * s) {
    for (const x of [v.ox - (bank + 16) * s, v.ox + (v.cols + bank + 16) * s]) drawFir(c, x + (random() - 0.5) * 8 * s, y, (12 + random() * 4) * s, v.k, 0.9, 0, true)
  }
}

/** Near bank and foreground trees, over the playing objects. */
export function paintFront(c: Ctx, v: View) {
  const y = v.oy + (v.rows * v.k - lift * 0.75) * v.s
  c.save()
  c.beginPath()
  c.rect(0, y - 12 * v.s, v.width, v.height)
  c.clip()
  drawBank(c, v)
  c.restore()
  forest(c, v, true)
}
export const frontTop = (v: View) => v.oy + (v.rows * v.k - 24) * v.s

/** "Up the course" as a heading on the screen. */
export const upCourse = (v: View) => {
  const a = ground(v, { x: 0, y: courseHeight }), b = ground(v, { x: 0, y: 0 })
  return Math.atan2(b.y - a.y, b.x - a.x)
}
