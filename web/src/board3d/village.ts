import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { LoopShape } from '../board/layout'
import { paintTexture } from './textures'
import type { Materials } from './materials'
import { createHalos, createLightPools, type HaloSpec, type PoolSpec } from './glow'

/**
 * Procedural village around the board: snow ground, trodden path under the
 * tiles, half-timbered houses, firs, lanterns and market stalls. Repeated
 * objects are InstancedMeshes; nothing is loaded from outside.
 */

interface Placement {
  x: number
  z: number
  rotY?: number
  scale?: number
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  if (!g) throw new Error('merge failed')
  return g
}

function box(w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d)
  if (rx) g.rotateX(rx)
  if (rz) g.rotateZ(rz)
  g.translate(x, y, z)
  return g
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, places: Placement[], shadow = true): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, places.length)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  places.forEach((p, i) => {
    q.setFromAxisAngle(up, p.rotY ?? 0)
    const s = p.scale ?? 1
    m.compose(new THREE.Vector3(p.x, 0, p.z), q, new THREE.Vector3(s, s, s))
    mesh.setMatrixAt(i, m)
  })
  mesh.castShadow = shadow
  mesh.receiveShadow = true
  return mesh
}

/** Face an object at (x, z) towards the board center (its +z towards the center). */
function facingCenter(x: number, z: number): number {
  return Math.atan2(-x, -z)
}

/** Only the exterior face emits light, just clear of the plaster. */
function pane(width: number, height: number, x: number, y: number, z: number, yaw = 0) {
  return new THREE.PlaneGeometry(width, height).rotateY(yaw).translate(x, y, z)
}

/** Map panes and tower clock to their halves of the shared light texture. */
function windowGeometry(panes: THREE.BufferGeometry[], clock?: THREE.BufferGeometry) {
  for (const pane of panes) {
    const uv = pane.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5)
  }
  if (clock) {
    const uv = clock.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setX(i, 0.5 + uv.getX(i) * 0.5)
  }
  return merge(clock ? [...panes, clock] : panes)
}

const DORMER_FRONT = 0.68
const DORMER_WINDOW_Y = 1.57

/** Fit the cheeks and both layers of the little saddle roof to the main snow plane. */
function dormer(ridgeY: number, angle: number, snowDepth: number) {
  const front = DORMER_FRONT
  const halfWidth = 0.2
  const eave = 1.73
  const peak = 1.89
  const snowY = ridgeY + snowDepth / Math.cos(angle)
  const slope = Math.tan(angle)
  const base = snowY - slope * front
  const backAt = (y: number) => (snowY - y) / slope

  const face = new THREE.Shape()
  face.moveTo(-halfWidth, base)
  face.lineTo(halfWidth, base)
  face.lineTo(halfWidth, eave)
  face.lineTo(0, peak)
  face.lineTo(-halfWidth, eave)
  const walls = [new THREE.ShapeGeometry(face).translate(0, 0, front)]
  const roof: THREE.BufferGeometry[] = []
  const snow: THREE.BufferGeometry[] = []
  for (const side of [-1, 1]) {
    const cheek = new THREE.Shape()
    cheek.moveTo(-side * front, base)
    cheek.lineTo(-side * front, eave)
    cheek.lineTo(-side * backAt(eave), eave)
    walls.push(new THREE.ShapeGeometry(cheek).rotateY(side * Math.PI / 2).translate(side * halfWidth, 0, 0))

    // Shear the slabs vertically for a flush ridge. Trim the rear edge at each
    // vertex height, burying the end face just under the snow to avoid z-fighting.
    function panel(width: number, bottom: number, thickness: number, overhang: number) {
      const slab = new THREE.BoxGeometry(width, thickness, 1).translate(side * width / 2, thickness / 2, 0)
      const p = slab.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const y = peak + bottom + p.getY(i) - Math.abs(p.getX(i)) * (peak - eave) / halfWidth
        p.setY(i, y)
        p.setZ(i, p.getZ(i) > 0 ? front + overhang : backAt(y) - 0.005)
      }
      slab.computeVertexNormals()
      return slab
    }
    roof.push(panel(0.26, 0, 0.05, 0.07))
    snow.push(panel(0.25, 0.05, 0.045, 0.06))
  }
  return { walls, roof, snow }
}

