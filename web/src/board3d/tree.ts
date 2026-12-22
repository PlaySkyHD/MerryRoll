import * as THREE from 'three'
import { gsap } from 'gsap'
import { matte, type Materials } from './materials'
import type { Animated } from './anim'
import { createHalos, createLightPools, radialTexture } from './glow'
import { buildFir, coreGeometry, random, TREE_TOP } from './treeFir'
import { buildBulbs, layoutGarlands } from './treeGarlands'
import { buildGiftPile, type GiftPile } from './gifts'
import { moundGeometry, ornamentGeometry } from './treeDecor'
import { bakeGlow, createTreeGlow, receiveGlow } from './treeGlow'
import { buildStar } from './treeStar'

export const GARLAND_COUNT = 5
/** The tree is modelled standing on the ground at full size. */
const SCALE = 0.9
const LIFT = 0.24
/** Halos float slightly towards the raised camera, so needles do not cut them. */
const HALO_SHIFT = new THREE.Vector3(0, 0.7, 0.7)

/**
 * The central Christmas tree. Everything static is merged per material: drooping
 * snow-laden fronds (treeFir), glass and straw ornaments and the snow mound
 * (treeDecor). The family's presents lie around it (gifts). Five fairy-light garlands (treeGarlands, bottom = stage 1)
 * with additive halos light the surfaces around them through a baked shader term
 * (treeGlow). Unlit bulbs stay visible as frosted glass; lit ones twinkle gently
 * (steady in reduced motion). At 5/5 the star bursts into rays (treeStar).
 */

export interface ChristmasTree {
  group: THREE.Group
  /** Height of the star tip, for camera framing. */
  height: number
  setLights(lit: number, animate: boolean): Animated | null
  setGifts: GiftPile['set']
  /** Extra radiance of star and lights in the ceremony: 0 = none, 1 = full, slightly above for a flash. */
  setFlare(value: number): void
  /** Per-frame twinkle; `reduced` keeps the lights steady. */
  update(time: number, reduced: boolean): void
}

