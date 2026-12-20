import * as THREE from 'three'
import { gsap } from 'gsap'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { COLORS, type Materials } from './materials'
import { starShape } from './shapes'
import type { Animated } from './anim'
import { createHalos, radialTexture } from './glow'

export const GARLAND_COUNT = 5

/**
 * The central Christmas tree: six irregular snow-tipped fir tiers (one merged,
 * vertex-colored mesh), instanced baubles, five instanced fairy-light garlands
 * with additive halos (bottom = stage 1), a gold star and wrapped presents.
 * Unlit bulbs stay dimly visible so progress is readable; lit bulbs glow warm
 * and twinkle gently (not in reduced motion). At 5/5 the star shines.
 */

interface Tier {
  radius: number
  /** Bottom (rim) height. */
  y: number
  height: number
}

const TIERS: Tier[] = [
  { radius: 1.55, y: 0.36, height: 1.2 },
  { radius: 1.33, y: 0.8, height: 1.08 },
  { radius: 1.1, y: 1.22, height: 0.96 },
  { radius: 0.88, y: 1.62, height: 0.84 },
  { radius: 0.64, y: 2.0, height: 0.72 },
  { radius: 0.4, y: 2.36, height: 0.62 },
]
const TREE_TOP = 2.98
/** Garland base heights, bottom (stage 1) to top (stage 5). */
const GARLAND_Y = [0.6, 1.05, 1.5, 1.92, 2.32]
/** Warm fairy-light colors (display colors, not tone mapped). */
const LIT_COLORS = [0xffd27a, 0xfff2cf, 0xffb347, 0xff8a5c, 0xffe9a8].map((c) => new THREE.Color(c))
const OFF_COLOR = new THREE.Color(COLORS.bulbOff)
const BAUBLE_COLORS = [0xc41e30, 0xe0a526, 0x7a1f2b, 0xb9c7dc, 0xc41e30, 0x2f6fb5, 0xe0a526].map((c) => new THREE.Color(c))
const PRESENT_COLORS = [0xb3202e, 0x2f6fb5, 0xe0a526, 0x2f8a3c, 0x7a1f2b, 0xf4f6fb]
const RIBBON_COLORS = [0xf4e3b0, 0xe0a526, 0xb3202e, 0xf4e3b0, 0xe0a526, 0xb3202e]

/** Outer radius of the tree silhouette at height `y` (smooth tiers, without jag). */
function radiusAt(y: number): number {
  let r = 0
  for (const t of TIERS) {
    if (y >= t.y && y <= t.y + t.height) r = Math.max(r, t.radius * (1 - (y - t.y) / t.height))
  }
  return r
}