function houseGeometries() {
  const W = 1.6
  const D = 1.3
  const H = 1.2
  const ridge = 0.75
  const walls: THREE.BufferGeometry[] = [box(W, H, D, 0, H / 2, 0)]
  for (const side of [-1, 1]) {
    const tri = new THREE.Shape()
    tri.moveTo(-D / 2, 0)
    tri.lineTo(D / 2, 0)
    tri.lineTo(0, ridge)
    tri.closePath()
    const g = new THREE.ShapeGeometry(tri)
    g.rotateY(side * (Math.PI / 2))
    g.translate((side * W) / 2, H, 0)
    walls.push(g)
  }
  const t = 0.07
  const zf = D / 2 + 0.01
  const timber: THREE.BufferGeometry[] = []
  for (const z of [zf, -zf]) {
    for (const y of [0.04, H * 0.52, H - 0.03]) timber.push(box(W + 0.02, t, 0.03, 0, y, z))
    for (const x of [-W / 2 + 0.03, -W / 6, W / 6, W / 2 - 0.03]) timber.push(box(t, H, 0.03, x, H / 2, z))
    if (z < 0) timber.push(box(t, 0.72, 0.03, -W / 3 - 0.02, H * 0.26, z, 0, 0.62))
    timber.push(box(t, 0.72, 0.03, W / 3 + 0.02, H * 0.26, z, 0, -0.62))
  }
  for (const x of [W / 2 + 0.01, -W / 2 - 0.01]) {
    for (const y of [0.04, H * 0.52, H - 0.03]) timber.push(box(0.03, t, D, x, y, 0))
  }
  timber.push(box(0.34, 0.6, 0.04, 0, 0.3, zf + 0.01)) // door

  const angle = Math.atan2(ridge, D / 2)
  const slabLen = Math.hypot(ridge, D / 2) + 0.2
  const snowOffset = 0.11
  const snowThickness = 0.07
  const { walls: cheeks, roof, snow } = dormer(H + ridge, angle, snowOffset + snowThickness / 2)
  walls.push(...cheeks)
  for (const side of [1, -1]) {
    const theta = side * angle
    const dir = new THREE.Vector3(0, -Math.sin(angle), side * Math.cos(angle))
    const normal = new THREE.Vector3(0, Math.cos(angle), side * Math.sin(angle))
    const center = new THREE.Vector3(0, H + ridge, 0).addScaledVector(dir, slabLen / 2 - 0.05)
    const r = box(W + 0.3, 0.08, slabLen, 0, 0, 0, theta)
    r.translate(center.x, center.y + normal.y * 0.04, center.z + normal.z * 0.04)
    roof.push(r)
    const s = box(W + 0.26, snowThickness, slabLen - 0.06, 0, 0, 0, theta)
    s.translate(center.x, center.y + normal.y * snowOffset, center.z + normal.z * snowOffset)
    snow.push(s)
  }
  roof.push(box(0.22, 0.55, 0.22, W / 4, H + ridge * 0.75, -0.2)) // chimney
  snow.push(box(0.26, 0.06, 0.26, W / 4, H + ridge * 0.75 + 0.3, -0.2))

  const windows: THREE.BufferGeometry[] = []
  for (const x of [-W / 3 - 0.02, W / 3 + 0.02]) windows.push(pane(0.28, 0.3, x, H * 0.76, zf))
  windows.push(pane(0.26, 0.28, -W / 3, H * 0.27, zf))
  windows.push(pane(0.26, 0.24, 0, DORMER_WINDOW_Y, DORMER_FRONT + 0.003))
  for (const x of [-W / 3, W / 3]) windows.push(pane(0.26, 0.28, x, H * 0.76, -zf, Math.PI))

  return { walls: merge(walls), timber: merge(timber), roof: merge(roof), snow: merge(snow), windows: windowGeometry(windows) }
}

