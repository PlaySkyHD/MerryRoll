import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paintTexture } from './textures'
import { drapeRadius, radiusAt, random, type Branch } from './treeFir'
import type { Bulb } from './treeGarlands'

type ColorAt = THREE.Color | ((x: number, y: number, z: number) => THREE.Color)
const col = (hex: number) => new THREE.Color(hex)
const GOLD = col(0xf0b63a)
const CREAM = col(0xfff3dc)
const RED = col(0xc9182c)

/** Writes vertex colors (evaluated before `matrix` is applied). */
function part(geo: THREE.BufferGeometry, color: ColorAt, matrix?: THREE.Matrix4): THREE.BufferGeometry {
  const pos = geo.getAttribute('position')
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const c = typeof color === 'function' ? color(pos.getX(i), pos.getY(i), pos.getZ(i)) : color
    c.toArray(colors, i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  if (matrix) geo.applyMatrix4(matrix)
  return geo
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  if (!merged) throw new Error('tree decoration merge failed')
  return merged
}

const move = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)

// ---------- ornaments (hang from their origin) ----------

const cap = () => part(new THREE.CylinderGeometry(0.026, 0.03, 0.03, 7, 1), GOLD, move(0, -0.015, 0))

/** Glass ball, optionally with a painted band. Rows of vertices sit on the band edges. */
function ball(color: THREE.Color, band?: THREE.Color): THREE.BufferGeometry[] {
  const R = 0.105
  const pts = [1, 0.86, 0.6, 0.27, 0.25, 0, -0.25, -0.27, -0.6, -0.86, -1].map(
    (u) => new THREE.Vector2(Math.sqrt(Math.max(0, 1 - u * u)) * R, u * R),
  )
  const geo = new THREE.LatheGeometry(pts.reverse(), 14)
  // True sphere normals: the uneven rows would otherwise show as a seam.
  const normal = geo.getAttribute('normal')
  const pos = geo.getAttribute('position')
  for (let i = 0; i < pos.count; i++) normal.setXYZ(i, pos.getX(i) / R, pos.getY(i) / R, pos.getZ(i) / R)
  const paint = (_x: number, y: number) => (band && Math.abs(y) < 0.26 * R ? band : color)
  return [part(geo, paint, move(0, -0.028 - R, 0)), cap()]
}

