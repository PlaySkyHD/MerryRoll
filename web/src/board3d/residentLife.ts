/**
 * What the elves of the winter village do all evening – pure functions of time,
 * no three.js. They are decoration only: they never touch game state, keep off
 * the fields and clear the pond as soon as the die flies.
 */

import { atDoor } from './houses'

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
}

export interface ResidentLook {
  coat: number
  hat: number
  scale: number
  beard: boolean
}

export interface Resident extends ResidentLook {
  id: string
  /** `alarm` 0..1: the die is in the air. */
  pose(time: number, alarm: number): ResidentPose
}

export interface Ball {
  x: number
  y: number
  z: number
  visible: boolean
}

interface Stop {
  x: number
  z: number
  /** Seconds spent here. */
  wait?: number
  /** Spends the wait inside this house (index in HOUSES); the neighbouring stops are its doorstep. */
  house?: number
  /** Reaches for the door handle while waiting. */
  knocks?: boolean
  /** Direction faced while waiting. */
  face?: number
}

const TAU = Math.PI * 2
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (v: number) => {
  const t = clamp01(v)
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Interpolates angles the short way round. */
function turn(a: number, b: number, t: number): number {
  const d = ((((b - a) % TAU) + TAU + Math.PI) % TAU) - Math.PI
  return a + d * t
}

const REST: Omit<ResidentPose, 'x' | 'z' | 'yaw'> = { lift: 0, stride: 0, armLeft: 0.1, armRight: 0.1, lean: 0, sway: 0, presence: 1, depth: 1, sitting: false }

const TURN_TIME = 0.35
/** Seconds a door takes to swing open or shut. */
const DOOR_TIME = 0.45
/** Everybody is this much smaller in a doorway, which is lower than a pointed hat. */
const DUCKED = 0.72
/** Height of the step in front of the doors. */
const STEP = 0.06

interface Round {
  pose(time: number): ResidentPose
  /** How far this walker holds the door of `house` open, 0..1. */
  door(house: number, time: number): number
}

/** Walks a closed round through `stops` at `speed`, pausing where asked. */
export function walkRound(stops: readonly Stop[], speed: number, offset = 0): Round {
  const legs = stops.map((a, i) => {
    const b = stops[(i + 1) % stops.length]!
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    return { a, b, wait: a.wait ?? 0, walk: length / speed, length, yaw: Math.atan2(b.x - a.x, b.z - a.z) }
  })
  const total = legs.reduce((s, l) => s + l.wait + l.walk, 0)
  const pose = (time: number): ResidentPose => {
    let t = cycle(time, total, offset)
    let i = 0
    while (i < legs.length - 1 && t >= legs[i]!.wait + legs[i]!.walk) {
      t -= legs[i]!.wait + legs[i]!.walk
      i++
    }
    const leg = legs[i]!
    const before = legs[(i + legs.length - 1) % legs.length]!
    if (t < leg.wait) {
      const face = leg.a.face ?? leg.yaw
      const yaw = t < leg.wait / 2 ? turn(before.yaw, face, smooth(t / TURN_TIME)) : turn(face, leg.yaw, smooth(1 - (leg.wait - t) / TURN_TIME))
      return { ...REST, x: leg.a.x, z: leg.a.z, yaw, presence: leg.a.house === undefined ? 1 : 0, armRight: leg.a.knocks ? 0.1 + 1.3 * bump(t, 0, leg.wait) : 0.1, sway: 0.03 * Math.sin(time * 1.7 + offset) }
    }
    const w = t - leg.wait
    const p = w / leg.walk
    const phase = (w * speed * TAU) / 0.5
    const stride = Math.sin(phase)
    // 0 on the doorstep .. 1 inside.
    const inside = leg.b.house !== undefined ? p : leg.a.house !== undefined ? 1 - p : 0
    const duck = smooth(inside * 1.7)
    return {
      ...REST,
      x: mix(leg.a.x, leg.b.x, p),
      z: mix(leg.a.z, leg.b.z, p),
      // Corners are rounded off by turning during the first steps.
      yaw: leg.wait > 0 ? leg.yaw : turn(before.yaw, leg.yaw, smooth(w / TURN_TIME)),
      lift: 0.022 * Math.abs(Math.cos(phase)) + STEP * smooth((inside - 0.28) / 0.2),
      stride,
      armLeft: -0.5 * stride,
      armRight: 0.5 * stride,
      lean: 0.06 + 0.24 * duck * (1 - smooth((inside - 0.42) / 0.16)),
      sway: 0.05 * stride,
      presence: mix(1, DUCKED, duck),
      depth: mix(1, 0.12, smooth((inside - 0.44) / 0.15)),
    }
  }
  const visits = legs.flatMap((l, i) => {
    if (l.a.house === undefined) return []
    const enters = legs.slice(0, i).reduce((sum, k) => sum + k.wait + k.walk, 0)
    // Open before the first step towards it, shut once nobody is in the way.
    const spans = [
      [enters - legs[i - 1]!.walk - DOOR_TIME, enters],
      [enters + l.wait - DOOR_TIME, enters + l.wait + l.walk],
    ] as const
    return [{ house: l.a.house, spans }]
  })
  return {
    pose,
    door(house, time) {
      const t = cycle(time, total, offset)
      let open = 0
      for (const v of visits) {
        if (v.house !== house) continue
        for (const [from, to] of v.spans) open = Math.max(open, Math.min(smooth((t - from) / DOOR_TIME), 1 - smooth((t - to) / DOOR_TIME)))
      }
      return open
    },
  }
}

/** Seconds since the last start of a cycle of `period`. */
const cycle = (time: number, period: number, offset = 0) => (((time + offset) % period) + period) % period
/** 0..1..0 bump between `from` and `to`. */
const bump = (t: number, from: number, to: number) => (t <= from || t >= to ? 0 : Math.sin((Math.PI * (t - from)) / (to - from)))

// ---------- places ----------

/** Lane between the houses and the back row of fields. */
const STREET_Z = -5.18
/** Refuge at the back rim of the pond, clear of every throw. */
export const REFUGE = { x: -4.45, z: 1.35 }
/** Loops on the ice, a little to the back left: the die may lie on the shore. */
const POND = { x: -3.7, z: 2.35, rx: 0.56, rz: 0.34 }
const KIDS = { a: { x: -5.35, z: -2.65 }, b: { x: -3.75, z: -2.95 } }
const FIRE = { x: 3.75, z: 2.35 }
const facing = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, to.z - from.z)