function firGeometries() {
  const green: THREE.BufferGeometry[] = []
  const snow: THREE.BufferGeometry[] = []
  const tiers = [
    { r: 0.75, h: 1.0, y: 0.75 },
    { r: 0.58, h: 0.85, y: 1.25 },
    { r: 0.4, h: 0.7, y: 1.7 },
  ]
  for (const t of tiers) {
    const c = new THREE.ConeGeometry(t.r, t.h, 9)
    c.translate(0, t.y, 0)
    green.push(c)
    // Follow the cone down to uneven, overhanging snow tips. The lower
    // caps need to reach beyond the foot of the next tier to be visible.
    const cover = t === tiers.at(-1) ? 0.48 : 0.72
    const s = new THREE.ConeGeometry(t.r * cover, t.h * cover, 9)
    const p = s.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const z = p.getZ(i)
      if (x === 0 && z === 0) continue
      const factor = 1 + 0.12 * Math.cos(4 * Math.atan2(x, z) + t.y)
      p.setXYZ(i, x * factor, t.h * cover * (0.5 - factor), z * factor)
    }
    s.translate(0, t.y + t.h * (1 - cover) / 2 + 0.035, 0)
    snow.push(s)
  }
  const trunk = new THREE.CylinderGeometry(0.1, 0.13, 0.4, 7)
  trunk.translate(0, 0.2, 0)
  return { green: merge(green), snow: merge(snow), trunk }
}

function lanternGeometries() {
  const post = new THREE.CylinderGeometry(0.035, 0.05, 1.3, 7)
  post.translate(0, 0.65, 0)
  const cap = new THREE.ConeGeometry(0.22, 0.13, 4)
  cap.rotateY(Math.PI / 4)
  cap.translate(0, 1.595, 0)
  const base = new THREE.CylinderGeometry(0.1, 0.12, 0.08, 7)
  base.translate(0, 0.04, 0)
  const collar = box(0.25, 0.045, 0.25, 0, 1.26, 0)
  const lamp = box(0.22, 0.25, 0.22, 0, 1.405, 0)
  return { frame: merge([post, cap, base, collar]), lamp }
}

function stripeTexture(): THREE.CanvasTexture {
  const tex = paintTexture(128, 64, (g) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 === 0 ? '#a32836' : '#fff1d3'
      g.fillRect(i * 16, 0, 16, 64)
      g.fillStyle = '#d79a4c'
      g.fillRect(i * 16 + 1, 0, 1, 64)
    }
    g.fillStyle = '#e6ae58'
    g.fillRect(0, 59, 128, 2)
  })
  tex.anisotropy = 2
  return tex
}

function stallGeometries() {
  const counter = box(1.3, 0.62, 0.6, 0, 0.31, 0.1)
  const posts = merge([
    box(0.07, 1.45, 0.07, -0.6, 0.72, -0.25),
    box(0.07, 1.45, 0.07, 0.6, 0.72, -0.25),
    box(0.07, 1.2, 0.07, -0.6, 0.6, 0.38),
    box(0.07, 1.2, 0.07, 0.6, 0.6, 0.38),
    box(1.3, 0.9, 0.05, 0, 0.9, -0.27),
  ])
  const roof = box(1.6, 0.07, 1.05, 0, 1.35, 0.1, 0.32)
  const goods = merge([
    box(0.22, 0.18, 0.2, -0.38, 0.71, 0.1),
    box(0.18, 0.24, 0.18, 0.02, 0.74, 0.05),
    box(0.24, 0.16, 0.2, 0.4, 0.7, 0.12),
  ])
  return { counter: merge([counter, posts]), roof, goods }
}

