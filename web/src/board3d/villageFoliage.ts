import * as THREE from 'three'
import { randomizer, wobble } from './villageKit'

/**
 * Evergreens of the village: firs from drooping, serrated fronds with soft pads
 * of snow over a dark core, bushes from the same twigs, and simple trees for the
 * distant forest. All colors are vertex colors.
 */

const NEEDLE_DARK = new THREE.Color(0x0a2c1f)
const NEEDLE = new THREE.Color(0x185636)
const NEEDLE_TIP = new THREE.Color(0x47905f)
const SNOW = new THREE.Color(0xd3def5)
const SNOW_EDGE = new THREE.Color(0x7f97cd)
const UP = new THREE.Vector3(0, 1, 0)

const { lerp, smoothstep } = THREE.MathUtils

/** Triangle list with explicit normals and vertex colors. */
export class Foliage {
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly color: number[] = []

  vertex(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color) {
    this.position.push(p.x, p.y, p.z)
    this.normal.push(n.x, n.y, n.z)
    this.color.push(c.r, c.g, c.b)
  }

  /** Appends any geometry with vertex normals in one color or tint. */
  add(g: THREE.BufferGeometry, tint: THREE.Color | ((p: THREE.Vector3, out: THREE.Color) => void)) {
    const flat = g.index ? g.toNonIndexed() : g
    const p = flat.getAttribute('position')
    const n = flat.getAttribute('normal')
    const v = new THREE.Vector3()
    const w = new THREE.Vector3()
    const c = new THREE.Color()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      if (typeof tint === 'function') tint(v, c)
      else c.copy(tint)
      this.vertex(v, w.fromBufferAttribute(n, i), c)
    }
    if (flat !== g) flat.dispose()
    g.dispose()
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3))
    return g
  }
}

interface Frond {
  /** Root, direction outwards (horizontal), length, half width. */
  root: THREE.Vector3
  angle: number
  length: number
  width: number
  drop: number
  teeth: number
  /** 0 = bare .. 1 = heavy. */
  snow: number
  shade: number
}

