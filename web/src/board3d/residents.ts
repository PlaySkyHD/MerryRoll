import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createContactShadows } from './glow'
import { HOUSES } from './houses'
import { createSkateTrail, TRAIL_LIFE } from './skateTrail'
import { AXE, armSpread, axeGrip, BLOCK, BLOCK_AT, chopAt, LOG, type Piece } from './woodcutter'
import { cheered, doorOpen, RESIDENTS, sledgeAt, snowballAt, type ResidentPose } from './residentLife'

/** Bodies for the villagers of residentLife.ts: one instanced mesh per body part. */

/** Seconds of joy after `celebrate()`. */
const JOY = 2.6
/** The die is airborne this long after being picked up; see TIMING.dieWindUp. */
const ALARM_UP = 0.46
const ALARM_DOWN = 1.3
const HIP = 0.15
const SHOULDER: [number, number] = [0.088, 0.335]

type Part = [geometry: THREE.BufferGeometry, color: number]

/** Merges parts into one vertex-coloured geometry. White parts take the instance colour. */
function assemble(parts: Part[]): THREE.BufferGeometry {
  const c = new THREE.Color()
  const list = parts.map(([shape, color]) => {
    const g = shape.index ? shape.toNonIndexed() : shape
    g.deleteAttribute('uv')
    const n = g.getAttribute('position').count
    c.set(color)
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => c.toArray()[i % 3]!), 3))
    return g
  })
  const merged = mergeGeometries(list)!
  list.forEach((g) => g.dispose())
  return merged
}

const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, detail = 12) =>
  new THREE.SphereGeometry(r, detail, Math.round(detail * 0.7)).scale(sx, sy, sz).translate(x, y, z)

const SKIN = 0xf2bd98
const FUR = 0xfaf6ee
const DARK = 0x3a2a26

function headGeometry() {
  const parts: Part[] = [
    [ball(0.088, 0, 0.43, 0, 1, 0.95, 0.95, 16), SKIN],
    [ball(0.022, 0, 0.422, 0.09, 1, 1, 1, 8), 0xe58f76],
    // Fur collar, belt and hat brim.
    [new THREE.TorusGeometry(0.062, 0.024, 6, 14).rotateX(Math.PI / 2).translate(0, 0.352, 0), FUR],
    [new THREE.TorusGeometry(0.108, 0.013, 5, 16).rotateX(Math.PI / 2).translate(0, 0.215, 0), DARK],
    [new THREE.BoxGeometry(0.036, 0.03, 0.014).translate(0, 0.215, 0.12), 0xe6b23a],
    [new THREE.TorusGeometry(0.081, 0.023, 6, 16).rotateX(Math.PI / 2 - 0.12).translate(0, 0.475, -0.004), FUR],
  ]
  for (const s of [-1, 1]) {
    parts.push([ball(0.0125, s * 0.033, 0.443, 0.08, 1, 1.25, 0.7, 8), 0x1d1a22])
    parts.push([ball(0.018, s * 0.05, 0.415, 0.068, 1, 0.8, 0.5, 8), 0xe98d7d])
    // Pointed ears.
    parts.push([new THREE.ConeGeometry(0.022, 0.085, 7).scale(1, 1, 0.55).rotateZ(-s * 1.15).translate(s * 0.115, 0.44, 0), SKIN])
  }
  return assemble(parts)
}

function hatGeometry() {
  // Two bent cones: the tip hangs a little to the side.
  const lower = new THREE.CylinderGeometry(0.045, 0.084, 0.13, 14).translate(0, 0.545, -0.008)
  const tip = new THREE.ConeGeometry(0.046, 0.14, 12).translate(0, 0.065, 0).rotateZ(-0.55).translate(0, 0.605, -0.008)
  return assemble([[lower, 0xffffff], [tip, 0xffffff], [ball(0.028, 0.082, 0.735, -0.008, 1, 1, 1, 8), FUR]])
}

const coatGeometry = () =>
  assemble([
    [new THREE.LatheGeometry([[0.001, 0.105], [0.128, 0.105], [0.125, 0.14], [0.105, 0.22], [0.085, 0.31], [0.05, 0.355], [0.001, 0.36]].map(([r, y]) => new THREE.Vector2(r, y)), 16), 0xffffff],
    [new THREE.TorusGeometry(0.126, 0.016, 5, 18).rotateX(Math.PI / 2).translate(0, 0.112, 0), FUR],
  ])

/** Hangs down from the shoulder at the origin. */
const armGeometry = () =>
  assemble([
    [new THREE.CapsuleGeometry(0.031, 0.085, 3, 9).translate(0, -0.055, 0), 0xffffff],
    [new THREE.TorusGeometry(0.03, 0.011, 5, 10).rotateX(Math.PI / 2).translate(0, -0.108, 0), FUR],
    [ball(0.031, 0, -0.135, 0, 1, 1.1, 1, 9), DARK],
  ])

