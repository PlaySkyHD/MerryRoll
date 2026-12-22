/**
 * Pure mapping "view transition -> sound cues" for the iPad board and the
 * phone controller (no DOM, no Web Audio) – unit tested in cues.test.ts.
 *
 * Secrecy (TU-09 / CO-04 / MG-16): only public, already visible data is read
 * here – phase, last roll, field kind, star totals, number of submissions,
 * opened gifts, lit garlands, turn id, duel round number and resolved duel
 * rounds. Solutions, reveal contents, pantomime terms, missions and the inputs
 * of an open duel round are never inspected, so no sound can depend on them.
 */
import type { BoardView, DuelBlock, FieldKind, LastRoll, MinigameBlock, Phase, PlayerView } from '../types/views'
import { stepsBetween } from '../board/layout'
import { dieThrowFor } from '../board/dieThrow'
import { TIMING } from '../board3d/config'
import { CEREMONY_ROCKETS, FINALE } from '../board3d/finaleTimeline'

export type BoardSound =
  | 'dieShake'
  | 'dieLand'
  | 'dieTap'
  | 'sixBonus'
  | 'hop'
  | 'fieldStar'
  | 'fieldQuestion'
  | 'fieldAction'
  | 'fieldElf'
  | 'fieldSnow'
  | 'stars'
  | 'turn'
  | 'minigameIntro'
  | 'inputOpen'
  | 'submitted'
  | 'tick'
  | 'timeUp'
  | 'reveal'
  | 'lights'
  | 'giftsStart'
  | 'giftOpened'
  | 'finale'
  | 'rocket'
  | 'firework'
  | 'cheer'
  | 'pause'
  | 'resume'

export type PhoneSound = 'turn' | 'inputOpen' | 'sent' | 'duelResult'

/** Sounds of the skill games (phone, iPad hand-over and the practice page). */
export type SkillSound =
  | 'whoosh'
  | 'splat'
  | 'hit'
  | 'bullseye'
  | 'miss'
  | 'clink'
  | 'cup'
  | 'bounce'
  | 'slide'
  | 'bump'
  | 'fall'
  | 'sled'
  | 'thud'
  | 'holeIn'
  | 'finish'

export type SoundId = BoardSound | `phone.${PhoneSound}` | `skill.${SkillSound}`

/** One sound, `at` seconds after the view arrived. */
export interface Cue {
  sound: BoardSound
  at: number
  /** Loudness 0..1 (default 1). */
  gain?: number
  /** Transposition in semitones (default 0). */
  pitch?: number
}

/** When the board's roll animation reaches its beats (seconds from its start). */
export interface RollTiming {
  /** Ground contacts of the die (first = landing) and when it lies still. */
  die(roll: LastRoll): { impacts: readonly { at: number; power: number }[]; restAt: number }
  /** Start of the first hop. */
  hopStart: number
  /** Duration of one hop; 0 = the figure does not hop (no hop sounds). */
  hop: number
  /** Pause between the last hop (or the start of the move) and the field sound. */
  settle: number
}

/** 3D board with normal motion; mirrors `board3d/config` TIMING and the simulated throw. */
export const ROLL_TIMING_3D: RollTiming = {
  die(roll) {
    const { thrown } = dieThrowFor(roll)
    return {
      impacts: thrown.impacts.map((i) => ({ at: TIMING.dieWindUp + i.at, power: i.power })),
      restAt: TIMING.dieWindUp + thrown.duration,
    }
  },
  hopStart: TIMING.dieToss + TIMING.dieHold,
  hop: TIMING.hop,
  settle: 0.12,
}

/** Reduced motion or 2D board: the die shows at once, the figure glides or jumps. */
export const ROLL_TIMING_SHORT: RollTiming = {
  die: () => ({ impacts: [{ at: 0.15, power: 1 }], restAt: 0.2 }),
  hopStart: 0.3,
  hop: 0,
  settle: TIMING.reducedMove,
}

const FIELD_SOUND: Record<FieldKind, BoardSound> = {
  Star: 'fieldStar',
  Question: 'fieldQuestion',
  Action: 'fieldAction',
  Elf: 'fieldElf',
  Snow: 'fieldSnow',
}

