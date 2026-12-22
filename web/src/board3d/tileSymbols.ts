import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Geometry kit for the painted board parts. Everything is built upright in the
 * XY plane (z = towards the viewer) and carries `color` plus `finish`
 * (roughness, metalness, glow), so one symbol of several materials stays one
 * draw call. See `symbolMaterial` in tileShading.ts.
 */

export type Finish = readonly [roughness: number, metalness: number, glow: number]
type Tone = THREE.ColorRepresentation | ((x: number, y: number, z: number, out: THREE.Color) => void)

export const GOLD: Finish = [0.24, 0.42, 0.42]
export const LACQUER: Finish = [0.16, 0, 0.26]
export const FELT: Finish = [0.78, 0, 0.2]
export const FUR: Finish = [0.95, 0, 0.2]
export const ICE: Finish = [0.1, 0.05, 0.3]

const { clamp, lerp, smoothstep } = THREE.MathUtils

/** Bakes colour and finish into a geometry and drops what the symbols do not need. */
export function painted(g: THREE.BufferGeometry, tone: Tone, finish: Finish): THREE.BufferGeometry {
  const pos = g.getAttribute('position')
  const n = pos.count
  const color = new Float32Array(n * 3)
  const look = new Float32Array(n * 3)
  const c = new THREE.Color()
  if (typeof tone !== 'function') c.set(tone)
  for (let i = 0; i < n; i++) {
    if (typeof tone === 'function') tone(pos.getX(i), pos.getY(i), pos.getZ(i), c)
    c.toArray(color, i * 3)
    look.set(finish, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3))
  g.setAttribute('finish', new THREE.BufferAttribute(look, 3))
  return g
}

/** Joins parts, no matter whether they came indexed or with texture coordinates. */
export function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  for (const p of parts) {
    p.deleteAttribute('uv')
    if (!p.index) p.setIndex(Array.from({ length: p.getAttribute('position').count }, (_, i) => i))
  }
  const g = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  if (!g) throw new Error('symbol merge failed')
  return g
}

/** Colour ramp helper: `stops` are blended evenly over 0..1. */
function ramp(...stops: number[]) {
  const colors = stops.map((s) => new THREE.Color(s))
  return (t: number, out: THREE.Color) => {
    const k = clamp(t, 0, 1) * (colors.length - 1)
    const i = Math.min(colors.length - 2, Math.floor(k))
    return out.copy(colors[i]!).lerp(colors[i + 1]!, k - i)
  }
}

interface Station {
  x: number
  y: number
  /** Radius in the plane and share of it towards the viewer. */
  r: number
  deep?: number
}

/** Skin over round cross-sections along a path in the XY plane; the ends close when their radius is 0. */
function sweep(stations: readonly Station[], sides: number, dent?: (t: number, a: number) => number): THREE.BufferGeometry {
  const v: number[] = []
  const index: number[] = []
  const last = stations.length - 1
  stations.forEach((s, j) => {
    const a = stations[Math.max(0, j - 1)]!
    const b = stations[Math.min(last, j + 1)]!
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const sx = (b.y - a.y) / l
    const sy = -(b.x - a.x) / l
    for (let i = 0; i < sides; i++) {
      const w = (i / sides) * Math.PI * 2
      const r = s.r * (1 + (dent ? dent(j / last, w) : 0))
      v.push(s.x + sx * Math.cos(w) * r, s.y + sy * Math.cos(w) * r, Math.sin(w) * r * (s.deep ?? 1))
      if (j === last) continue
      const k = (i + 1) % sides
      const row = j * sides
      index.push(row + i, row + sides + k, row + k, row + i, row + sides + i, row + sides + k)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Samples a smooth path; `ends` adds round caps. */
function stationsAlong(points: readonly (readonly [number, number, number])[], count: number, deep: number, ends = true): Station[] {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, r]) => new THREE.Vector3(x, y, r)), false, 'centripetal')
  const body = curve.getPoints(count).map((p): Station => ({ x: p.x, y: p.y, r: p.z, deep }))
  if (!ends) return body
  const cap = (at: Station, from: Station) => {
    const l = Math.hypot(at.x - from.x, at.y - from.y)
    const dx = (at.x - from.x) / l
    const dy = (at.y - from.y) / l
    return [0.35, 0.7, 0.92, 1].map((s): Station => ({ x: at.x + dx * s * at.r, y: at.y + dy * s * at.r, r: at.r * Math.sqrt(1 - s * s), deep }))
  }
  return [...cap(body[0]!, body[1]!).reverse(), ...body, ...cap(body[count]!, body[count - 1]!)]
}

