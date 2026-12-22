import { mix, resting, smooth, turn, type ResidentPose } from './residentPose'

/**
 * The woodcutter's work as a pure function of time (no three.js): takes a log
 * from the supply, stands it on the block, splits it with both hands on the
 * axe, and after four logs carries the split wood to one pile and fetches new
 * logs from the other. Every piece of wood is accounted for at any moment.
 */

/** A piece of wood: `yaw` = direction it falls to, `tilt` 0 = upright, PI/2 = lying. */
export interface Piece {
  x: number
  /** Height of its middle above the ground. */
  y: number
  z: number
  yaw: number
  tilt: number
}

export interface Chopping {
  pose: ResidentPose
  /** Body whose hands hold the axe; stays behind in the block while carrying wood. */
  axe: ResidentPose
  /** Whole logs; null once split. */
  logs: (Piece | null)[]
  /** Halves, two per log; null while the log is still whole. */
  halves: (Piece | null)[]
}

export const SCALE = 1.27
export const LOG = { radius: 0.062, length: 0.17 }
export const BLOCK = { radius: 0.15, height: 0.195 }
const LOGS = 4
const HALF_TURN = Math.PI / 2

// ---------- body ----------

const SHOULDER = { x: 0.088, y: 0.335 }
const ARM = 0.135
/** Sideways angle of the arms: hanging, and with both hands on one handle. */
export const armSpread = (grip: number) => mix(0.22, -0.62, grip)
/** From the hands to the edge of the axe along the handle, and from the handle down to the edge. */
export const AXE = { reach: 0.22, edge: 0.05 }

/** Point of the body frame (x = right hand, z = front) in board coordinates. */
function toBoard(p: ResidentPose, x: number, y: number, z: number) {
  const up = y * Math.cos(p.lean) - z * Math.sin(p.lean)
  const front = y * Math.sin(p.lean) + z * Math.cos(p.lean)
  return {
    x: p.x + SCALE * (x * Math.cos(p.yaw) + front * Math.sin(p.yaw)),
    y: p.lift + SCALE * up,
    z: p.z + SCALE * (front * Math.cos(p.yaw) - x * Math.sin(p.yaw)),
  }
}

function hand(p: ResidentPose, side: -1 | 1) {
  const spread = armSpread(p.grip)
  const angle = side > 0 ? p.armRight : p.armLeft
  return { x: side * (SHOULDER.x + ARM * Math.sin(spread)), y: SHOULDER.y - ARM * Math.cos(spread) * Math.cos(angle), z: ARM * Math.cos(spread) * Math.sin(angle) }
}

/** Where the axe is held, in the body frame: right hand, or between both. */
export function axeGrip(p: ResidentPose): { x: number; y: number; z: number } {
  const [l, r] = [hand(p, -1), hand(p, 1)]
  const t = p.grip / 2
  return { x: mix(r.x, l.x, t), y: mix(r.y, l.y, t), z: mix(r.z, l.z, t) }
}

/** Middle of the cutting edge in board coordinates. */
export function axeEdge(p: ResidentPose): { x: number; y: number; z: number } {
  const g = axeGrip(p)
  const [c, s] = [Math.cos(p.axe), Math.sin(p.axe)]
  return toBoard(p, g.x, g.y + AXE.reach * s - AXE.edge * c, g.z + AXE.reach * c + AXE.edge * s)
}

// ---------- places ----------

const dir = (yaw: number, d: number) => ({ x: Math.sin(yaw) * d, z: Math.cos(yaw) * d })
const add = (a: { x: number; z: number }, b: { x: number; z: number }) => ({ x: a.x + b.x, z: a.z + b.z })
const towards = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(b.x - a.x, b.z - a.z)

export const WORKPLACE = { x: 5.7, z: 5.55 }
const TO_BLOCK = -1.25
/** Hands' reach when bending down. */
const REACH = 0.36

type Limbs = Pick<ResidentPose, 'armLeft' | 'armRight' | 'lean' | 'grip' | 'axe'>
/** Axe in the right hand, left hand free. */
const STAND: Limbs = { armLeft: 0.1, armRight: 0.3, lean: 0, grip: 0, axe: -0.85 }
const PICK: Limbs = { armLeft: 1.15, armRight: 0.5, lean: 0.75, grip: 0, axe: -0.1 }
const HOLD: Limbs = { ...STAND, armLeft: 1.0 }
const PLACE: Limbs = { armLeft: 1.55, armRight: 0.4, lean: 0.55, grip: 0, axe: -0.4 }
const RAISED: Limbs = { armLeft: 2.75, armRight: 2.75, lean: -0.1, grip: 1, axe: 2.3 }
const STRIKE: Limbs = { armLeft: 0.9, armRight: 0.9, lean: 0.36, grip: 1, axe: 0.28 }
const FREE: Limbs = { ...STAND, armRight: 0.1 }
const GATHER: Limbs = { armLeft: 1.2, armRight: 1.2, lean: 0.75, grip: 0.3, axe: 0 }
const CARRY: Limbs = { armLeft: 1.35, armRight: 1.35, lean: -0.04, grip: 0.3, axe: 0 }

