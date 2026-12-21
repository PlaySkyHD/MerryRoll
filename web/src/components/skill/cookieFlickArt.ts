/**
 * Drawings of Plätzchen-Schnippen: cookies, the baker's mouse and the things on the baking table.
 * Everything is drawn around the origin in board units; the caller sets position and scale.
 */
type Ctx = CanvasRenderingContext2D

export const cookieKinds = ['star', 'heart', 'tree', 'ginger'] as const
export type CookieKind = (typeof cookieKinds)[number]
export const kindOf = (attempt: number): CookieKind => cookieKinds[attempt % cookieKinds.length]!

const TAU = Math.PI * 2
export const font = 'ui-rounded, "Trebuchet MS", system-ui, sans-serif'

function polar(r: (angle: number) => number, steps = 90): Path2D {
  const path = new Path2D()
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * TAU
    path.lineTo(Math.sin(a) * r(a), -Math.cos(a) * r(a))
  }
  path.closePath()
  return path
}

function heart(k: number): Path2D {
  const path = new Path2D()
  path.moveTo(0, -17 * k)
  path.bezierCurveTo(9 * k, -34 * k, 33 * k, -27 * k, 31 * k, -5 * k)
  path.bezierCurveTo(29 * k, 13 * k, 12 * k, 23 * k, 0, 31 * k)
  path.bezierCurveTo(-12 * k, 23 * k, -29 * k, 13 * k, -31 * k, -5 * k)
  path.bezierCurveTo(-33 * k, -27 * k, -9 * k, -34 * k, 0, -17 * k)
  path.closePath()
  return path
}

/** All outlines stay close to the physical circle of 30 units. */
let outlines: Record<CookieKind, { edge: Path2D; icing: Path2D }> | undefined
function outline(kind: CookieKind) {
  outlines ??= {
    star: { edge: polar(a => 26.5 + 5 * Math.cos(5 * a)), icing: polar(a => 20 + 4.6 * Math.cos(5 * a)) },
    heart: { edge: heart(0.98), icing: heart(0.76) },
    tree: { edge: polar(a => 29 + 1.5 * Math.cos(16 * a), 160), icing: polar(() => 23.5) },
    ginger: { edge: polar(() => 30), icing: polar(() => 24.5) },
  }
  return outlines[kind]
}

export function dot(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
}

export function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, rot = 0) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU)
  ctx.fill()
}

function line(ctx: Ctx, points: number[], stroke: string, size: number) {
  ctx.strokeStyle = stroke
  ctx.lineWidth = size
  ctx.beginPath()
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!)
  ctx.stroke()
}

function icingOf(ctx: Ctx, kind: CookieKind, icing: Path2D) {
  const cream = '#fff6dc'
  if (kind === 'star') {
    ctx.fillStyle = '#fbeecb'
    ctx.fill(icing)
    ctx.strokeStyle = '#fffdf4'
    ctx.lineWidth = 2
    ctx.stroke(icing)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU
      dot(ctx, Math.sin(a) * 17, -Math.cos(a) * 17, 2.6, '#f0b23f')
      dot(ctx, Math.sin(a + 0.63) * 10, -Math.cos(a + 0.63) * 10, 1.8, '#c4323a')
    }
    dot(ctx, 0, 0, 4.6, '#c4323a')
    dot(ctx, -1.3, -1.5, 1.4, '#ffc2ae')
  } else if (kind === 'heart') {
    ctx.fillStyle = '#b3202f'
    ctx.fill(icing)
    ctx.strokeStyle = cream
    ctx.lineWidth = 2.4
    ctx.setLineDash([0.1, 5.2])
    ctx.stroke(icing)
    ctx.setLineDash([])
    ctx.strokeStyle = '#ffe9c0'
    ctx.lineWidth = 2.6
    for (let i = 0; i < 6; i++) {
      ctx.save()
      ctx.translate(0, -1)
      ctx.rotate((i / 6) * TAU)
      line(ctx, [0, 0, 0, -12], '#ffe9c0', 2.4)
      line(ctx, [-3.5, -11, 0, -7.5, 3.5, -11], '#ffe9c0', 2)
      ctx.restore()
    }
  } else if (kind === 'tree') {
    ctx.strokeStyle = cream
    ctx.lineWidth = 2
    ctx.stroke(icing)
    ctx.fillStyle = '#7a4320'
    ctx.fillRect(-2.6, 11, 5.2, 7)
    for (const [y, w] of [[-18, 9], [-10, 13], [-1, 16.5]] as const) {
      ctx.fillStyle = '#1c7150'
      ctx.strokeStyle = '#0f4b38'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.quadraticCurveTo(w * 0.4, y + 9, w, y + 14)
      ctx.quadraticCurveTo(0, y + 18, -w, y + 14)
      ctx.quadraticCurveTo(-w * 0.4, y + 9, 0, y)
      ctx.fill()
      ctx.stroke()
      line(ctx, [-w * 0.8, y + 13.2, 0, y + 15, w * 0.8, y + 13.2], '#fdf6df', 1.7)
    }
    for (const [x, y] of [[-3, -7], [4, 0], [-6, 3], [0, 9], [9, 9]] as const) dot(ctx, x, y, 1.7, '#f0b23f')
    dot(ctx, 0, -18.5, 2.8, '#ffd35c')
  } else {
    ctx.strokeStyle = cream
    ctx.lineWidth = 2.6
    ctx.setLineDash([7, 5.8])
    ctx.stroke(icing)
    ctx.setLineDash([])
    dot(ctx, -8, -6, 3, '#3b170c')
    dot(ctx, 8, -6, 3, '#3b170c')
    dot(ctx, -7, -7, 1, '#fff')
    dot(ctx, 9, -7, 1, '#fff')
    dot(ctx, -13.5, 3, 3.4, '#d9603f')
    dot(ctx, 13.5, 3, 3.4, '#d9603f')
    ctx.lineWidth = 2.8
    ctx.beginPath()
    ctx.arc(0, 1, 9.5, 0.35, Math.PI - 0.35)
    ctx.stroke()
  }
}

