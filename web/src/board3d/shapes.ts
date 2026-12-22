import * as THREE from 'three'
import { bellRelief, hatCloth, hatFur, questionRelief, snowflakeRelief, starRelief } from './tileSymbols'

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

/** Faceted, polished star (about 0.45 outer radius). */
export function starSymbolGeometry(): THREE.BufferGeometry {
  return layFlat(starRelief(), 0)
}

export function questionSymbolGeometry(): THREE.BufferGeometry {
  return layFlat(questionRelief(), 0.045)
}

/** Bell in half relief with gold band, lip, clapper and bow. */
export function bellSymbolGeometry(): THREE.BufferGeometry {
  return layFlat(bellRelief(), 0.05)
}

/** Elf hat: the felt cone and its fur trim (brim and bobble) separately. */
export function elfHatGeometries(): { hat: THREE.BufferGeometry; trim: THREE.BufferGeometry } {
  return { hat: layFlat(hatCloth(), 0.03), trim: layFlat(hatFur(), 0.045) }
}

export function snowflakeSymbolGeometry(): THREE.BufferGeometry {
  return layFlat(snowflakeRelief(), 0.02)
}

const RIM_SEGMENTS = 84
/** Cross-section of the snow rim, outside to inside: inset from the edge, height, share of the wobble, share of the tongues, brightness. */
const RIM_PROFILE: readonly (readonly [number, number, number, number, number])[] = [
  [0.05, -0.1, 1, 1, 0],
  [-0.008, -0.108, 1, 1, 0.25],
  [-0.034, -0.082, 1, 1, 0.6],
  [-0.032, -0.034, 0.8, 0.6, 0.85],
  [-0.008, 0.012, 0.5, 0.15, 1],
  [0.034, 0.036, 0.7, 0, 1],
  [0.078, 0.038, 0.8, 0, 1],
  [0.114, 0.024, 0.7, 0, 0.9],
  [0.135, -0.014, 0.6, 0, 0.55],
  [0.142, -0.06, 0.5, 0, 0.1],
]

/**
 * Pillow of snow around the edge of a tile that hangs unevenly over its sides; `top` = crest height.
 * `hang` = angle around the tile, share of the per-tile tongues, brightness (see rimMaterial).
 */
export function snowRimGeometry(width: number, depth: number, corner: number, top: number): THREE.BufferGeometry {
  const outline = roundedRectShape(width, depth, corner).getSpacedPoints(RIM_SEGMENTS).slice(0, RIM_SEGMENTS)
  const v: number[] = []
  const hang: number[] = []
  const index: number[] = []
  RIM_PROFILE.forEach(([inset, height, share, tongue, light], j) => {
    outline.forEach((p, i) => {
      const before = outline[(i + RIM_SEGMENTS - 1) % RIM_SEGMENTS]!
      const after = outline[(i + 1) % RIM_SEGMENTS]!
      const tx = after.x - before.x
      const ty = after.y - before.y
      const l = Math.hypot(tx, ty)
      const a = (i / RIM_SEGMENTS) * Math.PI * 2
      const wave = 0.5 * Math.sin(3 * a + 0.8) + 0.3 * Math.sin(8 * a + 2.1) + 0.2 * Math.sin(13 * a)
      const heap = 0.6 * Math.sin(4 * a + 0.4) + 0.4 * Math.sin(9 * a + 1.7)
      // Outside the wobble lengthens the overhang, on top it heaps the snow, inside it moves the snow line.
      const outer = j < 4
      const d = inset + (outer ? 0.006 * heap : 0.024 * wave * share)
      const y = top - 0.04 + height + (outer ? 0.04 * wave * share : 0.007 * heap * share)
      v.push(p.x + (-ty / l) * d, y, -(p.y + (tx / l) * d))
      hang.push(a, tongue, light)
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
  g.setAttribute('hang', new THREE.Float32BufferAttribute(hang, 3))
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