/** Hangs down from the hip at the origin. */
const legGeometry = () =>
  assemble([
    [new THREE.CapsuleGeometry(0.034, 0.06, 3, 8).translate(0, -0.05, 0), 0x51473f],
    [ball(0.042, 0, -0.123, 0.018, 0.95, 0.7, 1.45, 10), DARK],
  ])

const beardGeometry = () =>
  assemble([
    [ball(0.07, 0, 0.375, 0.052, 0.95, 1.05, 0.6, 12), FUR],
    [ball(0.03, -0.024, 0.41, 0.085, 1.2, 0.6, 0.6, 8), FUR],
    [ball(0.03, 0.024, 0.41, 0.085, 1.2, 0.6, 0.6, 8), FUR],
  ])

/** Sledge with presents, origin in its middle, front towards +z; the rope reaches the porter's hands. */
function sledgeGeometry() {
  const parts: Part[] = []
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number) => parts.push([new THREE.BoxGeometry(w, h, d).translate(x, y, z), color])
  for (const s of [-1, 1]) {
    box(0.022, 0.022, 0.44, s * 0.1, 0.014, 0, 0xb5452f)
    parts.push([new THREE.TorusGeometry(0.045, 0.011, 5, 8, Math.PI / 2).rotateY(-Math.PI / 2).rotateX(Math.PI / 2).translate(s * 0.1, 0.058, 0.22), 0xb5452f])
    for (const z of [-0.14, 0.12]) box(0.02, 0.06, 0.02, s * 0.1, 0.05, z, 0x8c4a2b)
  }
  for (const x of [-0.08, 0, 0.08]) box(0.07, 0.018, 0.42, x, 0.088, 0, 0xb87a48)
  const gift = (w: number, h: number, x: number, y: number, z: number, paper: number, ribbon: number) => {
    box(w, h, w, x, y + h / 2, z, paper)
    box(w * 0.2, h + 0.006, w + 0.006, x, y + h / 2, z, ribbon)
    box(w + 0.006, h + 0.006, w * 0.2, x, y + h / 2, z, ribbon)
  }
  gift(0.17, 0.13, 0, 0.097, -0.1, 0xb52a36, 0xf0c04a)
  gift(0.13, 0.1, 0.015, 0.097, 0.08, 0x2f7450, 0xfaf0dc)
  gift(0.1, 0.08, -0.015, 0.228, -0.1, 0x3b6ea8, 0xf0c04a)
  const from = new THREE.Vector3(0, 0.09, 0.22)
  const to = new THREE.Vector3(0, 0.2, 0.52)
  parts.push([new THREE.CylinderGeometry(0.006, 0.006, from.distanceTo(to), 4).rotateX(Math.PI / 2 - Math.atan2(to.y - from.y, to.z - from.z)).translate(0, 0.145, 0.37), 0xd9c39a])
  return assemble(parts)
}

/** Axe with the hands at the origin, handle towards +z, edge down. */
const axeGeometry = () =>
  assemble([
    [new THREE.CylinderGeometry(0.0095, 0.012, AXE.reach + 0.09, 7).rotateX(Math.PI / 2).translate(0, 0, AXE.reach / 2 - 0.02), 0xb07a48],
    [new THREE.BoxGeometry(0.03, 0.045, 0.04).translate(0, 0.004, AXE.reach), 0x7d8794],
    // Blade: thin wedge, wider towards the edge.
    [new THREE.CylinderGeometry(0.012, 0.004, AXE.edge * 0.75, 4).rotateY(Math.PI / 4).scale(1, 1, 3.4).translate(0, -AXE.edge * 0.62, AXE.reach), 0xd5dce6],
  ])

const BARK = 0x7a5238
const CUT = 0xe8bd86

const blockGeometry = () =>
  assemble([
    [new THREE.CylinderGeometry(BLOCK.radius, BLOCK.radius * 1.1, BLOCK.height, 14).translate(0, BLOCK.height / 2, 0), 0x5f402c],
    [new THREE.CylinderGeometry(BLOCK.radius * 0.93, BLOCK.radius * 0.93, 0.006, 14).translate(0, BLOCK.height, 0), 0xcf9f68],
  ])

/** Log around its middle, upright. */
function logGeometry() {
  const { radius: r, length } = LOG
  const parts: Part[] = [[new THREE.CylinderGeometry(r, r, length, 10), BARK]]
  for (const s of [-1, 1]) parts.push([new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.004, 10).translate(0, (s * length) / 2, 0), CUT])
  return assemble(parts)
}

