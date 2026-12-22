import * as THREE from 'three'
import type { LoopShape } from '../board/layout'
import type { Materials } from './materials'
import { createHalos, createLightPools } from './glow'
import { paintTexture } from './textures'
import { Kit, randomizer } from './villageKit'
import { buildChurch, buildHouse, buildLantern, glassTexture, type HouseSpec } from './villageHouses'
import { buildPond, firGeometry, groundGeometry, groundHeight, hillsGeometry, POND, shrub, trackTexture, type GroundPlan, type Spot } from './villageNature'
import { createResidents, type Residents } from './residents'
import { buildBench, buildFence, buildFireplace, buildSleigh, buildStall, buildWoodpile, type StallSpec } from './villageProps'
import { createBulbs, createFlame, createPlumes } from './villageLife'

/**
 * Procedural village around the board: snow with drifts and tracks, houses,
 * church, firs, lanterns, market stalls and low decoration. This file holds the
 * layout; the builders live in the `village*.ts` files next to it. Static parts
 * are merged per material, nothing is loaded from outside.
 */

export interface VillageOptions {
  /** Shared additive halo material (see glow.ts). */
  haloMaterial: THREE.ShaderMaterial
}

export interface Village {
  group: THREE.Group
  /** Per-frame ambient motion; `reduced` keeps everything still. */
  update(time: number, reduced: boolean): void
  /** The elves who live here (decoration only). */
  residents: Pick<Residents, 'setDieFlying' | 'celebrate'>
}

