/**
 * Commands the clients send to the server (mirrors MerryRoll.Domain/Commands.cs).
 * The server decides everything; these are intents only.
 */
import type { Figure } from '../types/views'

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
