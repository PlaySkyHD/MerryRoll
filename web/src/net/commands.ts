/**
 * Commands the clients send to the server (mirrors MerryRoll.Domain/Commands.cs).
 * The server decides everything; these are intents only.
 */
import type { DuelFormat, Figure, SnowballSpot } from '../types/views'

export type FieldOutcome = 'Done' | 'Correct' | 'Wrong' | 'Skip'
export type TimerAction = 'Start' | 'Pause' | 'Reset'

export interface PlayerSetup {
  name: string
  figure: Figure
  giftCount: number
}

export type GameCommand =
  | { type: 'ConfigurePlayers'; players: PlayerSetup[]; missionsEnabled: boolean }
  | { type: 'StartGame' }
  | { type: 'Roll'; turnId: string }
  | { type: 'ResolveField'; turnId: string; outcome: FieldOutcome; targetSeat?: number | null }
  | { type: 'OpenMinigameInput'; taskId: string }
  | { type: 'SubmitAnswer'; taskId: string; seat: number; value: string }
  | { type: 'SetVoteTotals'; taskId: string; totals: Record<number, number> }
  | { type: 'PantomimeTimer'; taskId: string; action: TimerAction }
  | { type: 'CloseInput'; taskId: string; pantomimeGuesser?: number | null; manualWinners?: number[] | null }
  | { type: 'ReopenInput'; taskId: string }
  | { type: 'ConfirmMinigame'; taskId: string }
  // Duels. SubmitDuelTip/SubmitReaction/SubmitSnowball skip the version check (like SubmitAnswer).
  /** Spectator (own seat) or host (any spectator); tipSeat null clears. MinigameIntro or Tipping. */
  | { type: 'SubmitDuelTip'; taskId: string; seat: number; tipSeat: number | null }
  /** Host: starts the next round (locks tips). TableDuel: once, from Tipping. */
  | { type: 'StartDuelRound'; taskId: string }
  /** Duelist (own seat) or host; round = PlayerDuelView/DuelBlock.round. falseStart → reactionMs ignored. */
  | { type: 'SubmitReaction'; taskId: string; round: number; seat: number; reactionMs: number | null; falseStart: boolean }
  /** Duelist (own seat) or host via protected hand-over. */
  | { type: 'SubmitSnowball'; taskId: string; round: number; seat: number; peek: SnowballSpot; throw: SnowballSpot }
  /** Host: abort the open Reaction/Snowball round and start a new one immediately. */
  | { type: 'ReplayDuelRound'; taskId: string }
  /** Host: TableDuel winner, null = „Unentschieden“. */
  | { type: 'DecideTableDuel'; taskId: string; winnerSeat: number | null }
  // Skill duels (skip the version check). attemptPoints: one value 0..100 per finished attempt, score = sum.
  /** Duelist (own seat) or host: live score after an attempt (public, display only). Errors can be ignored. */
  | { type: 'SubmitSkillProgress'; taskId: string; round: number; seat: number; score: number; attemptPoints: number[] }
  /** Duelist (own seat, once per round) or host (may replace; empty attemptPoints = manual total). */
  | { type: 'SubmitSkillResult'; taskId: string; round: number; seat: number; score: number; attemptPoints: number[] }
  /** Host: replace the undecided duel by another duel format („Anderes Duell“). Pairing and tips stay. */
  | { type: 'SwapDuel'; taskId: string; kind: DuelFormat }
  | { type: 'ConfirmGift'; giftId: string }
  | { type: 'UndoGift'; giftId: string }
  | { type: 'FinishGifting' }
  | { type: 'Continue' }
  | { type: 'Pause' }
  | { type: 'Resume' }

export interface CommandEnvelope {
  commandId: string
  expectedVersion: number
  command: GameCommand
}

export interface CommandResult {
  accepted: boolean
  error: string | null
  message: string | null
  version: number
}

/** Errors that are not shown to people: the fresh view arrives by itself. */
export const SILENT_ERRORS = new Set(['StaleVersion'])

/** Duel-specific errors: `WrongRound` (input for a round that is no longer open), `AlreadySubmitted` (different input for a locked round). */
export const DUEL_ERRORS = new Set(['WrongRound', 'AlreadySubmitted'])

export function newCommandId(): string {
  const c: Crypto = globalThis.crypto
  if (typeof c.randomUUID === 'function' && globalThis.isSecureContext !== false) return c.randomUUID()
  // Fallback for older Safari over plain http (randomUUID needs a secure context).
  const b = new Uint8Array(16)
  c.getRandomValues(b)
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
