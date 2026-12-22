import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { lump, tube, turned } from './figureKit'
import { Sewing, smoothstep, type Shade, type V3 } from './residentKit'
import { AXE, BLOCK, LOG } from './woodcutter'

/** Things the villagers handle: sledge, axe, chopping block, firewood, snowball. */

const RED = 0xa93a2c
const BARK = 0x86593d
const CUT = 0xe9c08a

const rounded = (w: number, h: number, d: number, r: number, x: number, y: number, z: number) => new RoundedBoxGeometry(w, h, d, 1, r).translate(x, y, z)

function gift(s: Sewing, w: number, h: number, x: number, y: number, z: number, yaw: number, paper: number, ribbon: number) {
  const put = (g: THREE.BufferGeometry, color: number, shade?: Shade) => {
    // Shades are given in the parcel's own coordinates.
    const lit = shade ?? (() => 1)
    const place = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z)
    const back = place.clone().invert()
    s.add(g.applyMatrix4(place), color, (p) => lit(p.applyMatrix4(back)))
  }
  put(new THREE.BoxGeometry(w, h, w).translate(0, h / 2, 0), paper, (p) => 0.68 + 0.36 * smoothstep(p.y, 0, h * 0.6))
  // Lid.
  put(rounded(w + 0.01, h * 0.24, w + 0.01, 0.006, 0, h * 0.9, 0), paper)
  const top = h * 1.02 + 0.004
  put(new THREE.BoxGeometry(w * 0.17, top, w + 0.016).translate(0, top / 2, 0), ribbon)
  put(new THREE.BoxGeometry(w + 0.016, top, w * 0.17).translate(0, top / 2, 0), ribbon)
  for (const m of [-1, 1]) {
    put(tube([[0, top, 0], [m * w * 0.2, top + w * 0.24, w * 0.04], [m * w * 0.38, top + w * 0.16, 0], [m * w * 0.2, top + w * 0.02, -w * 0.02], [0, top, 0]], w * 0.055, { around: 4, rings: 7, flat: [1.7, 0.6] }), ribbon, (p) => 0.8 + 0.25 * smoothstep(p.y, top, top + w * 0.2))
  }
  put(lump(6, 4, 0, 1).scale(w * 0.09, w * 0.08, w * 0.09).translate(0, top + w * 0.05, 0), ribbon)
}

/** Sledge with presents, origin in its middle, front towards +z; the rope reaches the porter's hands. */
export function sledgeGeometry(): THREE.BufferGeometry {
  const s = new Sewing()
  for (const m of [-1, 1]) {
    s.add(tube([[m * 0.1, 0.03, -0.25], [m * 0.1, 0.013, -0.2], [m * 0.1, 0.013, 0.12], [m * 0.1, 0.03, 0.21], [m * 0.1, 0.085, 0.262], [m * 0.1, 0.13, 0.235], [m * 0.1, 0.125, 0.2]], 0.0125, { around: 6, rings: 14 }), RED, (p) => 0.8 + 0.25 * smoothstep(p.y, 0.01, 0.06))
    for (const z of [-0.14, 0.12]) s.add(tube([[m * 0.1, 0.014, z], [m * 0.088, 0.085, z]], 0.011, { around: 6, rings: 1, cap: 0 }), 0x7a4329)
    s.add(new THREE.BoxGeometry(0.02, 0.03, 0.44).translate(m * 0.118, 0.112, -0.02), RED, (p) => (p.y > 0.11 ? 1.12 : 0.8))
  }
  for (const z of [-0.14, 0.12]) s.add(new THREE.BoxGeometry(0.2, 0.018, 0.026).translate(0, 0.074, z), 0x7a4329)
  s.add(tube([[-0.1, 0.125, 0.225], [0.1, 0.125, 0.225]], 0.01, { around: 6, rings: 1 }), 0x7a4329)
  ;[-0.078, -0.026, 0.026, 0.078].forEach((x, i) => {
    s.add(new THREE.BoxGeometry(0.046, 0.018, 0.44).translate(x, 0.09, -0.01), [0xb98050, 0xa97043, 0xc08a58, 0xad7447][i]!)
  })
  gift(s, 0.16, 0.12, 0.002, 0.098, -0.125, 0.06, 0xa82b38, 0xf0c04a)
  gift(s, 0.125, 0.09, 0.018, 0.098, 0.062, -0.22, 0x2d6e4e, 0xf6ead2)
  gift(s, 0.095, 0.07, -0.012, 0.222, -0.13, 0.5, 0x3c6a9f, 0xf0c04a)
  // Rope from both runners to the porter's hands, sagging a little.
  const grip: V3 = [0, 0.2, 0.52]
  for (const m of [-1, 1]) s.add(tube([[m * 0.1, 0.12, 0.235], [m * 0.055, 0.128, 0.36], grip], 0.0058, { around: 4, rings: 5 }), 0xd8c095)
  return s.build()
}

