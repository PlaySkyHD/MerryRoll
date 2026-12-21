import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Procedural geometries for board symbols. Symbols are built in the XY plane
 * (y = "up" of the symbol) and laid flat: after `layFlat` they lie on XZ,
 * extruded towards +y, with the symbol's up pointing away from the camera (-z)
 * so they read upright on screen.
 */

export function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r)
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}

export function starShape(outer: number, inner: number, points = 5): THREE.Shape {
  const s = new THREE.Shape()
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = Math.PI / 2 + (i * Math.PI) / points
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  s.closePath()
  return s
}

function circleShape(cx: number, cy: number, r: number): THREE.Shape {
  const s = new THREE.Shape()
  s.absarc(cx, cy, r, 0, Math.PI * 2, false)
  return s
}

/** Extrudes shapes into a slab of `depth` and lays it flat (bottom at y = 0). */
export function flatExtrude(shapes: THREE.Shape | THREE.Shape[], depth: number, bevel = 0.02): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 14,
  })
  g.rotateX(-Math.PI / 2)
  g.translate(0, bevel, 0)
  return g
}

/** Lays an XY-built (indexed) geometry flat on XZ. */
function layFlat(g: THREE.BufferGeometry, lift: number): THREE.BufferGeometry {
  g.rotateX(-Math.PI / 2)
  g.translate(0, lift, 0)
  return g
}

/** Faceted star: ten flat facets rising to the centre catch the light like cut metal. */
export function starSymbolGeometry(): THREE.BufferGeometry {
  const edge = 0.06
  const peak = 0.19
  const outline: [number, number][] = []
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.44 : 0.205
    const a = Math.PI / 2 + (i * Math.PI) / 5
    outline.push([Math.cos(a) * r, Math.sin(a) * r])
  }
  const v: number[] = []
  outline.forEach(([x0, y0], i) => {
    const [x1, y1] = outline[(i + 1) % 10]!
    v.push(0, 0, peak, x0, y0, edge, x1, y1, edge)
    v.push(x0, y0, 0, x1, y1, 0, x1, y1, edge, x0, y0, 0, x1, y1, edge, x0, y0, edge)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  layFlat(g, 0)
  g.computeVertexNormals()
  return g
}

export function questionSymbolGeometry(): THREE.BufferGeometry {
  const tube = 0.074
  const hook = new THREE.TorusGeometry(0.155, tube, 12, 32, Math.PI * 1.62)
  hook.rotateZ(-Math.PI / 2)
  hook.translate(0, 0.11, 0)
  const stem = new THREE.CapsuleGeometry(tube, 0.08, 5, 12)
  stem.translate(0, -0.08, 0)
  const dot = new THREE.SphereGeometry(0.088, 16, 10)
  dot.translate(0, -0.27, 0)
  // Rounds off the open end of the hook.
  const tip = new THREE.SphereGeometry(tube, 12, 8)
  tip.translate(0.155 * Math.cos(Math.PI * 1.12), 0.11 + 0.155 * Math.sin(Math.PI * 1.12), 0)
  const merged = mergeGeometries([hook, stem, dot, tip])
  hook.dispose()
  tip.dispose()
  stem.dispose()
  dot.dispose()
  if (!merged) throw new Error('question symbol merge failed')
  merged.scale(1.05, 1.05, 0.7)
  return layFlat(merged, 0.035)
}

/** Bell in half relief: a turned body, flattened, so its curve carries a highlight. */
export function bellSymbolGeometry(): THREE.BufferGeometry {
  const profile = [
    [0, 0.29], [0.07, 0.285], [0.13, 0.255], [0.175, 0.19], [0.2, 0.08], [0.222, -0.02],
    [0.265, -0.11], [0.335, -0.165], [0.35, -0.2], [0.325, -0.225], [0, -0.225],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const body = new THREE.LatheGeometry(profile.reverse(), 28)
  body.scale(1, 1, 0.5)
  const clapper = new THREE.SphereGeometry(0.085, 14, 10)
  clapper.translate(0, -0.27, 0)
  const loop = new THREE.TorusGeometry(0.05, 0.026, 8, 16)
  loop.translate(0, 0.325, 0)
  const merged = mergeGeometries([body, clapper, loop])
  body.dispose()
  clapper.dispose()
  loop.dispose()
  if (!merged) throw new Error('bell merge failed')
  return layFlat(merged, 0.05)
}

/** Elf hat: returns the green hat body and the gold brim/pompom separately. */
export function elfHatGeometries(): { hat: THREE.BufferGeometry; trim: THREE.BufferGeometry } {
  const hat = new THREE.Shape()
  hat.moveTo(-0.27, -0.12)
  hat.bezierCurveTo(-0.24, 0.12, -0.05, 0.3, 0.3, 0.3)
  hat.bezierCurveTo(0.12, 0.18, 0.2, 0.0, 0.27, -0.12)
  hat.closePath()
  const brim = roundedRectShape(0.66, 0.14, 0.06)
  const brimMoved = brim.getPoints(12).map((p) => new THREE.Vector2(p.x, p.y - 0.19))
  const trim = [new THREE.Shape(brimMoved), circleShape(0.32, 0.3, 0.08)]
  return { hat: flatExtrude(hat, 0.03, 0.06), trim: flatExtrude(trim, 0.08, 0.04) }
}

export function snowflakeSymbolGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    const arm = new THREE.CapsuleGeometry(0.038, 0.34, 3, 8)
    arm.translate(0, 0.2, 0)
    arm.rotateZ(a)
    parts.push(arm)
    for (const side of [-1, 1]) {
      const twig = new THREE.CapsuleGeometry(0.031, 0.11, 3, 8)
      twig.translate(0, 0.07, 0)
      twig.rotateZ((side * Math.PI) / 4)
      twig.translate(0, 0.21, 0)
      twig.rotateZ(a)
      parts.push(twig)
    }
  }
  const hub = new THREE.SphereGeometry(0.09, 12, 8)
  parts.push(hub)
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  if (!merged) throw new Error('snowflake merge failed')
  return layFlat(merged, 0.045)
}

