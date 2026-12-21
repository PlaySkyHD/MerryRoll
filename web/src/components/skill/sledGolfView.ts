/**
 * Maps course units to the screen: seen from slightly above, and on wide screens the whole course is
 * turned a quarter (up the course = to the right). It is a proper rotation, never a mirror, so the
 * physics and the difficulty in course units are the same on every device.
 */
import { courseHeight, courseWidth, type Point } from './sledGolf'

/** Snow bank around the course, in course units. */
export const bank = 13

export interface View {
  width: number
  height: number
  /** CSS pixels per course unit (across). */
  s: number
  /** Foreshortening of the depth axis. */
  k: number
  turned: boolean
  /** Screen position of the far left corner of the playing field. */
  ox: number
  oy: number
  /** Size of the field on the ground, in course units, as seen on the screen. */
  cols: number
  rows: number
}

export function fit(width: number, height: number): View {
  const turned = width > height * 1.1
  const cols = turned ? courseHeight : courseWidth
  const rows = turned ? courseWidth : courseHeight
  // Room for the state line above and the hint below.
  const top = Math.max(58, Math.min(100, height * 0.1))
  const bottom = Math.max(50, Math.min(84, height * 0.085))
  const free = height - top - bottom
  const s = Math.max(0.2, Math.min((width - (turned ? 24 : 0)) / (cols + 2 * bank), free / ((rows + 2 * bank) * 0.82)))
  const k = Math.max(0.82, Math.min(0.94, free / ((rows + 2 * bank) * s)))
  return {
    width, height, s, k, turned, cols, rows,
    ox: (width - cols * s) / 2,
    oy: top + bank * s * k + Math.max(0, free - (rows + 2 * bank) * s * k) / 2,
  }
}

/** Course point → ground point as seen on the screen (still in course units). */
export const ground = (v: View, p: Point): Point => (v.turned ? { x: courseHeight - p.y, y: p.x } : p)

/** Ground point (as seen) at height z → CSS pixels. */
export const pixel = (v: View, g: Point, z = 0): Point => ({ x: v.ox + g.x * v.s, y: v.oy + (g.y * v.k - z * 0.75) * v.s })

/** Finger movement in CSS pixels → course units. The sled leaves exactly opposite to the finger as seen. */
export function toCourse(v: View, dx: number, dy: number): Point {
  const x = dx / v.s, y = dy / (v.s * v.k)
  return v.turned ? { x: y, y: -x } : { x, y }
}
