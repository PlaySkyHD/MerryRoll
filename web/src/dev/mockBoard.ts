import type { BoardView, Figure, PlayerSummary } from '../types/views'
import { BOARD_SIZE, defaultFields } from '../board/fields'
import { wrapIndex } from '../board/layout'

/**
 * Mock data for the /board dev view. Simulates just enough of the server
 * (roll → move → stars, next seat) to check the presentation visually.
 * Names are neutral placeholders, not family data.
 */

const SAMPLE: { name: string; figure: Figure }[] = [
  { name: 'Papa', figure: 'santa' },
  { name: 'Anna', figure: 'elf' },
  { name: 'Ben', figure: 'reindeer' },
  { name: 'Clara', figure: 'snowman' },
  { name: 'Großtante Mechthild', figure: 'gingerbread' },
]

export function createMockBoardView(): BoardView {
  const players: PlayerSummary[] = SAMPLE.map((s, seat) => ({
    seat,
    name: s.name,
    figure: s.figure,
    position: [0, 0, 3, 5, 9][seat]!,
    stars: [3, 2, 4, 1, 2][seat]!,
    giftsOpened: 1,
    giftsTotal: seat % 2 === 0 ? 5 : 6,
    connected: seat !== 3,
  }))
  return {
    sessionId: 'dev',
    sessionKind: 'Trial',
    version: 1,
    phase: 'AwaitRoll',
    previousPhase: null,
    stage: 2,
    stageCount: 5,
    round: 1,
    turnId: 's2-r1-p0',
    activeSeat: 0,
    players,
    fields: defaultFields(),
    lastRoll: null,
    fieldCard: null,
    lightsLit: 1,
    snowstormActive: false,
    minigame: null,
    gifts: null,
    missionsEnabled: false,
    results: null,
    joinCode: "DEV123",
  }
}

/** Applies a roll of `value` for the active seat, like the server would (simplified). */
export function mockRoll(view: BoardView, value: number): BoardView {
  const seat = view.activeSeat ?? 0
  const player = view.players[seat]!
  const from = player.position
  const to = wrapIndex(from + value, BOARD_SIZE)
  const isBonus = value === 6
  const fieldStar = view.fields[to]?.kind === 'Star' ? 1 : 0
  const turnId = view.turnId ?? `s${view.stage}-r${view.round}-p${seat}`
  const players = view.players.map((p) =>
    p.seat === seat ? { ...p, position: to, stars: p.stars + fieldStar + (isBonus ? 1 : 0) } : p,
  )
  const nextSeat = (seat + 1) % view.players.length
  return {
    ...view,
    version: view.version + 1,
    players,
    lastRoll: { turnId, seat, value, from, to, isBonus },
    activeSeat: nextSeat,
    turnId: `s${view.stage}-r${view.round}-p${nextSeat}-${view.version + 1}`,
  }
}

export function mockAddLight(view: BoardView): BoardView {
  return { ...view, version: view.version + 1, lightsLit: (view.lightsLit + 1) % 6 }
}

/** Puts all figures on one field (stress test for the arrangement). */
export function mockGather(view: BoardView, field: number): BoardView {
  return {
    ...view,
    version: view.version + 1,
    players: view.players.map((p) => ({ ...p, position: field })),
  }
}

/** Moves every figure forward by a few fields (1..3), deterministic per version. */
export function mockShuffle(view: BoardView): BoardView {
  return {
    ...view,
    version: view.version + 1,
    players: view.players.map((p) => ({
      ...p,
      position: wrapIndex(p.position + 1 + ((p.seat + view.version) % 3), BOARD_SIZE),
    })),
  }
}
