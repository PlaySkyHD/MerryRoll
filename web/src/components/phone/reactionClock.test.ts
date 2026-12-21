import { describe, expect, it } from 'vitest'
import { ReactionClock, type ReactionRound } from './reactionClock'

const round = (n: number, extra: Partial<ReactionRound> = {}): ReactionRound => ({
  taskId: 'mg4',
  round: n,
  roundOpen: true,
  canSubmit: true,
  goDelayMs: 3000,
  submitted: null,
  ...extra,
})
const between = (n: number): ReactionRound => round(n, { roundOpen: false, canSubmit: false, goDelayMs: null })

/** A clock that has already seen the duel before its first round (fresh page session). */
function primed(): ReactionClock {
  const c = new ReactionClock()
  c.update(between(0), 0)
  return c
}

describe('ReactionClock', () => {
  it('waits goDelayMs from receiving a fresh round, then shows GO', () => {
    const c = primed()
    c.update(round(1), 1000)
    expect(c.screen).toEqual({ kind: 'wait', round: 1, goAt: 4000 })
    expect(c.msUntilGo(1000)).toBe(3000)
    expect(c.tick(3999)).toBe(false)
    expect(c.screen.kind).toBe('wait')
    expect(c.tick(4000)).toBe(true)
    expect(c.screen).toEqual({ kind: 'go', round: 1, goAt: 4000, shownAt: null })
  })

  it('measures from the own GO frame to the tap', () => {
    const c = primed()
    c.update(round(1), 0)
    c.tick(3000)
    c.goShown(3016)
    expect(c.tap(3328)).toEqual({ round: 1, falseStart: false, reactionMs: 312 })
    expect(c.screen).toEqual({ kind: 'sent', round: 1, falseStart: false, reactionMs: 312 })
  })

  it('falls back to the GO time if the frame was not reported yet', () => {
    const c = primed()
    c.update(round(1), 0)
    c.tick(3000)
    expect(c.tap(3250.6)).toEqual({ round: 1, falseStart: false, reactionMs: 251 })
  })

  it('reports GO when the tap comes after the due time but before the timer fired', () => {
    const c = primed()
    c.update(round(1), 0)
    expect(c.tap(3200)).toEqual({ round: 1, falseStart: false, reactionMs: 200 })
  })

  it('a tap before GO is a false start, sent once', () => {
    const c = primed()
    c.update(round(1), 0)
    expect(c.tap(1500)).toEqual({ round: 1, falseStart: true, reactionMs: null })
    expect(c.screen).toEqual({ kind: 'sent', round: 1, falseStart: true, reactionMs: null })
    expect(c.tap(3500)).toBeNull()
    expect(c.tick(5000)).toBe(false)
  })

  it('sends only once per round', () => {
    const c = primed()
    c.update(round(1), 0)
    c.tick(3000)
    expect(c.tap(3300)).not.toBeNull()
    expect(c.tap(3400)).toBeNull()
  })

  it('does not start a stale wait for a round already open when the page first sees it', () => {
    const c = new ReactionClock()
    c.update(round(2), 0)
    expect(c.screen).toEqual({ kind: 'stale', round: 2 })
    expect(c.tap(4000)).toBeNull()
    // The host replays: a new round number is fresh.
    c.update(round(3), 5000)
    expect(c.screen).toEqual({ kind: 'wait', round: 3, goAt: 8000 })
  })

  it('treats a round as stale after a reconnect reset', () => {
    const c = primed()
    c.reset()
    c.update(round(1), 0)
    expect(c.screen.kind).toBe('stale')
  })

  it('a round that arrived while hidden is stale', () => {
    const c = primed()
    c.update(round(1), 0, false)
    expect(c.screen.kind).toBe('stale')
  })

  it('going to the background during the wait or GO makes the round stale', () => {
    const c = primed()
    c.update(round(1), 0)
    c.hidden()
    expect(c.screen).toEqual({ kind: 'stale', round: 1 })
    c.update(round(1), 4000)
    expect(c.screen.kind).toBe('stale')

    const d = primed()
    d.update(round(1), 0)
    d.tick(3000)
    d.hidden()
    expect(d.screen.kind).toBe('stale')
    expect(d.tap(3300)).toBeNull()
  })

  it('a new round number restarts the wait and drops the old one', () => {
    const c = primed()
    c.update(round(1), 0)
    c.update(round(2, { goDelayMs: 2000 }), 1000)
    expect(c.screen).toEqual({ kind: 'wait', round: 2, goAt: 3000 })
  })

  it('keeps the running wait when the same round view is pushed again', () => {
    const c = primed()
    c.update(round(1), 0)
    c.update(round(1), 1500)
    expect(c.screen).toEqual({ kind: 'wait', round: 1, goAt: 3000 })
  })

  it('shows the server-confirmed submission (also after a reload)', () => {
    const c = new ReactionClock()
    c.update(round(1, { canSubmit: false, submitted: { falseStart: false, reactionMs: 287 } }), 0)
    expect(c.screen).toEqual({ kind: 'sent', round: 1, falseStart: false, reactionMs: 287 })
  })

  it('is idle between rounds and in the reveal', () => {
    const c = primed()
    c.update(round(1), 0)
    c.update(between(1), 2000)
    expect(c.screen).toEqual({ kind: 'idle' })
    expect(c.msUntilGo(2000)).toBeNull()
  })

  it('a pause interrupts the wait; resume restarts it fresh', () => {
    const c = primed()
    c.update(round(1), 0)
    c.update(round(1, { canSubmit: false }), 1000) // phase Paused: round still open, no input allowed
    expect(c.screen).toEqual({ kind: 'idle' })
    c.update(round(1), 10_000)
    expect(c.screen).toEqual({ kind: 'wait', round: 1, goAt: 13_000 })
  })

  it('forgets everything on a new duel', () => {
    const c = primed()
    c.update(round(1), 0)
    c.update({ ...round(1), taskId: 'mg10' }, 100)
    expect(c.screen.kind).toBe('stale')
  })
})
