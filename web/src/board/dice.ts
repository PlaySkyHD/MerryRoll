/**
 * Deterministic die orientation (no physics).
 *
 * The die mesh is a cube whose faces carry pips in this layout (opposite
 * faces sum to 7), matching three.js BoxGeometry material order
 * (+x, -x, +y, -y, +z, -z):
 */
export const DIE_FACE_VALUES = [2, 5, 1, 6, 3, 4] as const

export interface EulerXYZ {
  x: number
  y: number
  z: number
}

const HALF_PI = Math.PI / 2

/** Euler rotation (order XYZ) that brings face `value` to the top (+y). */
export function dieRestRotation(value: number): EulerXYZ {
  switch (value) {
    case 1:
      return { x: 0, y: 0, z: 0 }
    case 6:
      return { x: Math.PI, y: 0, z: 0 }
    case 2:
      return { x: 0, y: 0, z: HALF_PI }
    case 5:
      return { x: 0, y: 0, z: -HALF_PI }
    case 3:
      return { x: -HALF_PI, y: 0, z: 0 }
    case 4:
      return { x: HALF_PI, y: 0, z: 0 }
    default:
      throw new RangeError(`die value must be 1..6, got ${value}`)
  }
}

/**
 * Target rotation for a roll animation: the rest rotation plus whole turns per
 * axis, so the tumble looks lively but always lands on `value`.
 * `turns` = full revolutions added to x and z (y gets one extra for variety).
 */
export function dieRollRotation(value: number, turns = 2): EulerXYZ {
  const rest = dieRestRotation(value)
  const full = Math.PI * 2
  return { x: rest.x + full * turns, y: rest.y + full * (turns - 1), z: rest.z + full * turns }
}
