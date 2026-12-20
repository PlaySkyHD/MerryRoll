import * as THREE from 'three'
import { gsap } from 'gsap'
import { COLORS, type Materials } from './materials'
import { starShape } from './shapes'
import type { Animated } from './anim'

export const GARLAND_COUNT = 5

interface Tier {
  radius: number
  height: number
  y: number
}

const TIERS: Tier[] = [
  { radius: 1.5, height: 1.25, y: 0.75 },
  { radius: 1.2, height: 1.1, y: 1.4 },
  { radius: 0.92, height: 0.95, y: 2.0 },
  { radius: 0.6, height: 0.8, y: 2.55 },
]
const TREE_TOP = 2.55 + 0.4
/** Garland base heights, bottom (stage 1) to top (stage 5). */
const GARLAND_Y = [0.48, 0.98, 1.5, 1.98, 2.42]
const LIT_COLORS = [0xffc65a, 0xfff1c9, 0xff5a46, 0xffd780, 0xfff1c9]

function radiusAt(y: number): number {
  let r = 0
  for (const t of TIERS) {
    const bottom = t.y - t.height / 2
    const top = t.y + t.height / 2
    if (y >= bottom && y <= top) r = Math.max(r, (t.radius * (top - y)) / t.height)
  }
  return r
}

export interface ChristmasTree {
  group: THREE.Group
  /** Height of the star tip, for camera framing. */
  height: number
  setLights(lit: number, animate: boolean): Animated | null
}

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,214,140,0.9)')
  grad.addColorStop(0.4, 'rgba(255,190,100,0.35)')
  grad.addColorStop(1, 'rgba(255,170,80,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function buildTree(mats: Materials): ChristmasTree {
  const group = new THREE.Group()
  group.name = 'tree'

  const cone = new THREE.ConeGeometry(1, 1, 20, 1)
  TIERS.forEach((t, i) => {
    const mesh = new THREE.Mesh(cone, i % 2 === 0 ? mats.fir : mats.firDark)
    mesh.scale.set(t.radius, t.height, t.radius)
    mesh.position.y = t.y
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
  })
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.5, 10), mats.darkBrown)
  trunk.position.y = 0.2
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.45, 0.32, 16), mats.bordeaux)
  pot.position.y = 0.16
  pot.castShadow = true
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.06, 16), mats.gold)
  band.position.y = 0.26
  group.add(trunk, pot, band)

  // Top star, upright and facing the camera.
  const starGeo = new THREE.ExtrudeGeometry(starShape(0.3, 0.13), {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 2,
  })
  starGeo.center()
  const starMat = new THREE.MeshStandardMaterial({
    color: COLORS.gold,
    metalness: 0.4,
    roughness: 0.3,
    emissive: 0xffb02a,
    emissiveIntensity: 0.15,
  })
  const star = new THREE.Mesh(starGeo, starMat)
  star.position.y = TREE_TOP + 0.22
  star.castShadow = true
  group.add(star)

  // Garland bulbs: one InstancedMesh for all garlands.
  const bulbsPerGarland: number[] = []
  const transforms: THREE.Vector3[] = []
  for (const y0 of GARLAND_Y) {
    const r = radiusAt(y0) + 0.06
    const count = Math.max(10, Math.round((Math.PI * 2 * r) / 0.17))
    bulbsPerGarland.push(count)
    for (let k = 0; k < count; k++) {
      const phi = (k / count) * Math.PI * 2
      const droop = 0.09 * Math.abs(Math.sin(phi * 3))
      const y = y0 - droop
      const rr = radiusAt(y) + 0.06
      transforms.push(new THREE.Vector3(Math.sin(phi) * rr, y, Math.cos(phi) * rr))
    }
  }
  const bulbGeo = new THREE.SphereGeometry(0.055, 8, 6)
  const bulbs = new THREE.InstancedMesh(bulbGeo, mats.bulbs, transforms.length)
  const m = new THREE.Matrix4()
  transforms.forEach((p, i) => {
    m.makeTranslation(p.x, p.y, p.z)
    bulbs.setMatrixAt(i, m)
  })
  group.add(bulbs)

  const offColor = new THREE.Color(COLORS.bulbOff)
  const litColors = LIT_COLORS.map((c) => new THREE.Color(c))
  const garlandStart: number[] = []
  bulbsPerGarland.reduce((acc, c) => {
    garlandStart.push(acc)
    return acc + c
  }, 0)

  function paint(garland: number, litUpTo: number) {
    const start = garlandStart[garland]!
    const count = bulbsPerGarland[garland]!
    for (let k = 0; k < count; k++) {
      bulbs.setColorAt(start + k, k < litUpTo ? litColors[(k + garland) % litColors.length]! : offColor)
    }
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true
  }

  // Warm glow behind the tree and one point light; both scale with the lit garlands.
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
  )
  glow.scale.set(5, 5, 1)
  glow.position.set(0, 1.6, -0.6)
  glow.material.opacity = 0
  group.add(glow)
  const light = new THREE.PointLight(0xffb85a, 0, 9, 1.6)
  light.position.set(0, 1.7, 1.4)
  group.add(light)

  let shown = 0
  const level = { value: 0 }

  function applyLevel(v: number) {
    const f = v / GARLAND_COUNT
    light.intensity = 7 * f
    glow.material.opacity = 0.55 * f
    starMat.emissiveIntensity = 0.15 + (v >= GARLAND_COUNT ? 1.1 : 0.15 * v)
  }

  for (let g = 0; g < GARLAND_COUNT; g++) paint(g, 0)
  applyLevel(0)

  return {
    group,
    height: TREE_TOP + 0.5,
    setLights(lit: number, animate: boolean): Animated | null {
      const target = Math.max(0, Math.min(GARLAND_COUNT, Math.round(lit)))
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
