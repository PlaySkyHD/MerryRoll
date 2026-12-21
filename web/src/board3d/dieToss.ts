import * as THREE from 'three'
import { DIE_SIZE, THROW_RATE, type DieThrow, type Impact, type Quat, type Vec } from '../board/dieThrow'
import { TIMING } from './config'

/**
 * Places a simulated throw on the board: the die is snatched up from where it
 * lies, wound up to the front left and released into the simulated motion.
 *
 * Two liberties keep the physics intact: the whole throw is turned about the
 * resting place so it comes in from the front left and ends in the usual
 * angle, and the cube is re-labelled by a constant symmetry so that the
 * server's value ends up on top. Pure function of time, ends exactly on `final`.
 */

/** Resting place: open snow between two front fields, so no figure hides the result. */
export const DIE_HOME = new THREE.Vector3(-0.95, 0, 2.15)
export const DIE_YAW = 0.45

/** Where throws come from (angle from +x towards +z): the open side by the pond. */
const COME_FROM = Math.PI - 0.2
const IDENTITY = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)

export interface DieTossPath {
  /** Seconds until the die lies still on the rolled face. */
  duration: number
  /** Ground contacts in world coordinates, seconds from the start of the path. */
  impacts: Impact[]
  /** World position and orientation in the parent group's frame at time `t` (clamped). */
  pose(t: number, position: THREE.Vector3, quaternion: THREE.Quaternion): void
}

const vec = (v: Vec) => new THREE.Vector3(v[0], v[1], v[2])
const quat = (q: Quat) => new THREE.Quaternion(q[0], q[1], q[2], q[3])

/**
 * @param thrown  simulated throw
 * @param home    resting place on the ground (y ignored)
 * @param yaw     rotation.y of the parent group the die sits in
 * @param from    orientation before the throw, in the parent group's frame
 * @param final   resting orientation in the parent group's frame
 */
export function buildDieTossPath(
  thrown: DieThrow,
  home: THREE.Vector3,
  yaw: number,
  from: THREE.Quaternion,
  final: THREE.Quaternion,
): DieTossPath {
  const { positions, rotations } = thrown
  const last = positions.length - 1

  // Resting yaw of the simulated cube, from whichever edge lies most level.
  const end = quat(rotations[last]!)
  let level = new THREE.Vector3(0, 1, 0)
  for (const axis of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)]) {
    axis.applyQuaternion(end)
    if (Math.abs(axis.y) < Math.abs(level.y)) level = axis
  }
  const endYaw = Math.atan2(-level.z, level.x)
  // Quarter turns do not change how a cube lies: take the one that comes in from the right side.
  const start = vec(positions[0]!)
  const heading = Math.atan2(start.z, start.x)
  const quarter = Math.PI / 2
  const base = yaw - endYaw
  const wanted = heading - COME_FROM
  const turn = base + Math.round((wanted - base) / quarter) * quarter
  const turned = new THREE.Quaternion().setFromAxisAngle(UP, turn)
  const toLocal = new THREE.Quaternion().setFromAxisAngle(UP, -yaw).multiply(turned)
  const relabel = toLocal.clone().multiply(end).invert().multiply(final)

  const place = (v: Vec, out: THREE.Vector3) => out.set(v[0], v[1], v[2]).applyQuaternion(turned).add(ground)
  const ground = new THREE.Vector3(home.x, 0, home.z)

  // Wind-up: a curve from the table to the release that already has the throw's velocity at its end.
  const T = TIMING.dieWindUp
  const p0 = new THREE.Vector3(home.x, DIE_SIZE / 2, home.z)
  const p1 = place(positions[0]!, new THREE.Vector3())
  const v0 = new THREE.Vector3(0, 5, 0).multiplyScalar(T)
  const v1 = vec(thrown.velocity).applyQuaternion(turned).multiplyScalar(T)
  const release = toLocal.clone().multiply(quat(rotations[0]!)).multiply(relabel)
  const spin = vec(thrown.spin)
  const spinSpeed = spin.length()
  // Spin in world axes of the simulation → parent frame.
  const spinAxis = spin.normalize().applyQuaternion(toLocal)

  // Accelerating from rest to exactly the throw's spin takes half its angle.
  const gathered = (spinSpeed * T) / 2
  const offset = from.clone().multiply(new THREE.Quaternion().setFromAxisAngle(spinAxis, -gathered).multiply(release).invert())

  const qa = new THREE.Quaternion()
  const qb = new THREE.Quaternion()
  const pb = new THREE.Vector3()

  return {
    duration: T + thrown.duration,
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
        position.set(home.x, DIE_SIZE / 2, home.z)
        quaternion.copy(final)
        return
      }
      place(positions[i]!, position).lerp(place(positions[i + 1]!, pb), at - i)
      qa.fromArray(rotations[i]!).slerp(qb.fromArray(rotations[i + 1]!), at - i)
      quaternion.copy(toLocal).multiply(qa).multiply(relabel)
    },
  }
}
