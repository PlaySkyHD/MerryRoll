/**
 * The laid baking table of Plätzchen-Schnippen: projection of the board (seen slightly from the
 * front) and everything that never moves. Drawn once per size onto its own canvas.
 */
import { mulberry32 } from './contract'
import { height, sugarSpill, width, zones } from './cookieFlick'
import {
  dot, drawBauble, drawBerries, drawBowl, drawCandle, drawCinnamon, drawCutter, drawMug, drawPlate,
  drawRollingPin, drawTwig, font, oval, sparkle,
} from './cookieFlickArt'

type Ctx = CanvasRenderingContext2D

export interface View {
  w: number
  h: number
  /** px per board unit at the front edge. */
  unit: number
  cx: number
  baseY: number
  tilt: number
  wide: boolean
}

const far = 0.00025
/** The cloth lies this far below the board's surface. */
const cloth = -22

/** Fit the board into the stage, leaving room for the mouse above and the hint below. */
export function layout(w: number, h: number): View {
  const wide = w > h * 1.05
  const tilt = wide ? 0.92 : 1
  const depth = height * tilt / (1 + far * height)
  const bottom = Math.max(78, h * 0.118)
  const unit = Math.min((w - 14) / (width + 26), (h - bottom) / (depth + 92))
  const spare = Math.max(0, h - bottom - unit * (depth + 92))
  return { w, h, unit, cx: w / 2, baseY: h - bottom - spare * 0.45, tilt, wide }
}

/** Board position (and height above it) to stage pixels; `s` = px per unit there. */
export function project(v: View, x: number, y: number, z = 0) {
  const d = height - y
  const s = v.unit / (1 + far * d)
  return { x: v.cx + (x - width / 2) * s, y: v.baseY - (d * v.tilt + z * 0.8) * s, s }
}

/** Stage pixels back to the board plane (inverse of `project` at z = 0). */
export function unproject(v: View, px: number, py: number) {
  const q = (v.baseY - py) / v.unit
  const d = q / (v.tilt - q * far)
  return { x: width / 2 + (px - v.cx) * (1 + far * d) / v.unit, y: height - d }
}

/** Vertical share of a flat shape lying at a scale from `project`. */
export const flatness = (v: View, s: number) => v.tilt * s / v.unit

export function quad(ctx: Ctx, v: View, x0: number, y0: number, x1: number, y1: number, z = 0) {
  ctx.beginPath()
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) {
    const p = project(v, x, y, z)
    ctx.lineTo(p.x, p.y)
  }
  ctx.closePath()
}

function put(ctx: Ctx, v: View, x: number, y: number, draw: (ctx: Ctx) => void, { z = cloth, size = 1, turn = 0 } = {}) {
  const p = project(v, x, y, z)
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.scale(p.s * size, p.s * size)
  ctx.rotate(turn)
  ctx.lineCap = ctx.lineJoin = 'round'
  draw(ctx)
  ctx.restore()
}

/** Flat drawing lying on the board, in board units around (x, y). */
export function lay(ctx: Ctx, v: View, x: number, y: number, draw: (ctx: Ctx) => void) {
  const p = project(v, x, y)
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.scale(p.s, p.s * flatness(v, p.s))
  draw(ctx)
  ctx.restore()
}

/** Candles of the scene; the flames move, so the stage draws them. */
export function candles(v: View) {
  const list = v.wide
    ? [{ x: 508, y: 6, tall: 78 }, { x: 556, y: 56, tall: 56 }, { x: 606, y: 6, tall: 84 }]
    : [{ x: 372, y: -46, tall: 46 }]
  return list.map(c => {
    const p = project(v, c.x, c.y, cloth)
    return { ...c, px: p.x, py: p.y - c.tall * p.s, s: p.s }
  })
}

export const zoneColours: Record<number, string> = { 5: '#a81f33', 3: '#14604a', 2: '#d08a45', 1: '#ecc383' }