/** Slim drop with golden tip. */
function drop(color: THREE.Color): THREE.BufferGeometry[] {
  const pts = [
    [0.003, -0.3],
    [0.018, -0.24],
    [0.045, -0.19],
    [0.078, -0.13],
    [0.08, -0.095],
    [0.058, -0.05],
    [0.02, -0.025],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  return [part(new THREE.LatheGeometry(pts, 12), (_x, y) => (y < -0.2 ? GOLD : color)), cap()]
}

function bell(): THREE.BufferGeometry[] {
  const pts = [
    [0.1, -0.2],
    [0.108, -0.192],
    [0.082, -0.15],
    [0.066, -0.09],
    [0.05, -0.045],
    [0.004, -0.022],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  return [part(new THREE.LatheGeometry(pts, 12), GOLD), part(new THREE.SphereGeometry(0.03, 7, 5), col(0x9a5a14), move(0, -0.205, 0))]
}

/** Candy cane hooked over a twig, with stripes as separate segments. */
function cane(): THREE.BufferGeometry[] {
  const at = (f: number) => {
    if (f < 0.62) return new THREE.Vector3(0.045, -0.25 + (f / 0.62) * 0.25, 0)
    const a = ((f - 0.62) / 0.38) * Math.PI * 1.1
    return new THREE.Vector3(Math.cos(a) * 0.045, Math.sin(a) * 0.05, 0)
  }
  const parts: THREE.BufferGeometry[] = []
  const N = 13
  for (let i = 0; i < N; i++) {
    const curve = new THREE.LineCurve3(at(i / N), at((i + 1.05) / N))
    parts.push(part(new THREE.TubeGeometry(curve, 1, 0.021, 6), i % 2 ? CREAM : RED))
  }
  return parts
}

/** Straw star: thin crossed straws with a red binding. */
function strawStar(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = []
  const straw = col(0xf3d28a)
  for (let i = 0; i < 6; i++) {
    const long = i % 2 === 0
    const g = new THREE.BoxGeometry(long ? 0.3 : 0.23, 0.022, 0.014)
    parts.push(part(g, (x) => (Math.abs(x) > 0.05 ? CREAM : straw), new THREE.Matrix4().makeRotationZ((i * Math.PI) / 6).setPosition(0, -0.125, i * 0.002)))
  }
  parts.push(part(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8).rotateX(Math.PI / 2), RED, move(0, -0.125, 0.006)))
  return parts
}

/** Ornaments on the visible side, kept clear of the bulbs and of each other. */
export function ornamentGeometry(bulbs: readonly Bulb[], branches: readonly Branch[]): THREE.BufferGeometry {
  const rnd = random(77)
  const kinds: (() => THREE.BufferGeometry[])[] = [
    () => ball(RED),
    () => strawStar(),
    () => ball(GOLD),
    () => ball(col(0x1f5fb0), col(0xe6eefc)),
    () => cane(),
    () => ball(RED, GOLD),
    () => bell(),
    () => ball(col(0xdfe7f5)),
    () => drop(col(0x9c1230)),
    () => strawStar(),
    () => ball(GOLD, RED),
    () => cane(),
    () => ball(RED),
    () => bell(),
    () => drop(col(0x2a72c4)),
  ]
  const placed: THREE.Vector3[] = []
  const parts: THREE.BufferGeometry[] = []
  const bands = [0.5, 0.94, 1.39, 1.82, 2.22, 2.62]
  bands.forEach((y0, band) => {
    const count = Math.max(3, Math.round(radiusAt(y0) * 6.2))
    const size = 1.08 - band * 0.065
    for (let k = 0; k < count; k++) {
      let best = new THREE.Vector3()
      let bestScore = -Infinity
      let angle = 0
      for (let attempt = 0; attempt < 14; attempt++) {
        const a = -1.6 + (3.2 * (k + 0.5 + (rnd() - 0.5) * 0.7)) / count
        const y = y0 + (rnd() - 0.5) * 0.12
        const r = drapeRadius(branches, a, band === 0 ? y + 0.05 : y - 0.12) + 0.05
        const p = new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r)
        const body = p.clone().setY(y - 0.12)
        let score = Math.min(0.17, ...bulbs.map((b) => b.position.distanceTo(body))) * 2
        score += Math.min(0.42, ...placed.map((q) => q.distanceTo(p)))
        if (score > bestScore) {
          bestScore = score
          best = p
          angle = a
        }
      }
      placed.push(best)
      const place = new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(-0.18, angle * 0.6, (rnd() - 0.5) * 0.24, 'YXZ'))
        .scale(new THREE.Vector3().setScalar(size * (0.9 + rnd() * 0.22)))
        .setPosition(best)
      const made = kinds[parts.length === 0 ? 0 : placed.length % kinds.length]!()
      for (const g of made) parts.push(g.applyMatrix4(place))
    }
  })
  return merge(parts)
}

// ---------- presents ----------

const CELL = 128
/** Paper atlas (4 × 2 cells): six patterns, plain white at cell 6 for vertex-colored parts. */
export function paperTexture(): THREE.CanvasTexture {
  return paintTexture(CELL * 4, CELL * 2, (g) => {
    const cell = (i: number, base: string, draw: () => void) => {
      g.save()
      g.translate((i % 4) * CELL, Math.floor(i / 4) * CELL)
      g.beginPath()
      g.rect(0, 0, CELL, CELL)
      g.clip()
      g.fillStyle = base
      g.fillRect(0, 0, CELL, CELL)
      draw()
      g.restore()
    }
    const star = (x: number, y: number, r: number) => {
      g.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2
        const q = i % 2 ? r * 0.42 : r
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q)
      }
      g.fill()
    }
    const grid = (step: number, draw: (x: number, y: number) => void) => {
      for (let row = 0; row * step <= CELL; row++) {
        for (let x = row % 2 ? step / 2 : 0; x <= CELL; x += step) draw(x, row * step)
      }
    }
    cell(0, '#b3202e', () => {
      g.fillStyle = '#fff3dc'
      for (let x = 0; x < CELL; x += 32) g.fillRect(x, 0, 11, CELL)
    })
    cell(1, '#1d4f96', () => {
      g.fillStyle = '#f4d58a'
      grid(43, (x, y) => star(x, y, 13))
    })
    cell(2, '#f6ead2', () => {
      g.fillStyle = '#b3202e'
      grid(32, (x, y) => {
        g.beginPath()
        g.arc(x, y, 7, 0, Math.PI * 2)
        g.fill()
      })
    })
    cell(3, '#1f6b3a', () => {
      g.fillStyle = 'rgba(255,243,220,0.35)'
      for (let k = 0; k < CELL; k += 43) {
        g.fillRect(k, 0, 15, CELL)
        g.fillRect(0, k, CELL, 15)
      }
      g.fillStyle = '#e0a526'
      for (let k = 7; k < CELL; k += 43) {
        g.fillRect(k - 1, 0, 3, CELL)
        g.fillRect(0, k - 1, CELL, 3)
      }
    })
    cell(4, '#e0a526', () => {
      g.fillStyle = '#fff3dc'
      grid(43, (x, y) => star(x, y, 11))
    })
    cell(5, '#c79a66', () => {
      g.fillStyle = '#f8f2e4'
      grid(43, (x, y) => {
        for (let t = 0; t < 3; t++) {
          g.beginPath()
          g.moveTo(x, y - 15 + t * 8)
          g.lineTo(x + 6 + t * 3, y - 3 + t * 8)
          g.lineTo(x - 6 - t * 3, y - 3 + t * 8)
          g.fill()
        }
      })
    })
    cell(6, '#ffffff', () => {})
  })
}