/** Drooping branch: twigs as teeth left and right of a bent spine, snow lying on its back. */
function addFrond(f: Foliage, b: Frond, rnd: () => number) {
  const out = new THREE.Vector3(Math.sin(b.angle), 0, Math.cos(b.angle))
  const side = new THREE.Vector3(Math.cos(b.angle), 0, -Math.sin(b.angle))
  const spine = (t: number) => b.root.clone().addScaledVector(out, b.length * t).addScaledVector(UP, -b.drop * (0.35 * t + 0.65 * t * t) + 0.12 * b.drop * t ** 5)
  const slope = spine(0.95).sub(spine(0.25)).normalize()
  const lift = new THREE.Vector3().crossVectors(slope, side).normalize()
  if (lift.y < 0) lift.negate()
  const profile = (t: number) => (0.5 + 0.5 * Math.min(1, t * 3)) * (1 - t) ** 0.55
  const tone = (t: number, tip: number) => {
    const c = NEEDLE_DARK.clone().lerp(NEEDLE, smoothstep(t, 0.1, 0.75))
    return c.lerp(NEEDLE_TIP, tip * (0.25 + 0.75 * t)).multiplyScalar(b.shade * lerp(0.32, 1.08, t))
  }
  const normals = [-1, 1].map((s) => lift.clone().addScaledVector(side, s * 0.55).addScaledVector(out, 0.35).normalize())
  for (let i = 0; i < b.teeth; i++) {
    const t = 0.08 + (0.78 * i) / b.teeth
    for (const s of [-1, 1]) {
      const n = normals[s < 0 ? 0 : 1]!
      const w = b.width * profile(t) * (0.82 + rnd() * 0.36)
      const root = spine(t)
      const next = spine(Math.min(0.96, t + 1.55 / b.teeth))
      const tip = spine(t + 0.95 / b.teeth + 0.04).addScaledVector(side, s * w).addScaledVector(UP, -0.34 * w)
      const [a, c] = s > 0 ? [root, next] : [next, root]
      const [ca, cc] = s > 0 ? [tone(t, 0), tone(t + 0.2, 0.2)] : [tone(t + 0.2, 0.2), tone(t, 0)]
      f.vertex(c, n, cc)
      f.vertex(tip, n, tone(t + 0.1, 0.9))
      f.vertex(a, n, ca)
    }
  }
  const end = spine(0.76)
  const point = spine(1.06)
  const [l, r] = [-1, 1].map((s) => end.clone().addScaledVector(side, s * b.width * 0.34).addScaledVector(UP, -0.02))
  f.vertex(l!, lift, tone(0.8, 0.3))
  f.vertex(point, lift, tone(1, 1))
  f.vertex(r!, lift, tone(0.8, 0.3))

  if (b.snow <= 0.05) return
  const rows = b.width > 0.13 ? 5 : 3
  const from = 0.3 + rnd() * 0.18
  const to = 0.84 + rnd() * 0.13
  const phase = rnd() * 6
  const grid = Array.from({ length: rows + 1 }, (_, i) => {
    const u = i / rows
    const t = lerp(from, to, u)
    const round = Math.sin(Math.PI * (0.09 + u * 0.82)) ** 0.6
    const half = b.width * (0.36 + 0.42 * b.snow) * (0.45 + 0.55 * profile(t)) * round * (1 + 0.16 * Math.sin(phase + i * 2.3))
    const thick = (0.018 + 0.24 * b.width) * b.snow * round
    return (b.width > 0.13 ? [-1, -0.55, 0, 0.55, 1] : [-1, 0, 1]).map((k) => ({
      p: spine(t).addScaledVector(side, k * half + 0.1 * half * Math.sin(phase + i)).addScaledVector(lift, 0.014 + thick * (1 - k * k)).addScaledVector(UP, -0.26 * half * k * k),
      n: lift.clone().addScaledVector(side, k * 0.95).addScaledVector(out, (u - 0.4) * 0.7).normalize(),
      c: SNOW.clone().lerp(SNOW_EDGE, Math.min(0.85, 0.72 * k * k + (i === 0 ? 0.5 : 0.04))).multiplyScalar(lerp(0.86, 1, b.shade)),
    }))
  })
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < grid[0]!.length - 1; k++) {
      const [p, q, r2, s] = [grid[i]![k]!, grid[i]![k + 1]!, grid[i + 1]![k]!, grid[i + 1]![k + 1]!]
      for (const v of [p, r2, s, p, s, q]) f.vertex(v.p, v.n, v.c)
    }
  }
}

export interface FirShape {
  tiers: number
  /** Radius of the lowest branches; the tree is FIR_HEIGHT tall. */
  radius: number
  /** Below 1 = slim and pointed, above 1 = full. */
  fullness: number
  droop: number
  snow: number
  seed: number
}

export const FIR_HEIGHT = 2.42

export const FIR_SHAPES: readonly FirShape[] = [
  { tiers: 12, radius: 0.94, fullness: 0.9, droop: 0.6, snow: 0.8, seed: 5 },
  { tiers: 13, radius: 0.8, fullness: 0.95, droop: 0.82, snow: 0.95, seed: 31 },
  { tiers: 11, radius: 1.0, fullness: 0.8, droop: 0.5, snow: 0.62, seed: 58 },
]

const crown = (s: FirShape, f: number) => s.radius * (1 - f) ** s.fullness