function drawCloth(ctx: Ctx, v: View) {
  const { w, h } = v
  const ground = ctx.createLinearGradient(0, 0, 0, h)
  ground.addColorStop(0, '#0a3330')
  ground.addColorStop(1, '#11493a')
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, w, h)
  // Woven checks follow the perspective of the table.
  ctx.fillStyle = '#04222a4d'
  for (let x = -1000; x < 1400; x += 92) {
    quad(ctx, v, x, -500, x + 46, 900, cloth)
    ctx.fill()
  }
  for (let y = -500; y < 900; y += 92) {
    quad(ctx, v, -1000, y, 1400, y + 46, cloth)
    ctx.fill()
  }
  ctx.fillStyle = '#dcae5a3d'
  for (let x = -978; x < 1400; x += 92) {
    quad(ctx, v, x, -500, x + 1.8, 900, cloth)
    ctx.fill()
  }
  for (let y = -478; y < 900; y += 92) {
    quad(ctx, v, -1000, y, 1400, y + 1.8, cloth)
    ctx.fill()
  }
  // Bordeaux runner under the board
  quad(ctx, v, -58, -600, 452, 1000, cloth)
  ctx.fillStyle = '#00101a55'
  ctx.fill()
  quad(ctx, v, -50, -600, 450, 1000, cloth)
  const red = ctx.createLinearGradient(0, 0, 0, h)
  red.addColorStop(0, '#6d1526')
  red.addColorStop(1, '#8a1d30')
  ctx.fillStyle = red
  ctx.fill()
  ctx.fillStyle = '#e4b766'
  for (const x of [-42, 438]) {
    quad(ctx, v, x, -600, x + 3.4, 1000, cloth)
    ctx.fill()
  }
  for (let y = -400; y < 800; y += 26)
    for (const x of [-27, 427]) lay(ctx, v, x, y, c => sparkle(c, 0, 0, 7, '#f0cf8cb0'))
}

function drawProps(ctx: Ctx, v: View, random: () => number) {
  const twig = (x: number, y: number, length: number, turn: number, size = 1) =>
    put(ctx, v, x, y, c => drawTwig(c, length, random), { turn, size })
  const bauble = (x: number, y: number, r: number, gold = false) =>
    put(ctx, v, x, y, c => drawBauble(c, r, gold ? '#dda23c' : '#c62c3a', gold ? '#7d4a12' : '#5f0f20'))
  const flour = (x: number, y: number, r: number, alpha = 0.32) =>
    put(ctx, v, x, y, c => {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
      g.addColorStop(0, `rgba(255,250,238,${alpha})`)
      g.addColorStop(0.6, `rgba(255,250,238,${alpha * 0.5})`)
      g.addColorStop(1, 'rgba(255,250,238,0)')
      c.scale(1, 0.8)
      oval(c, 0, 0, r, r, g)
      for (let i = 0; i < r * 0.7; i++) {
        const a = random() * 6.3, d = r * (0.3 + random() * 0.8)
        dot(c, Math.cos(a) * d, Math.sin(a) * d, 0.5 + random() * 1.3, '#fff9ea90')
      }
    })
  const snowSugar = (n: number, x0: number, x1: number, y0: number, y1: number) => {
    for (let i = 0; i < n; i++)
      put(ctx, v, x0 + random() * (x1 - x0), y0 + random() * (y1 - y0), c => sparkle(c, 0, 0, 3 + random() * 4, '#ffe3a0c0'))
  }

  if (v.wide) {
    flour(-160, 330, 120)
    flour(560, 470, 150)
    snowSugar(12, -260, -70, 0, 560)
    snowSugar(12, 470, 660, 80, 560)
    twig(-275, -112, 170, 0.5)
    twig(-290, -20, 150, 0.1)
    twig(-245, -120, 130, 1.0, 0.9)
    bauble(-176, 0, 24)
    bauble(-226, 38, 17, true)
    put(ctx, v, -205, -52, drawBerries, { size: 1.2 })
    put(ctx, v, -128, 118, c => drawMug(c, '#c3303c', '#741527'), { size: 1.25 })
    put(ctx, v, -140, 300, c => drawRollingPin(c, 190), { turn: -1.12, size: 0.92 })
    put(ctx, v, -190, 478, c => drawCutter(c, 'star', 1.15), { turn: 0.2 })
    put(ctx, v, -104, 512, c => drawCutter(c, 'heart', 0.95), { turn: -0.25 })
    twig(690, -120, 150, 2.5)
    for (const c of candles(v)) put(ctx, v, c.x, c.y, g => drawCandle(g, c.tall))
    put(ctx, v, 658, 60, drawBerries, { size: 1.1 })
    put(ctx, v, 556, 212, drawPlate, { size: 1.02 })
    put(ctx, v, 552, 400, drawBowl, { size: 1.05 })
    put(ctx, v, 486, 520, drawCinnamon, { size: 1.05, turn: 0.5 })
    put(ctx, v, 590, 530, c => drawCutter(c, 'star', 0.8), { turn: 0.5 })
  } else {
    flour(70, 620, 90)
    flour(330, 640, 80)
    twig(-46, -60, 104, -0.12, 0.8)
    twig(-40, -104, 110, 0.32, 0.8)
    bauble(42, -58, 14)
    bauble(14, -30, 10, true)
    twig(452, -112, 96, 2.75, 0.8)
    for (const c of candles(v)) put(ctx, v, c.x, c.y, g => drawCandle(g, c.tall, 13))
    // Tall phones show more table above and below the board.
    put(ctx, v, 62, -168, c => drawMug(c, '#c3303c', '#741527'), { size: 1 })
    put(ctx, v, 340, -196, drawPlate, { size: 0.72 })
    put(ctx, v, 200, 690, c => drawRollingPin(c, 210), { turn: -0.06, size: 0.95 })
    put(ctx, v, 26, 600, c => drawCutter(c, 'star', 0.62), { turn: 0.2 })
    put(ctx, v, 378, 602, c => drawCutter(c, 'heart', 0.62), { turn: -0.2 })
  }
}

