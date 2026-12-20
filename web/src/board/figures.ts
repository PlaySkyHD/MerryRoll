import type { Figure } from '../types/views'

/** German display names and accent colors of the figures (HUD and 2D fallback). */
export const FIGURE_META: Record<Figure, { label: string; color: string }> = {
  santa: { label: 'Weihnachtsmann', color: '#b3202e' },
  elf: { label: 'Elf', color: '#2f8a3c' },
  reindeer: { label: 'Rentier', color: '#8a5a36' },
  snowman: { label: 'Schneemann', color: '#5b84b8' },
  gingerbread: { label: 'Lebkuchen', color: '#b8733a' },
}
