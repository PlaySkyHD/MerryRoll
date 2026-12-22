import * as THREE from 'three'
import { DOOR, doorSpot, houseYaw, type HouseSpec } from './houses'
import { paintTexture } from './textures'
import type { Footprint } from './villageDrifts'
import { at, boxGeo, point, randomizer, roofSnow, roofSnowTint, surface, wobble, type Kit, type RoofShape } from './villageKit'

/** Half-timbered houses in three types and the village church (front towards +z). */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const QUARTER = Math.PI / 2
const FRAME = 0xf3e6cd
const IRON = 0x24242b

/** Atlas of lit glass, four cells side by side: window, leaded church window, clock, shop window. */
const CELLS = 4
export function glassTexture(): THREE.CanvasTexture {
  const S = 64
  const tex = paintTexture(S * CELLS, S, (g) => {
    const glow = (x: number, core: string, mid: string, rim: string) => {
      const l = g.createRadialGradient(x + 32, 40, 4, x + 32, 38, 44)
      l.addColorStop(0, core)
      l.addColorStop(0.55, mid)
      l.addColorStop(1, rim)
      g.fillStyle = l
      g.fillRect(x, 0, S, S)
    }
    // Window with gathered curtains and glazing bars.
    glow(0, '#fff6c4', '#ffc562', '#e98431')
    g.fillStyle = 'rgba(214, 92, 40, 0.6)'
    for (const s of [0, 1]) {
      g.beginPath()
      g.moveTo(s * 64, 0)
      g.lineTo(s ? 38 : 26, 0)
      g.quadraticCurveTo(s ? 44 : 20, 30, s ? 58 : 6, 40)
      g.lineTo(s * 64, 64)
      g.fill()
    }
    g.fillStyle = '#7a3a1c'
    g.fillRect(30, 0, 4, 64)
    g.fillRect(0, 26, 64, 4)
    // Leaded church window: warm diamonds with a few colored panes.
    glow(64, '#ffeeb0', '#ffb84e', '#d9762c')
    const stained = ['rgba(200,50,40,0.55)', 'rgba(60,110,190,0.5)', 'rgba(70,150,80,0.45)']
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 4; j++) {
        if ((i * 3 + j * 5) % 4 !== 0) continue
        const cx = 64 + 8 + j * 16
        const cy = 4 + i * 8
        g.fillStyle = stained[(i + j) % 3]!
        g.beginPath()
        g.moveTo(cx, cy - 6)
        g.lineTo(cx + 8, cy)
        g.lineTo(cx, cy + 6)
        g.lineTo(cx - 8, cy)
        g.fill()
      }
    }
    g.strokeStyle = 'rgba(80, 40, 25, 0.75)'
    g.lineWidth = 1.5
    g.save()
    g.beginPath()
    g.rect(64, 0, 64, 64)
    g.clip()
    for (let i = -8; i < 16; i++) {
      g.beginPath()
      g.moveTo(64 + i * 16, 0)
      g.lineTo(64 + i * 16 + 128, 64)
      g.moveTo(64 + i * 16, 0)
      g.lineTo(64 + i * 16 - 128, 64)
      g.stroke()
    }
    g.restore()
    // Clock face.
    g.fillStyle = '#ffe2a0'
    g.fillRect(128, 0, 64, 64)
    g.strokeStyle = '#6b3416'
    g.fillStyle = '#6b3416'
    g.lineWidth = 3
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      const inner = i % 3 === 0 ? 20 : 23
      g.beginPath()
      g.moveTo(160 + inner * Math.sin(a), 32 - inner * Math.cos(a))
      g.lineTo(160 + 27 * Math.sin(a), 32 - 27 * Math.cos(a))
      g.stroke()
    }
    g.lineWidth = 5
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(149, 22)
    g.lineTo(160, 32)
    g.lineTo(178, 23)
    g.stroke()
    // Shop window with shelves full of baked goods.
    glow(192, '#fff3b8', '#ffc05c', '#ee8c38')
    g.fillStyle = '#7a3a1c'
    for (const y of [28, 54]) g.fillRect(192, y, 64, 4)
    g.fillStyle = '#a85a26'
    for (let i = 0; i < 6; i++) {
      g.beginPath()
      g.arc(199 + i * 10, 28, i % 2 ? 4 : 3, Math.PI, 0)
      g.arc(199 + i * 10, 54, i % 2 ? 3.5 : 5, Math.PI, 0)
      g.fill()
    }
    g.fillStyle = '#7a3a1c'
    g.fillRect(222, 0, 3, 64)
    // The panes sit deep in the wall: shade falls in from the lintel and the left jamb.
    for (const x of [0, 64, 192]) {
      const lintel = g.createLinearGradient(0, 0, 0, 20)
      lintel.addColorStop(0, 'rgba(70, 26, 14, 0.75)')
      lintel.addColorStop(1, 'rgba(70, 26, 14, 0)')
      g.fillStyle = lintel
      g.fillRect(x, 0, 64, 20)
      const jamb = g.createLinearGradient(x, 0, x + 13, 0)
      jamb.addColorStop(0, 'rgba(70, 26, 14, 0.6)')
      jamb.addColorStop(1, 'rgba(70, 26, 14, 0)')
      g.fillStyle = jamb
      g.fillRect(x, 0, 13, 64)
    }
  })
  tex.anisotropy = 4
  return tex
}