function drawBoard(ctx: Ctx, v: View, random: () => number, seed: number) {
  // Soft shadow on the cloth, away from the candles
  for (let i = 5; i > 0; i--) {
    quad(ctx, v, -14 - i * 5, 26 - i * 6, width + 8 + i * 2, height + 14 + i * 5, cloth)
    ctx.fillStyle = '#00080f1c'
    ctx.fill()
  }
  const front = project(v, 0, height + 12), low = project(v, 0, height + 12, cloth)
  const left = project(v, -13, height + 12).x, right = project(v, width + 13, height + 12).x
  const side = ctx.createLinearGradient(0, front.y, 0, low.y)
  side.addColorStop(0, '#a35a28')
  side.addColorStop(1, '#4f220d')
  ctx.fillStyle = side
  ctx.beginPath()
  ctx.roundRect(left, front.y - 4, right - left, low.y - front.y + 4, [0, 0, 8, 8])
  ctx.fill()

  // Surface
  quad(ctx, v, -13, -9, width + 13, height + 12)
  ctx.fillStyle = '#8c4a20'
  ctx.fill()
  ctx.save()
  quad(ctx, v, 0, 0, width, height)
  const wood = ctx.createLinearGradient(project(v, 0, 270).x, 0, project(v, width, 270).x, 0)
  for (const [at, colour] of [[0, '#dd9a55'], [0.3, '#efb873'], [0.62, '#f8cd8d'], [1, '#e8ab64']] as const) wood.addColorStop(at, colour)
  ctx.fillStyle = wood
  ctx.fill()
  ctx.clip()
  for (let plank = 0; plank < 4; plank++) {
    quad(ctx, v, plank * 100, 0, plank * 100 + 100, height)
    ctx.fillStyle = plank % 2 ? '#8a3f1012' : '#fff0c814'
    ctx.fill()
    quad(ctx, v, plank * 100 - 0.8, 0, plank * 100 + 0.8, height)
    ctx.fillStyle = '#7d3c1555'
    ctx.fill()
  }
  for (let x = 5; x < width; x += 7 + random() * 9) {
    const sway = random() * 6, phase = random() * 6, dark = random() < 0.7
    ctx.strokeStyle = dark ? '#80400f26' : '#fff3ca3d'
    ctx.lineWidth = v.unit * (0.7 + random() * 1.1)
    ctx.beginPath()
    for (let y = 0; y <= height; y += 20) {
      const p = project(v, x + Math.sin(y / 70 + phase) * sway, y)
      ctx.lineTo(p.x, p.y)
    }
    ctx.stroke()
  }

  // Iced zones
  zones.forEach((zone, i) => {
    const top = zones[i - 1]?.end ?? 0
    const a = project(v, 0, top).y, b = project(v, 0, zone.end).y
    quad(ctx, v, 0, top, width, zone.end)
    ctx.fillStyle = zoneColours[zone.points]!
    ctx.globalAlpha = zone.points >= 3 ? 0.96 : zone.points === 2 ? 0.8 : 0.62
    ctx.fill()
    ctx.globalAlpha = 1
    const gloss = ctx.createLinearGradient(0, a, 0, b)
    gloss.addColorStop(0, '#fff6d838')
    gloss.addColorStop(0.22, '#fff6d808')
    gloss.addColorStop(0.8, '#2a0a0600')
    gloss.addColorStop(1, '#2a0a0638')
    ctx.fillStyle = gloss
    ctx.fill()
    const middle = (top + zone.end) / 2
    if (zone.points === 5)
      for (const [j, x] of [104, 136, 168, 200, 232, 264, 296].entries())
        lay(ctx, v, x, middle, c => sparkle(c, 0, 0, j === 3 ? 20 : j % 2 ? 9 : 13, '#ffd77ed0'))
    if (zone.points === 3)
      for (let j = 0; j < 5; j++)
        lay(ctx, v, 100 + j * 50, middle, c => {
          c.lineCap = 'round'
          for (const side of [-1, 1]) oval(c, side * 9, -2, 9, 4.6, '#6fb488a0', side * -0.45)
          dot(c, 0, 1, 3.6, '#e25a55d0')
        })
    if (zone.points === 2)
      for (let j = 0; j < 9; j++) lay(ctx, v, 88 + j * 28, middle + (j % 2 ? 9 : -9), c => sparkle(c, 0, 0, 5.5, '#fff1cf90'))
  })
  // Piped icing beads mark the borders between the zones.
  for (const zone of zones)
    for (let x = 5; x < width; x += 9.75)
      lay(ctx, v, x, zone.end, c => {
        dot(c, -0.6, 2, 4.3, '#50200c55')
        dot(c, 0, 0, 4, '#f3dfb8')
        dot(c, 0.7, -0.9, 2.7, '#fffaea')
      })
  // Big piped numbers
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  zones.forEach((zone, i) => {
    const middle = ((zones[i - 1]?.end ?? 0) + zone.end) / 2
    for (const x of [38, width - 38])
      lay(ctx, v, x, middle, c => {
        c.font = `900 50px ${font}`
        c.lineJoin = 'round'
        c.lineWidth = 9
        c.strokeStyle = '#4d1b0d66'
        c.strokeText(String(zone.points), -1, 6)
        c.lineWidth = 7
        c.strokeStyle = '#fff8e4'
        c.strokeText(String(zone.points), 0, 3)
        c.fillStyle = zone.points >= 3 ? zoneColours[zone.points]! : '#9a4d1c'
        c.fillText(String(zone.points), 0, 3)
      })
  })

  // Flour dust on the bare wood
  for (let i = 0; i < 150; i++) {
    const near = random() ** 2
    lay(ctx, v, random() * width, height - near * 230, c => dot(c, 0, 0, 0.6 + random() * 1.5, '#fffaec95'))
  }
  for (const [x, y, r] of [[70, 440, 60], [330, 500, 74], [200, 528, 90]] as const)
    lay(ctx, v, x, y, c => {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
      g.addColorStop(0, '#fffaec4d')
      g.addColorStop(1, '#fffaec00')
      c.scale(1, 0.7)
      oval(c, 0, 0, r, r, g)
    })

  // Start line
  for (let x = 14; x < width - 8; x += 13)
    lay(ctx, v, x, 478, c => dot(c, 0, 0, 1.9, '#93481d99'))

  drawSugar(ctx, v, random, seed)
  // Inner shadow of the rails
  for (const [x0, x1] of [[0, 7], [width - 7, width]] as const) {
    quad(ctx, v, x0, 0, x1, height)
    ctx.fillStyle = '#4a1c0a30'
    ctx.fill()
  }
  ctx.restore()

  // Raised rails at the sides and in front; the far edge stays open.
  const rail = (x0: number, y0: number, x1: number, y1: number) => {
    quad(ctx, v, x0, y0, x1, y1, 7)
    ctx.fillStyle = '#b9682f'
    ctx.fill()
    ctx.strokeStyle = '#f3bd78'
    ctx.lineWidth = v.unit * 1.6
    ctx.stroke()
  }
  rail(-13, -9, 0, height + 12)
  rail(width, -9, width + 13, height + 12)
  rail(-13, height, width + 13, height + 12)
  // Candy cane stripes warn of the edge.
  ctx.save()
  quad(ctx, v, 0, -10, width, 0)
  ctx.fillStyle = '#fff3d6'
  ctx.fill()
  ctx.clip()
  ctx.fillStyle = '#cf2f3b'
  for (let x = -10; x < width + 10; x += 22) {
    const a = project(v, x, 1), b = project(v, x + 8, -11), w = 11 * a.s
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(a.x + w, a.y)
    ctx.lineTo(b.x + w, b.y)
    ctx.lineTo(b.x, b.y)
    ctx.fill()
  }
  ctx.restore()
}

