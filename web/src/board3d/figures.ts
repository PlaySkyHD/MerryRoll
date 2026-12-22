import * as THREE from 'three'
import type { Figure } from '../types/views'
import type { FigureGeometries } from './figureDetails'
import { elf } from './figureElf'
import { gingerbread } from './figureGingerbread'
import { Sculptor } from './figureKit'
import { reindeer, REINDEER_YAW } from './figureReindeer'
import { santa } from './figureSanta'
import { snowman } from './figureSnowman'
import type { Materials } from './materials'

export { createFigureGeometries, type FigureGeometries } from './figureDetails'

const BUILDERS: Record<Figure, (s: Sculptor, geo: FigureGeometries) => void> = { santa, elf, reindeer, snowman, gingerbread }

/**
 * Figures are toy-sized but larger than "life" so their silhouettes read on
 * the 12.9" iPad from across the table (1–2 m); a lone figure is about as
 * wide as its tile and roughly twice as tall.
 */
export const FIGURE_SCALE = 2.35

/** Origin at the feet, front towards +z both at rest and during hops. */
export function buildFigure(figure: Figure, geo: FigureGeometries, mats: Materials): THREE.Group {
  const sculptor = new Sculptor()
  BUILDERS[figure](sculptor, geo)
  const inner = sculptor.build(mats, geo.body)
  inner.name = `figure-${figure}`
  inner.scale.setScalar(FIGURE_SCALE)
  if (figure === 'reindeer') inner.rotation.y = REINDEER_YAW
  const outer = new THREE.Group()
  outer.add(inner)
  outer.name = `figure-${figure}`
  return outer
}
