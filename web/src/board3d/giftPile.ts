import { mulberry32 } from '../components/skill/contract'
import { moundHeight } from './mound'

/**
 * Where the presents lie under the tree (pure, no three.js). Stacks lie
 * around the front and the sides, clear of the die and the villagers' path;
 * everybody's presents lie together, from left to right in seat order. More presents make
 * the stacks slightly smaller and higher. Stacks are opened from the top.
 */
export interface GiftSpot {
  /** Index into the counts passed to `layoutGifts`. */
  owner: number
  /** 1-based: the owner's n-th present to be opened. */
  number: number
  x: number
  /** Underside. */
  y: number
  z: number
  w: number
  h: number
  d: number
  rot: number
  round: boolean
  /** Nothing lies on it. */
  top: boolean
}

interface Place {
  angle: number
  r: number
}

/** The die never comes closer to the trunk than this (see THROWS). */
const DIE_FREE = 1.53
/** Beside the tree the villagers' path is the limit. */
const PATH_FREE = 1.78
/** From this angle on (from the front) a stack stands beside the tree. */
const SIDE_FROM = 0.98
const SIDE_TO = 1.95
const BACK = 0.17
const BIGGEST = 0.42
const SMALLEST = 0.24

/** Places for stacks of width `cell`, from left to right, all visible from the front. */
function places(cell: number): Place[] {
  const row = (r: number, from: number, to: number) => {
    const n = Math.floor(((to - from) * r) / cell)
    // Every other stack stands further back: a heap, not a fence.
    return Array.from({ length: n }, (_, i): Place => ({ r: r - (i % 2) * BACK, angle: from + ((i + 0.5) * (to - from)) / n }))
  }
  const side = row(PATH_FREE - cell / 2, SIDE_FROM, SIDE_TO)
  const front = row(DIE_FREE - cell / 2, -SIDE_FROM, SIDE_FROM)
  return [...side.map((p) => ({ ...p, angle: -p.angle })).reverse(), ...front, ...side]
}

/** Stacks per person, or null if they would get higher than `layers`. */
function share(counts: readonly number[], available: number, layers: number): number[] | null {
  const stacks = counts.map((n) => Math.ceil(n / layers))
  let left = available - stacks.reduce((a, b) => a + b, 0)
  if (left < 0) return null
  for (; left > 0; left--) {
    let next = -1
    counts.forEach((n, i) => {
      if (n > stacks[i]! && (next < 0 || n / stacks[i]! > counts[next]! / stacks[next]!)) next = i
    })
    if (next < 0) break
    stacks[next]!++
  }
  return stacks
}

function plan(counts: readonly number[]): { cell: number; at: Place[]; stacks: number[] } {
  for (const [layers, smallest] of [
    [2, 0.34],
    [3, 0.3],
    [4, SMALLEST],
  ] as const) {
    for (let cell = BIGGEST; cell >= smallest - 1e-9; cell -= 0.01) {
      const at = places(cell)
      const stacks = share(counts, at.length, layers)
      if (stacks) return { cell, at, stacks }
    }
  }
  throw new Error(`no room for ${counts.join('+')} presents`)
}

export function layoutGifts(counts: readonly number[]): GiftSpot[] {
  const { cell, at, stacks } = plan(counts)
  const total = stacks.reduce((a, b) => a + b, 0)
  const rnd = mulberry32(24)
  const spots: GiftSpot[] = []
  let used = 0
  counts.forEach((count, owner) => {
    // Few presents spread over the whole room instead of crowding on the left.
    const mine = Array.from({ length: stacks[owner]! }, () => at[Math.floor(((used++ + 0.5) * at.length) / total)]!)
    // High stacks stand at the sides, low ones in front of the tree.
    mine.sort((a, b) => Math.abs(b.angle) - Math.abs(a.angle))
    const own: (GiftSpot & { layer: number })[] = []
    mine.forEach((p, s) => {
      const height = Math.floor(count / mine.length) + (s < count % mine.length ? 1 : 0)
      let y = moundHeight(p.angle, p.r) - 0.03
      const rot = p.angle + (rnd() - 0.5) * 0.3
      for (let layer = 0; layer < height; layer++) {
        const size = cell * (0.66 + rnd() * 0.22) * 0.84 ** layer
        const round = layer === height - 1 && rnd() < 0.16
        const h = size * (height > 1 ? 0.5 + rnd() * 0.25 : 0.55 + rnd() * 0.45)
        own.push({
          owner,
          number: 0,
          x: Math.sin(p.angle) * p.r,
          y,
          z: Math.cos(p.angle) * p.r,
          w: size,
          h,
          d: round ? size : size * (0.8 + rnd() * 0.2),
          rot: rot + (layer ? (rnd() - 0.5) * 0.5 : 0),
          round,
          top: layer === height - 1,
          layer,
        })
        y += h
      }
    })
    // Opened from the top.
    own.sort((a, b) => b.layer - a.layer || b.z - a.z)
    own.forEach(({ layer: _, ...spot }, i) => spots.push({ ...spot, number: i + 1 }))
  })
  return spots
}