function skater(time: number, alarm: number): ResidentPose {
  // Figure of eight; now and then a pirouette in the middle.
  const a = time * 1.15
  const x = POND.x + POND.rx * Math.sin(a)
  const z = POND.z + POND.rz * Math.sin(2 * a)
  const vx = POND.rx * Math.cos(a)
  const vz = 2 * POND.rz * Math.cos(2 * a)
  const flee = smooth(alarm)
  const glide = Math.sin(time * 3.2)
  const waving = 1.9 + 0.35 * Math.sin(time * 11)
  return {
    ...REST,
    x: mix(x, REFUGE.x, flee),
    z: mix(z, REFUGE.z, flee),
    lift: 0.02 * (1 - flee) + 0.16 * bump(alarm, 0.05, 0.95),
    yaw: turn(Math.atan2(vx, vz), facing(REFUGE, { x: -1, z: 2.6 }), flee),
    stride: 0.55 * glide * (1 - flee),
    armLeft: mix(0.75 + 0.2 * glide, waving, flee),
    armRight: mix(0.75 - 0.2 * glide, waving, flee),
    lean: 0.16 * (1 - flee),
    sway: 0.12 * Math.sin(a * 2) * (1 - flee),
  }
}

const THROW_PERIOD = 5.2

/** Two children take turns throwing one snowball. */
function kid(who: 'a' | 'b'): (time: number) => ResidentPose {
  const [me, other] = who === 'a' ? [KIDS.a, KIDS.b] : [KIDS.b, KIDS.a]
  return (time) => {
    const t = cycle(time, THROW_PERIOD, who === 'a' ? 0 : THROW_PERIOD / 2)
    // 0–0.9 bend down for snow, 1.0–1.5 throw; the other one hops when it lands.
    const scoop = bump(t, 0, 0.95)
    const swing = t > 0.9 && t < 1.7 ? (t < 1.2 ? smooth((t - 0.9) / 0.3) : 1 - smooth((t - 1.2) / 0.25)) : 0
    const hit = bump(t, THROW_PERIOD / 2 + 1.75, THROW_PERIOD / 2 + 2.15)
    return {
      ...REST,
      ...me,
      yaw: facing(me, other),
      lift: 0.13 * hit,
      lean: 0.55 * scoop - 0.15 * swing,
      armRight: 0.1 + 0.9 * scoop + 2.7 * swing + 1.6 * hit,
      armLeft: 0.1 + 0.8 * scoop + 1.6 * hit,
      sway: 0.04 * Math.sin(time * 2.3),
    }
  }
}