/** Flat triangles with facet normals; `puff` bends them outwards so facets get a soft gradient. */
function facets(v: number[], puff = 0): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.computeVertexNormals()
  if (puff > 0) {
    const pos = g.getAttribute('position')
    const nor = g.getAttribute('normal')
    const n = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      n.fromBufferAttribute(nor, i)
      n.x += pos.getX(i) * puff
      n.y += pos.getY(i) * puff
      n.normalize().toArray(nor.array, i * 3)
    }
  }
  return g
}

/** Star of cut and polished gold: raised chamfered edge, a groove and ten rising facets. */
export function starRelief(outer = 0.45, inner = 0.21): THREE.BufferGeometry {
  // [share of the outline, height]
  const layers = [[1, 0], [1, 0.05], [0.94, 0.088], [0.86, 0.088], [0.82, 0.066]] as const
  const outline = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? outer : inner
    const a = Math.PI / 2 + (i * Math.PI) / 5
    return [Math.cos(a) * r, Math.sin(a) * r] as const
  })
  const v: number[] = []
  const at = (i: number, [s, h]: readonly [number, number]) => [outline[i % 10]![0] * s, outline[i % 10]![1] * s, h]
  for (let i = 0; i < 10; i++) {
    for (let j = 1; j < layers.length; j++) {
      const [a, b] = [layers[j - 1]!, layers[j]!]
      v.push(...at(i, a), ...at(i + 1, a), ...at(i + 1, b), ...at(i, a), ...at(i + 1, b), ...at(i, b))
    }
    v.push(...at(i, layers[4]!), ...at(i + 1, layers[4]!), 0, 0, 0.205)
  }
  const inside = ramp(0xd07a08, 0xf5a312, 0xffc93a)
  const edge = new THREE.Color(0xffcf52)
  const side = new THREE.Color(0xb86a08)
  return painted(facets(v, 0.55), (x, y, z, out) => {
    if (z < 0.055) return void out.copy(side)
    if (z > 0.08 && z < 0.1) return void out.copy(edge)
    const r = Math.hypot(x, y)
    // Valleys and groove stay amber, tips and centre catch the light.
    inside(z > 0.1 ? 1 : 0.12 + 0.9 * smoothstep(r, inner * 0.85, outer * 0.8), out)
  }, GOLD)
}

/** Question mark poured in one go from violet glaze. */
export function questionRelief(): THREE.BufferGeometry {
  const deep = 0.85
  const hook = sweep(stationsAlong([
    [-0.172, 0.155, 0.064], [-0.135, 0.262, 0.07], [-0.01, 0.312, 0.077], [0.125, 0.262, 0.082],
    [0.168, 0.145, 0.082], [0.105, 0.045, 0.078], [0.022, -0.03, 0.073], [0, -0.125, 0.064],
  ], 26, deep), 12)
  const dot = new THREE.SphereGeometry(0.09, 14, 10)
  dot.scale(1, 1, deep)
  dot.translate(0, -0.292, 0)
  const glaze = ramp(0x4c1c78, 0x7b3fa8, 0x9d55d0)
  return painted(merged([hook, dot]), (_x, y, z, out) => void glaze(0.42 + z * 5 + y * 0.35, out), LACQUER)
}