/** Axe with the hands at the origin, handle towards +z, edge down. */
export function axeGeometry(): THREE.BufferGeometry {
  const s = new Sewing()
  const z = AXE.reach
  s.add(tube([[0, -0.009, -0.075], [0, 0.002, -0.03], [0, 0.001, 0.06], [0, 0, z + 0.024]], [0.0145, 0.0105, 0.01, 0.0115], { around: 8, rings: 9 }), 0xbd8650, (p) => 0.94 + 0.08 * Math.sin(p.z * 190))
  // Head: thick poll at the top, sweeping out to a thin bright edge.
  const outline = new THREE.Shape()
  outline.moveTo(-0.017, 0.026).lineTo(0.017, 0.026).lineTo(0.016, -0.008)
  outline.quadraticCurveTo(0.02, -0.03, 0.046, -AXE.edge + 0.008)
  outline.quadraticCurveTo(0, -AXE.edge - 0.008, -0.04, -AXE.edge + 0.006)
  outline.quadraticCurveTo(-0.018, -0.03, -0.016, -0.008)
  const head = new THREE.ExtrudeGeometry(outline, { depth: 1, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -0.5)
  const pos = head.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const [along, y, side] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    pos.setXYZ(i, side * (0.003 + 0.031 * smoothstep(y, -AXE.edge, -0.004)), y, z - along)
  }
  flipIfInside(head)
  head.computeVertexNormals()
  s.add(head, 0xdfe6ee, (p) => (p.y < -AXE.edge + 0.016 ? 1.05 : 0.5))
  return s.build()
}

/** Turns the triangles outwards after a shape was mirrored. */
function flipIfInside(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position')
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  let volume = 0
  const mid = new THREE.Vector3(0, 0, AXE.reach)
  for (let i = 0; i < p.count; i += 3) volume += a.fromBufferAttribute(p, i).sub(mid).dot(b.fromBufferAttribute(p, i + 1).sub(mid).cross(c.fromBufferAttribute(p, i + 2).sub(mid)))
  if (volume > 0) return
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 2)
    p.setXYZ(i, b.x, b.y, b.z)
    p.setXYZ(i + 2, a.x, a.y, a.z)
  }
}

/** Sawn face with growth rings, facing up at y = 0. */
function rings(radius: number, sides: number, count: number, start = 0, length = Math.PI * 2) {
  return new THREE.RingGeometry(radius * 0.02, radius, sides, count, start, length).rotateX(-Math.PI / 2)
}
const grown = (radius: number, x = 0, z = 0): Shade => (p) => {
  const d = Math.hypot(p.x - x, p.z - z) / radius
  return d > 0.97 ? 0.55 : 0.88 + 0.2 * Math.cos(d * Math.PI * 4) + 0.06 * d
}

/** Ridged bark: alternate columns stand out. */
const ridge = (angle: number, sides: number, y: number) => Math.cos((angle * sides) / 2) * (0.8 + 0.4 * Math.sin(y * 40 + angle * 3))

export function blockGeometry(): THREE.BufferGeometry {
  const { radius: r, height: h } = BLOCK
  const s = new Sewing()
  const sides = 22
  const bark: Shade = (p) => 0.88 + 0.38 * ridge(Math.atan2(p.x, p.z), sides, p.y) - 0.3 * (1 - smoothstep(p.y, 0, 0.06))
  s.add(turned([[r * 1.16, -0.01], [r * 1.07, 0.03], [r * 1.01, h * 0.5], [r, h - 0.012], [r * 0.972, h]], sides, 5, (p, a) => {
    const k = 1 + 0.03 * ridge(a, sides, p.y) * (1 - smoothstep(p.y, h * 0.8, h - 0.012)) + 0.05 * (1 - smoothstep(p.y, 0, 0.09)) * Math.sin(a * 5)
    p.x *= k
    p.z *= k
  }), BARK, bark)
  s.add(rings(r * 0.975, sides, 6).translate(0, h, 0), 0xd9ac74, grown(r * 0.975))
  return s.build()
}

/** Log around its middle, upright. */
export function logGeometry(): THREE.BufferGeometry {
  const { radius: r, length } = LOG
  const s = new Sewing()
  const sides = 14
  s.add(new THREE.CylinderGeometry(r, r, length, sides, 1, true), BARK, (p) => 0.92 + 0.36 * ridge(Math.atan2(p.x, p.z), sides, p.y))
  s.add(rings(r, sides, 4).translate(0, length / 2, 0), CUT, grown(r))
  s.add(rings(r, sides, 4).rotateX(Math.PI).translate(0, -length / 2, 0), CUT, grown(r))
  return s.build()
}

/** Half a log, split face towards -z. */
export function halfGeometry(): THREE.BufferGeometry {
  const { radius: r, length } = LOG
  const s = new Sewing()
  s.add(new THREE.CylinderGeometry(r, r, length, 8, 1, true, -Math.PI / 2, Math.PI), BARK, (p) => 0.92 + 0.36 * ridge(Math.atan2(p.x, p.z), 18, p.y))
  // Torn grain runs along the split.
  const split = new THREE.PlaneGeometry(r * 2, length, 8, 1).rotateY(Math.PI)
  const p = split.getAttribute('position')
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < r * 0.9) p.setZ(i, 0.0035 * Math.sin(p.getX(i) * 190 + p.getY(i) * 9))
  split.computeVertexNormals()
  s.add(split, 0xf0cb97, (q) => 0.94 + 0.1 * Math.sin(q.x * 190 + 1))
  s.add(rings(r, 8, 3, Math.PI, Math.PI).translate(0, length / 2, 0), CUT, grown(r))
  s.add(rings(r, 8, 3, 0, Math.PI).rotateX(Math.PI).translate(0, -length / 2, 0), CUT, grown(r))
  return s.build()
}

export const snowballGeometry = () => new Sewing().add(lump(9, 6, 0.07, 2.4).scale(0.045, 0.045, 0.045), 0xf4f7ff).build()