export interface CookieLook {
  /** Horizontal scale in px per unit and its vertical share (perspective, squash, tipping over). */
  scale: number
  flat?: number
  angle?: number
  thickness?: number
}

/** A cookie seen from slightly above: baked edge as stacked slices, then crust and icing. */
export function drawCookie(ctx: Ctx, kind: CookieKind, { scale, flat = 1, angle = 0, thickness = 7 }: CookieLook) {
  const { edge, icing } = outline(kind)
  const turned = new Path2D()
  turned.addPath(edge, new DOMMatrix().rotate(angle * 180 / Math.PI))
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  for (let z = thickness; z > 0; z -= 1.4) {
    ctx.save()
    ctx.translate(0, z * scale)
    ctx.scale(scale, scale * flat)
    ctx.fillStyle = z > thickness - 1.5 ? '#5f290f' : z > thickness / 2 ? '#87421a' : '#a85a26'
    ctx.fill(turned)
    ctx.restore()
  }
  ctx.scale(scale, scale * flat)
  // The light always comes from the candles at the upper right.
  const crust = ctx.createRadialGradient(9, -11, 3, 0, 0, 33)
  crust.addColorStop(0, kind === 'ginger' ? '#c9783a' : '#f0b566')
  crust.addColorStop(0.72, kind === 'ginger' ? '#a65726' : '#d98a3d')
  crust.addColorStop(1, kind === 'ginger' ? '#7c3a17' : '#a95a22')
  ctx.fillStyle = crust
  ctx.fill(turned)
  ctx.strokeStyle = '#ffd793aa'
  ctx.lineWidth = 1.2
  ctx.stroke(turned)
  ctx.save()
  ctx.rotate(angle)
  icingOf(ctx, kind, icing)
  ctx.restore()
  ctx.clip(turned)
  const shine = ctx.createLinearGradient(20, -24, -18, 24)
  shine.addColorStop(0, '#fff4d255')
  shine.addColorStop(0.4, '#fff4d200')
  shine.addColorStop(1, '#4a1a0a40')
  ctx.fillStyle = shine
  ctx.fillRect(-34, -34, 68, 68)
  ctx.restore()
}

export interface MousePose {
  /** Where the eyes look, −1..1 each. */
  lookX: number
  lookY: number
  /** 0..1 */
  gasp: number
  joy: number
  chew: number
  blink: boolean
  holds?: CookieKind
}

