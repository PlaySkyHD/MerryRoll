/**
 * Live replay of the skill duels on the iPad (TU-33): message format and the order of the shots of one
 * lane. Pure, no DOM. Cosmetic only – points always come from the server.
 */
import type { SkillGameId, SkillShot } from './contract'

export const SHOT_VERSION = 1

/** What the phone sends (`ShareShot`). */
export interface ShotMessage extends SkillShot {
  v: number
  taskId: string
  game: SkillGameId
  round: number
}
/** What the board receives (`Shot`); the server adds the seat. */
export interface LiveShot extends ShotMessage {
  seat: number
}

/** Numbers per shot: swipe dx/dy/ms · velocity x/y · velocity right/up · pull x/y. */
const NUMBERS: Record<SkillGameId, number> = { targetThrow: 3, cookieFlick: 2, baublePong: 2, sledGolf: 2 }
const STEPS: Record<SkillGameId, number> = { targetThrow: 1, cookieFlick: 1, baublePong: 1, sledGolf: 4 }

export interface LaneKey {
  taskId: string
  game: SkillGameId
  round: number
  seat: number
  attempts: number
}

/** The server checked already; a stage never relies on it. */
export function belongs(s: LiveShot, lane: LaneKey): boolean {
  return (
    s?.v === SHOT_VERSION && s.seat === lane.seat && s.taskId === lane.taskId && s.game === lane.game && s.round === lane.round &&
    Number.isInteger(s.attempt) && s.attempt >= 0 && s.attempt < lane.attempts &&
    Number.isInteger(s.step) && s.step >= 0 && s.step < STEPS[lane.game] &&
    Array.isArray(s.input) && s.input.length === NUMBERS[lane.game] && s.input.every((n) => Number.isFinite(n))
  )
}

export interface Plan {
  shot: SkillShot
  /** Start with a fresh course and apply these silently first. */
  rebuild: SkillShot[] | null
  /** The server has counted this attempt already: show only the outcome. */
  late: boolean
  /** The phone started the game again from its first attempt. */
  restart: boolean
}

/**
 * Decides for every incoming shot of one lane whether the course it was played on is known.
 * Snowball: every throw stands alone. Sled: every hole starts afresh. Baubles: missed throws change
 * nothing. Cookies: each flick needs all the ones before it.
 */
export class ShotBook {
  private readonly shots = new Map<number, SkillShot>()
  private last: SkillShot | null = null

  constructor(private readonly game: SkillGameId) {}

  /** `null` = nothing to play (duplicate, too old, or the course is unknown → see `lost`). */
  take(shot: SkillShot, scored: readonly number[]): Plan | null {
    const key = this.key(shot)
    const known = this.shots.get(key)
    const same = known && known.input.every((n, i) => n === shot.input[i])
    if (same) return null
    const restart = key === 0 && (this.last !== null || this.lost)
    if (key === 0) this.shots.clear()
    this.shots.set(key, shot)
    if (key === 0) return this.play({ shot, rebuild: restart ? [] : null, late: !restart && scored.length > 0, restart })

    if (this.last && key <= this.key(this.last)) return null
    const late = shot.attempt < scored.length
    if (!this.lost && this.follows(shot, scored)) return this.play({ shot, rebuild: null, late, restart: false })
    const before = this.before(shot)
    if (before) return this.play({ shot, rebuild: before, late, restart: false })
    this.lost = true
    return null
  }

  /** A shot is missing, so the picture would be wrong until the course is known again. */
  lost = false

  private play(plan: Plan): Plan {
    this.last = plan.shot
    this.lost = false
    return plan
  }

  private key(s: SkillShot): number {
    return s.attempt * STEPS[this.game] + s.step
  }

  /** Can `shot` be played on the course as it stands on the stage? */
  private follows(shot: SkillShot, scored: readonly number[]): boolean {
    const done = this.last?.attempt ?? -1
    switch (this.game) {
      case 'targetThrow':
        return true
      case 'sledGolf':
        return shot.step === 0 || (shot.attempt === done && shot.step === this.last!.step + 1)
      case 'baublePong':
        for (let i = done + 1; i < shot.attempt; i++) if (scored[i] !== 0) return false
        return true
      case 'cookieFlick':
        return shot.attempt === done + 1
    }
  }

  /** All shots since the last known course, if none is missing. */
  private before(shot: SkillShot): SkillShot[] | null {
    const from = this.game === 'sledGolf' ? shot.attempt * STEPS.sledGolf : 0
    const list: SkillShot[] = []
    for (let k = from; k < this.key(shot); k++) {
      const s = this.shots.get(k)
      if (!s) return null
      list.push(s)
    }
    return list
  }
}

/**
 * Compares replayed points with the server's as soon as both know the same attempts; `true` = the
 * picture is wrong. Cookies can change earlier attempts, so all of them count there.
 */
export function differs(game: SkillGameId, replayed: readonly number[], scored: readonly number[]): boolean {
  if (!replayed.length || replayed.length !== scored.length) return false
  if (game === 'cookieFlick') return replayed.some((n, i) => n !== scored[i])
  return replayed.at(-1) !== scored.at(-1)
}

export type LaneCheer = 'top' | 'streak' | null

/** A result worth a cheer: the best an attempt can give, or a series of hits. */
export function cheerFor(game: SkillGameId, attempts: readonly number[]): LaneCheer {
  const n = attempts.at(-1)
  if (!n) return null
  if (game === 'baublePong') {
    let row = 0
    while (row < attempts.length && attempts[attempts.length - 1 - row]) row++
    return row >= 3 ? 'streak' : null
  }
  return n >= { targetThrow: 10, cookieFlick: 5, sledGolf: 4 }[game] ? 'top' : null
}
