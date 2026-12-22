import * as THREE from 'three'
import { createContactShadows } from './glow'
import { HOUSES } from './houses'
import { createClothMaterial, type Outfit } from './residentKit'
import { armGeometry, bodyGeometry, casterGeometry, legGeometry, type Build } from './residentModels'
import { axeGeometry, blockGeometry, halfGeometry, logGeometry, sledgeGeometry, snowballGeometry } from './residentProps'
import { createSkateTrail, TRAIL_LIFE } from './skateTrail'
import { armSpread, axeGrip, BLOCK_AT, chopAt, type Piece } from './woodcutter'
import { cheered, doorOpen, RESIDENTS, sledgeAt, snowballAt, type ResidentPose } from './residentLife'

/** Bodies for the villagers of residentLife.ts: one instanced mesh per build, plus arms and legs. */

/** Seconds of joy after `celebrate()`. */
const JOY = 2.6
/** The die is airborne this long after being picked up; see TIMING.dieWindUp. */
const ALARM_UP = 0.46
const ALARM_DOWN = 1.3
const HIP = 0.15
const SHOULDER: [number, number] = [0.088, 0.335]

interface Person extends Omit<Outfit, 'coat' | 'hat'> {
  build: Build
}

const CREAM = 0xf3e9d8, GREY = 0xc9c3bd, SAND = 0xd9bd93, LINEN = 0xf5ecd9

/** Build and colours besides coat and hat, by id. */
export const PEOPLE: Record<string, Person> = {
  skater: { build: 'woman', wool: 0xe8b23c, hair: 0x9c4a22, trim: CREAM, apron: null },
  porter: { build: 'elder', wool: 0xc98a2b, hair: 0xd6d0ca, trim: SAND, apron: null },
  baker: { build: 'woman', wool: 0xa63a5c, hair: 0xa9662f, trim: CREAM, apron: LINEN },
  punch: { build: 'stout', wool: 0xe2b04a, hair: 0x8b4a26, trim: CREAM, apron: LINEN },
  'kid-a': { build: 'child', wool: 0xc4473b, hair: 0xd9a24e, trim: CREAM, apron: null },
  'kid-b': { build: 'child', wool: 0xe6b43e, hair: 0x6b3d22, trim: CREAM, apron: null },
  'warm-a': { build: 'stout', wool: 0xd89a3a, hair: 0xb9b2ac, trim: GREY, apron: null },
  'warm-b': { build: 'woman', wool: 0xb8443a, hair: 0xd8a650, trim: SAND, apron: null },
  chopper: { build: 'elder', wool: 0xd39a3c, hair: 0x9c5c2e, trim: SAND, apron: null },
  'street-a': { build: 'elder', wool: 0xd9a441, hair: 0xcfc8c0, trim: GREY, apron: null },
  'street-b': { build: 'woman', wool: 0x4f7fa6, hair: 0x7a3c20, trim: CREAM, apron: null },
}
const BUILDS: readonly Build[] = ['elder', 'stout', 'woman', 'child']

export interface Residents {
  group: THREE.Group
  /** `reduced` freezes everyone in a friendly pose. */
  update(time: number, reduced: boolean): void
  /** The die is in the air: the skater throws up her arms. */
  setDieFlying(flying: boolean): void
  /** Everybody jumps for joy, for a moment or `seconds`. */
  celebrate(seconds?: number): void
  /** Ends the joy at once. */
  calm(): void
}

const STILL_TIME = 2
/** Squeezes the shadow caster of a body into an arm hanging from the origin. */
const AS_ARM = new THREE.Matrix4().makeTranslation(0, -0.2, 0).scale(new THREE.Vector3(0.3, 0.3, 0.3))