/** Spilled sugar: a flat heap with a clear outline, because it changes the slide. */
function drawSugar(ctx: Ctx, v: View, random: () => number, seed: number) {
  const spill = sugarSpill(seed)
  lay(ctx, v, spill.x, spill.y, c => {
    const lumps = [random() * 6, random() * 6]
    const blob = (r: number, fill: string, dy = 0) => {
      c.fillStyle = fill
      c.beginPath()
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2
        const d = r + Math.sin(a * 5 + lumps[0]!) * 1.8 + Math.sin(a * 9 + lumps[1]!) * 1.4
        c.lineTo(Math.cos(a) * d, Math.sin(a) * d + dy)
      }
      c.fill()
    }
    blob(spill.radius, '#8a4b2055', 3)
    blob(spill.radius - 0.5, '#f1f3f4')
    blob(spill.radius - 7, '#ffffff', -1)
    for (let i = 0; i < 150; i++) {
      const a = random() * 6.3, d = Math.sqrt(random()) * (spill.radius - 3)
      dot(c, Math.cos(a) * d, Math.sin(a) * d, 0.7 + random() * 1.2, ['#b9cfdd', '#dfe8ee', '#c9d8e4'][i % 3]!)
    }
    for (let i = 0; i < 46; i++) {
      const a = random() * 6.3, d = spill.radius + random() ** 2 * 22
      dot(c, Math.cos(a) * d, Math.sin(a) * d, 0.6 + random() * 1.3, '#ffffffd0')
    }
  })
}

export function drawScene(ctx: Ctx, v: View, seed: number) {
  const random = mulberry32(2026)
  drawCloth(ctx, v)
  // Warm candle light on the cloth, night blue in the corners
  const lamp = candles(v)[0]!
  const warm = ctx.createRadialGradient(lamp.px, lamp.py, 0, lamp.px, lamp.py, Math.max(v.w, v.h) * 0.6)
  warm.addColorStop(0, '#ffb35559')
  warm.addColorStop(1, '#ffb35500')
  ctx.fillStyle = warm
  ctx.fillRect(0, 0, v.w, v.h)
  drawProps(ctx, v, random)
  drawBoard(ctx, v, random, seed)
  const r = Math.hypot(v.w, v.h) / 2
  const night = ctx.createRadialGradient(v.w / 2, v.h * 0.48, r * 0.62, v.w / 2, v.h * 0.48, r * 1.04)
  night.addColorStop(0, '#07122e00')
  night.addColorStop(1, '#07122eb8')
  ctx.fillStyle = night
  ctx.fillRect(0, 0, v.w, v.h)
}
