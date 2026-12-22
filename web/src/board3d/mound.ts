/** Height of the snow mound (lower in front, where the die lies). */
export function moundHeight(angle: number, r: number): number {
  const edge = 1.95 - 0.35 * Math.max(0, Math.cos(angle)) ** 6 + 0.1 * Math.sin(angle * 5 + 1)
  const f = Math.min(1, r / edge)
  return 0.2 * (1 - f * f * (3 - 2 * f)) + 0.012 * Math.sin(angle * 7) * f * (1 - f) * 4 - 0.004
}
