import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { LoopShape } from '../board/layout'
import { matte, type Materials } from './materials'
import { createHalos, createLightPools } from './glow'
import { paintTexture } from './textures'
import { at, Kit, randomizer } from './villageKit'
import { LightBake, poolGlows } from './villageBake'
import { bankSnow } from './villageDrifts'
import { addBush, FIR_SHAPES, firCore, firFoliage, Foliage } from './villageFoliage'
import { buildHamlet, createSky, landAt, landGeometry, plantForest } from './villageLand'
import { HOUSES, houseYaw } from './houses'
import { createDoors } from './villageDoors'
import { buildChurch, buildHouse, buildLantern, CHURCH_NAVE, CHURCH_TOWER, churchYaw, glassTexture, houseFootprint } from './villageHouses'
import { buildPond, groundGeometry, groundHeight, meltIntoGround, POND, trackTexture, type GroundPlan, type Spot } from './villageNature'
import { RAW_PILE, SPLIT_PILE, WORKPLACE } from './woodcutter'
import { createResidents, type Residents } from './residents'
import { buildBench, buildFence, buildFireplace, buildSleigh, buildSplitPile, buildStall, buildWoodpile, type StallSpec } from './villageProps'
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
  residents: Pick<Residents, 'setDieFlying' | 'celebrate' | 'calm'>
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
      { ...WORKPLACE, r: 1.7 },
    ],
    contact: [
      ...HOUSES.map((h) => ({ x: h.x, z: h.z, r: 1.05 * h.scale, strength: 0.45 })),
      ...STALLS.map((s) => ({ x: s.x, z: s.z, r: 0.75, strength: 0.4 })),
      { x: CHURCH.x, z: CHURCH.z, r: 1.3, strength: 0.4 },
      { x: SLEIGH.x, z: SLEIGH.z, r: 0.5 },
      ...[RAW_PILE, SPLIT_PILE].map((p) => ({ x: p.x, z: p.z, r: 0.55 })),
      { x: FIRE.x, z: FIRE.z, r: 0.42, strength: 0.4 },
      ...FIRS.map((f) => ({ x: f.x, z: f.z, r: 0.6 * f.scale })),
      ...SHRUBS.map((s) => ({ x: s.x, z: s.z, r: 0.38 * s.size, strength: 0.45 })),
    ],
  }
  const height = (x: number, z: number) => groundHeight(x, z, plan)
  /** Trees at the back stand on the first ridge. */
  const footing = (x: number, z: number) => Math.max(height(x, z), landAt(x, z).y)

  HOUSES.forEach((h, i) => buildHouse(kit, h, i + 1))
  buildChurch(kit, CHURCH)
  LANTERNS.forEach((l, i) => buildLantern(kit, l.x, height(l.x, l.z), l.z, i % 2 === 0))
  STALLS.forEach((s, i) => buildStall(kit, s, i + 1))
  buildPond(kit)
  buildFireplace(kit, FIRE.x, FIRE.z)
  for (const b of BENCHES) buildBench(kit, b.x, b.z, b.yaw)
  buildSleigh(kit, SLEIGH.x, height(SLEIGH.x, SLEIGH.z), SLEIGH.z, SLEIGH.yaw, 0.92)
  buildWoodpile(kit, RAW_PILE.x, height(RAW_PILE.x, RAW_PILE.z), RAW_PILE.z, RAW_PILE.yaw)
  buildSplitPile(kit, SPLIT_PILE.x, height(SPLIT_PILE.x, SPLIT_PILE.z), SPLIT_PILE.z, SPLIT_PILE.yaw)
  for (const line of FENCES) buildFence(kit, line.map((p) => new THREE.Vector3(p.x, height(p.x, p.z), p.z)))
  for (const s of SWAGS) kit.swag(new THREE.Vector3(...s[0]), new THREE.Vector3(...s[1]), s[2])

  // Firs: three shapes, instanced. The dark core alone casts the shadow.
  const needles = matte({ vertexColors: true })
  const rnd = randomizer(7)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const tone = new THREE.Color()
  const cores = new THREE.InstancedMesh(firCore(), needles, FIRS.length)
  const slim = new THREE.Matrix4()
  let planted = 0
  FIR_SHAPES.forEach((shape, s) => {
    const places = FIRS.filter((_, i) => i % FIR_SHAPES.length === s)
    const firs = new THREE.InstancedMesh(firFoliage(shape), needles, places.length)
    places.forEach((f, i) => {
      // The thinned-out back of the crown stays turned away from the players.
      const yaw = Math.atan2(-f.x, 17 - f.z) + (rnd() - 0.5) * 1.1
      q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.09, yaw, (rnd() - 0.5) * 0.12))
      const wide = 0.94 + rnd() * 0.2
      const tall = 0.93 + rnd() * 0.17
      m.compose(new THREE.Vector3(f.x, footing(f.x, f.z) - 0.03, f.z), q, new THREE.Vector3(wide, tall, wide).multiplyScalar(f.scale))
      firs.setMatrixAt(i, m)
      cores.setMatrixAt(planted, slim.makeScale(shape.radius, 1, shape.radius).premultiply(m))
      const v = 0.86 + rnd() * 0.2
      firs.setColorAt(i, tone.setRGB(v * (0.94 + rnd() * 0.12), v, v * (0.94 + rnd() * 0.12)))
      cores.setColorAt(planted++, tone.setRGB(1, 1, 1))
    })
    firs.receiveShadow = true
    firs.name = 'firs'
    group.add(firs)
  })
  cores.castShadow = cores.receiveShadow = true
  cores.name = 'fir-cores'

  const greens = new Foliage()
  SHRUBS.forEach((s, i) => addBush(greens, s.x, height(s.x, s.z) - 0.02, s.z, s.size, i + 1))
  plantForest(greens)
  buildHamlet(greens, kit)
  const foliage = new THREE.Mesh(greens.build(), needles)
  foliage.name = 'bushes-and-forest'
  foliage.receiveShadow = true

  // Snow on the ground beside the walls shares a mesh with the land behind the village.
  HOUSES.forEach((h, i) => bankSnow(kit.drift, at(h.x, 0, h.z, houseYaw(h), h.scale), houseFootprint(h), i + 3))
  bankSnow(kit.drift, at(CHURCH.x, 0, CHURCH.z, churchYaw(CHURCH), CHURCH.scale), CHURCH_NAVE, 11)
  bankSnow(kit.drift, at(CHURCH.x, 0, CHURCH.z, churchYaw(CHURCH), CHURCH.scale), CHURCH_TOWER, 12)
  const drifts = kit.drift.build()

  // Bake occlusion and warm light into the vertex colors of everything that stands still.
  const [paintGeo, snowGeo, groundGeo] = [kit.paint.build(), kit.snow.build(), groundGeometry(plan)]
  const bake = new LightBake([paintGeo, snowGeo, ...coreBlockers(cores)], [...kit.glows, ...poolGlows(kit.pools)])
  bake.apply(paintGeo)
  bake.apply(snowGeo, 0.9, 0.9, 0.8)
  bake.apply(groundGeo, 0.85, 0.9, 0)
  bake.apply(drifts, 0.5, 1.8, 0.5)
  meltIntoGround(drifts, groundGeo)

  // Ground: the shared snow material plus the relief of paths, footprints and sled runners.
  const groundMat = mats.ground.clone()
  groundMat.onBeforeCompile = mats.ground.onBeforeCompile
  groundMat.customProgramCacheKey = mats.ground.customProgramCacheKey
  groundMat.normalMap = trackTexture(SLED_TRACK)
  groundMat.normalScale.set(0.9, 0.9)
  const ground = new THREE.Mesh(groundGeo, groundMat)
  ground.name = 'ground'
  ground.receiveShadow = true
  const hills = new THREE.Mesh(mergeGeometries([landGeometry(), drifts])!, mats.ground)
  hills.name = 'hills-and-drifts'
  hills.receiveShadow = true

  const paint = matte({ vertexColors: true, map: grainTexture() })
  const ice = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0, emissive: 0x16283f, emissiveIntensity: 0.5 })
  const glass = new THREE.MeshBasicMaterial({ map: glassTexture(), vertexColors: true, toneMapped: false })
  group.add(
    ground,
    hills,
    solid(paintGeo, paint, 'village-paint'),
    solid(snowGeo, mats.ground, 'village-snow'),
    kit.ice.mesh(ice, 'village-ice', false),
    kit.glass.mesh(glass, 'village-windows', false),
    kit.lamp.mesh(mats.lamp, 'lamps', false),
    cores,
    foliage,
    createSky(),
  )

  const bulbs = createBulbs(kit.bulbs, mats.bulbs)
  for (const p of kit.bulbs) kit.halos.push({ position: p, color: 0x6a4720, size: 0.42 })
  const flameHalo = kit.halos.length
  kit.halos.push({ position: new THREE.Vector3(FIRE.x, 0.55, FIRE.z + 0.1), color: 0xb5601c, size: 1.9 })
  kit.pools.push({ x: FIRE.x, z: FIRE.z, size: 3.4, color: 0x9a4e18 })
  const pools = createLightPools(kit.pools)
  const halos = createHalos(kit.halos, opts.haloMaterial)
  const plumes = createPlumes(kit.plumes, opts.haloMaterial.uniforms.scale!)
  const flame = createFlame(new THREE.Vector3(FIRE.x, 0.27, FIRE.z + 0.04))
  const doors = createDoors(kit.doors)
  group.add(doors.group)
  const residents = createResidents(height, doors.open)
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

function solid(g: THREE.BufferGeometry, material: THREE.Material, name: string): THREE.Mesh {
  const mesh = new THREE.Mesh(g, material)
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

/** Firs as cones, coarse stand-ins for the occlusion bake. */
function coreBlockers(cores: THREE.InstancedMesh): THREE.BufferGeometry[] {
  const m = new THREE.Matrix4()
  return Array.from({ length: cores.count }, (_, i) => {
    cores.getMatrixAt(i, m)
    return new THREE.ConeGeometry(0.8, 2.1, 8, 1, true).translate(0, 1.3, 0).applyMatrix4(m)
  })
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

const FENCES: Spot[][] = [
  [{ x: -5.6, z: 6.3 }, { x: -4.6, z: 6.5 }, { x: -3.6, z: 6.55 }, { x: -2.6, z: 6.5 }],
  [{ x: 3.0, z: 6.5 }, { x: 4.0, z: 6.55 }, { x: 5.0, z: 6.6 }, { x: 6.0, z: 6.5 }],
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
  { x: 3.1, z: 5.8, size: 0.62 },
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