/** The baker's mouse peeks over the far edge; its chin sits on the origin. */
export function drawMouse(ctx: Ctx, pose: MousePose) {
  const fur = '#a98872', dark = '#7d5f4d', light = '#dcc3ac'
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.translate(0, -pose.joy * 5)
  for (const side of [-1, 1]) {
    oval(ctx, side * 25, -36, 14, 15, dark, side * 0.35)
    oval(ctx, side * 25, -35, 12.4, 13.4, fur, side * 0.35)
    oval(ctx, side * 25, -33.5, 8.2, 9.4, '#e79c93', side * 0.35)
  }
  const body = ctx.createRadialGradient(6, -28, 4, 0, -14, 34)
  body.addColorStop(0, '#c7a68e')
  body.addColorStop(1, fur)
  oval(ctx, 0, 8, 25, 22, '#8d2130')
  oval(ctx, 0, -17, 28, 23, body)
  oval(ctx, 0, -8, 17, 12.5, light)
  // Baker's hat
  ctx.fillStyle = '#fffaf0'
  ctx.strokeStyle = '#d9c8b2'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(-12, -35)
  ctx.lineTo(-13, -45)
  ctx.bezierCurveTo(-25, -50, -17, -63, -8, -59)
  ctx.bezierCurveTo(-4, -68, 8, -67, 9, -59)
  ctx.bezierCurveTo(20, -62, 23, -49, 13, -45)
  ctx.lineTo(12, -35)
  ctx.quadraticCurveTo(0, -39, -12, -35)
  ctx.fill()
  ctx.stroke()
  line(ctx, [-4, -46, -5, -54], '#e2d3bf', 1.4)
  line(ctx, [5, -46, 6, -54], '#e2d3bf', 1.4)
  line(ctx, [-12, -38, 0, -41, 12, -38], '#c22c38', 3)
  // Face
  const eye = 1 + pose.gasp * 0.25
  for (const side of [-1, 1]) {
    if (pose.blink || pose.joy > 0.3) {
      ctx.strokeStyle = '#2a1510'
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.arc(side * 11, -19, 4.5, Math.PI + 0.3, TAU - 0.3)
      ctx.stroke()
    } else {
      oval(ctx, side * 11, -21, 5.4 * eye, 6.4 * eye, '#fff8ec')
      oval(ctx, side * 11 + pose.lookX * 1.8, -20.4 + pose.lookY * 1.8, 3.9, 4.6, '#2a1510')
      dot(ctx, side * 11 + pose.lookX * 1.8 + 1.3, -22.2 + pose.lookY * 1.8, 1.4, '#fff')
    }
    oval(ctx, side * 18, -11, 4.6, 3.2, '#e8857a90')
    for (const lift of [-3, 1, 5]) line(ctx, [side * 13, -8, side * 33, -12 + lift * 2], '#5b433699', 1)
  }
  const munch = pose.chew * 2
  oval(ctx, 0, -12.5, 4.2, 3.2, '#d8626b')
  dot(ctx, 1.2, -13.6, 1.1, '#ffd9d4')
  if (pose.holds) {
    ctx.save()
    ctx.translate(0, 5 + munch)
    // Three bites are already gone.
    ctx.beginPath()
    ctx.rect(-30, -30, 60, 62)
    for (const [x, y, r] of [[-7, -15, 6], [1, -13, 6.5], [9, -15, 6]] as const) {
      ctx.moveTo(x + r, y)
      ctx.arc(x, y, r, 0, TAU, true)
    }
    ctx.clip('evenodd')
    drawCookie(ctx, pose.holds, { scale: 0.56, thickness: 5 })
    ctx.restore()
    oval(ctx, -16, 6 + munch, 6, 5, light, 0.4)
    oval(ctx, 16, 6 + munch, 6, 5, light, -0.4)
    oval(ctx, 0, -7 + munch * 0.5, 4, 1.5 + pose.chew * 2, '#6d2a26')
  } else if (pose.gasp > 0.1 && pose.joy < 0.3) {
    oval(ctx, 0, -4, 3.4, 2 + pose.gasp * 3.4, '#6d2a26')
  } else {
    ctx.strokeStyle = '#4c2a20'
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.arc(-3.4, -7, 3.4, 0.2, Math.PI - 0.3)
    ctx.moveTo(6.6, -6.5)
    ctx.arc(3.4, -7, 3.4, 0.2, Math.PI - 0.2)
    ctx.stroke()
  }
  ctx.restore()
}