const PHASE_SOUND: Partial<Record<Phase, BoardSound>> = {
  MinigameIntro: 'minigameIntro',
  GroupInput: 'inputOpen',
  GroupReveal: 'reveal',
  MissionReveal: 'reveal',
  FinalQuiz: 'minigameIntro',
  Finished: 'finale',
}

/** Hops climb a C major pentatonic, so the steps can be counted by ear. */
const HOP_SCALE = [0, 2, 4, 7, 9, 12] as const

/** Gap between two event cues of the same view, so they do not mask each other. */
const GAP = 0.6
/** Length of the garland animation (~1.4 s) before the sleigh bells start. */
const LIGHTS_GAP = 1.4

function starTotal(v: BoardView): number {
  return v.players.reduce((sum, p) => sum + p.stars, 0)
}

function rollCues(next: BoardView, timing: RollTiming): Cue[] {
  const roll = next.lastRoll!
  const { impacts, restAt } = timing.die(roll)
  const cues: Cue[] = [{ sound: 'dieShake', at: 0 }]
  impacts.forEach(({ at, power }, i) => cues.push(i === 0 ? { sound: 'dieLand', at } : { sound: 'dieTap', at, gain: Math.max(0.12, power) }))
  if (roll.isBonus) cues.push({ sound: 'sixBonus', at: restAt })
  const steps = stepsBetween(roll.from, roll.to, next.fields.length || 24)
  let end = timing.hopStart
  if (timing.hop > 0) {
    for (let i = 1; i <= steps; i++) {
      cues.push({ sound: 'hop', at: timing.hopStart + i * timing.hop, pitch: HOP_SCALE[Math.min(i, HOP_SCALE.length) - 1]! })
    }
    end = timing.hopStart + steps * timing.hop
  }
  const card = next.fieldCard
  if (card && card.turnId === roll.turnId) cues.push({ sound: FIELD_SOUND[card.kind], at: end + timing.settle })
  return cues
}

/**
 * Sounds for the board when `next` replaces `prev`. The first view after a
 * load/reconnect (`prev === null`) and repeated pushes of the same version are
 * silent. A new roll yields the whole roll sequence timed to the animation.
 */
export function boardCues(prev: BoardView | null, next: BoardView, timing: RollTiming): Cue[] {
  if (!prev || next.version <= prev.version) return []

  if (next.phase === 'Paused' && prev.phase !== 'Paused') return [{ sound: 'pause', at: 0 }]
  if (prev.phase === 'Paused' && next.phase !== 'Paused') return [{ sound: 'resume', at: 0 }]

  // A roll animates once per turn id (same rule as board/rolls.ts); stars booked on landing are part of it.
  if (next.lastRoll && next.lastRoll.turnId !== prev.lastRoll?.turnId) return rollCues(next, timing)

  const cues: Cue[] = []
  let at = 0
  const push = (sound: BoardSound, gap = GAP) => {
    cues.push({ sound, at })
    at += gap
  }

  if (starTotal(next) > starTotal(prev)) push('stars')
  if (next.lightsLit > prev.lightsLit) push('lights', LIGHTS_GAP)

  if (next.phase !== prev.phase) {
    const sound = PHASE_SOUND[next.phase]
    if (sound) push(sound)
    if (next.phase === 'GiftOpening') push('giftsStart')
  }

  if (next.phase === 'AwaitRoll' && next.turnId && (prev.phase !== 'AwaitRoll' || prev.turnId !== next.turnId)) push('turn')

  const pm = prev.minigame
  const nm = next.minigame
  if (prev.phase === 'GroupInput' && next.phase === 'GroupInput' && pm && nm && pm.taskId === nm.taskId) {
    const count = (s: boolean[]) => s.filter(Boolean).length
    if (count(nm.submitted) > count(pm.submitted)) push('submitted')
  }

  if (pm?.duel && nm?.duel && pm.taskId === nm.taskId) for (const sound of duelCues(nm.format, pm.duel, nm.duel, next.phase)) push(sound)

  const pg = prev.gifts
  const ng = next.gifts
  if (pg && ng && pg.stage === ng.stage && ng.openedCount > pg.openedCount) push('giftOpened')

  return cues
}

/**
 * Sounds of the ceremony (TU-32), timed to the fireworks. The fanfare itself
 * comes with the view; `replay` adds it when the ceremony is shown again.
 * Independent of who has won.
 */