/** Moves the UVs of a geometry into an atlas cell. */
function paper(geo: THREE.BufferGeometry, cell: number, tile = 0.94): THREE.BufferGeometry {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) {
    const u = 0.03 + uv.getX(i) * tile
    const v = 0.03 + uv.getY(i) * tile
    uv.setXY(i, ((cell % 4) + u) / 4, 1 - (Math.floor(cell / 4) + 1 - v) / 2)
  }
  return geo
}
const plain = (geo: THREE.BufferGeometry) => paper(geo, 6, 0.5)
const WHITE = col(0xffffff)

/** Bow with two full loops, a knot and two notched-looking tails. */
function bow(color: THREE.Color, size: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = []
  const shade = color.clone().multiplyScalar(0.72)
  for (const s of [-1, 1]) {
    const loop = new THREE.TorusGeometry(0.1, 0.034, 5, 10)
    loop.scale(1.15, 0.72, 1.7)
    loop.translate(0.115, 0, 0)
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, s > 0 ? 0 : Math.PI, 0.45, 'YZX'))
    parts.push(part(loop, color, m.setPosition(0, 0.05, 0)))
    const tail = new THREE.BoxGeometry(0.2, 0.014, 0.075)
    const t = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, -Math.PI / 2 + s * 0.6, -0.12, 'YZX'))
    parts.push(part(tail, shade, t.multiply(move(0.13, 0.02, 0))))
  }
  parts.push(part(new THREE.SphereGeometry(0.052, 7, 5), color, move(0, 0.055, 0)))
  const m = new THREE.Matrix4().makeScale(size, size, size)
  return parts.map((g) => plain(g).applyMatrix4(m))
}

/** Lumpy snow patch lying on a lid. */
function dusting(w: number, d: number, rnd: () => number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 12, 3, 0, Math.PI * 2, 0, Math.PI / 2)
  const pos = g.getAttribute('position')
  const p = rnd() * 6
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getZ(i), pos.getX(i))
    const k = 0.82 + 0.16 * Math.sin(a * 3 + p) + 0.08 * Math.sin(a * 5 + p * 2)
    pos.setXYZ(i, pos.getX(i) * k * w * 0.5, pos.getY(i) * 0.045, pos.getZ(i) * k * d * 0.5)
  }
  g.computeVertexNormals()
  return plain(part(g, col(0xf4f6fb)))
}