export function buildTree(mats: Materials, haloMaterial: THREE.ShaderMaterial): ChristmasTree {
  const group = new THREE.Group()
  group.name = 'tree'
  // The tree itself stands a little higher and slimmer, so the presents below stay visible.
  const standing = new THREE.Group()
  standing.scale.setScalar(SCALE)
  standing.position.y = LIFT
  const rnd = random(41)
  const { geometry: firGeometry, branches } = buildFir()
  const { bulbs, cable } = layoutGarlands(branches)
  const glow = createTreeGlow()
  /** Bulbs as seen from the ground, for everything that lies there. */
  const above = bulbs.map((b) => ({ ...b, position: b.position.clone().multiplyScalar(SCALE).setY(b.position.y * SCALE + LIFT) }))

  // ---------- static meshes ----------

  const lit = (params: THREE.MeshStandardMaterialParameters, strength?: number) =>
    receiveGlow(new THREE.MeshStandardMaterial({ vertexColors: true, ...params }), glow, strength)

  // Branches would stripe each other in the moonlight: depth comes from vertex colors,
  // the plain core inside casts the shadow.
  const fir = new THREE.Mesh(bakeGlow(firGeometry, bulbs), receiveGlow(matte({ vertexColors: true, emissive: 0x030d07 }), glow, 1.3))
  const core = new THREE.Mesh(coreGeometry(), new THREE.MeshStandardMaterial({ color: 0x0a2417, roughness: 1 }))
  core.castShadow = true
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.9, 10), mats.darkBrown)
  trunk.position.y = 0.15
  const mound = new THREE.Mesh(bakeGlow(moundGeometry(), above), receiveGlow(matte({ vertexColors: true, map: mats.snow.map, transparent: true }), glow))
  mound.receiveShadow = true
  const ornaments = new THREE.Mesh(
    bakeGlow(ornamentGeometry(bulbs, branches), bulbs),
    lit({ roughness: 0.16, metalness: 0.45, emissive: 0x120a08 }),
  )
  const gifts = buildGiftPile(
    (map) => lit({ map, roughness: 0.55 }),
    (geo) => bakeGlow(geo, above),
  )
  standing.add(fir, core, trunk, ornaments, new THREE.Mesh(cable, mats.wire))
  group.add(standing, mound, gifts.mesh)

  // ---------- lights ----------

  const { mesh: bulbMesh, lit: bulbLit } = buildBulbs(bulbs)
  const halos = createHalos(
    bulbs.map(({ position: p }) => ({ position: p.clone().addScaledVector(HALO_SHIFT, 0.12), color: 0x000000, size: 0.42 })),
    haloMaterial,
  )
  const star = buildStar(haloMaterial.uniforms.scale!)
  standing.add(bulbMesh, halos.points, star.group)

  // Warm glow behind the tree, a pool on the snow and one point light; all grow with the lit garlands.
  const backGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialTexture(128, [0.8, 0.3, 0]),
      color: 0xff9a3c,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  )
  backGlow.scale.set(5.2, 5.2, 1)
  backGlow.position.set(0, 1.5, -0.9)
  const pool = createLightPools([{ x: 0, z: 0.2, size: 7, color: 0xff8630 }])
  const poolMat = pool.material as THREE.MeshBasicMaterial
  const light = new THREE.PointLight(0xffb060, 0, 10, 1.4)
  // Kept away from the tree so it does not wash out (ACES desaturates hot spots).
  light.position.set(0, 2.6, 3.4)
  group.add(backGlow, pool, light)

  // ---------- state ----------

  const total = bulbs.length
  const counts = Array.from({ length: GARLAND_COUNT }, (_, g) => bulbs.filter((b) => b.garland === g).length)
  /** Position of every bulb in the lighting sequence (0..5). */
  const order: number[] = []
  counts.forEach((n, g) => {
    for (let k = 0; k < n; k++) order.push(g + (k + 1) / n)
  })
  const speed = bulbs.map(() => 0.9 + rnd() * 1.7)
  const phase = bulbs.map(() => rnd() * Math.PI * 2)
  let shown = 0
  let flare = 0
  const level = { value: 0 }
  let dirty = true

  function refresh(time: number, twinkle: boolean) {
    const v = level.value
    for (let i = 0; i < total; i++) {
      const on = order[i]! <= v + 1e-6
      const f = !on ? 0 : twinkle ? 0.8 + 0.2 * Math.sin(time * speed[i]! + phase[i]!) : 1
      const c = bulbs[i]!.color
      bulbLit.setX(i, f)
      halos.setColor(i, c.r * 0.5 * f, c.g * 0.31 * f, c.b * 0.13 * f)
    }
    bulbLit.needsUpdate = true
    halos.commit()
    const garland = (g: number) => {
      const on = Math.min(1, Math.max(0, v - g))
      return twinkle ? on * (0.94 + 0.06 * Math.sin(time * 0.9 + g * 1.9)) : on
    }
    glow.levels.value.set(garland(0), garland(1), garland(2), garland(3))
    glow.top.value = garland(4)
    dirty = false
  }

  function applyLevel(v: number) {
    level.value = v
    dirty = true
    const f = v / GARLAND_COUNT
    // The star joins in while the last bulbs light up.
    const full = THREE.MathUtils.smoothstep(v, GARLAND_COUNT - 0.45, GARLAND_COUNT)
    light.intensity = 0.3 + 2 * f + 0.7 * full + 0.9 * flare
    backGlow.material.opacity = 0.03 + 0.12 * f + 0.1 * full + 0.12 * flare
    poolMat.opacity = 0.14 * f + 0.08 * full
    star.setLevel(v, full, flare)
  }

  applyLevel(0)
  refresh(0, false)

  return {
    group,
    height: (TREE_TOP + 0.5) * SCALE + LIFT,
    setGifts: gifts.set,
    setFlare(value) {
      if (value === flare) return
      flare = value
      applyLevel(level.value)
    },
    update(time: number, reduced: boolean) {
      if (dirty || (!reduced && level.value > 0)) refresh(time, !reduced)
      // A fixed moment with a few visible glints when motion is reduced.
      star.update(reduced ? 3 : time)
    },
    setLights(target0: number, animate: boolean): Animated | null {
      const target = Math.max(0, Math.min(GARLAND_COUNT, Math.round(target0)))
      const from = shown
      shown = target
      if (!animate || target <= from) {
        applyLevel(target)
        return null
      }
      const anim = gsap.to(level, {
        value: target,
        duration: 1.4 * (target - from),
        ease: 'none',
        onUpdate: () => applyLevel(level.value),
      })
      return { anim, finish: () => applyLevel(target) }
    },
  }
}
