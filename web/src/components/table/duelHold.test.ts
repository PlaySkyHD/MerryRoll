import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoardView, SkillLane } from '../../types/views'
import { createMockBoardView } from '../../dev/mockBoard'
import { createDuelHold, HOLD_MAX_MS, LINGER_MS } from './duelHold'

const lanes = (last: number[], finished: boolean): SkillLane[] => [
  { seat: 0, score: 9, attemptPoints: [3, 6], finished: true },
  { seat: 2, score: last.reduce((x, y) => x + y, 0), attemptPoints: last, finished },
]
function duelView(phase: BoardView['phase'], stage: string, skillLanes: SkillLane[], seed: number | null, over: { taskId?: string; outcome?: string } = {}): BoardView {
  return {
    ...createMockBoardView(),
    phase,
    minigame: {
      taskId: over.taskId ?? 'mg1',
      format: 'TargetThrow',
      duel: { seats: [0, 2], stage, round: 1, outcome: over.outcome ?? null, skill: { game: 'targetThrow', seed, attempts: 2, lanes: skillLanes } },
    } as unknown as BoardView['minigame'],
  }
}
const open = duelView('GroupInput', 'RoundOpen', lanes([5], false), 7)
const reveal = duelView('GroupReveal', 'Resolved', lanes([5, 10], true), null, { outcome: 'Winner' })

describe('last shot before the result (TU-33)', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())
  const setup = () => {
    const changes: (BoardView | null)[] = []
    return { hold: createDuelHold((v) => changes.push(v)), changes }
  }

  it('keeps the stages with the final lanes until the shot has landed and could be read', () => {
    const { hold, changes } = setup()
    hold.flying(2, true)
    expect(hold.onView(open, reveal)).toBe(true)
    expect(changes).toHaveLength(1)
    expect(changes[0]).toMatchObject({ phase: 'GroupInput', minigame: { duel: { stage: 'RoundOpen', skill: { seed: 7, lanes: reveal.minigame!.duel!.skill!.lanes } } } })
    vi.advanceTimersByTime(500)
    hold.flying(2, false)
    vi.advanceTimersByTime(LINGER_MS - 1)
    expect(changes).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(changes.at(-1)).toBeNull()
  })

  it('leaves a moment to read when the shot landed just before the result', () => {
    const { hold, changes } = setup()
    hold.flying(2, true)
    hold.flying(2, false)
    vi.advanceTimersByTime(300)
    expect(hold.onView(open, reveal)).toBe(true)
    vi.advanceTimersByTime(LINGER_MS - 300)
    expect(changes.at(-1)).toBeNull()
  })

  it('never waits longer than the limit', () => {
    const { hold, changes } = setup()
    hold.flying(0, true)
    hold.onView(open, reveal)
    vi.advanceTimersByTime(HOLD_MAX_MS)
    expect(changes.at(-1)).toBeNull()
  })

  it('opens at once without a shot, after a cancel, for another duel or after a reload', () => {
    const { hold, changes } = setup()
    expect(hold.onView(open, reveal)).toBe(false)
    hold.flying(2, true)
    expect(hold.onView(null, reveal)).toBe(false)
    expect(hold.onView(open, duelView('GroupReveal', 'Resolved', lanes([5], false), null, { outcome: 'Cancelled' }))).toBe(false)
    expect(hold.onView(open, { ...reveal, minigame: { ...reveal.minigame!, taskId: 'mg2' } })).toBe(false)
    expect(changes).toHaveLength(0)
  })

  it('gives way when the game moves on or the connection drops', () => {
    const { hold, changes } = setup()
    hold.flying(2, true)
    hold.onView(open, reveal)
    expect(hold.onView(reveal, reveal)).toBe(true)
    expect(hold.onView(reveal, { ...reveal, phase: 'Paused' })).toBe(false)
    expect(changes.at(-1)).toBeNull()
    hold.flying(2, true)
    hold.onView(open, reveal)
    hold.release()
    expect(changes.at(-1)).toBeNull()
    vi.advanceTimersByTime(HOLD_MAX_MS * 2)
    expect(changes).toHaveLength(4)
  })
})