interface Present {
  angle: number
  r: number
  w: number
  h: number
  d: number
  rot: number
  paper: number
  ribbon: number
  round?: boolean
}
// The die lies in front of the tree (x ≈ 0): keep the middle free.
const PRESENTS: Present[] = [
  { angle: -0.78, r: 1.4, w: 0.46, h: 0.36, d: 0.4, rot: 0.3, paper: 0, ribbon: 0xe8b23a },
  { angle: -1.16, r: 1.62, w: 0.32, h: 0.3, d: 0.32, rot: -0.4, paper: 1, ribbon: 0xe8b23a },
  { angle: -0.44, r: 1.56, w: 0.27, h: 0.25, d: 0.27, rot: 0.15, paper: 4, ribbon: 0xb3202e },
  { angle: -1.02, r: 1.86, w: 0.22, h: 0.17, d: 0.28, rot: 0.7, paper: 2, ribbon: 0x1f6b3a },
  { angle: 0.74, r: 1.42, w: 0.48, h: 0.3, d: 0.38, rot: -0.25, paper: 3, ribbon: 0xc9182c },
  { angle: 1.12, r: 1.6, w: 0.34, h: 0.42, d: 0.34, rot: 0.5, paper: 2, ribbon: 0xc9182c },
  { angle: 0.42, r: 1.58, w: 0.3, h: 0.22, d: 0.3, rot: 0, paper: 5, ribbon: 0xc9182c, round: true },
  { angle: 0.95, r: 1.88, w: 0.24, h: 0.2, d: 0.22, rot: 0.2, paper: 1, ribbon: 0xf4e3b0 },
]

export function presentGeometry(): THREE.BufferGeometry {
  const rnd = random(5)
  const parts: THREE.BufferGeometry[] = []
  for (const p of PRESENTS) {
    const place = new THREE.Matrix4()
      .makeRotationY(p.rot)
      .setPosition(Math.sin(p.angle) * p.r, moundHeight(p.angle, p.r) - 0.03, Math.cos(p.angle) * p.r)
    const ribbon = col(p.ribbon)
    const lid = Math.min(0.09, p.h * 0.28)
    const made: THREE.BufferGeometry[] = []
    const solid = (scale: number, h: number, y: number) =>
      (p.round ? new THREE.CylinderGeometry((p.w / 2) * scale, (p.w / 2) * scale, h, 18) : new THREE.BoxGeometry(p.w * scale, h, p.d * scale)).translate(0, y, 0)
    // Paper darkens towards the ground (cheap contact shade).
    made.push(part(paper(solid(1, p.h, p.h / 2), p.paper), (_x, y) => (y < p.h / 2 ? col(0x9a94a8) : WHITE)))
    made.push(part(paper(solid(1.07, lid, p.h - lid * 0.3), p.paper), WHITE))
    const strip = Math.max(0.04, p.w * 0.13)
    const top = p.h + lid * 0.2
    if (p.round) {
      made.push(plain(part(solid(1.09, lid * 0.4, p.h - lid * 0.55), ribbon)))
    } else {
      made.push(plain(part(new THREE.BoxGeometry(p.w * 1.1, top + 0.008, strip).translate(0, top / 2 + 0.004, 0), ribbon)))
      made.push(plain(part(new THREE.BoxGeometry(strip, top + 0.008, p.d * 1.1).translate(0, top / 2 + 0.004, 0), ribbon)))
    }
    for (const g of bow(ribbon, 0.5 + p.w * 0.95)) made.push(g.translate(0, top, 0))
    const snow = dusting(p.w * 0.62, p.d * 0.55, rnd)
    made.push(snow.translate(p.w * 0.22, top - 0.004, p.d * 0.26))
    for (const g of made) parts.push(g.applyMatrix4(place))
  }
  return merge(parts)
}

// ---------- snow mound ----------

/** Height of the snow mound (lower in front, where the die lies). */
export function moundHeight(angle: number, r: number): number {
  const edge = 1.95 - 0.35 * Math.max(0, Math.cos(angle)) ** 6 + 0.1 * Math.sin(angle * 5 + 1)
  const f = Math.min(1, r / edge)
  return 0.2 * (1 - f * f * (3 - 2 * f)) + 0.012 * Math.sin(angle * 7) * f * (1 - f) * 4 - 0.004
}

export function moundGeometry(): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(0.1, 2.05, 48, 9)
  g.rotateX(-Math.PI / 2)
  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    pos.setY(i, moundHeight(Math.atan2(x, z), Math.hypot(x, z)))
  }
  g.computeVertexNormals()
  // The rim fades into the ground (vertex alpha).
  const rgba = new Float32Array(pos.count * 4).fill(1)
  for (let i = 0; i < pos.count; i++) rgba[i * 4 + 3] = 1 - THREE.MathUtils.smoothstep(Math.hypot(pos.getX(i), pos.getZ(i)), 1.25, 1.85)
  g.setAttribute('color', new THREE.BufferAttribute(rgba, 4))
  return g
}