const body = (at: { x: number; z: number }, yaw: number, l: Limbs): ResidentPose => ({ ...resting, x: at.x, z: at.z, yaw, ...l })
const struck = body(WORKPLACE, TO_BLOCK, STRIKE)
/** The block stands exactly where the axe comes down. */
export const BLOCK_AT = (({ x, z }) => ({ x, z }))(axeEdge(struck))

const across = TO_BLOCK + HALF_TURN
/** Halves fall to the front and to the back of the block. */
const HEAPS = [add(BLOCK_AT, dir(across, 0.33)), add(BLOCK_AT, dir(across, -0.33))] as const
const TO_SUPPLY = 0.95
const SUPPLY = add(WORKPLACE, dir(TO_SUPPLY, REACH + 0.04))
/** Whole logs on the right, split wood on the left. */
export const RAW_PILE = { x: 6.55, z: 5.15, yaw: 0.3 }
export const SPLIT_PILE = { x: 4.2, z: 5.42, yaw: -0.12 }
type Pile = typeof RAW_PILE
/** In front of a pile, `side` along it; facing it. */
const before = (pile: Pile, side: number) => ({ at: add(add(pile, dir(pile.yaw, 0.65)), dir(pile.yaw + HALF_TURN, side)), yaw: pile.yaw + Math.PI })
const AT_RAW = before(RAW_PILE, -0.4)
const AT_SPLIT = before(SPLIT_PILE, 0.15)
const stand = (heap: { x: number; z: number }) => {
  const yaw = towards(WORKPLACE, heap)
  return { at: add(heap, dir(yaw, -REACH)), yaw }
}
const GATHER_AT = HEAPS.map(stand)

/** Two below, one more beside them, one on top. */
const stack = (i: number) => ({ side: [-0.075, 0.075, 0, 0.21][i]!, up: i === 2 ? 1 : 0 })

function supplySlot(i: number): Piece {
  const s = stack([3, 2, 1, 0].indexOf(i)) // the top one goes first
  return { ...add(SUPPLY, dir(TO_SUPPLY + HALF_TURN, s.side)), y: LOG.radius + s.up * LOG.radius * 1.75, yaw: TO_SUPPLY, tilt: HALF_TURN }
}

function heapSlot(half: number): Piece {
  const [i, side] = [half >> 1, half & 1]
  const s = stack(i)
  return { ...add(HEAPS[side]!, dir(TO_BLOCK, s.side)), y: LOG.radius + s.up * LOG.radius * 0.95, yaw: across + side * Math.PI, tilt: HALF_TURN }
}

const ON_BLOCK: Piece = { ...BLOCK_AT, y: BLOCK.height + LOG.length / 2, yaw: across, tilt: 0 }

// ---------- timeline ----------

type Key<T> = readonly [at: number, value: T, ease?: (u: number) => number]

/** Eased value between keys; the ease of a key applies to the way towards it. */
function track<T>(keys: readonly Key<T>[], t: number, blend: (a: T, b: T, u: number) => T): T {
  let i = 0
  while (i < keys.length - 1 && t >= keys[i + 1]![0]) i++
  const [from, a] = keys[i]!
  const next = keys[i + 1]
  if (!next || t <= from) return a
  return blend(a, next[1], (next[2] ?? smooth)((t - from) / (next[0] - from)))
}

const blendLimbs = (a: Limbs, b: Limbs, u: number): Limbs => ({
  armLeft: mix(a.armLeft, b.armLeft, u),
  armRight: mix(a.armRight, b.armRight, u),
  lean: mix(a.lean, b.lean, u),
  grip: mix(a.grip, b.grip, u),
  axe: mix(a.axe, b.axe, u),
})
/** Moves a piece; `hop` lifts it on the way. */
const blendPiece = (a: Piece, b: Piece, u: number, hop = 0): Piece => ({
  x: mix(a.x, b.x, u),
  y: mix(a.y, b.y, u) + hop * 4 * u * (1 - u),
  z: mix(a.z, b.z, u),
  yaw: turn(a.yaw, b.yaw, u),
  tilt: mix(a.tilt, b.tilt, u),
})

