/** Camera of Kugel-Pong: one projection for the static backdrop (SVG) and the moving things (canvas). */
import { RIM, TABLE } from './baublePong'

export interface PongView {
  /** Scene size in drawing units; `unit` CSS pixels each. */
  width: number
  height: number
  unit: number
  center: number
  /** Size of one table unit at depth z. */
  scale(z: number): number
  /** Screen height of the table surface at depth z. */
  ground(z: number): number
  project(x: number, y: number, z: number): { x: number; y: number; s: number }
  /** Half width of the drawn table at screen height y. */
  tableHalf(y: number): number
  /** Light chain: two garlands meeting above the middle. */
  bulbs: { x: number; y: number }[]
}

export const CHAIN = { top: 26, sag: 84 }

export function pongView(w: number, h: number): PongView {
  const unit = Math.min(w / 375, h / 667)
  const width = w / unit
  const height = h / unit
  const center = width / 2
  const near = 89 * Math.min(1.32, width / 375)
  // Behind the table the meadow ends soon; far throws come down in front of the trees, not on the hut.
  const seen = (z: number) => (z <= TABLE.z ? z : TABLE.z + 0.55 * (1 - Math.exp((TABLE.z - z) / 0.55)))
  const scale = (z: number) => near / (1 + seen(z) * 0.135)
  const ground = (z: number) => height * (0.8 - (1.405 * seen(z)) / (10 + seen(z))) + RIM * scale(z)
  const far = ground(TABLE.z)
  const farHalf = 2.5 * scale(TABLE.z)
  const bulbs: PongView['bulbs'] = []
  const count = Math.floor(center / 27)
  for (const side of [-1, 1])
    for (let i = 1; i <= count; i++) {
      if (i * 27 < 80) continue // the wind sign hangs here
      const f = (i * 27) / center
      bulbs.push({ x: center + side * i * 27, y: CHAIN.top + 4 + (CHAIN.sag - CHAIN.top) * 2 * f * (1 - f) })
    }
  return {
    width,
    height,
    unit,
    center,
    scale,
    ground,
    tableHalf: (y) => farHalf + ((3 * near - farHalf) * (y - far)) / (height - far),
    // Height above the rim is exaggerated so that the arc reads.
    project: (x, y, z) => ({ x: center + x * scale(z), y: ground(z) - (y + Math.max(0, y - RIM) * 0.85) * scale(z), s: scale(z) }),
    bulbs,
  }
}

/** Candles at the far corners of the table (out of every mug's reach). */
export const CANDLES = [
  { x: -2.18, z: 6.25, h: 1.05 },
  { x: 2.18, z: 6.25, h: 0.8 },
]
export const hutAt = (v: PongView) => ({ x: v.center + 4, y: v.height * 0.247 })