/** Village church: nave with gable roof, tower with slate spire, gold cross, lit windows and clock. */
function churchGeometries() {
  const W = 1.9
  const H = 1.6
  const D = 3.0
  const ridge = 0.9
  const naveZ = -1.0
  const walls: THREE.BufferGeometry[] = [box(W, H, D, 0, H / 2, naveZ)]
  const tri = new THREE.Shape()
  tri.moveTo(-W / 2, 0)
  tri.lineTo(W / 2, 0)
  tri.lineTo(0, ridge)
  tri.closePath()
  const gable = new THREE.ExtrudeGeometry(tri, { depth: D, bevelEnabled: false })
  gable.translate(0, H, naveZ - D / 2)
  walls.push(box(0.95, 3.4, 0.95, 0, 1.7, 0.75)) // tower
  // ExtrudeGeometry is non-indexed: merge everything non-indexed.
  const wallParts = [...walls.map((g) => g.toNonIndexed()), gable]
  walls.forEach((g) => g.dispose())

  const angle = Math.atan2(ridge, W / 2)
  const slabLen = Math.hypot(ridge, W / 2) + 0.18
  const roof: THREE.BufferGeometry[] = []
  const snow: THREE.BufferGeometry[] = []
  for (const side of [1, -1]) {
    const normal = new THREE.Vector3(side * Math.sin(angle), Math.cos(angle), 0)
    const center = new THREE.Vector3((side * W) / 4, H + ridge / 2, naveZ)
    const r = box(slabLen, 0.08, D + 0.2, 0, 0, 0, 0, -side * angle)
    r.translate(center.x + normal.x * 0.05, center.y + normal.y * 0.05, center.z)
    roof.push(r)
    const s = box(slabLen - 0.06, 0.07, D + 0.14, 0, 0, 0, 0, -side * angle)
    s.translate(center.x + normal.x * 0.12, center.y + normal.y * 0.12, center.z)
    snow.push(s)
  }
  const spire = new THREE.ConeGeometry(0.74, 1.8, 4)
  spire.rotateY(Math.PI / 4)
  spire.translate(0, 3.4 + 0.9, 0.75)
  roof.push(spire)
  snow.push(box(1.05, 0.07, 1.05, 0, 3.43, 0.75))

  const gold = merge([
    new THREE.SphereGeometry(0.08, 10, 8).translate(0, 5.24, 0.75),
    box(0.05, 0.36, 0.05, 0, 5.46, 0.75),
    box(0.22, 0.05, 0.05, 0, 5.5, 0.75),
  ])
  const zf = 0.75 + 0.48
  const clock = new THREE.CylinderGeometry(0.24, 0.24, 0.04, 20)
  clock.rotateX(Math.PI / 2)
  clock.translate(0, 2.75, zf + 0.01)
  const windows: THREE.BufferGeometry[] = [pane(0.3, 0.55, 0, 1.65, zf)]
  for (const x of [W / 2 + 0.01, -W / 2 - 0.01]) {
    for (const z of [-0.1, -1.0, -1.9]) windows.push(pane(0.3, 0.72, x, 0.95, z, Math.sign(x) * Math.PI / 2))
  }
  const door = box(0.42, 0.72, 0.04, 0, 0.36, zf)
  return { walls: merge(wallParts), roof: merge(roof), snow: merge(snow), gold, windows: windowGeometry(windows, clock), door }
}

/** Maps a local point of an object placed at `p` (rotation about y, uniform scale) to world space. */
function toWorld(local: THREE.Vector3, p: Placement): THREE.Vector3 {
  return local
    .clone()
    .multiplyScalar(p.scale ?? 1)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), p.rotY ?? 0)
    .add(new THREE.Vector3(p.x, 0, p.z))
}

export interface VillageOptions {
  /** Shared additive halo material (see glow.ts). */
  haloMaterial: THREE.ShaderMaterial
}