/** Half a log, split face towards -z. */
function halfGeometry() {
  const { radius: r, length } = LOG
  const half = (radius: number, h: number) => new THREE.CylinderGeometry(radius, radius, h, 7, 1, false, -Math.PI / 2, Math.PI)
  const parts: Part[] = [[half(r, length), BARK], [new THREE.PlaneGeometry(r * 2, length).rotateY(Math.PI), CUT]]
  for (const s of [-1, 1]) parts.push([half(r * 0.86, 0.004).translate(0, (s * length) / 2, 0), CUT])
  return assemble(parts)
}

export interface Residents {
  group: THREE.Group
  /** `reduced` freezes everyone in a friendly pose. */
  update(time: number, reduced: boolean): void
  /** The die is in the air: clear the pond! */
  setDieFlying(flying: boolean): void
  /** Everybody jumps for joy for a moment. */
  celebrate(): void
}

const STILL_TIME = 2

/** `openDoor` swings the door of a house (index in HOUSES) open by 0..1. */
export function createResidents(height: (x: number, z: number) => number, openDoor: (house: number, amount: number) => void): Residents {
  const count = RESIDENTS.length
  const group = new THREE.Group()
  group.name = 'residents'
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 })
  const crowd = (geometry: THREE.BufferGeometry, n: number, name: string, shadow: boolean) => {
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
  const heads = crowd(headGeometry(), count, 'heads', false)
  const coats = crowd(coatGeometry(), count, 'coats', true)
  const hats = crowd(hatGeometry(), count, 'hats', true)
  const arms = crowd(armGeometry(), count * 2, 'arms', true)
  const legs = crowd(legGeometry(), count * 2, 'legs', false)
  const bearded = RESIDENTS.flatMap((r, i) => (r.beard ? [i] : []))
  const beards = crowd(beardGeometry(), bearded.length, 'beards', false)
  const single = (geometry: THREE.BufferGeometry, name: string) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = `resident-${name}`
    group.add(mesh)
    return mesh
  }
  const sledge = single(sledgeGeometry(), 'sledge')
  sledge.scale.setScalar(1.15)
  const snowball = single(assemble([[new THREE.SphereGeometry(0.045, 8, 6), FUR]]), 'snowball')
  const axe = single(axeGeometry(), 'axe')
  axe.matrixAutoUpdate = false
  const chopper = RESIDENTS.findIndex((r) => r.id === 'chopper')
  const block = single(blockGeometry(), 'block')
  block.position.set(BLOCK_AT.x, height(BLOCK_AT.x, BLOCK_AT.z), BLOCK_AT.z)
  const work = chopAt(0)
  const logs = crowd(logGeometry(), work.logs.length, 'logs', true)
  const halves = crowd(halfGeometry(), work.halves.length, 'halves', true)
  const contacts = createContactShadows(count + 1)
  contacts.mesh.name = 'resident-contacts'
  group.add(contacts.mesh)

  const skater = RESIDENTS.findIndex((r) => r.id === 'skater')
  const trail = createSkateTrail()
  group.add(trail.mesh)

  const tint = new THREE.Color()
  RESIDENTS.forEach((r, i) => {
    coats.setColorAt(i, tint.set(r.coat))
    arms.setColorAt(i * 2, tint)
    arms.setColorAt(i * 2 + 1, tint)
    hats.setColorAt(i, tint.set(r.hat))
  })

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
    heads.setMatrixAt(i, root)
    coats.setMatrixAt(i, root)
    hats.setMatrixAt(i, root)
    const beard = bearded.indexOf(i)
    if (beard >= 0) beards.setMatrixAt(beard, root)
    // Positive x rotation swings a hanging limb backwards, hence the signs.
    for (const s of [0, 1]) {
      const side = s ? 1 : -1
      legs.setMatrixAt(i * 2 + s, joint(side * 0.05, HIP, 0, p.sitting ? -1.35 : side * 0.75 * p.stride, 0))
      arms.setMatrixAt(i * 2 + s, joint(side * SHOULDER[0], SHOULDER[1], 0, -(s ? p.armRight : p.armLeft), side * armSpread(p.grip)))
    }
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
  let last: number | null = null
  let still = false

  function show(time: number) {
    RESIDENTS.forEach((r, i) => {
      const p = r.pose(time, alarm)
      if (i === skater) trail.update(time, p)
      // The woodcutter keeps working: arms thrown up would leave axe and logs behind.
      place(i, i === chopper ? p : cheered(p, joy, i, time))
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
    for (const m of [heads, coats, hats, arms, legs, beards]) m.instanceMatrix.needsUpdate = true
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
      joy = Math.max(0, joy - dt / JOY)
      show(time)
    },
    setDieFlying(f) {
      flying = f
    },
    celebrate() {
      joy = 1
    },
  }
}