/** Maps a geometry's own xy bounding box onto one atlas cell. */
function toCell(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  g.computeBoundingBox()
  const b = g.boundingBox!
  const p = g.getAttribute('position')
  const uv = g.getAttribute('uv')
  const pad = 0.012
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) - b.min.x) / (b.max.x - b.min.x)
    uv.setXY(i, (cell + pad + u * (1 - 2 * pad)) / CELLS, pad + ((p.getY(i) - b.min.y) / (b.max.y - b.min.y)) * (1 - 2 * pad))
  }
  return g
}

interface WindowOptions {
  shutters?: number
  /** Window box with greenery and red berries. */
  flowers?: boolean
  cell?: number
  light?: number
  /** Plaster around it, for the soft shade the frame throws. */
  wall?: number
}

/** Soft contact shade on a wall: dark along one edge, melting into the plaster below or to the right. */
function shade(k: Kit, m: THREE.Matrix4, x: number, y: number, w: number, h: number, wall: number, to: 'down' | 'right', strength = 0.5) {
  const plaster = new THREE.Color(wall)
  k.paint.add(
    new THREE.PlaneGeometry(w, h).translate(x + w / 2, y - h / 2, 0.004),
    (px, py, _z, out) => {
      const far = to === 'down' ? (y - py) / h : (px - x) / w
      out.copy(plaster).multiplyScalar(far > 0.5 ? 0.97 : 1 - strength)
    },
    m,
  )
}

/** Lit window on a wall frame `m` (x along the wall, z outwards); `y` is its middle. */
function windowOn(k: Kit, m: THREE.Matrix4, x: number, y: number, w: number, h: number, o: WindowOptions = {}) {
  const light = new THREE.Color(1, 1, 1).multiplyScalar(o.light ?? 1)
  k.glass.add(toCell(new THREE.PlaneGeometry(w, h), o.cell ?? 0).translate(x, y, 0.014), light, m)
  k.glows.push({ position: point(m, x, y, 0.02), facing: new THREE.Vector3(0, 0, 1).transformDirection(m), reach: 0.95, power: 1.05 * (o.light ?? 1) * Math.min(1.5, (w * h) / 0.06) })
  const f = 0.032
  if (o.wall !== undefined) {
    const half = w / 2 + f + (o.shutters !== undefined ? 0.105 : 0.03)
    shade(k, m, x - half, y - h / 2 - (o.flowers ? 0.075 : 0.034), 2 * half, 0.1, o.wall, 'down', 0.5)
    shade(k, m, x + half, y + h / 2 + 0.02, 0.055, h + 0.05, o.wall, 'right', 0.42)
  }
  for (const s of [-1, 1]) {
    k.box(f, h + 2 * f, 0.04, x + s * (w + f) / 2, y, 0.02, FRAME, m)
    if (o.shutters !== undefined) {
      const sx = x + s * (w / 2 + f + 0.055)
      k.box(0.1, h + 0.04, 0.028, sx, y, 0.02, o.shutters, m)
      for (const t of [-0.26, 0.26]) k.box(0.068, h * 0.32, 0.012, sx, y + t * h, 0.036, new THREE.Color(o.shutters).multiplyScalar(0.62), m)
    }
  }
  k.box(w, f, 0.04, x, y + (h + f) / 2, 0.02, FRAME, m)
  const bottom = y - h / 2
  if (o.flowers) {
    k.box(w + 0.1, 0.075, 0.1, x, bottom - 0.04, 0.06, 0x7d4528, m)
    for (let i = 0; i < 4; i++) {
      const fx = x + (i / 3 - 0.5) * w
      k.paint.add(new THREE.IcosahedronGeometry(0.052).translate(fx, bottom + 0.01, 0.07), 0x2c6b3c, m)
      k.paint.add(new THREE.OctahedronGeometry(0.022).translate(fx + 0.02, bottom + 0.035, 0.115), 0xc22532, m)
    }
    k.heap(w * 0.8, 0.045, 0.07, x, bottom + 0.035, 0.05, m, x * 9, 8)
  } else {
    k.box(w + 0.12, 0.035, 0.08, x, bottom - 0.018, 0.04, FRAME, m)
    k.heap(w + 0.12, 0.05, 0.085, x, bottom - 0.004, 0.045, m, x * 7, 8)
  }
}