/** Night ground: snow lit around the board, fading to deep blue towards the village edge. */
function groundGeometry(loop: LoopShape): THREE.BufferGeometry {
  // Keep the radial samples close together near the path. Only the last ring reaches the horizon.
  const radiusNear = 15
  const segments = 72
  const g = new THREE.RingGeometry(0, radiusNear, segments, 48)
  const uv = g.getAttribute('uv')
  const pos = g.getAttribute('position')
  const colors = new Float32Array(pos.count * 3)
  const lit = new THREE.Color(0xd3def7)
  const mid = new THREE.Color(0x8597c4)
  const dark = new THREE.Color(0x1a274d)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    // The ring lies in XY; after laying it flat, -y becomes +z.
    const scale = i >= pos.count - (segments + 1) ? 40 / radiusNear : 1
    const x = pos.getX(i) * scale
    const z = -pos.getY(i) * scale
    pos.setXYZ(i, x, -z, 0)
    uv.setXY(i, x / 4, -z / 4)
    const e = Math.hypot(x / 9.6, (z - 0.3) / 6.4)
    if (e < 1) c.copy(lit)
    else if (e < 1.5) c.copy(lit).lerp(mid, (e - 1) / 0.5)
    else c.copy(mid).lerp(dark, Math.min(1, (e - 1.5) / 0.9))
    // Compress the snow under the superellipse without a separate hard-edged path mesh.
    const n = loop.exponent
    const radius = (Math.abs(x / loop.radiusX) ** n + Math.abs(z / loop.radiusZ) ** n) ** (1 / n)
    const distance = radius === 0 ? Infinity : Math.abs(radius - 1) * Math.hypot(x, z) / radius
    c.multiplyScalar(0.72 + 0.28 * THREE.MathUtils.smoothstep(distance, 0.35, 1.15))
    c.toArray(colors, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g
}

export interface Village {
  group: THREE.Group
  /** Per-frame ambient motion; `reduced` keeps everything still. */
  update(time: number, reduced: boolean): void
}

export function buildVillage(mats: Materials, loop: LoopShape, opts: VillageOptions): Village {
  const group = new THREE.Group()
  group.name = 'village'

  const ground = new THREE.Mesh(groundGeometry(loop), mats.ground)
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  group.add(ground)

  const halos: HaloSpec[] = []
  const pools: PoolSpec[] = []

  // Houses: behind the board and on the sides, facing the center; lit windows spill light.
  const housePlaces: Placement[] = HOUSES.map((p) => ({ ...p, rotY: facingCenter(p.x, p.z) }))
  const house = houseGeometries()
  const walls = instanced(house.walls, mats.walls, housePlaces)
  housePlaces.forEach((_, i) => walls.setColorAt(i, new THREE.Color(WALL_COLORS[i % WALL_COLORS.length]!)))
  group.add(
    walls,
    instanced(house.timber, mats.timber, housePlaces),
    instanced(house.roof, mats.roof, housePlaces),
    instanced(house.snow, mats.snow, housePlaces),
    instanced(house.windows, mats.window, housePlaces, false),
  )
  for (const p of housePlaces) {
    const s = p.scale ?? 1
    for (const w of HOUSE_FRONT_WINDOWS) halos.push({ position: toWorld(w, p), color: 0x6a4216, size: 0.9 * s })
    const spill = toWorld(new THREE.Vector3(0, 0, 1.5), p)
    pools.push({ x: spill.x, z: spill.z, size: 3.2 * s, color: 0x6a3c12 })
  }

  // Church.
  const church = churchGeometries()
  const cp: Placement = { ...CHURCH, rotY: facingCenter(CHURCH.x, CHURCH.z) }
  group.add(
    instanced(church.walls, mats.plaster, [cp]),
    instanced(church.roof, mats.slate, [cp]),
    instanced(church.snow, mats.snow, [cp]),
    instanced(church.gold, mats.gold, [cp]),
    instanced(church.windows, mats.window, [cp], false),
    instanced(church.door, mats.timber, [cp]),
  )
  const cs = cp.scale ?? 1
  halos.push({ position: toWorld(new THREE.Vector3(0, 2.75, 1.3), cp), color: 0x7a4c1c, size: 1.4 * cs })
  halos.push({ position: toWorld(new THREE.Vector3(0, 1.65, 1.3), cp), color: 0x6a4216, size: 1.1 * cs })
  const churchSpill = toWorld(new THREE.Vector3(0, 0, 2.2), cp)
  pools.push({ x: churchSpill.x, z: churchSpill.z, size: 3.6, color: 0x6a3c12 })

  // Firs: deterministic pseudo-random clusters outside the loop.
  const firPlaces: Placement[] = []
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (const c of FIR_CLUSTERS) {
    for (let i = 0; i < c.n; i++) {
      firPlaces.push({ x: c.x + (rnd() - 0.5) * 2.6, z: c.z + (rnd() - 0.5) * 2.2, rotY: rnd() * 6, scale: 0.8 + rnd() * 0.7 })
    }
  }
  // A few small firs inside the loop, left and right of the tree.
  firPlaces.push({ x: -2.6, z: -2.2, scale: 0.6 }, { x: 2.7, z: -2.1, scale: 0.55 })
  const fir = firGeometries()
  group.add(
    instanced(fir.green, mats.fir, firPlaces),
    instanced(fir.snow, mats.snow, firPlaces),
    instanced(fir.trunk, mats.darkBrown, firPlaces),
  )

  // Lanterns inside the loop and along the village street, each with a halo and a warm pool.
  const lantern = lanternGeometries()
  group.add(instanced(lantern.frame, mats.black, LANTERNS), instanced(lantern.lamp, mats.lamp, LANTERNS, false))
  for (const l of LANTERNS) {
    halos.push({ position: new THREE.Vector3(l.x, 1.4, l.z), color: 0xc88a3a, size: 1.5 })
    pools.push({ x: l.x, z: l.z, size: 3.0, color: 0x8a5a22 })
  }

  // Market stalls inside the loop, with a string of fairy lights along the awning.
  const stall = stallGeometries()
  const roofMat = new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.8 })
  group.add(
    instanced(stall.counter, mats.wood, STALLS),
    instanced(stall.roof, roofMat, STALLS),
    instanced(stall.goods, mats.gold, STALLS),
  )
  const stallBulbs: THREE.Vector3[] = []
  for (const s of STALLS) {
    const n = 9
    for (let k = 0; k < n; k++) {
      const x = -0.76 + (1.52 * k) / (n - 1)
      const y = 1.14 - 0.07 * Math.abs(Math.sin(((k + 0.5) / n) * Math.PI * 3))
      stallBulbs.push(toWorld(new THREE.Vector3(x, y, 0.66), s))
    }
    const front = toWorld(new THREE.Vector3(0, 0, 1.0), s)
    pools.push({ x: front.x, z: front.z, size: 2.6, color: 0x7a4a1a })
  }
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 4), mats.bulbs, stallBulbs.length)
  const m = new THREE.Matrix4()
  const warm = [0xffd27a, 0xfff2cf, 0xffb347].map((c) => new THREE.Color(c))
  stallBulbs.forEach((p, i) => {
    bulbs.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z))
    bulbs.setColorAt(i, warm[i % warm.length]!)
    halos.push({ position: p, color: 0x7a5426, size: 0.45 })
  })
  group.add(bulbs)

  // Distant snowy hills (fade into the night via fog).
  const hillGeo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x9aa8cc, roughness: 1 })
  for (const h of [
    { x: -16, z: -18, sx: 9, sy: 3.5 },
    { x: 2, z: -22, sx: 12, sy: 5 },
    { x: 18, z: -17, sx: 9, sy: 4 },
  ]) {
    const hill = new THREE.Mesh(hillGeo, hillMat)
    hill.scale.set(h.sx, h.sy, 5)
    hill.position.set(h.x, 0, h.z)
    group.add(hill)
  }

  group.add(createLightPools(pools), createHalos(halos, opts.haloMaterial).points)
  return { group, update() {} }
}