/** One fir, about 2,000 triangles. The far side (-z) is thinned out, so instances keep facing the camera. */
export function firFoliage(s: FirShape): THREE.BufferGeometry {
  const f = new Foliage()
  const rnd = randomizer(s.seed)
  for (let i = 0; i < s.tiers; i++) {
    const h = i / s.tiers
    // Uneven spacing and a slightly lopsided crown make it look grown.
    const y = 0.2 + (FIR_HEIGHT - 0.3) * h ** 0.9 + (rnd() - 0.5) * 0.05
    const r = crown(s, h) + 0.04
    const count = Math.max(5, Math.round(4 + r * 9))
    const turn = rnd() * 6
    for (let k = 0; k < count; k++) {
      const angle = turn + ((k + (rnd() - 0.5) * 0.5) / count) * Math.PI * 2
      const facing = Math.cos(angle)
      if (facing < -0.5 || (facing < -0.2 && k % 2)) continue
      const reach = r * (0.86 + rnd() * 0.24) * (1 + 0.06 * Math.sin(angle + s.seed))
      const length = Math.min(reach, 0.2 + reach * 0.66)
      const drop = length * s.droop * (0.85 + rnd() * 0.3) + 0.05
      const load = rnd()
      addFrond(
        f,
        {
          root: new THREE.Vector3(Math.sin(angle) * (reach - length), y + drop - 0.03, Math.cos(angle) * (reach - length)),
          angle,
          length,
          width: 0.075 + 0.2 * r * (0.85 + rnd() * 0.3),
          drop,
          teeth: r > 0.45 ? 7 : 4,
          snow: load < 0.45 ? 0 : s.snow * (0.35 + 0.75 * load),
          shade: 0.8 + rnd() * 0.32,
        },
        rnd,
      )
    }
  }
  // Leader shoot with a small cap.
  f.add(new THREE.ConeGeometry(0.06, 0.4, 5, 1, true).translate(0, FIR_HEIGHT - 0.1, 0), NEEDLE)
  f.add(new THREE.ConeGeometry(0.042, 0.12, 6, 1, true).translate(0, FIR_HEIGHT + 0.05, 0), SNOW)
  return f.build()
}

/** Dark inside of a fir (unit radius) with its trunk; also the shadow caster. */
export function firCore(): THREE.BufferGeometry {
  const profile = [new THREE.Vector2(0.09, 0), new THREE.Vector2(0.09, 0.27)]
  const steps = 7
  for (let i = 0; i < steps; i++) {
    const h = i / steps
    const y = 0.27 + (FIR_HEIGHT - 0.6) * h
    profile.push(new THREE.Vector2(0.74 * (1 - h) ** 1.05, y), new THREE.Vector2(0.5 * (1 - h) ** 1.05, y + 0.24))
  }
  profile.push(new THREE.Vector2(0, FIR_HEIGHT - 0.2))
  const g = new THREE.LatheGeometry(profile, 12)
  const p = g.getAttribute('position')
  const colors = new Float32Array(p.count * 3)
  const bark = new THREE.Color(0x3a251b)
  const c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    c.copy(p.getY(i) < 0.26 ? bark : NEEDLE_DARK).multiplyScalar(0.75).toArray(colors, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g
}

/** Low evergreen bush: twigs around a dark heart, one uneven blanket of snow, berries. */
export function addBush(f: Foliage, x: number, y: number, z: number, size: number, seed: number) {
  const rnd = randomizer(seed * 13 + 1)
  const wide = 0.36 * size
  const high = 0.33 * size
  f.add(new THREE.SphereGeometry(1, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(wide * 0.86, high * 0.82, wide * 0.8).translate(x, y, z), NEEDLE_DARK)
  for (const [ring, count] of [[0, 11], [1, 9]] as const) {
    for (let k = 0; k < count; k++) {
      const angle = ((k + rnd() * 0.6 + ring * 0.5) / count) * Math.PI * 2
      if (Math.cos(angle) < -0.4) continue
      const length = wide * (ring ? 0.62 : 0.72) * (0.85 + rnd() * 0.3)
      const from = wide * (ring ? 0.2 : 0.42)
      addFrond(
        f,
        {
          root: new THREE.Vector3(x + Math.sin(angle) * from, y + high * (ring ? 1.02 : 0.66), z + Math.cos(angle) * from),
          angle,
          length,
          width: 0.1 * size,
          drop: length * (ring ? 0.5 : 0.75),
          teeth: 4,
          snow: ring || rnd() < 0.45 ? 0.75 : 0,
          shade: 0.85 + rnd() * 0.35,
        },
        rnd,
      )
      if (!ring && k % 2) {
        const [bx, bz] = [x + Math.sin(angle + 0.2) * wide * 0.9, z + Math.cos(angle + 0.2) * wide * 0.9]
        f.add(new THREE.IcosahedronGeometry(0.026 * size + 0.006, 0).translate(bx, y + high * (0.4 + rnd() * 0.25), bz), BERRY)
      }
    }
  }
  const blanket = new THREE.SphereGeometry(1, 14, 5, 0, Math.PI * 2, 0, Math.PI * 0.5)
  const p = blanket.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)]
    const a = Math.atan2(px, pz)
    const reach = 0.64 + 0.15 * wobble(Math.cos(a) * 2 + Math.sin(a) * 1.4, seed)
    const lump = 1 + 0.16 * Math.sin(px * 5 + seed) * Math.cos(pz * 4)
    p.setXYZ(i, x + px * wide * reach, y + high * (0.7 + 0.42 * py ** 0.7 * lump), z + pz * wide * reach)
  }
  blanket.computeVertexNormals()
  f.add(blanket, (v, c) => c.copy(SNOW_EDGE).lerp(SNOW, smoothstep(v.y, y + high * 0.62, y + high * 1.02)))
}
const BERRY = new THREE.Color(0xd02a36)