/** Paws resting on the candy edge, drawn over it. */
export function drawPaws(ctx: Ctx) {
  for (const side of [-1, 1]) {
    oval(ctx, side * 17, 1, 7.4, 5, '#7d5f4d')
    oval(ctx, side * 17, 0, 7, 4.6, '#dcc3ac')
    for (const toe of [-3, 0, 3]) line(ctx, [side * 17 + toe, 1, side * 17 + toe, 3.6], '#a98872', 1)
  }
}

/** Fir twig along the x axis, needles in two greens. */
export function drawTwig(ctx: Ctx, length: number, random: () => number) {
  ctx.lineCap = 'round'
  line(ctx, [0, 0, length, 0], '#5a3b1f', 5)
  for (const [colour, size] of [['#0c3a2c', 3.4], ['#1d6547', 2.6], ['#4a9468', 1.6]] as const) {
    for (let x = 6; x < length + 6; x += 3.4) {
      const reach = 13 + 24 * Math.min(1, (length + 10 - x) / 60) + random() * 5
      for (const side of [-1, 1]) {
        const a = 0.75 + random() * 0.3
        line(ctx, [x, 0, x + Math.cos(a) * reach, side * Math.sin(a) * reach], colour, size)
      }
    }
  }
}

export function drawBauble(ctx: Ctx, r: number, colour: string, deep: string) {
  oval(ctx, -r * 0.2, r * 0.3, r * 1.05, r * 1.02, '#00101a55')
  const ball = ctx.createRadialGradient(r * 0.35, -r * 0.4, r * 0.1, 0, 0, r)
  ball.addColorStop(0, '#ffd9b8')
  ball.addColorStop(0.22, colour)
  ball.addColorStop(1, deep)
  oval(ctx, 0, 0, r, r, ball)
  ctx.save()
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, TAU)
  ctx.clip()
  ctx.strokeStyle = '#ffd98acc'
  ctx.lineWidth = r * 0.09
  for (const y of [-0.28, 0.34]) {
    ctx.beginPath()
    ctx.ellipse(0, y * r, r * 1.05, r * 0.26, 0, 0, Math.PI)
    ctx.stroke()
  }
  ctx.restore()
  ctx.fillStyle = '#e8b54f'
  ctx.fillRect(-r * 0.2, -r * 1.16, r * 0.4, r * 0.24)
}

export function drawMug(ctx: Ctx, colour: string, deep: string) {
  oval(ctx, -8, 38, 50, 15, '#00101a66')
  ctx.strokeStyle = deep
  ctx.lineWidth = 11
  ctx.beginPath()
  ctx.ellipse(39, 6, 15, 19, 0, -1.7, 1.8)
  ctx.stroke()
  ctx.strokeStyle = colour
  ctx.lineWidth = 6
  ctx.stroke()
  const side = ctx.createLinearGradient(-38, 0, 38, 0)
  side.addColorStop(0, deep)
  side.addColorStop(0.65, colour)
  side.addColorStop(1, deep)
  ctx.fillStyle = side
  ctx.beginPath()
  ctx.moveTo(-38, -25)
  ctx.bezierCurveTo(-38, 18, -34, 42, 0, 42)
  ctx.bezierCurveTo(34, 42, 38, 18, 38, -25)
  ctx.fill()
  ctx.save()
  ctx.translate(0, 13)
  for (let i = 0; i < 6; i++) {
    ctx.rotate(TAU / 6)
    line(ctx, [0, 0, 0, -13], '#fff1cf', 2.6)
    line(ctx, [-4, -12, 0, -8, 4, -12], '#fff1cf', 2)
  }
  ctx.restore()
  oval(ctx, 0, -25, 38, 15, '#fff1cf')
  oval(ctx, 0, -24, 33.5, 12, '#4a2112')
  oval(ctx, 4, -23, 26, 8.4, '#6f361d')
  for (const [x, y, a] of [[-10, -25, 0.3], [8, -21, -0.4], [2, -29, 0.1]] as const) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    ctx.fillStyle = '#d9c3b0'
    ctx.beginPath()
    ctx.roundRect(-6.5, -3, 13, 9.5, 3)
    ctx.fill()
    ctx.fillStyle = '#fffaf0'
    ctx.beginPath()
    ctx.roundRect(-6.5, -5.5, 13, 9, 3)
    ctx.fill()
    ctx.restore()
  }
}

