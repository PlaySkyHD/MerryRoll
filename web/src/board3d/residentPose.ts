/** Posture of a villager at one moment (no three.js). */
export interface ResidentPose {
  x: number
  z: number
  /** Height of the feet above the ground. */
  lift: number
  /** Direction faced, 0 = +z (towards the table). */
  yaw: number
  /** Leg swing -1..1 while walking, else 0. */
  stride: number
  /** Shoulder angles: 0 = hanging, positive = raised to the front (radians). */
  armLeft: number
  armRight: number
  /** Forward lean and sideways sway (radians). */
  lean: number
  sway: number
  /** Size: 1 = usual, a little smaller while ducking through a door, 0 = inside a house. */
  presence: number
  /** Front-to-back thickness, 1 = usual: flat while crossing a doorway, so nobody is seen cut in half. */
  depth: number
  sitting: boolean
  /** Hands: 0 = apart, 1 = both on one handle. */
  grip: number
  /** Upward angle of a tool in the hands against the body (radians). */
  axe: number
}

const TAU = Math.PI * 2
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const smooth = (v: number) => {
  const t = clamp01(v)
  return t * t * (3 - 2 * t)
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Interpolates angles the short way round. */
export function turn(a: number, b: number, t: number): number {
  const d = ((((b - a) % TAU) + TAU + Math.PI) % TAU) - Math.PI
  return a + d * t
}

/** Standing at ease. */
export const resting: Omit<ResidentPose, 'x' | 'z' | 'yaw'> = { lift: 0, stride: 0, armLeft: 0.1, armRight: 0.1, lean: 0, sway: 0, presence: 1, depth: 1, sitting: false, grip: 0, axe: 0 }