/** Distant tree: a few ragged tiers, dark below, snow above, fading into `mist` at the foot. */
export function addFarTree(f: Foliage, x: number, y: number, z: number, height: number, seed: number, mist: THREE.Color, haze: number, detail: 3 | 4) {
  const sides = detail === 4 ? 12 : 10
  const rnd = randomizer(seed)
  const green = new THREE.Color(0x123a37).multiplyScalar(0.75 + rnd() * 0.5)
  const white = new THREE.Color(0x7288c0).multiplyScalar(0.62 + rnd() * 0.3)
  const lean = (rnd() - 0.5) * 0.06 * height
  const c = new THREE.Color()
  const n = new THREE.Vector3()
  for (let t = 0; t < detail; t++) {
    const top = y + height * (1 - t * (0.62 / detail) * 1.05)
    const low = y + height * (1 - (t + 1) / detail) * 0.84 + height * 0.06
    const r = height * 0.27 * ((t + 1) / detail) ** 0.9
    const turn = rnd() * 6
    const ring = (k: number, s: number) => {
      const a = turn + (k / sides) * Math.PI * 2
      const jag = 1 + 0.27 * (k % 2 ? -1 : 1) * s * s + 0.1 * Math.sin(k * 2.7 + seed)
      return new THREE.Vector3(x + lean * (1 - s) + Math.sin(a) * r * s * jag, lerp(top, low, s) - (k % 2 ? 0 : 0.05 * height * s), z + Math.cos(a) * r * s * jag)
    }
    const put = (p: THREE.Vector3, col: THREE.Color) => {
      n.set(p.x - x, r * 0.8, p.z - z).normalize()
      c.copy(col).lerp(mist, Math.min(1, haze + 0.5 * (1 - smoothstep(p.y, y + height * 0.05, y + height * 0.34))))
      f.vertex(p, n, c)
    }
    const apex = new THREE.Vector3(x + lean, top, z)
    for (let k = 0; k < sides; k++) {
      if (Math.cos(turn + ((k + 0.5) / sides) * Math.PI * 2) < -0.35) continue
      const j = (k + 1) % sides
      const [a, b, d, e] = [ring(k, 0.6), ring(j, 0.6), ring(k, 1), ring(j, 1)]
      const load = (Math.floor(k / 2) * 7 + t * 3 + seed) % 5 < 3
      const s = load ? white : green
      for (const [p, col] of [[apex, white], [a, s], [b, s], [a, load ? white : green], [d, green], [e, green], [a, load ? white : green], [e, green], [b, green]] as const) put(p, col)
    }
  }
}
