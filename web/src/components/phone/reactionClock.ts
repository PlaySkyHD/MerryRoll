/**
 * Local timing of the reaction duel on a duelist's phone (CO-06), as a pure state machine
 * with an injected clock (all times are `performance.now()` milliseconds). No Vue, no DOM:
 * the component feeds views, timer ticks, the GO frame and taps.
 *
 * Rules:
 * - The wait starts when this page session receives a *new* round number while visible:
 *   GO is due `goDelayMs` later. The server only compares the reported milliseconds.
 * - A round that was already open when the page first saw the duel (reload, reconnect) or
 *   that arrived while the page was hidden is stale: no wait, the host can replay the round.
 * - Going to the background during wait/GO makes the round stale (timers are unreliable there).
 * - A pause (round open but no input allowed) interrupts the wait; after resume the same
 *   round starts a fresh wait.
 * - A tap before GO is a false start. Exactly one submission per round.
 */

export interface ReactionRound {
  taskId: string
  round: number
  roundOpen: boolean
  /** The server accepts an input from this seat now. */
  canSubmit: boolean
  goDelayMs: number | null
  /** Own locked-in input for `round` as confirmed by the server, else null. */
  submitted: { falseStart: boolean; reactionMs: number | null } | null
}

export type ReactionScreen =
  | { kind: 'idle' }
  | { kind: 'stale'; round: number }
  | { kind: 'wait'; round: number; goAt: number }
  | { kind: 'go'; round: number; goAt: number; shownAt: number | null }
  | { kind: 'sent'; round: number; falseStart: boolean; reactionMs: number | null }

export interface ReactionInput {
  round: number
  falseStart: boolean
  reactionMs: number | null
}

export class ReactionClock {
  screen: ReactionScreen = { kind: 'idle' }
  /** Last round number seen in this page session for this duel; null = nothing seen (fresh load/reconnect). */
  private seen: { taskId: string; round: number } | null = null

  /** Feeds a new view. `visible` = page visible when the view arrived. */
  update(v: ReactionRound, now: number, visible = true): void {
    const prev = this.seen
    const sameDuel = prev !== null && prev.taskId === v.taskId
    this.seen = { taskId: v.taskId, round: v.round }
    if (prev !== null && !sameDuel) this.screen = { kind: 'idle' }

    if (!v.roundOpen) {
      this.screen = { kind: 'idle' }
      return
    }
    if (v.submitted) {
      const s = this.screen
      // Keep the locally measured value (identical to the server's) – only adopt it if we have none.
      if (s.kind !== 'sent' || s.round !== v.round)
        this.screen = { kind: 'sent', round: v.round, falseStart: v.submitted.falseStart, reactionMs: v.submitted.reactionMs }
      return
    }
    if (!v.canSubmit) {
      // Paused while the round is open: drop the wait; after resume the round counts as new again.
      const s = this.screen
      if ((s.kind === 'wait' || s.kind === 'go') && s.round === v.round) this.seen = { taskId: v.taskId, round: v.round - 1 }
      else if (s.kind === 'idle' && sameDuel && prev.round < v.round) this.seen = prev
      this.screen = { kind: 'idle' }
      return
    }
    const s = this.screen
    if (s.kind !== 'idle' && s.round === v.round) return // same round pushed again: keep going
    const fresh = sameDuel && prev.round < v.round && visible && v.goDelayMs !== null
    this.screen = fresh ? { kind: 'wait', round: v.round, goAt: now + v.goDelayMs! } : { kind: 'stale', round: v.round }
  }

  /** Milliseconds until GO is due, or null if no wait runs. */
  msUntilGo(now: number): number | null {
    return this.screen.kind === 'wait' ? Math.max(0, this.screen.goAt - now) : null
  }

  /** Timer fired: switch to GO when due. Returns true if the screen changed. */
  tick(now: number): boolean {
    const s = this.screen
    if (s.kind !== 'wait' || now < s.goAt) return false
    this.screen = { kind: 'go', round: s.round, goAt: s.goAt, shownAt: null }
    return true
  }

  /** The GO screen was painted at `at`: measurement starts here. */
  goShown(at: number): void {
    const s = this.screen
    if (s.kind === 'go' && s.shownAt === null) this.screen = { ...s, shownAt: Math.max(at, s.goAt) }
  }

  /** A touch anywhere. Returns the input to send (once per round), else null. */
  tap(now: number): ReactionInput | null {
    this.tick(now)
    const s = this.screen
    if (s.kind === 'wait') {
      this.screen = { kind: 'sent', round: s.round, falseStart: true, reactionMs: null }
      return { round: s.round, falseStart: true, reactionMs: null }
    }
    if (s.kind === 'go') {
      const reactionMs = Math.max(0, Math.round(now - (s.shownAt ?? s.goAt)))
      this.screen = { kind: 'sent', round: s.round, falseStart: false, reactionMs }
      return { round: s.round, falseStart: false, reactionMs }
    }
    return null
  }

  /** Page went to the background: a running wait or GO is no longer fair. */
  hidden(): void {
    const s = this.screen
    if (s.kind === 'wait' || s.kind === 'go') this.screen = { kind: 'stale', round: s.round }
  }

  /** Connection lost: the next open round we see may be late, so forget what we saw. */
  reset(): void {
    this.seen = null
  }
}