/** Candle on a brass dish; the wick ends at (0, −height). */
export function drawCandle(ctx: Ctx, height: number, w = 15) {
  oval(ctx, -7, 8, w * 2.2, w, '#00101a66')
  oval(ctx, 0, 4, w * 1.9, w * 0.85, '#8a5b1f')
  oval(ctx, 0, 1, w * 1.9, w * 0.85, '#dba64a')
  oval(ctx, 0, 0, w * 1.5, w * 0.6, '#a87326')
  const wax = ctx.createLinearGradient(-w, 0, w, 0)
  wax.addColorStop(0, '#c9a27b')
  wax.addColorStop(0.6, '#fff1d2')
  wax.addColorStop(1, '#e0bb8d')
  ctx.fillStyle = wax
  ctx.beginPath()
  ctx.moveTo(-w, -height + 8)
  ctx.lineTo(-w, 0)
  ctx.bezierCurveTo(-w, w * 0.55, w, w * 0.55, w, 0)
  ctx.lineTo(w, -height + 8)
  ctx.fill()
  oval(ctx, 0, -height + 8, w, w * 0.42, '#fff6df')
  oval(ctx, 0, -height + 8.6, w * 0.7, w * 0.26, '#ffd98a')
  ctx.fillStyle = '#fff1d2'
  ctx.beginPath()
  ctx.roundRect(-w * 0.75, -height + 9, 6, height * 0.38, 3)
  ctx.roundRect(w * 0.2, -height + 11, 5, height * 0.24, 3)
  ctx.fill()
  line(ctx, [0, -height + 8, 0, -height], '#3c2415', 2)
}

export function drawFlame(ctx: Ctx, flicker: number) {
  ctx.save()
  ctx.scale(1 + flicker * 0.08, 1 - flicker * 0.12)
  ctx.rotate(flicker * 0.07)
  for (const [k, colour] of [[1, '#ff9d2e'], [0.72, '#ffd45e'], [0.4, '#fffbe0']] as const) {
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.moveTo(0, -26 * k)
    ctx.bezierCurveTo(9 * k, -13 * k, 9 * k, 2, 0, 3)
    ctx.bezierCurveTo(-9 * k, 2, -9 * k, -13 * k, 0, -26 * k)
    ctx.fill()
  }
  ctx.restore()
}

/** Rolling pin along the x axis. */
export function drawRollingPin(ctx: Ctx, length: number) {
  const half = length / 2
  ctx.fillStyle = '#00101a60'
  ctx.beginPath()
  ctx.roundRect(-half - 34, 0, length + 60, 32, 16)
  ctx.fill()
  const wood = ctx.createLinearGradient(0, -21, 0, 21)
  wood.addColorStop(0, '#f2c587')
  wood.addColorStop(0.35, '#dc9f59')
  wood.addColorStop(1, '#8a4a1f')
  const knob = ctx.createLinearGradient(0, -10, 0, 10)
  knob.addColorStop(0, '#d9434a')
  knob.addColorStop(1, '#701421')
  ctx.fillStyle = knob
  for (const x of [-half - 42, half - 4]) {
    ctx.beginPath()
    ctx.roundRect(x, -10, 46, 20, 10)
    ctx.fill()
  }
  ctx.fillStyle = wood
  ctx.beginPath()
  ctx.roundRect(-half, -21, length, 42, 9)
  ctx.fill()
  for (const y of [-9, 2, 11]) line(ctx, [-half + 14 + y, y, half - 20 + y, y + 1], '#7e421a40', 1.4)
  // A dusting of flour
  oval(ctx, -half * 0.25, -11, half * 0.5, 6, '#fffaf080')
  oval(ctx, half * 0.4, -8, half * 0.22, 5, '#fffaf066')
}

/** Tin cookie cutter in the outline of a cookie. */
export function drawCutter(ctx: Ctx, kind: CookieKind, size: number) {
  const { edge } = outline(kind)
  ctx.lineJoin = 'round'
  for (const [z, colour, w] of [[8, '#00101a70', 7], [6, '#56646f', 4], [3, '#8496a1', 4], [0, '#e6eef0', 3.2]] as const) {
    ctx.save()
    ctx.translate(z === 8 ? -4 : 0, z)
    ctx.scale(size, size)
    ctx.strokeStyle = colour
    ctx.lineWidth = w / size
    ctx.stroke(edge)
    ctx.restore()
  }
}