/** `openDoor` swings the door of a house (index in HOUSES) open by 0..1. */
export function createResidents(height: (x: number, z: number) => number, openDoor: (house: number, amount: number) => void): Residents {
  const count = RESIDENTS.length
  const group = new THREE.Group()
  group.name = 'residents'
  const people = RESIDENTS.map((r): Person => PEOPLE[r.id]!)
  const wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 })
  const cloth = createClothMaterial(RESIDENTS.map((r, i) => ({ ...people[i]!, coat: r.coat, hat: r.hat })))
  const crowd = (geometry: THREE.BufferGeometry, material: THREE.Material, n: number, name: string, shadow: boolean) => {
    const mesh = new THREE.InstancedMesh(geometry, material, n)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    // They wander: bounds computed once would cull them wrongly.
    mesh.frustumCulled = false
    mesh.castShadow = shadow
    mesh.receiveShadow = true
    mesh.name = `resident-${name}`
    group.add(mesh)
    return mesh
  }
  /** Instanced body parts; `who` lists the resident each one belongs to. */
  const dressed = (geometry: THREE.BufferGeometry, who: readonly number[], name: string) => {
    geometry.setAttribute('who', new THREE.InstancedBufferAttribute(new Float32Array(who), 1))
    return crowd(geometry, cloth, who.length, name, false)
  }
  const bodies = BUILDS.map((build) => {
    const who = RESIDENTS.flatMap((_, i) => (people[i]!.build === build ? [i] : []))
    return { who, mesh: dressed(bodyGeometry(build), who, build) }
  })
  /** Mesh and slot of each resident's body. */
  const bodyOf = RESIDENTS.map((_, i) => {
    const b = bodies.find((x) => x.who.includes(i))!
    return { mesh: b.mesh, slot: b.who.indexOf(i) }
  })
  const pairs = RESIDENTS.flatMap((_, i) => [i, i])
  const arms = dressed(armGeometry(), pairs, 'arms')
  const legs = dressed(legGeometry(), pairs, 'legs')
  // Draws nothing itself: one simple shape per body and arm for the shadow pass.
  const casters = crowd(casterGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), count * 3, 'shadows', true)
  const single = (geometry: THREE.BufferGeometry, name: string) => {
    const mesh = new THREE.Mesh(geometry, wood)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = `resident-${name}`
    group.add(mesh)
    return mesh
  }
  const sledge = single(sledgeGeometry(), 'sledge')
  sledge.scale.setScalar(1.15)
  const snowball = single(snowballGeometry(), 'snowball')
  const axe = single(axeGeometry(), 'axe')
  axe.matrixAutoUpdate = false
  const chopper = RESIDENTS.findIndex((r) => r.id === 'chopper')
  const block = single(blockGeometry(), 'block')
  block.position.set(BLOCK_AT.x, height(BLOCK_AT.x, BLOCK_AT.z), BLOCK_AT.z)
  const work = chopAt(0)
  const logs = crowd(logGeometry(), wood, work.logs.length, 'logs', true)
  const halves = crowd(halfGeometry(), wood, work.halves.length, 'halves', true)
  const contacts = createContactShadows(count + 1)
  contacts.mesh.name = 'resident-contacts'
  group.add(contacts.mesh)

  const skater = RESIDENTS.findIndex((r) => r.id === 'skater')
  const trail = createSkateTrail()
  group.add(trail.mesh)

  const root = new THREE.Matrix4()
  const local = new THREE.Matrix4()
  const limb = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const at = new THREE.Vector3()
  const size = new THREE.Vector3()
  const one = new THREE.Vector3(1, 1, 1)
  const joint = (x: number, y: number, z: number, rx: number, rz: number) => {
    limb.compose(at.set(x, y, z), q.setFromEuler(e.set(rx, 0, rz, 'YXZ')), one)
    return local.multiplyMatrices(root, limb)
  }

  /** Sets `root` to the body of resident `i`; returns the height of the ground. */
  function stand(i: number, p: ResidentPose): number {
    const ground = height(p.x, p.z)
    const scale = Math.max(1e-4, RESIDENTS[i]!.scale * p.presence)
    root.compose(at.set(p.x, ground + p.lift, p.z), q.setFromEuler(e.set(p.lean, p.yaw, p.sway, 'YXZ')), size.set(1, 1, p.depth).multiplyScalar(scale))
    return ground
  }

  function place(i: number, p: ResidentPose) {
    const scale = RESIDENTS[i]!.scale * p.presence
    const ground = stand(i, p)
    bodyOf[i]!.mesh.setMatrixAt(bodyOf[i]!.slot, root)
    // Positive x rotation swings a hanging limb backwards, hence the signs.
    for (const s of [0, 1]) {
      const side = s ? 1 : -1
      legs.setMatrixAt(i * 2 + s, joint(side * 0.05, HIP, 0, p.sitting ? -1.35 : side * 0.75 * p.stride, 0))
      const arm = joint(side * SHOULDER[0], SHOULDER[1], 0, -(s ? p.armRight : p.armLeft), side * armSpread(p.grip))
      arms.setMatrixAt(i * 2 + s, arm)
      casters.setMatrixAt(i * 3 + 1 + s, arm.multiply(AS_ARM))
    }
    casters.setMatrixAt(i * 3, root)
    contacts.set(i, p.x, ground + 0.012, p.z, 0.4 * scale * (1 - Math.min(0.5, p.sitting ? 0 : p.lift)))
  }

  const hidden = new THREE.Matrix4().makeScale(0, 0, 0)
  function putWood(mesh: THREE.InstancedMesh, pieces: readonly (Piece | null)[]) {
    pieces.forEach((w, i) => {
      if (w) limb.compose(at.set(w.x, height(w.x, w.z) + w.y, w.z), q.setFromEuler(e.set(w.tilt, w.yaw, 0, 'YXZ')), one)
      mesh.setMatrixAt(i, w ? limb : hidden)
    })
    mesh.instanceMatrix.needsUpdate = true
  }

  function chop(time: number) {
    const w = chopAt(time)
    putWood(logs, w.logs)
    putWood(halves, w.halves)
    stand(chopper, w.axe)
    const g = axeGrip(w.axe)
    axe.matrix.copy(joint(g.x, g.y, g.z, -w.axe.axe, 0))
  }

  let flying = false
  let alarm = 0
  let joy = 0
  let joySeconds = JOY
  /** Arms go up over a moment instead of snapping. */
  let joyRise = 0
  let last: number | null = null
  let still = false

  function show(time: number) {
    RESIDENTS.forEach((r, i) => {
      const pose = r.pose(time, alarm)
      // The woodcutter keeps working: arms thrown up would leave axe and logs behind.
      const p = i === chopper ? pose : cheered(pose, Math.min(joy, joyRise), i, time)
      if (i === skater) trail.update(time, p)
      place(i, p)
    })
    chop(time)
    HOUSES.forEach((_, i) => openDoor(i, doorOpen(i, time)))
    const s = sledgeAt(time)
    sledge.position.set(s.x, height(s.x, s.z), s.z)
    sledge.rotation.y = s.yaw
    contacts.set(count, s.x, height(s.x, s.z) + 0.012, s.z, 0.5)
    const b = snowballAt(time)
    snowball.visible = b.visible
    snowball.position.set(b.x, b.y, b.z)
    for (const m of [...bodies.map((b) => b.mesh), arms, legs, casters]) m.instanceMatrix.needsUpdate = true
    contacts.commit()
  }
  show(STILL_TIME)

  return {
    group,
    update(time, reduced) {
      const dt = last === null ? 0 : Math.max(0, time - last)
      last = time
      if (reduced) {
        alarm = joy = 0
        if (!still) {
          // A still picture shows the lines skated until this moment.
          trail.clear()
          for (let t = STILL_TIME - TRAIL_LIFE; t < STILL_TIME; t += 0.03) trail.update(t, RESIDENTS[skater]!.pose(t, 0))
          show(STILL_TIME)
        }
        still = true
        return
      }
      if (still) trail.clear()
      still = false
      alarm = Math.min(1, Math.max(0, alarm + (flying ? dt / ALARM_UP : -dt / ALARM_DOWN)))
      joy = Math.max(0, joy - dt / joySeconds)
      joyRise = joy > 0 ? joyRise + dt * 1.5 : 0
      show(time)
    },
    setDieFlying(f) {
      flying = f
    },
    celebrate(seconds = JOY) {
      joy = 1
      joySeconds = seconds
    },
    calm() {
      joy = 0
    },
  }
}