/** Deterministic pseudo-random sequence. */
function random(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

/**
 * One fir tier: a cone whose rim is broken into drooping branch tips; the tips
 * carry snow (vertex color). Built as an indexed grid apex → rim.
 */
function tierGeometry(t: Tier, index: number, rnd: () => number): THREE.BufferGeometry {
  const S = 40
  const R = 5
  const tips = 9 + index
  const phase = rnd() * Math.PI * 2
  const positions: number[] = []
  const colors: number[] = []
  const green = new THREE.Color(index % 2 === 0 ? 0x23703f : 0x1d6236)
  const deep = new THREE.Color(0x0a2616)
  const snow = new THREE.Color(0xeef3fb)
  const c = new THREE.Color()
  // Apex.
  positions.push(0, t.y + t.height, 0)
  colors.push(deep.r, deep.g, deep.b)
  for (let j = 1; j <= R; j++) {
    const f = j / R
    for (let k = 0; k < S; k++) {
      const a = (k / S) * Math.PI * 2
      const wave = Math.sin(a * tips + phase)
      const jag = 0.5 + 0.5 * wave
      const noise = 0.025 * Math.sin(a * 23 + phase * 3)
      const r = t.radius * f * (1 + (0.08 * jag + noise) * f * f)
      const y = t.y + t.height * (1 - f) - 0.07 * jag * f * f * f
      positions.push(Math.sin(a) * r, y, Math.cos(a) * r)
      c.copy(deep).lerp(green, Math.min(1, f * 1.4))
      // Snow on the outer branch tips.
      if (f > 0.99) c.lerp(snow, Math.max(0, jag - 0.7) * 2.6)
      colors.push(c.r, c.g, c.b)
    }
  }
  const idx: number[] = []
  const v = (j: number, k: number) => (j === 0 ? 0 : 1 + (j - 1) * S + (k % S))
  for (let k = 0; k < S; k++) idx.push(v(0, 0), v(1, k), v(1, k + 1))
  for (let j = 1; j < R; j++) {
    for (let k = 0; k < S; k++) {
      idx.push(v(j, k), v(j + 1, k), v(j + 1, k + 1))
      idx.push(v(j, k), v(j + 1, k + 1), v(j, k + 1))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export interface ChristmasTree {
  group: THREE.Group
  /** Height of the star tip, for camera framing. */
  height: number
  setLights(lit: number, animate: boolean): Animated | null
  /** Per-frame twinkle; `reduced` keeps the lights steady. */
  update(time: number, reduced: boolean): void
}

export function buildTree(mats: Materials, haloMaterial: THREE.ShaderMaterial): ChristmasTree {
  const group = new THREE.Group()
  group.name = 'tree'
  const rnd = random(23)

  // Fir tiers, merged into one vertex-colored mesh.
  const tierGeos = TIERS.map((t, i) => tierGeometry(t, i, rnd))
  const firGeo = mergeGeometries(tierGeos)!
  tierGeos.forEach((g) => g.dispose())
  const firMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: 0x06180c })
  const fir = new THREE.Mesh(firGeo, firMat)
  fir.castShadow = true
  // No self-shadowing: the jagged tiers would stripe each other in the moonlight.
  fir.receiveShadow = false
  group.add(fir)

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.5, 10), mats.darkBrown)
  trunk.position.y = 0.25
  const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), mats.snow)
  mound.scale.set(1.25, 0.18, 1.25)
  mound.receiveShadow = true
  group.add(trunk, mound)

  // Top star, upright and facing the camera.
  const starGeo = new THREE.ExtrudeGeometry(starShape(0.32, 0.14), {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 2,
  })
  starGeo.center()
  const starMat = new THREE.MeshStandardMaterial({
    color: COLORS.gold,
    metalness: 0.35,
    roughness: 0.3,
    emissive: 0xffb02a,
    emissiveIntensity: 0.3,
  })
  const star = new THREE.Mesh(starGeo, starMat)
  star.position.y = TREE_TOP + 0.2
  star.castShadow = true
  group.add(star)
  const starGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialTexture(128, [1, 0.3, 0]),
      color: 0xffb640,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
    }),
  )
  starGlow.position.set(0, TREE_TOP + 0.2, 0.15)
  starGlow.renderOrder = 3
  group.add(starGlow)

  // Baubles on the camera-facing side, between the garlands.
  const baubleSpots: { p: THREE.Vector3; s: number }[] = []
  const bandYs = [0.42, 0.82, 1.27, 1.7, 2.1, 2.5]
  bandYs.forEach((y0, band) => {
    const n = Math.max(3, Math.round(radiusAt(y0) * 5))
    for (let k = 0; k < n; k++) {
      const a = -1.9 + (3.8 * (k + 0.5 + (rnd() - 0.5) * 0.5)) / n
      const y = y0 + (rnd() - 0.5) * 0.12
      const r = radiusAt(y) + 0.04
      baubleSpots.push({ p: new THREE.Vector3(Math.sin(a) * r, y - 0.06, Math.cos(a) * r), s: 0.85 + rnd() * 0.4 - band * 0.04 })
    }
  })
  const baubleMat = new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.35, emissive: 0x2a0a08, emissiveIntensity: 1 })
  const baubles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 12, 8), baubleMat, baubleSpots.length)
  const m = new THREE.Matrix4()
  baubleSpots.forEach((b, i) => {
    m.makeScale(b.s, b.s, b.s).setPosition(b.p)
    baubles.setMatrixAt(i, m)
    baubles.setColorAt(i, BAUBLE_COLORS[i % BAUBLE_COLORS.length]!)
  })
  baubles.castShadow = true
  group.add(baubles)

  // Garlands: swagged rings of bulbs plus a thin wire, all garlands in one mesh each.
  const bulbsPerGarland: number[] = []
  const transforms: THREE.Vector3[] = []
  const wires: THREE.BufferGeometry[] = []
  GARLAND_Y.forEach((y0, gi) => {
    const r0 = radiusAt(y0) + 0.08
    const count = Math.max(12, Math.round((Math.PI * 2 * r0) / 0.15))
    bulbsPerGarland.push(count)
    const swags = Math.max(5, Math.round(count / 4))
    const curve: THREE.Vector3[] = []
    const samples = count * 3
    for (let k = 0; k < samples; k++) {
      const phi = (k / samples) * Math.PI * 2 + gi * 0.4
      const y = y0 - 0.1 * Math.abs(Math.sin((phi * swags) / 2))
      const rr = radiusAt(y) + 0.07
      const p = new THREE.Vector3(Math.sin(phi) * rr, y, Math.cos(phi) * rr)
      curve.push(p)
      if (k % 3 === 1) transforms.push(p.clone())
    }
    wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curve, true), samples, 0.012, 3, true))
  })
  const wireGeo = mergeGeometries(wires)!
  wires.forEach((w) => w.dispose())
  const wire = new THREE.Mesh(wireGeo, mats.wire)
  group.add(wire)

  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.058, 8, 6), mats.bulbs, transforms.length)
  transforms.forEach((p, i) => {
    m.makeTranslation(p.x, p.y, p.z)
    bulbs.setMatrixAt(i, m)
  })
  group.add(bulbs)

  const halos = createHalos(
    transforms.map((p) => ({ position: new THREE.Vector3(p.x * 1.03, p.y, p.z * 1.03), color: 0x000000, size: 0.42 })),
    haloMaterial,
  )
  group.add(halos.points)

  const garlandStart: number[] = []
  bulbsPerGarland.reduce((acc, c) => {
    garlandStart.push(acc)
    return acc + c
  }, 0)
  const total = transforms.length
  const lit = new Uint8Array(total)
  const bulbColor = transforms.map((_, i) => LIT_COLORS[(i * 7) % LIT_COLORS.length]!)
  const twinkleSpeed = transforms.map(() => 1.2 + rnd() * 2.2)
  const twinklePhase = transforms.map(() => rnd() * Math.PI * 2)
  const tmp = new THREE.Color()
  let dirty = true
  let litCount = 0

  function paint(garland: number, litUpTo: number) {
    const start = garlandStart[garland]!
    const count = bulbsPerGarland[garland]!
    for (let k = 0; k < count; k++) {
      const v = k < litUpTo ? 1 : 0
      if (lit[start + k] !== v) {
        lit[start + k] = v
        dirty = true
      }
    }
  }

  function refreshColors(time: number, twinkle: boolean) {
    litCount = 0
    for (let i = 0; i < total; i++) {
      if (lit[i]) {
        litCount++
        const f = twinkle ? 0.78 + 0.22 * Math.sin(time * twinkleSpeed[i]! + twinklePhase[i]!) : 1
        tmp.copy(bulbColor[i]!).multiplyScalar(f)
        bulbs.setColorAt(i, tmp)
        halos.setColor(i, tmp.r * 0.55, tmp.g * 0.45, tmp.b * 0.3)
      } else {
        bulbs.setColorAt(i, OFF_COLOR)
        halos.setColor(i, 0, 0, 0)
      }
    }
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true
    halos.commit()
    dirty = false
  }

  // Warm glow behind the tree and one point light; both scale with the lit garlands.
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialTexture(128, [0.8, 0.3, 0]),
      color: 0xffb35a,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  )
  glow.scale.set(5.2, 5.2, 1)
  glow.position.set(0, 1.5, -0.9)
  group.add(glow)
  const light = new THREE.PointLight(0xffb060, 0, 10, 1.4)
  // Kept away from the tree so its tiers do not wash out (ACES desaturates hot spots).
  light.position.set(0, 2.6, 3.4)
  group.add(light)

  // Presents beneath the tree (decoration only), front-left and front-right.
  const presentSpots = [
    { a: -0.75, r: 1.45, w: 0.42, h: 0.34, d: 0.38, rot: 0.3 },
    { a: -1.15, r: 1.62, w: 0.3, h: 0.28, d: 0.3, rot: -0.4 },
    { a: -0.42, r: 1.6, w: 0.28, h: 0.44, d: 0.28, rot: 0.1 },
    { a: 0.7, r: 1.45, w: 0.46, h: 0.3, d: 0.36, rot: -0.25 },
    { a: 1.1, r: 1.6, w: 0.32, h: 0.4, d: 0.32, rot: 0.5 },
    { a: 0.38, r: 1.68, w: 0.26, h: 0.24, d: 0.26, rot: -0.1 },
  ]
  const boxGeo = new THREE.BoxGeometry(1, 1, 1)
  boxGeo.translate(0, 0.5, 0)
  const ribbonParts = [new THREE.BoxGeometry(1.03, 1.03, 0.16), new THREE.BoxGeometry(0.16, 1.03, 1.03)]
  ribbonParts.forEach((g) => g.translate(0, 0.5, 0))
  const bow = new THREE.TorusGeometry(0.14, 0.05, 6, 12)
  bow.rotateY(Math.PI / 4)
  bow.translate(0, 1.08, 0)
  const ribbonGeo = mergeGeometries([...ribbonParts, bow])!
  ribbonParts.forEach((g) => g.dispose())
  bow.dispose()
  const presentMat = new THREE.MeshStandardMaterial({ roughness: 0.6 })
  const ribbonMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2 })
  const presents = new THREE.InstancedMesh(boxGeo, presentMat, presentSpots.length)
  const ribbons = new THREE.InstancedMesh(ribbonGeo, ribbonMat, presentSpots.length)
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  presentSpots.forEach((p, i) => {
    q.setFromAxisAngle(up, p.rot)
    m.compose(new THREE.Vector3(Math.sin(p.a) * p.r, 0.04, Math.cos(p.a) * p.r), q, new THREE.Vector3(p.w, p.h, p.d))
    presents.setMatrixAt(i, m)
    ribbons.setMatrixAt(i, m)
    presents.setColorAt(i, new THREE.Color(PRESENT_COLORS[i]!))
    ribbons.setColorAt(i, new THREE.Color(RIBBON_COLORS[i]!))
  })
  presents.castShadow = true
  presents.receiveShadow = true
  group.add(presents, ribbons)

  let shown = 0
  const level = { value: 0 }

  function applyLevel(v: number) {
    const f = v / GARLAND_COUNT
    light.intensity = 0.5 + 5 * f
    glow.material.opacity = 0.08 + 0.5 * f
    const full = v >= GARLAND_COUNT
    starMat.emissiveIntensity = full ? 1.1 : 0.3 + 0.08 * v
    starGlow.material.opacity = full ? 0.6 : 0.1 + 0.04 * v
    const s = full ? 1.7 : 0.9
    starGlow.scale.set(s, s, 1)
  }

  for (let g = 0; g < GARLAND_COUNT; g++) paint(g, 0)
  refreshColors(0, false)
  applyLevel(0)

  return {
    group,
    height: TREE_TOP + 0.5,
    update(time: number, reduced: boolean) {
      if (dirty || (!reduced && litCount > 0)) refreshColors(time, !reduced)
    },
    setLights(target0: number, animate: boolean): Animated | null {
      const target = Math.max(0, Math.min(GARLAND_COUNT, Math.round(target0)))
      if (!animate || target <= shown) {
        for (let g = 0; g < GARLAND_COUNT; g++) paint(g, g < target ? bulbsPerGarland[g]! : 0)
        shown = target
        level.value = target
        applyLevel(target)
        return null
      }
      const from = shown
      shown = target
      const finish = () => {
        for (let g = 0; g < GARLAND_COUNT; g++) paint(g, g < target ? bulbsPerGarland[g]! : 0)
        level.value = target
        applyLevel(target)
      }
      const anim = gsap.to(level, {
        value: target,
        duration: 1.4 * (target - from),
        ease: 'none',
        onUpdate: () => {
          const g = Math.floor(level.value)
          const frac = level.value - g
          for (let i = 0; i < GARLAND_COUNT; i++) {
            if (i < g) paint(i, bulbsPerGarland[i]!)
            else if (i === g) paint(i, Math.floor(frac * bulbsPerGarland[i]!))
            else paint(i, 0)
          }
          applyLevel(level.value)
        },
      })
      return { anim, finish }
    },
  }
}