/** Plate with a few cookies waiting to be eaten. */
export function drawPlate(ctx: Ctx) {
  oval(ctx, -8, 12, 92, 72, '#00101a66')
  oval(ctx, 0, 5, 90, 70, '#b99f80')
  oval(ctx, 0, 0, 90, 70, '#fff3dc')
  ctx.strokeStyle = '#c3303b'
  ctx.lineWidth = 3
  ctx.setLineDash([9, 7])
  ctx.beginPath()
  ctx.ellipse(0, 0, 80, 61, 0, 0, TAU)
  ctx.stroke()
  ctx.setLineDash([])
  oval(ctx, 0, 1, 66, 49, '#ecdabd')
  oval(ctx, 0, 3, 64, 47, '#fbecd2')
  for (const [kind, x, y, a] of [['ginger', -31, -13, 0.3], ['tree', 24, -21, -0.3], ['heart', -20, 24, -0.4], ['star', 32, 18, 0.2], ['ginger', 3, 0, -0.15]] as const) {
    ctx.save()
    ctx.translate(x, y)
    oval(ctx, -3, 8, 27, 21, '#4a1f0a40')
    drawCookie(ctx, kind, { scale: 0.92, flat: 0.88, angle: a })
    ctx.restore()
  }
}

/** Enamel bowl of flour with a wooden spoon. */
export function drawBowl(ctx: Ctx) {
  oval(ctx, -10, 28, 78, 40, '#00101a66')
  const side = ctx.createLinearGradient(-70, 0, 70, 0)
  side.addColorStop(0, '#16305c')
  side.addColorStop(0.65, '#3f6ba5')
  side.addColorStop(1, '#1d3d70')
  ctx.fillStyle = side
  ctx.beginPath()
  ctx.moveTo(-70, -12)
  ctx.bezierCurveTo(-66, 38, -34, 54, 0, 54)
  ctx.bezierCurveTo(34, 54, 66, 38, 70, -12)
  ctx.fill()
  for (const [x, y] of [[-40, 24], [-14, 34], [14, 34], [40, 24]] as const) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI
      line(ctx, [x - Math.cos(a) * 6, y - Math.sin(a) * 6, x + Math.cos(a) * 6, y + Math.sin(a) * 6], '#f6e8cb', 1.8)
    }
  }
  oval(ctx, 0, -12, 71, 31, '#f7f1e2')
  oval(ctx, 0, -11, 64, 26, '#26487b')
  oval(ctx, 0, -7, 60, 22, '#efe4d0')
  oval(ctx, 2, -13, 42, 17, '#fffcf3')
  oval(ctx, 9, -18, 22, 9, '#ffffff')
  line(ctx, [10, -16, 66, -66], '#7c421d', 11)
  line(ctx, [11, -18, 66, -68], '#d79a57', 7)
}

export function drawCinnamon(ctx: Ctx) {
  for (const [x, a] of [[-5, -0.25], [6, 0.2]] as const) {
    ctx.save()
    ctx.translate(x, 0)
    ctx.rotate(a)
    ctx.fillStyle = '#00101a55'
    ctx.fillRect(-11, -30, 16, 68)
    ctx.fillStyle = '#7a3716'
    ctx.fillRect(-7, -34, 14, 68)
    ctx.fillStyle = '#b4622d'
    ctx.fillRect(-1, -34, 5, 68)
    oval(ctx, 0, -34, 7, 3.4, '#d98f50')
    oval(ctx, 0, -34, 3.4, 1.6, '#58230d')
    ctx.restore()
  }
  line(ctx, [-13, 1, 0, 4, 14, 0], '#c42c38', 5)
  oval(ctx, -6, -2, 7, 4, '#d94450', 0.5)
  oval(ctx, 7, -3, 7, 4, '#d94450', -0.5)
}

export function drawBerries(ctx: Ctx) {
  for (const [x, y] of [[-8, 3], [7, 5], [0, -8]] as const) {
    dot(ctx, x - 1.5, y + 3, 8, '#00101a50')
    dot(ctx, x, y, 7.6, '#971826')
    dot(ctx, x + 1, y - 1, 6, '#d5333b')
    dot(ctx, x + 2.6, y - 3, 1.9, '#ffd2bd')
  }
}

export function sparkle(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, d = i % 2 ? r * 0.26 : r
    ctx.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d)
  }
  ctx.fill()
}