const HOUSE_FRONT_WINDOWS = [
  new THREE.Vector3(-0.55, 0.91, 0.7),
  new THREE.Vector3(0.55, 0.91, 0.7),
  new THREE.Vector3(-0.53, 0.32, 0.7),
  new THREE.Vector3(0, DORMER_WINDOW_Y, DORMER_FRONT + 0.03),
]
const WALL_COLORS = [0xf0e2c6, 0xf2d9cf, 0xf3e7b8, 0xdfe3ea, 0xf0e2c6, 0xe9d2b4]

// Back row just behind the board: low enough to fit fully into the frame above the loop.
const HOUSES: Placement[] = [
  { x: 7.9, z: -5.7, scale: 0.9 },
  { x: -4.7, z: -6.4, scale: 0.9 },
  { x: -1.55, z: -6.5, scale: 0.8 },
  { x: 1.55, z: -6.5, scale: 0.82 },
  { x: 4.7, z: -6.4, scale: 0.9 },
  { x: -11.2, z: -3.0, scale: 1.1 },
  { x: 11.4, z: -2.6, scale: 1.15 },
  { x: -12.0, z: 1.8, scale: 1.0 },
  { x: 12.2, z: 2.2, scale: 1.05 },
]
/** Church in the back-left corner; its tower may leave the frame at the edge. */
const CHURCH = { x: -8.3, z: -6.2, scale: 0.72 }

const FIR_CLUSTERS = [
  { x: -11.2, z: -4.6, n: 3 },
  { x: 10.8, z: -6.8, n: 4 },
  { x: -6.4, z: -9.4, n: 4 },
  { x: 6.2, z: -9.6, n: 4 },
  { x: 0, z: -9.4, n: 4 },
  { x: -10.8, z: 5.2, n: 3 },
  { x: 10.8, z: 5.4, n: 3 },
  { x: -14, z: -1, n: 3 },
  { x: 14, z: -0.5, n: 3 },
]

const LANTERNS: Placement[] = [
  { x: -4.9, z: 2.2 },
  { x: 4.9, z: 2.2 },
  { x: -5.2, z: -1.6 },
  { x: 5.2, z: -1.6 },
  { x: -9.2, z: -3.9 },
  { x: 9.4, z: -3.6 },
  { x: -3.1, z: -5.9 },
  { x: 0, z: -5.9 },
  { x: 3.1, z: -5.9 },
]

const STALLS: Placement[] = [
  { x: -3.7, z: 0.6, rotY: 0.35 },
  { x: 3.7, z: 0.6, rotY: -0.35 },
]