/** Snowball of the two children. */
export function snowballAt(time: number): Ball {
  for (const [from, to, offset] of [[KIDS.a, KIDS.b, 0], [KIDS.b, KIDS.a, THROW_PERIOD / 2]] as const) {
    const t = (cycle(time, THROW_PERIOD, offset) - 1.25) / 0.55
    if (t < 0 || t > 1) continue
    return { x: mix(from.x, to.x, t), z: mix(from.z, to.z, t), y: mix(0.62, 0.38, t) + 1.4 * t * (1 - t), visible: true }
  }
  return { x: 0, y: 0, z: 0, visible: false }
}

function warming(x: number, z: number, offset: number): (time: number) => ResidentPose {
  const yaw = facing({ x, z }, FIRE)
  return (time) => {
    const rub = Math.sin((time + offset) * 7) * bump(cycle(time, 6.5, offset), 1, 3.4)
    return { ...REST, x, z, yaw, lift: 0.17, sitting: true, armLeft: 1.25 + 0.14 * rub, armRight: 1.25 - 0.14 * rub, lean: 0.12 + 0.03 * Math.sin(time * 1.1 + offset), sway: 0.05 * Math.sin(time * 0.8 + offset) }
  }
}

/** Stall keeper beside the stall: looks around, now and then waves customers over. */
function keeper(x: number, z: number, yaw: number, offset: number): (time: number) => ResidentPose {
  return (time) => {
    const t = cycle(time, 9, offset)
    const wave = smooth((t - 1) * 3) * smooth((3.2 - t) * 3)
    return {
      ...REST,
      x,
      z,
      yaw: yaw + 0.35 * Math.sin(time * 0.5 + offset),
      armRight: 0.1 + wave * (2.5 + 0.35 * Math.sin(time * 10)),
      armLeft: 0.35,
      sway: 0.04 * Math.sin(time * 1.4 + offset),
      lift: 0.03 * wave * Math.abs(Math.sin(time * 5)),
    }
  }
}

/** Chops wood: slow lift, quick strike. */
function chopper(x: number, z: number, yaw: number): (time: number) => ResidentPose {
  return (time) => {
    const t = cycle(time, 2.6)
    const rests = cycle(time, 13) > 8.5
    const up = rests ? 0 : t < 1.1 ? smooth(t / 1.1) : 1 - smooth((t - 1.1) / 0.16)
    const arm = 0.7 + 2.0 * up
    return { ...REST, x, z, yaw, armLeft: rests ? 0.2 : arm, armRight: rests ? 0.9 : arm, lean: rests ? 0 : 0.32 - 0.42 * up, sway: rests ? 0.05 * Math.sin(time * 1.5) : 0 }
  }
}

/** Goes home through the front door for `wait` seconds and comes out again. */
const home = (house: number, wait: number): Stop[] => [
  { ...atDoor(house, 0.62), wait: DOOR_TIME + 0.1, knocks: true },
  { ...atDoor(house, -0.3), wait, house },
  { ...atDoor(house, 0.62), wait: DOOR_TIME + 0.1 },
]
const street = (x: number, wait = 0, face?: number): Stop => ({ x, z: STREET_Z, wait, face })
const strollers = [
  walkRound([street(-2.8, 1.8, 0), street(-0.55, 2.4, 0.9), ...home(1, 7), ...home(0, 5)], 0.6),
  walkRound([street(3.1, 2.2, 0), street(0.6, 2.6, -0.9), ...home(2, 8), ...home(3, 6)], 0.52, 17),
]

/** How far the front door of `house` stands open, 0..1. */
export function doorOpen(house: number, time: number): number {
  return Math.max(...strollers.map((s) => s.door(house, time)))
}

/** Round behind the tree between the two stalls: out on the outer lane, back on the inner one. */
const SLEDGE_ROUND: Stop[] = [
  { x: -2.6, z: 0.95, wait: 3.5, face: -1.2 },
  { x: -2.0, z: 0.4 },
  { x: -1.9, z: -0.5 },
  { x: -1.35, z: -1.35 },
  { x: 0, z: -1.75 },
  { x: 1.95, z: -2.05 },
  { x: 2.65, z: -0.6 },
  { x: 2.6, z: 0.95, wait: 3.5, face: 1.2 },
  { x: 2.05, z: 0.55 },
  { x: 1.9, z: -0.5 },
  { x: 1.35, z: -1.35 },
  { x: 0, z: -2.55 },
  { x: -1.95, z: -2.05 },
  { x: -2.65, z: -0.6 },
]
const PORTER_SPEED = 0.55
const porter = walkRound(SLEDGE_ROUND, PORTER_SPEED).pose