/** Red bell in high relief with gold band, lip and clapper, hung from a gold bow. */
export function bellRelief(): THREE.BufferGeometry {
  const red = ramp(0x6d0f1e, 0xb0283a, 0xd63a4a)
  const gold = ramp(0xb06c0c, 0xf2ad28, 0xffdc78)
  const turned = (profile: [number, number][]) => {
    const g = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 26)
    g.scale(1, 1, 0.56)
    return g
  }
  // Light falls in from the upper left; the painted gradient keeps the body round from afar.
  const redTone: Tone = (x, y, z, out) => void red(0.3 + z * 2.6 - x * 0.9 + y * 0.35, out)
  const goldTone: Tone = (x, _y, z, out) => void gold(0.25 + z * 3.4 - x * 0.7, out)
  const body = turned([[0, 0.232], [0.06, 0.228], [0.115, 0.205], [0.155, 0.155], [0.176, 0.085], [0.188, 0.02]])
  const band = turned([[0.188, 0.02], [0.207, 0.014], [0.212, -0.004], [0.208, -0.024], [0.196, -0.03]])
  const skirt = turned([[0.196, -0.03], [0.214, -0.075], [0.248, -0.12], [0.292, -0.155]])
  const lip = turned([[0.292, -0.155], [0.332, -0.168], [0.346, -0.192], [0.334, -0.216], [0.3, -0.226]])
  const mouth = turned([[0.3, -0.226], [0.24, -0.2], [0, -0.17]])
  const clapper = new THREE.SphereGeometry(0.078, 14, 10)
  clapper.translate(0, -0.262, 0.03)
  const bow: THREE.BufferGeometry[] = []
  for (const s of [-1, 1]) {
    const loop = new THREE.TorusGeometry(0.062, 0.03, 7, 14)
    loop.scale(1.45, 0.92, 1.15)
    loop.rotateZ(s * 0.38)
    loop.translate(s * 0.108, 0.302, 0.06)
    bow.push(loop, sweep(stationsAlong([[s * 0.02, 0.275, 0.02], [s * 0.085, 0.215, 0.03], [s * 0.15, 0.175, 0.034]], 6, 0.6), 6).translate(0, 0, 0.1))
  }
  const knot = new THREE.SphereGeometry(0.046, 10, 8)
  knot.translate(0, 0.28, 0.085)
  bow.push(knot)
  return merged([
    painted(body, redTone, LACQUER),
    painted(band, goldTone, GOLD),
    painted(skirt, redTone, LACQUER),
    painted(lip, goldTone, GOLD),
    painted(mouth, 0x3a0a12, [0.7, 0, 0.1]),
    painted(clapper, goldTone, GOLD),
    ...bow.map((g) => painted(g, (_x, y, z, out) => void gold(0.1 + z * 5 + (y - 0.28) * 2, out), GOLD)),
  ])
}

const lumps = (a: number, b: number) => 0.55 * Math.sin(a * 7 + b * 3) * Math.sin(b * 5 - a * 2) + 0.45 * Math.sin(a * 13 - b * 4 + 1)

/** Round tufts side by side instead of running folds. */
const fluff = (t: number, a: number) => 0.6 * Math.sin(t * 44) * Math.sin(a * 3 + 0.5) + 0.4 * Math.sin(t * 61 + 2) * Math.sin(a * 5 + t * 9)

/** Soft pointed felt hat: the cloth folds where it bends over. */
export function hatCloth(): THREE.BufferGeometry {
  const crease = (t: number, a: number) => {
    const bend = smoothstep(t, 0.12, 0.42) * (1 - smoothstep(t, 0.86, 1))
    return bend * (0.085 * Math.sin(t * 34 + 1.6 * Math.cos(a)) + 0.03 * Math.sin(a * 3 + t * 9))
  }
  const stations = stationsAlong([
    [-0.03, -0.2, 0.272], [-0.045, -0.06, 0.252], [-0.05, 0.09, 0.198], [0.0, 0.225, 0.142],
    [0.11, 0.3, 0.1], [0.23, 0.275, 0.068], [0.31, 0.185, 0.045], [0.335, 0.09, 0.028],
  ], 30, 0.66, false)
  const g = sweep(stations, 16, crease)
  const felt = ramp(0x12491f, 0x2f8a3c, 0x52b85c)
  const pos = g.getAttribute('position')
  const tones = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const row = Math.floor(i / 16)
    const a = ((i % 16) / 16) * Math.PI * 2
    tones[i] = 0.42 + pos.getZ(i) * 1.7 - pos.getX(i) * 0.35 + crease(row / 30, a) * 3.6
  }
  let i = 0
  return painted(g, (_x, _y, _z, out) => void felt(tones[i++]!, out), FELT)
}