/** Fir wreath with a red bow. */
export function wreath(k: Kit, m: THREE.Matrix4, x: number, y: number, z: number, r: number) {
  k.paint.add(
    new THREE.TorusGeometry(r, r * 0.36, 5, 12).translate(x, y, z),
    (px, py, _z, out) => out.set(Math.sin(px * 90) * Math.cos(py * 80) > 0.1 ? 0x3c8a4a : 0x1f5a33),
    m,
  )
  for (const s of [-1, 1]) k.box(r * 0.62, r * 0.4, r * 0.3, x + s * r * 0.36, y - r * 0.95, z + r * 0.35, 0xc22532, m, 0, s * 0.5)
}

/** Doorway with a warm hall behind it; the leaf itself moves (see villageDoors.ts). */
function door(k: Kit, m: THREE.Matrix4, x: number, color: number, seed: number, depth = 0.09) {
  const { width: w, height: h, sill } = DOOR
  // Hall light, darker towards the floor. Residents vanish behind this pane.
  const hall = toCell(new THREE.PlaneGeometry(w, h, 1, 3).translate(x, sill + h / 2, 0.045), 0)
  const uv = hall.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.09, 0.45)
  k.glass.add(hall, (_x, y, _z, out) => out.setRGB(0.95, 0.72, 0.42).multiplyScalar(0.45 + 0.5 * THREE.MathUtils.smoothstep(y, sill, sill + h)), m)
  k.doors.push({ hinge: at(x - w / 2, sill, 0.068, 0, 1, m), color })
  const z = 0.09 - depth / 2
  for (const s of [-1, 1]) k.box(0.05, h + 0.08, depth, x + s * (w / 2 + 0.025), h / 2 + sill, z, 0x5a3322, m)
  k.box(w + 0.1, 0.05, depth, x, h + sill + 0.025, z, 0x5a3322, m)
  k.box(w + 0.22, 0.07, 0.22, x, 0.035, 0.11, 0x8d8a92, m)
  // Little canopy with its own snow cushion.
  k.box(w + 0.2, 0.035, 0.24, x, h + 0.14, 0.12, 0x5a3322, m, 0.28)
  k.heap(w + 0.22, 0.08, 0.25, x, h + 0.14, 0.12, m, seed)
}

interface RoofOptions {
  color: number
  thickness: number
  /** Below 1 some snow has slid off and the lowest rows of tiles show. */
  cover?: number
  icicles?: number
}

/** Saddle roof with ridge along x at height `y`: boards, visible tile rows, snow and icicles. */
function saddleRoof(k: Kit, m: THREE.Matrix4, y: number, r: RoofShape, seed: number, o: RoofOptions) {
  const rnd = randomizer(seed * 31 + 5)
  const angle = Math.atan(r.slope)
  const len = r.reach / Math.cos(angle)
  for (const s of [-1, 1]) {
    const slab = at(0, y, 0, s > 0 ? 0 : Math.PI, 1, m).multiply(new THREE.Matrix4().makeRotationX(angle))
    k.box(r.length, 0.07, len, 0, -0.035, len / 2, 0x4c2a20, slab)
    // Single tiles where they can be seen, plain rows elsewhere.
    const seen = new THREE.Vector3(0, 0, 1).transformDirection(slab).z > -0.3
    for (let i = 0; i < 2 && seen; i++) {
      const n = Math.round(r.length / 0.105)
      const step = r.length / n
      for (let j = 0; j < n; j++) {
        const c = new THREE.Color(o.color).multiplyScalar(0.74 + rnd() * 0.42)
        const x = (j + 0.5 + (i % 2) * 0.5) * step - r.length / 2
        if (x > r.length / 2) continue
        const drop = rnd() * 0.012
        k.paint.add(
          surface(2, 2, (u, v, out) => {
            const bow = 1 - (2 * u - 1) ** 2
            out.set(x + (u - 0.5) * step * 0.94, [0.012, 0.03, -0.012][Math.round(v * 2)]! + i * 0.011 + 0.016 * bow, len + 0.018 + drop - i * 0.115 - [0.15, 0, 0][Math.round(v * 2)]! + 0.02 * bow * Math.min(1, v * 2))
          }),
          c,
          slab,
        )
      }
    }
    for (let i = seen ? 2 : 0; i < 4; i++) {
      const c = new THREE.Color(o.color).multiplyScalar((i % 2 ? 0.72 : 1) + rnd() * 0.08)
      k.box(r.length + 0.01, 0.03, 0.13, 0, 0.002 + i * 0.007, len - 0.055 - i * 0.12, c, slab)
    }
    if (o.icicles) {
      // Clusters of long and short ones.
      const n = Math.round(o.icicles * (seen ? 1.7 : 0.7))
      for (let i = 0; i < n; i++) {
        const x = ((i + rnd()) / n - 0.5) * (r.length - 0.08)
        const long = 0.5 + 0.5 * wobble(x * 4, seed + s)
        k.icicle(x, y - r.reach * r.slope - 0.035, s * (r.reach + 0.005), 0.05 + 0.24 * long * rnd() ** 1.5, m)
      }
    }
  }
  k.snow.add(roofSnow(r, o.thickness, seed, o.cover).translate(0, y + 0.02, 0), (x, py, z, out) => {
    const tint = roofSnowTint(r, o.thickness) as (x: number, y: number, z: number, out: THREE.Color) => void
    tint(x, py - y, z, out)
  }, m)
}

