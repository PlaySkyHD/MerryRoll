import * as THREE from 'three'
import { DIE_BOUNCES, DIE_ROLL_ENDS } from './config'

/**
 * Path of the 3D die toss, as a pure function of time: it flies in with a
 * modest spin, bounces, then tips over its edges along the ground like a real
 * die and lands on the rolled face. No physics: the path is built backwards
 * from the final orientation, so it always ends exactly on `final`.
 *
 * The die sits in a yawed parent group; the travel direction is that group's
 * local -x, so every tumble is a quarter turn about its local z axis and the
 * die lies flat at every ground contact.
 */

const HALF_PI = Math.PI / 2
const START_HEIGHT = 2.6
/** Horizontal distance covered in the air before the first contact. */
const FLIGHT_DISTANCE = 0.9
/** Quarter turns while flying in (forward) and the sideways twist that settles at the first contact. */
const FLIGHT_QUARTERS = 2
const FLIGHT_TWIST = HALF_PI
/** Horizontal distance per hop, relative to the hop height. */
const HOP_DISTANCE_PER_HEIGHT = 1.1
const HOP_MIN_DISTANCE = 0.18

const LOCAL_TRAVEL = new THREE.Vector3(-1, 0, 0)
const LOCAL_TUMBLE_AXIS = new THREE.Vector3(0, 0, 1)

type Segment =
  | { kind: 'flight'; from: number; to: number; start: number; end: number }
  | { kind: 'hop'; from: number; to: number; start: number; end: number; height: number }
  | { kind: 'roll'; from: number; to: number; start: number; end: number }

export interface DieTossPath {
  /** Seconds until the die lies still on the rolled face. */
  duration: number
  /** World pose at time `t` (clamped); writes into the given targets. */
  pose(t: number, position: THREE.Vector3, quaternion: THREE.Quaternion): void
}

/**
 * @param home   world position of the die's resting centre on the ground (y ignored)
 * @param yaw    rotation.y of the parent group the die sits in
 * @param size   edge length of the die
 * @param final  resting orientation of the die in the parent group's frame
 */
export function buildDieTossPath(
  home: THREE.Vector3,
  yaw: number,
  size: number,
  final: THREE.Quaternion,
): DieTossPath {
  const half = size / 2
  const travel = LOCAL_TRAVEL.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)

  // Build segments backwards from the resting spot (along = 0).
  const segments: Segment[] = []
  let along = 0
  for (let i = DIE_ROLL_ENDS.length - 1; i >= 0; i--) {
    const to = DIE_ROLL_ENDS[i]!
    const from = i === 0 ? DIE_BOUNCES[DIE_BOUNCES.length - 1]!.at : DIE_ROLL_ENDS[i - 1]!
    segments.unshift({ kind: 'roll', from, to, start: along - size, end: along })
    along -= size
  }
  for (let i = DIE_BOUNCES.length - 2; i >= 0; i--) {
    const b = DIE_BOUNCES[i]!
    const dist = Math.max(HOP_MIN_DISTANCE, b.rebound * HOP_DISTANCE_PER_HEIGHT)
    segments.unshift({ kind: 'hop', from: b.at, to: DIE_BOUNCES[i + 1]!.at, start: along - dist, end: along, height: b.rebound })
    along -= dist
  }
  segments.unshift({ kind: 'flight', from: 0, to: DIE_BOUNCES[0].at, start: along - FLIGHT_DISTANCE, end: along })

  // Orientation at the end of each segment, walking back from the final one.
  const endOrientation: THREE.Quaternion[] = new Array(segments.length)
  let q = final.clone()
  for (let i = segments.length - 1; i >= 0; i--) {
    endOrientation[i] = q.clone()
    q = segmentOrientation(segments[i]!, 0, q)
  }

  const duration = DIE_ROLL_ENDS[DIE_ROLL_ENDS.length - 1]!
  const corner = new THREE.Vector3()

  function lowestCorner(quat: THREE.Quaternion): number {
    let min = Infinity
    for (const x of [-half, half])
      for (const y of [-half, half])
        for (const z of [-half, half]) min = Math.min(min, corner.set(x, y, z).applyQuaternion(quat).y)
    return min
  }

  return {
    duration,
    pose(t, position, quaternion) {
      const time = Math.min(Math.max(t, 0), duration)
      const index = Math.max(0, segments.findIndex((s) => time <= s.to))
      const seg = segments[index]!
      const u = (time - seg.from) / (seg.to - seg.from)
      quaternion.copy(segmentOrientation(seg, u, endOrientation[index]!))

      let a: number
      let y: number
      if (seg.kind === 'roll') {
        // Tip over the leading bottom edge: the centre swings on an arc around it.
        const theta = HALF_PI * u
        a = seg.start + half - half * Math.cos(theta) + half * Math.sin(theta)
        y = half * Math.cos(theta) + half * Math.sin(theta)
      } else {
        a = seg.start + (seg.end - seg.start) * u
        y = seg.kind === 'flight' ? START_HEIGHT + (half - START_HEIGHT) * u * u : half + 4 * seg.height * u * (1 - u)
      }
      // Never sink into the board while tilted.
      y = Math.max(y, -lowestCorner(quaternion))
      position.set(home.x + travel.x * a, y, home.z + travel.z * a)
    },
  }
}

const tumble = new THREE.Quaternion()
const twist = new THREE.Quaternion()

/** Orientation at progress `u` of a segment that ends in `end` (u = 1 → end). */
function segmentOrientation(seg: Segment, u: number, end: THREE.Quaternion): THREE.Quaternion {
  const quarters = seg.kind === 'flight' ? FLIGHT_QUARTERS : 1
  const left = 1 - u
  tumble.setFromAxisAngle(LOCAL_TUMBLE_AXIS, -quarters * HALF_PI * left)
  const out = new THREE.Quaternion().multiplyQuaternions(tumble, end)
  if (seg.kind === 'flight') {
    twist.setFromAxisAngle(LOCAL_TRAVEL, -FLIGHT_TWIST * left)
    out.premultiply(twist)
  }
  return out
}