export function buildVillage(mats: Materials, loop: LoopShape, opts: VillageOptions): Village {
  const group = new THREE.Group()
  group.name = 'village'
  const kit = new Kit()
  const plan: GroundPlan = {
    loop,
    level: [
      ...HOUSES.map((h) => ({ x: h.x * 0.93, z: h.z * 0.93, r: 1.9 * h.scale })),
      ...LANTERNS.map((l) => ({ ...l, r: 1.3 })),
    ],
    contact: [
      ...HOUSES.map((h) => ({ x: h.x, z: h.z, r: 1.05 * h.scale, strength: 0.45 })),
      ...STALLS.map((s) => ({ x: s.x, z: s.z, r: 0.75, strength: 0.4 })),
      { x: CHURCH.x, z: CHURCH.z, r: 1.3, strength: 0.4 },
      { x: SLEIGH.x, z: SLEIGH.z, r: 0.5 },
      { x: WOODPILE.x, z: WOODPILE.z, r: 0.55 },
      { x: FIRE.x, z: FIRE.z, r: 0.42, strength: 0.4 },
      ...FIRS.map((f) => ({ x: f.x, z: f.z, r: 0.6 * f.scale })),
    ],
  }
  const height = (x: number, z: number) => groundHeight(x, z, plan)

  HOUSES.forEach((h, i) => buildHouse(kit, h, i + 1))
  buildChurch(kit, CHURCH)
  LANTERNS.forEach((l, i) => buildLantern(kit, l.x, height(l.x, l.z), l.z, i % 2 === 0))
  STALLS.forEach((s, i) => buildStall(kit, s, i + 1))
  buildPond(kit)
  buildFireplace(kit, FIRE.x, FIRE.z)
  for (const b of BENCHES) buildBench(kit, b.x, b.z, b.yaw)
  buildSleigh(kit, SLEIGH.x, height(SLEIGH.x, SLEIGH.z), SLEIGH.z, SLEIGH.yaw, 0.92)
  buildWoodpile(kit, WOODPILE.x, height(WOODPILE.x, WOODPILE.z), WOODPILE.z, WOODPILE.yaw)
  for (const line of FENCES) buildFence(kit, line.map((p) => new THREE.Vector3(p.x, height(p.x, p.z), p.z)))
  SHRUBS.forEach((s, i) => shrub(kit, s.x, height(s.x, s.z) - 0.02, s.z, s.size, i + 1))
  for (const s of SWAGS) kit.swag(new THREE.Vector3(...s[0]), new THREE.Vector3(...s[1]), s[2])

  // Ground: the shared snow material plus the relief of paths, footprints and sled runners.
  const groundMat = mats.ground.clone()
  groundMat.onBeforeCompile = mats.ground.onBeforeCompile
  groundMat.customProgramCacheKey = mats.ground.customProgramCacheKey
  groundMat.normalMap = trackTexture(SLED_TRACK)
  groundMat.normalScale.set(0.9, 0.9)
  const ground = new THREE.Mesh(groundGeometry(plan), groundMat)
  ground.name = 'ground'
  ground.receiveShadow = true

  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, map: grainTexture(), roughness: 0.82, metalness: 0 })
  const ice = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0, emissive: 0x16283f, emissiveIntensity: 0.5 })
  const glass = new THREE.MeshBasicMaterial({ map: glassTexture(), vertexColors: true, toneMapped: false })
  const lamp = kit.lamp.mesh(mats.lamp, 'lamps', false)
  const hills = new THREE.Mesh(hillsGeometry(), mats.ground)
  hills.name = 'hills'
  group.add(
    ground,
    hills,
    kit.paint.mesh(paint, 'village-paint'),
    kit.snow.mesh(mats.ground, 'village-snow'),
    kit.ice.mesh(ice, 'village-ice', false),
    kit.glass.mesh(glass, 'village-windows', false),
    lamp,
  )

  // Firs: two shapes, instanced.
  const needles = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })
  const rnd = randomizer(7)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const tone = new THREE.Color()
  for (const shape of [0, 1]) {
    const places = FIRS.filter((_, i) => i % 2 === shape)
    const firs = new THREE.InstancedMesh(firGeometry(shape ? 4 : 5, shape + 3), needles, places.length)
    places.forEach((f, i) => {
      q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.06, rnd() * 6, (rnd() - 0.5) * 0.06))
      const wide = 0.92 + rnd() * 0.2
      m.compose(new THREE.Vector3(f.x, height(f.x, f.z) - 0.03, f.z), q, new THREE.Vector3(wide, 1, wide).multiplyScalar(f.scale))
      firs.setMatrixAt(i, m)
      const v = 0.9 + rnd() * 0.18
      firs.setColorAt(i, tone.setRGB(v, v, v))
    })
    firs.castShadow = firs.receiveShadow = true
    firs.name = 'firs'
    group.add(firs)
  }

  const bulbs = createBulbs(kit.bulbs, mats.bulbs)
  for (const p of kit.bulbs) kit.halos.push({ position: p, color: 0x6a4720, size: 0.42 })
  const flameHalo = kit.halos.length
  kit.halos.push({ position: new THREE.Vector3(FIRE.x, 0.55, FIRE.z + 0.1), color: 0xb5601c, size: 1.9 })
  kit.pools.push({ x: FIRE.x, z: FIRE.z, size: 3.4, color: 0x9a4e18 })
  const pools = createLightPools(kit.pools)
  const halos = createHalos(kit.halos, opts.haloMaterial)
  const plumes = createPlumes(kit.plumes, opts.haloMaterial.uniforms.scale!)
  const flame = createFlame(new THREE.Vector3(FIRE.x, 0.27, FIRE.z + 0.04))
  const residents = createResidents(height)
  group.add(residents.group)
  group.add(bulbs.mesh, pools, halos.points, plumes.points, flame.mesh)

  const glow = new THREE.Color(0xb5601c)
  const spill = new THREE.Color(0x9a4e18)
  const show = (time: number) => {
    plumes.time.value = time
    flame.time.value = time
    const f = 0.88 + 0.08 * Math.sin(time * 9.1) + 0.06 * Math.sin(time * 14.3 + 1) + 0.05 * Math.sin(time * 3.7)
    halos.setColor(flameHalo, glow.r * f, glow.g * f, glow.b * f)
    halos.commit()
    pools.setColorAt(kit.pools.length - 1, tone.copy(spill).multiplyScalar(f))
    pools.instanceColor!.needsUpdate = true
  }
  show(STILL_TIME)
  let still = true
  let nextTwinkle = 0
  return {
    group,
    residents,
    update(time, reduced) {
      residents.update(time, reduced)
      if (reduced) {
        if (!still) show(STILL_TIME)
        still = true
        return
      }
      still = false
      show(time)
      // Slow twinkle: ten updates per second are plenty.
      if (time >= nextTwinkle) {
        nextTwinkle = time + 0.1
        bulbs.twinkle(time)
      }
    },
  }
}

