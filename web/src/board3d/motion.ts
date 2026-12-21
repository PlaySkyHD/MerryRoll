/**
 * Decorative figure motion as pure maths (no three.js): idle breathing, hops
 * with crouch, stretch and lean, and a springy landing. The result is a pose
 * relative to the figure's slot; it never moves the slot itself, so skipping
 * only has to `settle()` to get an undistorted figure.
 */

export interface Pose {
  /** Lift above the slot. */
  y: number
  /** Tilt towards +z / towards the camera (radians, about x). */
  pitch: number
  /** Tilt about z (radians, negative = towards +x). */
  roll: number
  yaw: number
  /** Height factor; width follows inversely so the volume stays constant. */
  stretch: number
}

/** Share of a hop spent crouching on the start field. */
export const HOP_CROUCH = 0.14
/** Landing wobble and tile dip have died down after this time. */
export const LANDING_SECONDS = 0.55
/** How quickly idle motion fades in after a hop, skip or start. */
const IDLE_FADE_SECONDS = 0.9
/** The active figure does a happy double hop once per cycle. */
const CHEER_CYCLE = 4.6
const CHEER_BEAT = 0.36
const CHEER_HEIGHT = 0.17

export function createPose(): Pose {
  return { y: 0, pitch: 0, roll: 0, yaw: 0, stretch: 1 }
}

export function resetPose(p: Pose): Pose {
  p.y = 0
  p.pitch = 0
  p.roll = 0
  p.yaw = 0
  p.stretch = 1
  return p
}

const flight = (u: number) => Math.min(1, Math.max(0, (u - HOP_CROUCH) / (1 - HOP_CROUCH)))

/** Horizontal progress 0..1 of a hop at time share `u`. */
export function hopTravel(u: number): number {
  const f = flight(u)
  // Slightly eased, so chained hops keep their pace.
  return f + 0.35 * f * (1 - f) * (2 * f - 1)
}

/** Height 0..1 of a hop: quick take-off, short hang time, heavy fall. */
export function hopHeight(u: number): number {
  const f = flight(u)
  const x = Math.abs(2 * f - 1)
  return Math.max(0, 1 - x ** 2.3)
}

/** Adds squash, stretch and lean of a hop at time share `u`; direction is a unit vector. */
export function hopPose(p: Pose, u: number, dirX: number, dirZ: number): Pose {
  if (u <= 0 || u >= 1) return p
  if (u < HOP_CROUCH) {
    p.stretch -= 0.16 * Math.sin((u / HOP_CROUCH) * Math.PI)
    return p
  }
  const f = flight(u)
  // Long and thin at take-off and before touch-down, round at the top.
  const s = Math.sin(f * Math.PI)
  p.stretch += 0.34 * s * (1 - 0.72 * s)
  // Lean forward on the way up, lean back slightly to brake.
  const lean = 0.3 * Math.sin(f * Math.PI) * (1 - 1.35 * f)
  p.pitch += dirZ * lean
  p.roll -= dirX * lean
  return p
}

/** Damped spring, starts and ends at 0, first swing is negative. */
function wobble(age: number): number {
  if (!(age > 0) || age >= LANDING_SECONDS) return 0
  const fade = 1 - age / LANDING_SECONDS
  return -Math.sin(age * 21) * Math.exp(-age * 5) * fade
}

/** Adds the give of a landing, `age` seconds after touch-down. */
export function landingPose(p: Pose, age: number, power: number): Pose {
  p.stretch += 0.27 * power * wobble(age)
  return p
}

/** Vertical offset of a field after a figure or the die landed on it. */
export function dipOffset(age: number, power: number): number {
  return 0.075 * power * wobble(age)
}

/** Adds idle motion; `weight` 0..1 fades it. */
export function idlePose(p: Pose, time: number, phase: number, active: boolean, weight: number): Pose {
  if (weight <= 0) return p
  const w = weight
  const energy = active ? 1.5 : 1
  p.stretch += 0.011 * energy * w * Math.sin(time * 2.1 + phase)
  p.roll += 0.026 * energy * w * Math.sin(time * 0.93 + phase * 1.7)
  p.pitch += 0.012 * w * Math.sin(time * 0.71 + phase * 2.3)
  p.yaw += 0.07 * energy * w * Math.sin(time * 0.47 + phase * 1.1)
  if (!active) return p
  const beat = (((time + phase) % CHEER_CYCLE) - 1.2) / CHEER_BEAT
  if (beat <= -0.5 || beat >= 2.5) return p
  if (beat < 0 || beat >= 2) {
    // Crouch before, give way after the double hop.
    const b = beat < 0 ? beat + 0.5 : beat - 2
    p.stretch -= 0.09 * w * Math.sin(b * 2 * Math.PI)
    return p
  }
  const first = beat < 1
  const b = beat % 1
  const size = first ? 1 : 0.6
  const s = Math.sin(b * Math.PI)
  p.y += CHEER_HEIGHT * size * w * 4 * b * (1 - b)
  p.stretch += 0.09 * size * w * s
  p.roll += 0.07 * size * w * s * (first ? 1 : -1)
  if (!first && b < 0.25) p.stretch -= 0.1 * w * Math.sin(b * 4 * Math.PI)
  return p
}

/** Motion state of one figure; `pose` is updated in place every frame. */
export class FigureMotion {
  readonly pose = createPose()
  private readonly phase: number
  private hopU = 0
  private dirX = 0
  private dirZ = 0
  private landAge = Infinity
  private landPower = 0
  private idleWeight = 0
  private windUpValue = 0

  constructor(seat: number) {
    this.phase = seat * 2.399
  }

  /** Crouch 0..1 while waiting for the first hop; released by the take-off. */
  windUp(value: number): void {
    this.windUpValue = value
  }

  /** Progress 0..1 of the current hop (1 = none) in the given ground direction. */
  hop(u: number, dirX: number, dirZ: number): void {
    this.hopU = u >= 1 ? 0 : u
    this.dirX = dirX
    this.dirZ = dirZ
    if (u > HOP_CROUCH) this.windUpValue = 0
  }

  land(power: number): void {
    this.landAge = 0
    this.landPower = power
  }

  get hopping(): boolean {
    return this.hopU > 0
  }

  /** Immediately back to the undistorted rest pose; idle motion fades in again. */
  settle(): void {
    this.hopU = 0
    this.landAge = Infinity
    this.idleWeight = 0
    this.windUpValue = 0
    resetPose(this.pose)
  }

  update(dt: number, time: number, active: boolean, reduced: boolean): void {
    if (reduced) {
      this.settle()
      return
    }
    this.landAge += dt
    // Fades out quickly when a hop starts, so the figure never snaps.
    const fade = this.hopU === 0 && this.windUpValue === 0 ? dt / IDLE_FADE_SECONDS : -dt / 0.12
    this.idleWeight = Math.min(1, Math.max(0, this.idleWeight + fade))
    const p = resetPose(this.pose)
    idlePose(p, time, this.phase, active, this.idleWeight)
    if (this.windUpValue > 0) p.stretch -= 0.15 * this.windUpValue * (1 - Math.min(1, this.hopU / HOP_CROUCH))
    hopPose(p, this.hopU, this.dirX, this.dirZ)
    landingPose(p, this.landAge, this.landPower)
  }
}
