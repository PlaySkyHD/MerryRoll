import * as THREE from 'three'
import { DIE_SIZE, THROW_RATE, type DieThrow, type Impact, type Quat, type Vec } from '../board/dieThrow'
import { TIMING } from './config'

/**
 * Places a simulated throw on the board: the die is snatched up from where it
 * lies, wound up and released into the simulated motion.
 *
 * Two liberties keep the physics intact: the whole throw is turned about the
 * resting place so it comes in from the wanted side, and the cube is
 * re-labelled by a constant symmetry so that the server's value ends up on top.
 * Pure function of time; everything is in world coordinates.
 */

const IDENTITY = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)

export interface DieTossPath {
  /** Seconds until the die lies still on the rolled face. */
  duration: number
  /** Ground contacts in world coordinates, seconds from the start of the path. */
  impacts: Impact[]
  /** Orientation in which the die lies still. */
  final: THREE.Quaternion
  /** Position and orientation at time `t` (clamped). */
  pose(t: number, position: THREE.Vector3, quaternion: THREE.Quaternion): void
}

const vec = (v: Vec) => new THREE.Vector3(v[0], v[1], v[2])
const quat = (q: Quat) => new THREE.Quaternion(q[0], q[1], q[2], q[3])

/** Turns the simulation so it comes in from `from`; `final` shows the face that `rest` puts on top. */
function orient(thrown: DieThrow, from: number, rest: THREE.Quaternion) {
  const { positions, rotations } = thrown
  // Resting yaw of the simulated cube, from whichever edge lies most level.
  const end = quat(rotations[rotations.length - 1]!)
  let level = new THREE.Vector3(0, 1, 0)
  for (const axis of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)]) {
    axis.applyQuaternion(end)
    if (Math.abs(axis.y) < Math.abs(level.y)) level = axis
  }
  const endYaw = Math.atan2(-level.z, level.x)
  const turn = Math.atan2(positions[0]![2], positions[0]![0]) - from
  const turned = new THREE.Quaternion().setFromAxisAngle(UP, turn)
  // Quarter turns do not change how a cube lies: keep the pips in the usual direction.
  const quarter = Math.PI / 2
  const yaw = endYaw + turn - Math.round((endYaw + turn) / quarter) * quarter
  return { end, turned, final: new THREE.Quaternion().setFromAxisAngle(UP, yaw).multiply(rest) }
}

/** Orientation of the die after a throw, e.g. for a reloaded page. */
export function dieRestAfter(thrown: DieThrow, from: number, rest: THREE.Quaternion): THREE.Quaternion {
  return orient(thrown, from, rest).final
}

/**
 * @param thrown  simulated throw
 * @param plan    resting place on the ground and side the throw comes from
 * @param start   where and how the die lies before the throw
 * @param rest    rotation that puts the rolled face on top (see dieRestRotation)
 */
export function buildDieTossPath(
  thrown: DieThrow,
  plan: { x: number; z: number; from: number },
  start: { position: THREE.Vector3; orientation: THREE.Quaternion },
  rest: THREE.Quaternion,
): DieTossPath {
  const { positions, rotations } = thrown
  const last = positions.length - 1
  const { end, turned, final } = orient(thrown, plan.from, rest)
  const relabel = turned.clone().multiply(end).invert().multiply(final)
  const from = start.orientation.clone()

  const place = (v: Vec, out: THREE.Vector3) => out.set(v[0], v[1], v[2]).applyQuaternion(turned).add(ground)
  const ground = new THREE.Vector3(plan.x, 0, plan.z)

  // Wind-up: a curve from the table to the release that already has the throw's velocity at its end.
  const T = TIMING.dieWindUp
  const p0 = start.position.clone()
  const p1 = place(positions[0]!, new THREE.Vector3())
  const v0 = new THREE.Vector3(0, 9, 0).multiplyScalar(T)
  const v1 = vec(thrown.velocity).applyQuaternion(turned).multiplyScalar(T)
  const release = turned.clone().multiply(quat(rotations[0]!)).multiply(relabel)
  const spin = vec(thrown.spin)
  const spinSpeed = spin.length()
  const spinAxis = spin.normalize().applyQuaternion(turned)

  // Accelerating from rest to exactly the throw's spin takes half its angle.
  const gathered = (spinSpeed * T) / 2
  const offset = from.clone().multiply(new THREE.Quaternion().setFromAxisAngle(spinAxis, -gathered).multiply(release).invert())

  const qa = new THREE.Quaternion()
  const qb = new THREE.Quaternion()
  const pb = new THREE.Vector3()

  return {
    duration: T + thrown.duration,
    final,
    impacts: thrown.impacts.map((i) => {
      const p = place([i.x, 0, i.z], new THREE.Vector3())
      return { at: T + i.at, power: i.power, x: p.x, z: p.z }
    }),
    pose(t, position, quaternion) {
      if (t < T) {
        const u = Math.max(0, t / T)
        const u2 = u * u
        const u3 = u2 * u
        position
          .copy(p0)
          .multiplyScalar(2 * u3 - 3 * u2 + 1)
          .addScaledVector(v0, u3 - 2 * u2 + u)
          .addScaledVector(p1, -2 * u3 + 3 * u2)
          .addScaledVector(v1, u3 - u2)
        // The hand gathers the throw's spin; the start's fixed offset fades out (never a moving slerp target).
        qa.setFromAxisAngle(spinAxis, gathered * (u2 - 1)).multiply(release)
        quaternion.copy(offset).slerp(IDENTITY, u2 * (3 - 2 * u)).multiply(qa)
        return
      }
      const at = (t - T) * THROW_RATE
      const i = Math.floor(at)
      if (i >= last) {
        position.set(plan.x, DIE_SIZE / 2, plan.z)
        quaternion.copy(final)
        return
      }
      place(positions[i]!, position).lerp(place(positions[i + 1]!, pb), at - i)
      qa.fromArray(rotations[i]!).slerp(qb.fromArray(rotations[i + 1]!), at - i)
      quaternion.copy(turned).multiply(qa).multiply(relabel)
    },
  }
}