/** Moment shown with reduced motion (plumes spread out evenly at any time). */
const STILL_TIME = 2

/** Fine brush and wood grain, tinted by the vertex colors of all painted parts. */
function grainTexture(): THREE.CanvasTexture {
  const tex = paintTexture(128, 128, (g) => {
    g.fillStyle = '#f3f3f3'
    g.fillRect(0, 0, 128, 128)
    const rnd = randomizer(5)
    for (let i = 0; i < 420; i++) {
      const v = rnd() > 0.5 ? 255 : 190
      g.fillStyle = `rgba(${v},${v},${v},${0.1 + rnd() * 0.16})`
      const w = 10 + rnd() * 34
      const x = rnd() * 128
      const y = rnd() * 128
      for (const dx of [0, -128]) g.fillRect(x + dx, y, w, 1 + rnd() * 1.6)
    }
  })
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

const TIMBER_DARK = 0x5d3827
const TIMBER_RED = 0x7a3d2a
const TIMBER_GREY = 0x57484a

// Back row just behind the board: low enough to fit fully into the frame above the loop.
const HOUSES: HouseSpec[] = [
  { type: 'gable', x: -4.75, z: -6.35, scale: 0.86, wall: 0xf4e3bd, timber: TIMBER_DARK, roof: 0xa5452f, shutters: 0x3f7a58, door: 0x9a3230, smoke: true },
  { type: 'eaves', x: -1.7, z: -6.5, scale: 0.84, wall: 0xe9b79a, timber: TIMBER_RED, roof: 0x98412f, shutters: 0xf1e6cf, door: 0x3a6b52 },
  { type: 'bakery', x: 1.72, z: -6.5, scale: 0.86, wall: 0xf6ecd4, timber: TIMBER_DARK, roof: 0xb04d33, shutters: 0xa62f34, door: 0x8a4a2b, smoke: true },
  { type: 'gable', x: 4.75, z: -6.4, scale: 0.87, wall: 0xa9c4bb, timber: TIMBER_GREY, roof: 0x8f3d2f, shutters: 0xf2e5c8, door: 0xa8382f },
  { type: 'eaves', x: 7.95, z: -5.75, scale: 0.9, wall: 0xf0d48e, timber: TIMBER_DARK, roof: 0xa5452f, shutters: 0x4a6f94, door: 0x34624a, smoke: true },
]

/** Church in the back-left corner, stocky enough that the clock and most of the spire stay in the frame. */
const CHURCH = { x: -8.05, z: -5.95, scale: 0.72 }

const FIRS: (Spot & { scale: number })[] = [
  // Inside the loop: two small groups left and right behind the tree.
  { x: -2.8, z: -1.95, scale: 0.56 },
  { x: -3.45, z: -1.75, scale: 0.4 },
  { x: 2.9, z: -1.95, scale: 0.54 },
  { x: 3.5, z: -1.75, scale: 0.38 },
  // Forest behind the houses and at the corners.
  { x: -6.5, z: -7.9, scale: 1.0 },
  { x: -3.2, z: -7.9, scale: 0.86 },
  { x: -3.0, z: -9.6, scale: 1.15 },
  { x: -0.55, z: -8.4, scale: 0.95 },
  { x: 0.6, z: -9.2, scale: 1.2 },
  { x: 3.3, z: -8.1, scale: 0.9 },
  { x: 4.0, z: -9.6, scale: 1.2 },
  { x: 6.5, z: -7.7, scale: 1.0 },
  { x: 9.6, z: -7.4, scale: 1.15 },
  { x: -10.6, z: -7.6, scale: 1.2 },
  { x: -9.9, z: -4.6, scale: 0.85 },
  { x: 10.2, z: -5.0, scale: 1.0 },
  { x: -9.6, z: 3.9, scale: 0.7 },
  { x: 9.7, z: 3.7, scale: 0.72 },
  { x: -10.2, z: 5.4, scale: 1.0 },
  { x: 10.3, z: 5.3, scale: 1.0 },
  { x: -11.6, z: -2.3, scale: 1.25 },
  { x: 11.8, z: -2.6, scale: 1.25 },
]

const LANTERNS: Spot[] = [
  { x: -5.15, z: 2.05 },
  { x: 5.15, z: 2.05 },
  { x: -5.2, z: -0.4 },
  { x: 5.2, z: -0.4 },
  { x: -9.35, z: -3.5 },
  { x: 9.5, z: -3.4 },
  { x: -3.2, z: -5.95 },
  { x: 0, z: -5.95 },
  { x: 3.25, z: -5.95 },
]

const STALLS: StallSpec[] = [
  { x: -3.75, z: 0.25, rotY: 0.32, stripe: 0xb52a36, goods: 'gingerbread' },
  { x: 3.75, z: 0.25, rotY: -0.32, stripe: 0x2f7450, goods: 'punch' },
]

const FIRE = { x: 3.75, z: 2.35 }
const BENCHES = [
  { x: 3.0, z: 2.72, yaw: -0.85 },
  { x: 4.5, z: 2.3, yaw: 1.35 },
]
const SLEIGH = { x: -6.5, z: 5.15, yaw: 0.85 }
const SLED_TRACK: Spot[] = [{ x: -6.9, z: 4.85 }, { x: -8.2, z: 4.0 }, { x: -9.3, z: 3.1 }, { x: -10.2, z: 1.2 }]
const WOODPILE = { x: 6.55, z: 5.15, yaw: 0.3 }

const FENCES: Spot[][] = [
  [{ x: -5.6, z: 6.3 }, { x: -4.6, z: 6.5 }, { x: -3.6, z: 6.55 }, { x: -2.6, z: 6.5 }],
  [{ x: 3.0, z: 6.5 }, { x: 4.0, z: 6.55 }, { x: 5.0, z: 6.5 }, { x: 6.0, z: 6.25 }],
]

const SHRUBS: (Spot & { size: number })[] = [
  { x: -2.15, z: -2.75, size: 0.75 },
  { x: 2.2, z: -2.75, size: 0.7 },
  { x: -4.95, z: 0.95, size: 0.65 },
  { x: 4.95, z: 0.95, size: 0.68 },
  { x: POND.x - 1.3, z: POND.z - 0.55, size: 0.7 },
  { x: -7.9, z: 5.7, size: 0.95 },
  { x: 7.95, z: 5.35, size: 0.95 },
  { x: -5.3, z: 5.8, size: 0.65 },
  { x: 5.05, z: 5.75, size: 0.62 },
  { x: -6.35, z: -5.7, size: 0.8 },
  { x: 6.4, z: -5.6, size: 0.8 },
]

/** Fairy lights from the eaves to the street lamps (from, to, sag). */
const SWAGS: [[number, number, number], [number, number, number], number][] = [
  [[-4.25, 1.22, -5.75], [-3.2, 1.3, -5.95], 0.14],
  [[-3.2, 1.3, -5.95], [-2.35, 1.02, -5.95], 0.12],
  [[-1.0, 1.02, -5.95], [0, 1.3, -5.95], 0.14],
  [[0, 1.3, -5.95], [1.0, 0.95, -5.95], 0.14],
  [[2.45, 0.95, -5.95], [3.25, 1.3, -5.95], 0.12],
  [[3.25, 1.3, -5.95], [4.25, 1.22, -5.75], 0.14],
]
