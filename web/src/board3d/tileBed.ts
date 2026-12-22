import * as THREE from 'three'
import { roundedRectShape } from './shapes'

const SEGMENTS = 64
/** Rings of the bed: distance from the tile's wall, height, colour, opacity. */
type Ring = readonly [number, number, number, number]
const SHADE: readonly Ring[] = [
  [-0.06, 0.012, 0x141c3a, 0.8],
  [0.08, 0.012, 0x18213f, 0.45],
  [0.19, 0.012, 0x1c2647, 0.17],
  [0.36, 0.012, 0x1c2647, 0],
]
const BANK: readonly Ring[] = [
  [-0.03, 0.07, 0x2c3654, 1],
  [0.014, 0.085, 0x6a769c, 1],
  [0.05, 0.072, 0x98a6cc, 1],
  [0.1, 0.036, 0x8896c0, 0.75],
  [0.18, 0.014, 0x8493c0, 0],
]

/** Where a tile sits in the ground: a soft contact shadow under a small bank of drifted snow. Colour and opacity per vertex. */
export function tileBedGeometry(width: number, depth: number, corner: number): THREE.BufferGeometry {
  const outline = roundedRectShape(width, depth, corner).getSpacedPoints(SEGMENTS).slice(0, SEGMENTS)
  const v: number[] = []
  const color: number[] = []
  const index: number[] = []
  const c = new THREE.Color()
  for (const [rings, heaped] of [[SHADE, 0], [BANK, 1]] as const) {
    const base = v.length / 3
    rings.forEach(([out, y, tone, alpha], j) => {
      c.set(tone)
      outline.forEach((p, i) => {
        const before = outline[(i + SEGMENTS - 1) % SEGMENTS]!
        const after = outline[(i + 1) % SEGMENTS]!
        const l = Math.hypot(after.x - before.x, after.y - before.y)
        const a = (i / SEGMENTS) * Math.PI * 2
        const heap = 1 + heaped * (0.42 * Math.sin(3 * a + 1) + 0.28 * Math.sin(7 * a + 2.2) + 0.16 * Math.sin(12 * a))
        const d = out > 0 ? out * (heaped ? 0.55 + 0.45 * heap : 1) : out
        v.push(p.x + ((after.y - before.y) / l) * d, y * (0.35 + 0.65 * heap), -(p.y - ((after.x - before.x) / l) * d))
        color.push(c.r, c.g, c.b, alpha)
        if (j === 0) return
        const k = (i + 1) % SEGMENTS
        const row = base + j * SEGMENTS
        const prev = row - SEGMENTS
        index.push(prev + i, row + i, row + k, prev + i, row + k, prev + k)
      })
    })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
