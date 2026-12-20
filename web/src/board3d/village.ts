import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { loopPoints, type LoopShape } from '../board/layout'
import { COLORS, type Materials } from './materials'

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
    timber.push(box(t, 0.72, 0.03, -W / 3 - 0.02, H * 0.26, z, 0, 0.62))
    timber.push(box(t, 0.72, 0.03, W / 3 + 0.02, H * 0.26, z, 0, -0.62))
  }
  for (const x of [W / 2 + 0.01, -W / 2 - 0.01]) {
    for (const y of [0.04, H * 0.52, H - 0.03]) timber.push(box(0.03, t, D, x, y, 0))
  }
  timber.push(box(0.34, 0.6, 0.04, 0, 0.3, zf + 0.01)) // door

  const angle = Math.atan2(ridge, D / 2)
  const slabLen = Math.hypot(ridge, D / 2) + 0.2
  const roof: THREE.BufferGeometry[] = []
  const snow: THREE.BufferGeometry[] = []
  for (const side of [1, -1]) {
    const theta = side * angle
    const dir = new THREE.Vector3(0, -Math.sin(angle), side * Math.cos(angle))
    const normal = new THREE.Vector3(0, Math.cos(angle), side * Math.sin(angle))
    const center = new THREE.Vector3(0, H + ridge, 0).addScaledVector(dir, slabLen / 2 - 0.05)
    const r = box(W + 0.3, 0.08, slabLen, 0, 0, 0, theta)
    r.translate(center.x, center.y + normal.y * 0.04, center.z + normal.z * 0.04)
    roof.push(r)
    const s = box(W + 0.26, 0.07, slabLen - 0.06, 0, 0, 0, theta)
    s.translate(center.x, center.y + normal.y * 0.11, center.z + normal.z * 0.11)
    snow.push(s)
  }
  roof.push(box(0.22, 0.55, 0.22, W / 4, H + ridge * 0.75, -0.2)) // chimney
  snow.push(box(0.26, 0.06, 0.26, W / 4, H + ridge * 0.75 + 0.3, -0.2))

  const windows: THREE.BufferGeometry[] = []
  for (const x of [-W / 3 - 0.02, W / 3 + 0.02]) windows.push(box(0.28, 0.3, 0.04, x, H * 0.76, zf + 0.01))
  windows.push(box(0.26, 0.28, 0.04, -W / 3, H * 0.27, zf + 0.01))
  windows.push(box(0.26, 0.24, 0.04, 0, H + 0.3, zf - 0.02))
  for (const x of [-W / 3, W / 3]) windows.push(box(0.26, 0.28, 0.04, x, H * 0.76, -zf - 0.01))

  return { walls: merge(walls), timber: merge(timber), roof: merge(roof), snow: merge(snow), windows: merge(windows) }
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
    const s = new THREE.ConeGeometry(t.r * 0.45, t.h * 0.42, 9)
    s.translate(0, t.y + t.h * 0.31, 0)
    snow.push(s)
  }
  const trunk = new THREE.CylinderGeometry(0.1, 0.13, 0.4, 7)
  trunk.translate(0, 0.2, 0)
  return { green: merge(green), snow: merge(snow), trunk }
}

function lanternGeometries() {
  const post = new THREE.CylinderGeometry(0.035, 0.05, 1.3, 7)
  post.translate(0, 0.65, 0)
  const cap = new THREE.ConeGeometry(0.1, 0.1, 4)
  cap.rotateY(Math.PI / 4)
  cap.translate(0, 1.56, 0)
  const base = new THREE.CylinderGeometry(0.1, 0.12, 0.08, 7)
  base.translate(0, 0.04, 0)
  const lamp = new THREE.SphereGeometry(0.15, 12, 8)
  lamp.translate(0, 1.4, 0)
  return { frame: merge([post, cap, base]), lamp }
}

function stripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 8
  const g = c.getContext('2d')!
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 === 0 ? '#7a1f2b' : '#f3e6cf'
    g.fillRect(i * 8, 0, 8, 8)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.magFilter = THREE.NearestFilter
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