/** Plaster walls with a saddle roof along x, fine enough on the visible sides for baked light. */
function gabledBody(k: Kit, m: THREE.Matrix4, length: number, span: number, y0: number, h: number, rise: number, color: number) {
  const wall = new THREE.Color(color)
  const half = span / 2
  // Weathered plaster: damp at the foot, faint patches.
  const tint = (x: number, y: number, z: number, out: THREE.Color) =>
    out.copy(wall).multiplyScalar((0.86 + 0.14 * THREE.MathUtils.smoothstep(y, y0, y0 + 0.4)) * (1 + 0.035 * wobble(x * 3.1 + y * 2.3 + z * 2.7, color % 17)))
  const face = (frame: THREE.Matrix4, w: number, top: (x: number) => number, even: boolean) => {
    const away = new THREE.Vector3(0, 0, 1).transformDirection(m.clone().multiply(frame)).z < -0.3
    const cols = away ? 2 : Math.max(2, 2 * Math.round(w / 0.3))
    const rows = away ? 1 : Math.max(2, Math.round((top(0) - y0) / 0.15))
    const g = surface(cols, rows, (u, v, out) => {
      const x = (u - 0.5) * w
      // Rows gather under the eaves and at the foot, where the light changes fastest.
      const t = even ? v : 0.5 - 0.5 * Math.sin((0.5 - v) * Math.PI)
      out.set(x, THREE.MathUtils.lerp(top(x), y0, t), 0)
    })
    k.paint.add(g.applyMatrix4(frame), tint, m)
  }
  for (const s of [0, 1]) face(at(0, 0, s ? -half : half, s * Math.PI), length, () => h, false)
  for (const s of [-1, 1]) face(at((s * length) / 2, 0, 0, s * QUARTER), span, (x) => h + rise * (1 - Math.abs(x) / half), true)
}

/** Posts, rails and braces on a rectangular wall; `wall` is the plaster they shade. */
function timbering(k: Kit, m: THREE.Matrix4, w: number, y0: number, y1: number, posts: number, color: number, wall: number, braces = true) {
  const t = 0.06
  const h = y1 - y0
  for (const y of [y0 + t / 2, y1 - t / 2]) k.box(w + 0.02, t, 0.035, 0, y, 0.008, color, m)
  shade(k, m, -w / 2, y1 - t, w, 0.09, wall, 'down', 0.45)
  for (let i = 0; i <= posts; i++) {
    const x = (i / posts - 0.5) * (w - t)
    k.box(t, h, 0.035, x, (y0 + y1) / 2, 0.008, new THREE.Color(color).multiplyScalar(0.88 + 0.24 * ((i * 0.618) % 1)), m)
    if (i < posts) shade(k, m, x + t / 2, y1 - t, 0.05, h - 2 * t, wall, 'right', 0.4)
  }
  if (!braces) return
  const bay = (w - t) / posts
  for (const s of [-1, 1]) {
    k.beam(V(s * (w / 2 - t / 2), y0, 0.006), V(s * (w / 2 - bay * 0.9), y1 - t, 0.006), 0.045, color, m)
  }
}

function gableTimber(k: Kit, m: THREE.Matrix4, span: number, h: number, rise: number, color: number) {
  const z = 0.006
  k.box(span, 0.06, 0.035, 0, h, 0.008, color, m)
  const y = h + rise * 0.46
  const half = (span / 2) * 0.54
  k.box(half * 2, 0.05, 0.035, 0, y, 0.008, color, m)
  k.box(0.05, rise * 0.5, 0.035, 0, h + rise * 0.72, 0.008, color, m)
  for (const s of [-1, 1]) k.beam(V(s * span * 0.42, h, z), V(s * half * 0.62, y, z), 0.045, color, m)
}

/** Barge boards along the gable edge, just in front of the wall. */
function bargeBoards(k: Kit, m: THREE.Matrix4, r: RoofShape, y: number, color: number) {
  for (const s of [-1, 1]) {
    k.beam(V(0, y - 0.05, 0), V(s * r.reach, y - 0.05 - r.reach * r.slope, 0), 0.07, color, m)
  }
}

function chimney(k: Kit, m: THREE.Matrix4, x: number, y: number, z: number, smoke: boolean) {
  k.box(0.2, 0.62, 0.2, x, y, z, (_x, py, _z, out) => out.set(0x9a4a38).multiplyScalar(py > y ? 1 : 0.7), m)
  k.box(0.26, 0.05, 0.26, x, y + 0.31, z, 0x6d5a58, m)
  k.heap(0.27, 0.1, 0.27, x, y + 0.33, z, m, x * 5 + 3, 8)
  if (smoke) k.plumes.push({ position: point(m, x, y + 0.44, z), kind: 'smoke' })
}