/** One log, seconds. */
const CHOP = 4.9
const GRABBED = 0.95
const PLACED = 2.1
export const HIT = 3.6
const FALL = 0.45
const chopYaw: Key<number>[] = [[0.1, TO_BLOCK], [0.6, TO_SUPPLY], [1.1, TO_SUPPLY], [1.65, TO_BLOCK]]
const chopLimbs: Key<Limbs>[] = [
  [0, STAND],
  [0.5, STAND],
  [GRABBED, PICK],
  [1.4, HOLD],
  [1.7, HOLD],
  [PLACED, PLACE],
  [2.5, STAND],
  [3.3, RAISED],
  [3.45, RAISED],
  [HIT, STRIKE, (u) => u * u],
  [4.05, STRIKE],
  [CHOP, STAND],
]
/** After the last log the axe stays in the block. */
const lastLimbs: Key<Limbs>[] = [...chopLimbs.slice(0, -1), [4.6, FREE], [CHOP, FREE]]
const LET_GO = 4.05

/** Carrying round, seconds after the last log: back heap, front heap, split pile, raw pile, supply. */
const G1 = 1.0, G2 = 2.7, PUSH = 5.5, PULL = 10.0, DROP = 12.4, AXE_BACK = 13.8
const ROUND = 14.6
const [FRONT, BACK] = [GATHER_AT[0]!, GATHER_AT[1]!]
/** Around the front of the block. */
const VIA = add(BLOCK_AT, dir(across, 0.37))
const setOff = (u: number) => u * u
const arrive = (u: number) => u * (2 - u)
const walk: Key<{ x: number; z: number }>[] = [
  [0, WORKPLACE],
  [0.5, BACK.at],
  [1.5, BACK.at],
  [2.2, FRONT.at],
  [3.1, FRONT.at],
  [3.63, VIA, setOff],
  [5.1, AT_SPLIT.at, arrive],
  [6.5, AT_SPLIT.at],
  [7.93, VIA, setOff],
  [9.6, AT_RAW.at, arrive],
  [10.6, AT_RAW.at],
  [12.0, WORKPLACE],
]
const walkYaw: Key<number>[] = [
  [0, TO_BLOCK],
  [0.45, BACK.yaw],
  [1.5, BACK.yaw],
  [2.1, FRONT.yaw],
  [3.05, FRONT.yaw],
  [3.4, towards(FRONT.at, VIA)],
  [3.85, towards(VIA, AT_SPLIT.at)],
  [4.7, towards(VIA, AT_SPLIT.at)],
  [5.15, AT_SPLIT.yaw],
  [6.4, AT_SPLIT.yaw],
  [6.9, towards(AT_SPLIT.at, VIA)],
  [7.7, towards(AT_SPLIT.at, VIA)],
  [8.2, towards(VIA, AT_RAW.at)],
  [9.2, towards(VIA, AT_RAW.at)],
  [9.65, AT_RAW.yaw],
  [10.5, AT_RAW.yaw],
  [10.95, towards(AT_RAW.at, WORKPLACE)],
  [11.6, towards(AT_RAW.at, WORKPLACE)],
  [12.05, TO_SUPPLY],
  [12.8, TO_SUPPLY],
  [13.4, TO_BLOCK],
]
const REACHING: Limbs = { ...CARRY, armLeft: 1.6, armRight: 1.6, lean: 0.3 }
const walkLimbs: Key<Limbs>[] = [
  [0, FREE],
  [0.5, FREE],
  [G1, GATHER],
  [1.5, CARRY],
  [2.2, CARRY],
  [G2, GATHER],
  [3.2, CARRY],
  [5.1, CARRY],
  [PUSH + 0.2, REACHING],
  [PUSH + 0.5, REACHING],
  [6.5, FREE],
  [9.4, FREE],
  [PULL - 0.2, REACHING],
  [10.5, CARRY],
  [12.0, CARRY],
  [DROP, GATHER],
  [12.9, FREE],
  [13.3, FREE],
  [AXE_BACK, STRIKE],
  [ROUND, STAND],
]
export const CYCLE = LOGS * CHOP + ROUND