export function buildVillage(mats: Materials, loop: LoopShape): THREE.Group {
  const group = new THREE.Group()
  group.name = 'village'

  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), mats.ground)
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  group.add(ground)

  // Trodden path under the tiles.
  const pts = loopPoints(96, loop)
  const outer = new THREE.Shape()
  const hole = new THREE.Path()
  pts.forEach((p, i) => {
    const nx = -Math.cos(p.heading)
    const nz = Math.sin(p.heading)
    const o = new THREE.Vector2(p.x + nx * 0.95, -(p.z + nz * 0.95))
    const h = new THREE.Vector2(p.x - nx * 0.95, -(p.z - nz * 0.95))
    if (i === 0) {
      outer.moveTo(o.x, o.y)
      hole.moveTo(h.x, h.y)
    } else {
      outer.lineTo(o.x, o.y)
      hole.lineTo(h.x, h.y)
    }
  })
  outer.holes.push(hole)
  const path = new THREE.Mesh(
    new THREE.ShapeGeometry(outer),
    new THREE.MeshStandardMaterial({ color: 0xc9d2e3, roughness: 1 }),
  )
  path.rotation.x = -Math.PI / 2
  path.position.y = 0.01
  path.receiveShadow = true
  group.add(path)

  // Houses: behind the board and on the sides, facing the center.
  const housePlaces: Placement[] = [
    { x: -8.6, z: -7.2, scale: 1.1 },
    { x: -5.6, z: -7.9, scale: 1.25 },
    { x: -2.2, z: -8.4, scale: 1.0 },
    { x: 1.4, z: -8.6, scale: 1.3 },
    { x: 4.9, z: -8.0, scale: 1.05 },
    { x: 8.2, z: -7.0, scale: 1.2 },
    { x: -11.2, z: -3.0, scale: 1.1 },
    { x: 11.4, z: -2.6, scale: 1.15 },
    { x: -12.0, z: 1.8, scale: 1.0 },
    { x: 12.2, z: 2.2, scale: 1.05 },
  ].map((p) => ({ ...p, rotY: facingCenter(p.x, p.z) }))
  const house = houseGeometries()
  group.add(
    instanced(house.walls, mats.plaster, housePlaces),
    instanced(house.timber, mats.timber, housePlaces),
    instanced(house.roof, mats.roof, housePlaces),
    instanced(house.snow, mats.snow, housePlaces),
    instanced(house.windows, mats.window, housePlaces, false),
  )

  // Firs: deterministic pseudo-random clusters outside the loop.
  const firPlaces: Placement[] = []
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const clusters = [
    { x: -10.5, z: -5.8, n: 4 },
    { x: 10.4, z: -5.4, n: 4 },
    { x: -7.2, z: -10.2, n: 4 },
    { x: 6.8, z: -10.4, n: 4 },
    { x: 0, z: -11.2, n: 3 },
    { x: -10.8, z: 5.2, n: 3 },
    { x: 10.8, z: 5.4, n: 3 },
    { x: -14, z: -1, n: 3 },
    { x: 14, z: -0.5, n: 3 },
  ]
  for (const c of clusters) {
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

  // Lanterns inside the loop and along the village street.
  const lanternPlaces: Placement[] = [
    { x: -4.9, z: 2.2 },
    { x: 4.9, z: 2.2 },
    { x: -5.2, z: -1.6 },
    { x: 5.2, z: -1.6 },
    { x: -9.0, z: -4.6 },
    { x: 9.0, z: -4.4 },
    { x: -3.8, z: -6.4 },
    { x: 3.4, z: -6.6 },
  ]
  const lantern = lanternGeometries()
  group.add(instanced(lantern.frame, mats.black, lanternPlaces), instanced(lantern.lamp, mats.lamp, lanternPlaces, false))

  // Market stalls inside the loop.
  const stallPlaces: Placement[] = [
    { x: -3.7, z: 0.6, rotY: 0.35 },
    { x: 3.7, z: 0.6, rotY: -0.35 },
  ]
  const stall = stallGeometries()
  const roofMat = new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.8 })
  group.add(
    instanced(stall.counter, mats.wood, stallPlaces),
    instanced(stall.roof, roofMat, stallPlaces),
    instanced(stall.goods, mats.gold, stallPlaces),
  )

  // Distant snowy hills.
  const hillGeo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)
  const hillMat = new THREE.MeshStandardMaterial({ color: COLORS.snow, roughness: 1 })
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

  return group
}