export function houseFootprint(h: HouseSpec): Footprint {
  const gap = { x: doorSpot(h.type).x, half: DOOR.width / 2 + 0.14 }
  if (h.type === 'gable') return { w: 1.2, d: 1.47, gap }
  return { w: h.type === 'bakery' ? 1.81 : 1.65, d: 1.28, gap }
}

export function buildHouse(k: Kit, p: HouseSpec, seed: number) {
  const m = at(p.x, 0, p.z, houseYaw(p), p.scale)
  const timber = p.timber
  const roof = (r: RoofShape, y: number, frame: THREE.Matrix4, thickness: number, cover = 1, icicles = 10) =>
    saddleRoof(k, frame, y, r, seed, { color: p.roof, thickness, cover, icicles })

  if (p.type === 'gable') {
    // Tall narrow house: jettied upper floor, gable with attic window to the street.
    const W = 1.26
    const D = 1.45
    const side = at(0, 0, 0, -QUARTER, 1, m)
    gabledBody(k, side, D - 0.06, W - 0.12, 0, 0.66, 0.1, p.wall)
    const jetty = at(0, 0, 0.03, 0, 1, m)
    const js = at(0, 0, 0.03, -QUARTER, 1, m)
    gabledBody(k, js, D, W, 0.64, 1.18, 0.86, p.wall)
    k.box(W + 0.03, 0.12, D + 0.02, 0, 0.06, 0, 0x827f88, m) // stone plinth
    const lower = at(0, 0, D / 2 - 0.03, 0, 1, m)
    const upper = at(0, 0, D / 2, 0, 1, jetty)
    timbering(k, lower, W - 0.12, 0.1, 0.64, 3, timber, p.wall, false)
    timbering(k, upper, W, 0.64, 1.18, 3, timber, p.wall)
    for (let i = 0; i < 6; i++) k.box(0.06, 0.06, 0.1, (i / 5 - 0.5) * (W - 0.1), 0.63, 0.0, timber, upper)
    gableTimber(k, upper, W, 1.18, 0.86, timber)
    for (const s of [-1, 1]) {
      const wall = at(s * (W / 2), 0, 0.03, s * QUARTER, 1, m)
      timbering(k, wall, D, 0.64, 1.18, 4, timber, p.wall, false)
      for (const x of [-0.36, 0.36]) windowOn(k, wall, x, 0.93, 0.2, 0.26, { wall: p.wall })
    }
    door(k, at(0, 0, doorSpot('gable').z, 0, 1, m), doorSpot('gable').x, p.door, seed, 0.14)
    windowOn(k, lower, -0.26, 0.38, 0.24, 0.26, { wall: p.wall, shutters: p.shutters })
    for (const x of [-0.31, 0.31]) windowOn(k, upper, x, 0.97, 0.2, 0.26, { wall: p.wall, shutters: p.shutters, flowers: x < 0 })
    windowOn(k, upper, 0, 1.42, 0.2, 0.22, { wall: p.wall, light: 0.9 })
    const r: RoofShape = { length: D + 0.3, reach: W / 2 + 0.17, slope: 0.86 / (W / 2) }
    roof(r, 1.18 + 0.86 + 0.05, js, 0.15)
    bargeBoards(k, at(0, 0, (D + 0.3) / 2, 0, 1, jetty), r, 2.07, 0x6b3b28)
    chimney(k, m, 0.3, 1.86, -0.35, !!p.smoke)
  } else {
    const W = p.type === 'bakery' ? 1.78 : 1.62
    const D = 1.25
    const H = p.type === 'bakery' ? 1.02 : 1.14
    const rise = p.type === 'bakery' ? 0.68 : 0.76
    gabledBody(k, m, W, D, 0, H, rise, p.wall)
    k.box(W + 0.03, 0.11, D + 0.03, 0, 0.055, 0, 0x827f88, m)
    const front = at(0, 0, D / 2, 0, 1, m)
    for (const s of [-1, 1]) {
      const wall = at((s * W) / 2, 0, 0, s * QUARTER, 1, m)
      timbering(k, wall, D, 0.09, H, 3, timber, p.wall)
      gableTimber(k, wall, D, H, rise, timber)
      windowOn(k, wall, 0, H * 0.62, 0.24, 0.3, { wall: p.wall, shutters: p.shutters })
      windowOn(k, wall, 0, H + rise * 0.24, 0.17, 0.17, { wall: p.wall, light: 0.85 })
    }
    const slope = rise / (D / 2)
    const r: RoofShape = { length: W + 0.3, reach: D / 2 + 0.13, slope }
    const ridge = H + rise + 0.05
    if (p.type === 'eaves') {
      timbering(k, front, W, 0.09, 0.6, 3, timber, p.wall, false)
      timbering(k, front, W, 0.58, H, 3, timber, p.wall, false)
      door(k, front, doorSpot('eaves').x, p.door, seed)
      for (const x of [-0.53, 0.53]) {
        windowOn(k, front, x, 0.36, 0.24, 0.26, { wall: p.wall, shutters: p.shutters })
        windowOn(k, front, x, 0.86, 0.22, 0.26, { wall: p.wall, shutters: p.shutters, flowers: true })
      }
      roof(r, ridge, m, 0.16, 0.9, 12)
      for (const x of [-0.42, 0.42]) dormer(k, m, x, H + 0.27, p, seed + x * 10)
      chimney(k, m, 0, ridge + 0.05, -0.16, !!p.smoke)
    } else {
      timbering(k, front, W, 0.09, H, 4, timber, p.wall)
      // Shop window under a small striped awning, door on the other side.
      windowOn(k, front, -0.42, 0.42, 0.56, 0.36, { wall: p.wall, cell: 3 })
      for (let i = 0; i < 8; i++) {
        k.box(0.1, 0.02, 0.26, -0.42 + (i - 3.5) * 0.1, 0.71, 0.12, i % 2 ? 0xf6ead2 : p.shutters, front, 0.42)
      }
      k.heap(0.8, 0.07, 0.14, -0.42, 0.74, 0.06, front, seed + 3, 10)
      door(k, front, doorSpot('bakery').x, p.door, seed)
      roof(r, ridge, m, 0.17, 1, 10)
      // Bay with its own gable, resting on brackets in front of the eaves.
      const bay = D / 2 + 0.2
      const cross = at(0, 0, bay - (D - 0.2) / 2, -QUARTER, 1, m)
      gabledBody(k, cross, D - 0.2, 0.74, 0.8, H + 0.3, 0.38, p.wall)
      const cf = at(0, 0, bay, 0, 1, m)
      for (const x of [-0.31, 0.31]) k.beam(V(x, 0.6, -0.19), V(x, 0.82, -0.02), 0.05, timber, cf)
      gableTimber(k, cf, 0.74, H + 0.3, 0.38, timber)
      timbering(k, cf, 0.74, 0.8, H + 0.3, 2, timber, p.wall, false)
      windowOn(k, cf, -0.17, H + 0.02, 0.19, 0.24, { wall: p.wall, flowers: true })
      windowOn(k, cf, 0.17, H + 0.02, 0.19, 0.24, { wall: p.wall, flowers: true })
      const cr: RoofShape = { length: D, reach: 0.49, slope: 0.38 / 0.37 }
      saddleRoof(k, at(0, 0, bay + 0.12 - D / 2, -QUARTER, 1, m), H + 0.73, cr, seed + 9, { color: p.roof, thickness: 0.13, icicles: 5 })
      bargeBoards(k, at(0, 0, bay + 0.12, 0, 1, m), cr, H + 0.71, 0x6b3b28)
      chimney(k, m, 0.62, ridge - 0.06, -0.12, !!p.smoke)
    }
  }
  const s = p.scale
  for (const x of [-0.4, 0.4]) k.halos.push({ position: point(m, x, 0.85, 0.85), color: 0x4c2f10, size: 1.15 * s })
  const spill = point(m, 0, 0, 1.35)
  k.pools.push({ x: spill.x, z: spill.z, size: 3.1 * s, color: 0x6a3c12 })
}

