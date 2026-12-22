/**
 * The last shot of a skill duel ends the round on the server before it has been seen on the iPad (TU-33).
 * The stages stay for that moment, then the result opens. Presentation only: the game has moved on already.
 */
import type { InjectionKey } from 'vue'
import type { BoardView } from '../../types/views'

/** Time to read the last result after landing. */
export const LINGER_MS = 1400
/** Whatever a stage does, the result opens after this. */
export const HOLD_MAX_MS = 4000

export interface DuelHold {
  /** A stage reports its shot in the air / landed. */
  flying(seat: number, on: boolean): void
  /** Call for every view; true = keep showing the stages. */
  onView(prev: BoardView | null, next: BoardView): boolean
  /** Show the real view now. */
  release(): void
}
export const duelHoldKey: InjectionKey<Pick<DuelHold, 'flying'>> = Symbol('duelHold')

/** `onChange` gets the view to show instead of the real one, null = the real one. */
export function createDuelHold(onChange: (held: BoardView | null) => void): DuelHold {
  const air = new Set<number>()
  let landedAt = -Infinity
  let taskId: string | null = null
  let limit: ReturnType<typeof setTimeout> | undefined
  let linger: ReturnType<typeof setTimeout> | undefined

  function release() {
    clearTimeout(limit)
    clearTimeout(linger)
    air.clear()
    landedAt = -Infinity
    if (taskId === null) return
    taskId = null
    onChange(null)
  }
  function settle() {
    clearTimeout(linger)
    if (taskId !== null && air.size === 0) linger = setTimeout(release, Math.max(0, landedAt + LINGER_MS - Date.now()))
  }

  return {
    flying(seat, on) {
      if (on) air.add(seat)
      else if (air.delete(seat)) landedAt = Date.now()
      settle()
    },
    onView(prev, next) {
      if (taskId !== null) {
        if (next.phase === 'GroupReveal' && next.minigame?.taskId === taskId) return true
        release()
        return false
      }
      const held = finalLanes(prev, next)
      if (!held || (air.size === 0 && Date.now() - landedAt >= LINGER_MS)) return false
      taskId = next.minigame!.taskId
      limit = setTimeout(release, HOLD_MAX_MS)
      onChange(held)
      settle()
      return true
    },
    release,
  }
}

/** The open round of `prev` with the final lanes of `next`; null if `next` is not its result. */
function finalLanes(prev: BoardView | null, next: BoardView): BoardView | null {
  const before = prev?.minigame
  const after = next.minigame
  if (prev?.phase !== 'GroupInput' || next.phase !== 'GroupReveal' || before?.taskId !== after?.taskId) return null
  const duel = before?.duel
  const result = after?.duel
  if (!before || duel?.stage !== 'RoundOpen' || !duel.skill || !result?.skill || result.outcome === 'Cancelled') return null
  return { ...prev, minigame: { ...before, duel: { ...duel, skill: { ...duel.skill, lanes: result.skill.lanes } } } }
}