/** Fluffy brim and bobble. */
export function hatFur(): THREE.BufferGeometry {
  const wool = ramp(0x9a93b4, 0xf0e8e0, 0xfffdf6)
  const brim = sweep(
    stationsAlong([[-0.275, -0.185, 0.078], [-0.15, -0.212, 0.09], [0, -0.222, 0.094], [0.13, -0.212, 0.09], [0.235, -0.185, 0.078]], 34, 1.55),
    14,
    (t, a) => 0.1 * fluff(t, a),
  )
  const bobble = new THREE.SphereGeometry(0.098, 16, 11)
  const pos = bobble.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const s = 1 + 0.07 * lumps(x * 24, y * 26 + z * 17)
    pos.setXYZ(i, x * s, y * s, z * s)
  }
  bobble.computeVertexNormals()
  bobble.translate(0.338, 0.055, 0.035)
  return merged([
    painted(brim, (x, y, z, out) => void wool(0.42 + z * 4.2 + (y + 0.21) * 2.6 + 0.12 * lumps(x * 9, y * 30), out), FUR),
    painted(bobble, (x, y, z, out) => void wool(0.45 + z * 4 + (y - 0.05) * 2.4 + 0.1 * lumps(x * 22, y * 26), out), FUR),
  ])
}

/** Cut-ice bar along +y with a sharp ridge. */
function crystal(length: number, width: number, height: number, base = 0): number[] {
  const shoulder = length * 0.76
  const w0 = width * 0.7
  const ring: [number, number][] = [[-w0, 0], [w0, 0], [width, shoulder], [0, length], [-width, shoulder]]
  const [a, b] = [[0, 0, height], [0, shoulder, height * 1.08]]
  const v: number[] = []
  const lift = base + height * 0.38
  const p = (i: number, z: number) => [...ring[i % 5]!, z]
  for (let i = 0; i < 5; i++) v.push(...p(i, 0), ...p(i + 1, 0), ...p(i + 1, lift), ...p(i, 0), ...p(i + 1, lift), ...p(i, lift))
  v.push(...p(0, lift), ...p(1, lift), ...a)
  v.push(...p(1, lift), ...p(2, lift), ...b, ...p(1, lift), ...b, ...a)
  v.push(...p(2, lift), ...p(3, lift), ...b, ...p(3, lift), ...p(4, lift), ...b)
  v.push(...p(4, lift), ...p(0, lift), ...a, ...p(4, lift), ...a, ...b)
  return v
}

/** Snowflake of faceted ice, pale along the ridges and deep blue at the edges. */
export function snowflakeRelief(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 6; i++) {
    const turn = (i * Math.PI) / 3
    parts.push(facets(crystal(0.435, 0.047, 0.1)).rotateZ(turn))
    for (const [at, length] of [[0.17, 0.165], [0.285, 0.115]] as const) {
      for (const side of [-1, 1]) {
        parts.push(facets(crystal(length, 0.034, 0.08)).rotateZ(side * 0.95).translate(0, at, 0).rotateZ(turn))
      }
    }
  }
  const hub: number[] = []
  for (let i = 0; i < 6; i++) {
    const c = (k: number, r: number, z: number) => [Math.sin((k + 0.5) * Math.PI / 3) * r, Math.cos((k + 0.5) * Math.PI / 3) * r, z]
    hub.push(...c(i + 1, 0.135, 0.03), ...c(i, 0.135, 0.03), ...c(i, 0.075, 0.13), ...c(i + 1, 0.135, 0.03), ...c(i, 0.075, 0.13), ...c(i + 1, 0.075, 0.13))
    hub.push(...c(i + 1, 0.075, 0.13), ...c(i, 0.075, 0.13), 0, 0, 0.095)
  }
  parts.push(facets(hub))
  const ice = ramp(0x123f86, 0x1f5fae, 0x2f7fd0, 0xa5dcff)
  return painted(merged(parts), (_x, _y, z, out) => void ice(z < 0.045 ? 0.05 + z * 7 : lerp(0.36, 1, ((z - 0.045) / 0.07) ** 1.6), out), ICE)
}