/** Small roof house on the front slope with a window and a snow cap. */
function dormer(k: Kit, m: THREE.Matrix4, x: number, y: number, p: HouseSpec, seed: number) {
  const w = 0.34
  const depth = 0.55
  const f = at(x, 0, 0.62 - depth / 2, -QUARTER, 1, m)
  gabledBody(k, f, depth, w, y - 0.25, y + 0.2, 0.15, p.wall)
  const face = at(x, 0, 0.62, 0, 1, m)
  windowOn(k, face, 0, y + 0.05, 0.18, 0.2, { wall: p.wall })
  const r: RoofShape = { length: depth + 0.1, reach: w / 2 + 0.07, slope: 0.15 / (w / 2) }
  for (const s of [-1, 1]) {
    k.beam(V(0, y + 0.37, 0.05), V(s * r.reach, y + 0.37 - r.reach * r.slope, 0.05), 0.045, 0x6b3b28, face)
  }
  k.snow.add(roofSnow(r, 0.095, seed).translate(0, y + 0.38, 0), (_x, py, _z, out) => out.set(py < y + 0.32 ? 0xc4d1f0 : 0xf6f8ff), f)
}

/** Panel with a pointed arch, used for church windows and the portal. */
function archShape(w: number, h: number): THREE.Shape {
  const s = new THREE.Shape()
  const spring = h - w * 0.8
  s.moveTo(-w / 2, 0)
  s.lineTo(w / 2, 0)
  s.lineTo(w / 2, spring)
  s.quadraticCurveTo(w / 2, h - w * 0.25, 0, h)
  s.quadraticCurveTo(-w / 2, h - w * 0.25, -w / 2, spring)
  return s
}