/** Piece `n` of an armful of `count` in front of the body. */
function inArms(p: ResidentPose, n: number, count: number): Piece {
  const [l, r] = [hand(p, -1), hand(p, 1)]
  const perRow = count > 4 ? 3 : 2
  const step = count > 4 ? 0.055 : 0.09
  const at = toBoard(p, 0, (l.y + r.y) / 2 + 0.03 + Math.floor(n / perRow) * step * 0.8, (l.z + r.z) / 2 + 0.03 + (n % perRow) * step)
  return { ...at, yaw: p.yaw + HALF_TURN, tilt: HALF_TURN }
}

function inHand(p: ResidentPose): Piece {
  const h = hand(p, -1)
  return { ...toBoard(p, h.x + 0.02, h.y, h.z + 0.055), yaw: across, tilt: 0.25 }
}

/** Slid between the logs of a pile, out of sight. */
const inPile = (from: typeof AT_RAW, n: number): Piece => ({ ...add(from.at, dir(from.yaw, 0.63)), y: 0.2 + (n % 3) * 0.07, yaw: from.yaw + HALF_TURN, tilt: HALF_TURN })

function chopping(i: number, t: number): Chopping {
  const last = i === LOGS - 1
  const pose = body(WORKPLACE, track(chopYaw, t, turn), track(last ? lastLimbs : chopLimbs, t, blendLimbs))
  const logs = Array.from({ length: LOGS }, (_, n): Piece | null => {
    if (n < i) return null
    if (n > i || t < GRABBED) return supplySlot(n)
    if (t < PLACED) return blendPiece(supplySlot(n), inHand(pose), smooth((t - GRABBED) / 0.2))
    if (t < HIT) return blendPiece(inHand(pose), ON_BLOCK, smooth((t - PLACED) / 0.12))
    return null
  })
  const halves = Array.from({ length: LOGS * 2 }, (_, h): Piece | null => {
    const n = h >> 1
    if (n > i || (n === i && t < HIT)) return null
    if (n < i) return heapSlot(h)
    const slot = heapSlot(h)
    return blendPiece({ ...ON_BLOCK, yaw: slot.yaw }, slot, Math.min(1, (t - HIT) / FALL), 0.09)
  })
  return { pose, axe: last && t >= LET_GO ? struck : pose, logs, halves }
}

function carrying(t: number): Chopping {
  const at = track(walk, t, (a, b, u) => ({ x: mix(a.x, b.x, u), z: mix(a.z, b.z, u) }))
  const pose = body(at, track(walkYaw, t, turn), track(walkLimbs, t, blendLimbs))
  // Steps follow the way covered, so the feet neither slide nor run on the spot.
  let way = 0
  for (let k = 1; k < walk.length; k++) {
    const [a, b] = [walk[k - 1]!, walk[k]!]
    const length = Math.hypot(b[1].x - a[1].x, b[1].z - a[1].z)
    if (t >= b[0]) way += length
    else if (t > a[0]) {
      const u = (b[2] ?? smooth)((t - a[0]) / (b[0] - a[0]))
      const phase = ((way + length * u) * Math.PI * 2) / 0.5
      // Feet come to rest at stops, not at corners passed on the way.
      const [from, to] = [b[2] === arrive ? 1 : u, b[2] === setOff ? 1 : 1 - u]
      const moving = Math.min(1, 6 * from * to) * (length > 0 ? 1 : 0)
      pose.stride = Math.sin(phase) * moving
      pose.lift = 0.02 * Math.abs(Math.cos(phase)) * moving
      break
    }
  }
  const halves = Array.from({ length: LOGS * 2 }, (_, h): Piece | null => {
    const side = h & 1
    // First the four of the back heap, the others on top.
    const n = (1 - side) * LOGS + (h >> 1)
    const carried = blendPiece(heapSlot(h), inArms(pose, n, LOGS * 2), smooth((t - (side ? G1 : G2)) / 0.2))
    const stowed = blendPiece(carried, inPile(AT_SPLIT, n), smooth((t - PUSH) / 0.4))
    return t < PUSH + 0.4 ? stowed : null
  })
  const logs = Array.from({ length: LOGS }, (_, n): Piece | null => {
    if (t < PULL - 0.4) return null
    return blendPiece(blendPiece(inPile(AT_RAW, n), inArms(pose, n, LOGS), smooth((t - PULL + 0.4) / 0.4)), supplySlot(n), smooth((t - DROP) / 0.2))
  })
  return { pose, axe: t < AXE_BACK ? struck : pose, logs, halves }
}

export function chopAt(time: number): Chopping {
  const t = ((time % CYCLE) + CYCLE) % CYCLE
  const i = Math.floor(t / CHOP)
  return i < LOGS ? chopping(i, t - i * CHOP) : carrying(t - LOGS * CHOP)
}