export function finaleCues(replay: boolean): Cue[] {
  const cues: Cue[] = replay ? [{ sound: 'finale', at: 0 }] : []
  cues.push({ sound: 'cheer', at: FINALE.climax }, { sound: 'cheer', at: 8.9, gain: 0.8, pitch: 1 })
  CEREMONY_ROCKETS.forEach((r, i) => {
    // Not every rocket whistles, and the burst follows the light a little late.
    if (i % 2 === 0) cues.push({ sound: 'rocket', at: r.launch, gain: 0.35, pitch: (i % 5) - 2 })
    cues.push({ sound: 'firework', at: r.burst + 0.06, gain: Math.min(1, 0.26 * r.radius), pitch: ((i * 3) % 7) - 3 })
  })
  return cues.sort((a, b) => a.at - b.at)
}

/**
 * Duel cues between two views of the same duel: a new round starts (all formats), a reaction
 * round was resolved (win / no winner) and a duel winner on top of the reveal sound. Snowball
 * hits and misses sound inside the round animation (components/table/duel.ts `snowballSounds`),
 * the „JETZT!“ of the split iPad in its own component – both only for public data.
 */
export function duelCues(format: MinigameBlock['format'], prev: DuelBlock, next: DuelBlock, phase: Phase): BoardSound[] {
  const out: BoardSound[] = []
  if (next.round > prev.round && next.stage === 'RoundOpen') out.push('turn')
  const played = (d: DuelBlock) => d.rounds.filter((r) => r.outcome !== 'Aborted')
  const last = played(next)[played(next).length - 1]
  if (format === 'ReactionDuel' && last && played(next).length > played(prev).length) {
    out.push(last.outcome === 'Win' ? 'fieldStar' : 'hop')
  }
  if (phase === 'GroupReveal' && next.outcome === 'Winner' && prev.outcome !== 'Winner') out.push('sixBonus')
  return out
}

/** Countdown cues: a soft tick for each of the last ten seconds, a bell when the time is up. */
export function countdownCue(prevSeconds: number | null, seconds: number, running: boolean): BoardSound | null {
  if (prevSeconds === null || seconds >= prevSeconds) return null
  if (seconds === 0) return 'timeUp'
  if (running && seconds <= 10) return 'tick'
  return null
}

/**
 * Quiet phone cues (CO-04): own turn, a new input, own submission arrived.
 * Pantomime terms and missions never sound – nothing secret leaks.
 *
 * Duels: a new open round for a duelist (`inputOpen`), own tip or snowball pick accepted
 * (`sent`), a resolved round (`duelResult`, same sound for everyone and every outcome).
 * Deliberately silent: the reaction GO and the own reaction tap – the phones lie next to
 * each other and a neighbour's beep must not trigger (or warn) the other duelist.
 */
export function phoneCues(prev: PlayerView | null, next: PlayerView): PhoneSound[] {
  if (!prev || next.version <= prev.version) return []
  const out: PhoneSound[] = []
  const myTurn = (v: PlayerView) => v.phase === 'AwaitRoll' && v.activeSeat === v.seat
  if (myTurn(next) && !myTurn(prev)) out.push('turn')
  if (next.input && next.input.taskId !== prev.input?.taskId) out.push('inputOpen')
  const sub = next.mySubmission
  if (
    sub &&
    next.input?.taskId === sub.taskId &&
    (prev.mySubmission?.taskId !== sub.taskId || prev.mySubmission.value !== sub.value)
  ) {
    out.push('sent')
  }
  const pd = prev.duel
  const nd = next.duel
  if (nd && pd?.taskId === nd.taskId) {
    if (nd.role === 'Duelist' && nd.canSubmit && nd.round !== pd.round) out.push('inputOpen')
    if (nd.myTip !== null && nd.myTip !== pd.myTip) out.push('sent')
    if (nd.format === 'SnowballDuel' && nd.mySubmission && !pd.mySubmission) out.push('sent')
    const resolved = (d: typeof nd) => d.rounds.filter((r) => r.outcome !== 'Aborted').length
    if (resolved(nd) > resolved(pd)) out.push('duelResult')
  }
  return out
}