function archWindow(k: Kit, m: THREE.Matrix4, x: number, y: number, w: number, h: number) {
  const trim = new THREE.ExtrudeGeometry(archShape(w + 0.12, h + 0.12), { depth: 0.03, bevelEnabled: false, curveSegments: 5 })
  k.paint.add(trim.translate(x, y - 0.05, 0), 0xd9cdb8, m)
  k.glass.add(toCell(new THREE.ShapeGeometry(archShape(w, h), 5), 1).translate(x, y, 0.036), 0xffffff, m)
  k.box(w + 0.2, 0.05, 0.1, x, y - 0.06, 0.04, 0xb9ac9a, m)
  k.heap(w + 0.18, 0.06, 0.1, x, y - 0.04, 0.05, m, x * 3 + 1, 8)
}

/** Village church: buttressed nave, sturdy tower with belfry and an eight-sided slate spire. */
export const churchYaw = (p: { x: number; z: number; yaw?: number }) => p.yaw ?? Math.atan2(-p.x, -p.z)
export const CHURCH_NAVE: Footprint = { w: 1.98, d: 2.78, z: -1.05, high: 0.32, wide: 0.6 }
export const CHURCH_TOWER: Footprint = { w: 1.12, d: 1.12, z: 0.72, gap: { x: 0, half: 0.42 }, high: 0.26, wide: 0.45 }

export function buildChurch(k: Kit, p: { x: number; z: number; scale: number; yaw?: number }) {
  const m = at(p.x, 0, p.z, churchYaw(p), p.scale)
  const W = 1.9
  const H = 1.45
  const D = 2.7
  const nz = -1.05
  const stone = 0xeadfc9
  const trim = 0xb9ac9a
  const slate = 0x56647e
  const nave = at(0, 0, nz, -QUARTER, 1, m)
  gabledBody(k, nave, D, W, 0, H, 0.95, stone)
  k.box(W + 0.08, 0.2, D + 0.08, 0, 0.1, nz, trim, m)
  const r: RoofShape = { length: D + 0.24, reach: W / 2 + 0.18, slope: 0.95 / (W / 2) }
  saddleRoof(k, nave, H + 1.0, r, 41, { color: slate, thickness: 0.17, cover: 0.9, icicles: 14 })
  for (const s of [-1, 1]) {
    const wall = at((s * W) / 2, 0, nz, s * QUARTER, 1, m)
    for (const x of [-0.9, 0, 0.9]) archWindow(k, wall, x, 0.48, 0.3, 0.8)
    for (const x of [-1.32, -0.45, 0.45, 1.32]) {
      k.box(0.17, 0.95, 0.26, x, 0.47, 0.13, stone, wall)
      k.box(0.21, 0.05, 0.32, x, 0.98, 0.14, trim, wall, 0.5)
      k.heap(0.22, 0.12, 0.34, x, 0.97, 0.14, wall, x + 5, 8)
    }
  }
  // Tower with quoins, string courses and louvred bell openings.
  const T = 1.0
  const TH = 2.62
  const tz = 0.72
  const tower = new THREE.Color(stone)
  k.paint.add(new THREE.BoxGeometry(T, TH, T, 5, 12, 5).translate(0, TH / 2, tz), (x, y, z, out) => out.copy(tower).multiplyScalar(0.95 + 0.06 * wobble(x * 3 + z * 2 + y * 1.7, 9)), m)
  k.box(T + 0.12, 0.22, T + 0.12, 0, 0.11, tz, trim, m)
  for (const y of [1.28, TH - 0.04]) k.box(T + 0.09, 0.075, T + 0.09, 0, y, tz, trim, m)
  k.heap(T + 0.12, 0.06, T + 0.12, 0, 1.3, tz, m, 4)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const long = i % 2 ? 0.2 : 0.13
        k.box(long, 0.14, 0.33 - long, sx * (T / 2 - long / 2 + 0.015), 0.32 + i * 0.26, tz + sz * (T / 2 - (0.33 - long) / 2 + 0.015), 0xcdbfa8, m)
      }
    }
  }
  const front = at(0, 0, tz + T / 2, 0, 1, m)
  for (const q of [0, 1, 3]) {
    const face = at(0, 0, tz, q * QUARTER, 1, m).multiply(at(0, 0, T / 2))
    for (const x of [-0.16, 0.16]) {
      k.paint.add(new THREE.ShapeGeometry(archShape(0.2, 0.42), 4).translate(x, 2.08, 0.012), 0x3a2a28, face)
      for (let i = 0; i < 3; i++) k.box(0.18, 0.025, 0.05, x, 2.14 + i * 0.1, 0.02, trim, face, 0.5)
    }
    if (q !== 0) archWindow(k, face, 0, 1.45, 0.2, 0.42)
  }
  k.glass.add(toCell(new THREE.CircleGeometry(0.21, 24), 2).translate(0, 1.72, 0.04), 0xffffff, front)
  k.paint.add(new THREE.TorusGeometry(0.225, 0.028, 6, 24).translate(0, 1.72, 0.035), 0xe0a526, front)
  // Portal with steps and wreath.
  k.paint.add(new THREE.ExtrudeGeometry(archShape(0.56, 0.96), { depth: 0.07, bevelEnabled: false, curveSegments: 6 }), trim, front)
  k.paint.add(new THREE.ExtrudeGeometry(archShape(0.4, 0.82), { depth: 0.085, bevelEnabled: false, curveSegments: 6 }), 0x7a3d26, front)
  k.box(0.02, 0.68, 0.1, 0, 0.36, 0.04, 0x3f1f14, front)
  wreath(k, front, 0, 0.5, 0.11, 0.1)
  k.box(0.8, 0.07, 0.3, 0, 0.035, 0.15, 0x9a969c, front)

  // Bell-cast eaves flow into the octagonal spire; snow lies on the eaves and in patches above.
  const spire: [number, number][] = [[0.8, 0], [0.56, 0.24], [0.4, 0.62], [0.2, 1.05], [0.02, 1.45]]
  for (let i = 0; i < spire.length - 1; i++) {
    const [r0, y0] = spire[i]!
    const [r1, y1] = spire[i + 1]!
    const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, 8, 1, true).toNonIndexed()
    g.computeVertexNormals()
    k.paint.add(g.rotateY(Math.PI / 8).translate(0, TH + (y0 + y1) / 2, tz), new THREE.Color(slate).multiplyScalar(0.82 + i * 0.08), m)
  }
  k.snow.add(
    ringSnow([[0.8, -0.02], [0.77, 0.06], [0.61, 0.21], [0.46, 0.46], [0.42, 0.5]], 0.05).translate(0, TH, tz),
    (_x, y, _z, out) => out.set(y < TH + 0.03 ? 0xa9bbe6 : 0xf6f8ff),
    m,
  )
  k.snow.add(ringSnow([[0.2, 1.12], [0.19, 1.15], [0.04, 1.47], [0.0, 1.49]], 0.04).translate(0, TH, tz), 0xf6f8ff, m)
  const top = TH + 1.45
  k.paint.add(new THREE.SphereGeometry(0.075, 10, 8).translate(0, top + 0.05, tz), 0xe0a526, m)
  k.box(0.045, 0.32, 0.045, 0, top + 0.24, tz, 0xe0a526, m)
  k.box(0.19, 0.045, 0.045, 0, top + 0.28, tz, 0xe0a526, m)

  k.halos.push({ position: point(m, 0, 1.72, 1.35), color: 0x6a4216, size: 1.2 * p.scale })
  const spill = point(m, 0, 0, 2.0)
  k.pools.push({ x: spill.x, z: spill.z, size: 3.2, color: 0x6a3c12 })
}