const RIM_SEGMENTS = 68
/** Cross-section of the snow rim, outside to inside: inset from the edge, height, share of the wobble. */
const RIM_PROFILE: readonly (readonly [number, number, number])[] = [
  [0.05, -0.1, 1],
  [-0.006, -0.1, 1],
  [-0.026, -0.07, 1],
  [-0.026, -0.03, 0.8],
  [-0.006, 0.01, 0.4],
  [0.035, 0.036, 0.2],
  [0.08, 0.04, 0.3],
  [0.115, 0.024, 0.4],
  [0.135, -0.012, 0.5],
  [0.14, -0.06, 0.5],
]

/** Pillow of snow around the edge of a tile that hangs unevenly over its sides; `top` = crest height. */
export function snowRimGeometry(width: number, depth: number, corner: number, top: number): THREE.BufferGeometry {
  const outline = roundedRectShape(width, depth, corner).getSpacedPoints(RIM_SEGMENTS).slice(0, RIM_SEGMENTS)
  const v: number[] = []
  const index: number[] = []
  RIM_PROFILE.forEach(([inset, height, share], j) => {
    outline.forEach((p, i) => {
      const before = outline[(i + RIM_SEGMENTS - 1) % RIM_SEGMENTS]!
      const after = outline[(i + 1) % RIM_SEGMENTS]!
      const tx = after.x - before.x
      const ty = after.y - before.y
      const l = Math.hypot(tx, ty)
      const a = (i / RIM_SEGMENTS) * Math.PI * 2
      const wave = 0.5 * Math.sin(3 * a + 0.8) + 0.3 * Math.sin(8 * a + 2.1) + 0.2 * Math.sin(13 * a)
      // Outside the wobble lengthens the overhang, inside it moves the snow line.
      const outer = j < 4
      const d = inset + (outer ? 0 : 0.022 * wave * share)
      const y = top - 0.04 + height + (outer ? 0.045 * wave * share : 0.008 * wave)
      v.push(p.x + (-ty / l) * d, y, -(p.y + (tx / l) * d))
      const k = (i + 1) % RIM_SEGMENTS
      if (j > 0) {
        const row = j * RIM_SEGMENTS
        const prev = row - RIM_SEGMENTS
        index.push(prev + i, prev + k, row + k, prev + i, row + k, row + i)
      }
    })
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Flat tile plate; `frame` rises from 0 (centre) to 1 (edge) for the coloured border. */
export function plateGeometry(width: number, depth: number, corner: number, frame: number): THREE.BufferGeometry {
  const rings = [0, 1].map((k) => {
    const d = k * frame * 2
    return roundedRectShape(width - d, depth - d, Math.max(0.02, corner - d / 2)).getPoints(8)
  })
  // Drop the closing duplicate.
  const [outer, inner] = rings.map((r) => r.slice(0, -1)) as [THREE.Vector2[], THREE.Vector2[]]
  const n = outer.length
  const v: number[] = []
  const f: number[] = []
  const index: number[] = []
  const ring = (pts: THREE.Vector2[], value: number) => pts.forEach((p) => (v.push(p.x, 0, -p.y), f.push(value)))
  // The colour edge stays crisp: both rings of the border carry 1, the plate repeats the inner ring with 0.
  ring(outer, 1)
  ring(inner, 1)
  ring(inner, 0)
  v.push(0, 0, 0)
  f.push(0)
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n
    index.push(i, k, n + k, i, n + k, n + i)
    index.push(2 * n + i, 2 * n + k, 3 * n)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.setAttribute('frame', new THREE.Float32BufferAttribute(f, 1))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