const RED = 0xc23238, GREEN = 0x2f7d4f, BLUE = 0x3b6ea8, PLUM = 0x7d3f78, OCHRE = 0xd8962e, TEAL = 0x2d8a8c

export const RESIDENTS: readonly Resident[] = [
  { id: 'skater', coat: TEAL, hat: RED, scale: 1.16, beard: false, pose: skater },
  { id: 'porter', coat: GREEN, hat: RED, scale: 1.22, beard: true, pose: porter },
  { id: 'baker', coat: OCHRE, hat: PLUM, scale: 1.22, beard: false, pose: keeper(-3.05, 1.12, 0.3, 0) },
  { id: 'punch', coat: RED, hat: GREEN, scale: 1.27, beard: true, pose: keeper(3.35, 1.2, -0.3, 4) },
  { id: 'kid-a', coat: BLUE, hat: OCHRE, scale: 0.93, beard: false, pose: kid('a') },
  { id: 'kid-b', coat: RED, hat: BLUE, scale: 0.88, beard: false, pose: kid('b') },
  { id: 'warm-a', coat: PLUM, hat: TEAL, scale: 1.17, beard: true, pose: warming(3.14, 2.62, 0) },
  { id: 'warm-b', coat: GREEN, hat: OCHRE, scale: 1.12, beard: false, pose: warming(4.42, 2.36, 2.7) },
  { id: 'chopper', coat: RED, hat: BLUE, scale: 1.27, beard: true, pose: chopper(5.85, 5.6, 0.9) },
  { id: 'street-a', coat: BLUE, hat: RED, scale: 1.1, beard: true, pose: strollers[0]!.pose },
  { id: 'street-b', coat: OCHRE, hat: GREEN, scale: 1.08, beard: false, pose: strollers[1]!.pose },
]

/** The gift sledge on its short rope rides exactly in the porter's track, `ROPE` behind them. */
const ROPE = 0.6
const track = SLEDGE_ROUND.map((a, i) => {
  const b = SLEDGE_ROUND[(i + 1) % SLEDGE_ROUND.length]!
  return { a, b, length: Math.hypot(b.x - a.x, b.z - a.z) }
})
const trackLength = track.reduce((s, l) => s + l.length, 0)

function trackPoint(arc: number): { x: number; z: number } {
  let left = ((arc % trackLength) + trackLength) % trackLength
  for (const l of track) {
    if (left <= l.length) return { x: mix(l.a.x, l.b.x, left / l.length), z: mix(l.a.z, l.b.z, left / l.length) }
    left -= l.length
  }
  return track[0]!.a
}

/** Way covered by the porter since the start of the round. */
function porterArc(time: number): number {
  const total = trackLength / PORTER_SPEED + SLEDGE_ROUND.reduce((s, p) => s + (p.wait ?? 0), 0)
  let t = ((time % total) + total) % total
  let arc = 0
  for (const l of track) {
    t -= l.a.wait ?? 0
    if (t <= 0) return arc
    const walk = l.length / PORTER_SPEED
    if (t < walk) return arc + t * PORTER_SPEED
    t -= walk
    arc += l.length
  }
  return arc
}

export function sledgeAt(time: number): { x: number; z: number; yaw: number } {
  const arc = porterArc(time) - ROPE
  const at = trackPoint(arc)
  const from = trackPoint(arc - 0.15)
  const to = trackPoint(arc + 0.35)
  return { ...at, yaw: Math.atan2(to.x - from.x, to.z - from.z) }
}

/** Joyful jumps after a six or at the end; `joy` 1 → 0. */
export function cheered(p: ResidentPose, joy: number, index: number, time: number): ResidentPose {
  if (joy <= 0 || p.presence < 1) return p
  const up = smooth(joy * 3)
  const arms = 2.6 + 0.3 * Math.sin(time * 12 + index)
  return {
    ...p,
    lift: p.lift + (p.sitting ? 0 : 0.2 * up * Math.abs(Math.sin(time * 6.5 + index * 0.9))),
    armLeft: mix(p.armLeft, arms, up),
    armRight: mix(p.armRight, arms, up),
    lean: p.lean * (1 - up),
  }
}