/** Snow wrapped around the spire with a wavy lower edge. */
function ringSnow(profile: [number, number][], wave: number): THREE.BufferGeometry {
  const seg = 24
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y))
  const g = new THREE.LatheGeometry(pts, seg)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i))
    const row = i % pts.length
    if (row >= pts.length - 2 && pts[row]!.x > 0.1) p.setY(i, p.getY(i) + wave * Math.sin(a * 5) + wave * 0.8 * Math.sin(a * 8 + 1))
  }
  g.computeVertexNormals()
  return g
}

/** Street lamp: iron post, four panes, snow on the roof, a small wreath below the lamp. */
export function buildLantern(k: Kit, x: number, y: number, z: number, decorated: boolean) {
  const m = at(x, y, z)
  k.paint.add(new THREE.CylinderGeometry(0.03, 0.045, 1.22, 7).translate(0, 0.62, 0), IRON, m)
  k.paint.add(new THREE.CylinderGeometry(0.07, 0.12, 0.16, 8).translate(0, 0.08, 0), IRON, m)
  k.paint.add(new THREE.TorusGeometry(0.045, 0.018, 5, 8).rotateX(QUARTER).translate(0, 0.95, 0), IRON, m)
  k.box(0.25, 0.04, 0.25, 0, 1.25, 0, IRON, m)
  k.lamp.add(boxGeo(0.2, 0.25, 0.2, 0, 1.395, 0), 0xffffff, m)
  k.paint.add(new THREE.ConeGeometry(0.22, 0.13, 4).rotateY(Math.PI / 4).translate(0, 1.58, 0), IRON, m)
  k.heap(0.3, 0.13, 0.3, 0, 1.555, 0, m, x * 3 + z)
  k.heap(0.36, 0.07, 0.34, 0, 0, 0, m, x + z * 2, 10)
  if (decorated) wreath(k, m, 0, 1.12, 0.06, 0.085)
  k.glows.push({ position: point(m, 0, 1.38, 0), reach: 2.6, power: 1.5 })
  k.halos.push({ position: point(m, 0, 1.4, 0), color: 0xc88a3a, size: 1.5 })
  k.pools.push({ x, z, size: 3.0, color: 0x8a5a22 })
}
