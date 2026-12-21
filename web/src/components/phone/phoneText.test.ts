import { describe, expect, it } from 'vitest'
import type { DuelRound, Phase, PlayerDuelView } from '../../types/views'
import {
  describeSubmission,
  duelHeader,
  duelRevealText,
  duelRoundText,
  duelScore,
  formatNumber,
  normalizeCode,
  normalizeEstimate,
  spotLabel,
  waitingStatus,
} from './phoneText'

const names = ['Papa', 'Mama', 'Lena', 'Tim', 'Oma']
const view = (phase: Phase, activeSeat: number | null = null, seat = 0) => ({
  phase,
  previousPhase: null,
  activeSeat,
  seat,
  seatNames: names,
})

describe('waitingStatus', () => {
  it('names the active person during turns', () => {
    expect(waitingStatus(view('AwaitRoll', 1))).toEqual({ title: 'Mama ist dran', detail: 'Schau aufs iPad.' })
    expect(waitingStatus(view('ResolveField', 2)).title).toBe('Lena ist dran')
  })

  it('addresses the own seat directly', () => {
    expect(waitingStatus(view('AwaitRoll', 3, 3)).title).toBe('Du bist dran!')
    expect(waitingStatus(view('ResolveField', 3, 3)).title).toBe('Dein Feld')
  })

  it('has a calm text for every phase', () => {
    const phases: Phase[] = [
      'Lobby',
      'AwaitRoll',
      'ResolveField',
      'MinigameIntro',
      'GroupInput',
      'GroupReveal',
      'GiftOpening',
      'MissionReveal',
      'FinalQuiz',
      'Finished',
      'Paused',
    ]
    for (const p of phases) {
      const s = waitingStatus(view(p))
      expect(s.title.length, p).toBeGreaterThan(0)
    }
    expect(waitingStatus(view('GiftOpening')).title).toBe('Bescherung läuft')
    expect(waitingStatus(view('Paused')).title).toBe('Pause')
    expect(waitingStatus(view('Finished')).title).toBe('Siegerehrung')
    expect(waitingStatus({ ...view('GroupInput'), minigameFormat: 'WouldRather' }).title).toBe('Abstimmung auf Papier')
    expect(waitingStatus({ ...view('GroupInput'), minigameFormat: 'Pantomime' }).title).toBe('Pantomime läuft')
    expect(waitingStatus({ ...view('GroupInput'), minigameFormat: 'SnowballDuel' }).title).toBe('Duell!')
  })

  it('falls back gracefully without an active seat', () => {
    expect(waitingStatus(view('AwaitRoll', null)).title).toBe('Es wird gewürfelt')
  })
})

describe('normalizeEstimate', () => {
  it.each([
    ['1440', '1440'],
    ['1.440', '1440'],
    ['1 440', '1440'],
    ['1 440', '1440'],
    ["1'440", '1440'],
    ['  42 ', '42'],
    ['007', '7'],
    ['-5', '-5'],
    ['1.000.000', '1000000'],
  ])('%s → %s', (raw, expected) => {
    expect(normalizeEstimate(raw)).toBe(expected)
  })

  it.each(['', '   ', 'abc', '1,5', '12a', '--1', '1e3', '9999999999999999'])('rejects %j', (raw) => {
    expect(normalizeEstimate(raw)).toBeNull()
  })
})

describe('formatting', () => {
  it('formats numbers the German way', () => {
    expect(formatNumber('1440')).toBe('1.440')
    expect(formatNumber('7')).toBe('7')
  })

  it('describes the own submission by input kind', () => {
    expect(describeSubmission('Number', '1440', names, null)).toBe('1.440')
    expect(describeSubmission('Seat', '1', names, null)).toBe('Mama')
    expect(describeSubmission('Choice', '2', names, ['A', 'B', 'C'])).toBe('C')
  })

  it('normalises join codes', () => {
    expect(normalizeCode(' abc-12 3xyz')).toBe('ABC123')
  })
})

// Papa (0) vs Mama (1); Lena (2) watches.
function duel(extra: Partial<PlayerDuelView> = {}): PlayerDuelView {
  return {
    taskId: 'mg2',
    format: 'SnowballDuel',
    seats: [0, 1],
    role: 'Duelist',
    opponentSeat: 1,
    stage: 'Tipping',
    round: 0,
    roundOpen: false,
    tipsLocked: false,
    canTip: false,
    myTip: null,
    canSubmit: false,
    goDelayMs: null,
    mySubmission: null,
    roundWins: [0, 0],
    rounds: [],
    outcome: null,
    winnerSeat: null,
    figures: ['santa', 'elf'],
    opponentSubmitted: false,
    card: null,
    doubled: false,
    myAward: null,
    ...extra,
  }
}
const spectator = (extra: Partial<PlayerDuelView> = {}) => duel({ role: 'Spectator', opponentSeat: null, ...extra })

describe('duel texts', () => {
  it('asks spectators for a tip and shows the locked tip', () => {
    const open = duelHeader(spectator({ canTip: true }), names)
    expect(open.title).toBe('Wer gewinnt das Duell?')
    expect(open.detail).toContain('Papa gegen Mama')
    expect(open.detail).toContain('1 Stern')
    expect(duelHeader(spectator({ canTip: true, doubled: true }), names).detail).toContain('2 Sterne')
    expect(duelHeader(spectator({ canTip: true, doubled: true }), names).kicker).toContain('doppelte Sterne')
    const locked = duelHeader(spectator({ tipsLocked: true, myTip: 1, stage: 'RoundOpen' }), names)
    expect(locked.title).toBe('Dein Tipp: Mama')
    expect(locked.detail).toContain('Tipps sind gesperrt')
    expect(duelHeader(spectator({ tipsLocked: true }), names).title).toBe('Kein Tipp abgegeben')
  })

  it('tells duelists who they face', () => {
    expect(duelHeader(duel(), names).title).toBe('Du bist im Duell gegen Mama')
    expect(duelHeader(duel({ format: 'SnowballDuel' }), names).kicker).toBe('Schneeballduell hinter dem Fass')
    expect(duelHeader(duel({ format: 'TableDuel' }), names).detail).toBe('Spielt es am Tisch aus – das iPad entscheidet.')
    expect(duelHeader(duel({ format: 'ReactionDuel' }), names).detail).toContain('JETZT!')
  })

  it('shows the reaction score', () => {
    expect(duelScore(duel({ format: 'ReactionDuel', roundWins: [1, 0] }), names)).toBe('Papa 1 : 0 Mama')
    expect(duelScore(duel(), names)).toBeNull()
  })

  const snow = (a: [string, string, boolean], b: [string, string, boolean], winnerSeat: number | null): DuelRound => ({
    round: 1,
    outcome: winnerSeat === null ? 'NoWinner' : 'Win',
    winnerSeat,
    entries: [
      { seat: 0, reactionMs: null, falseStart: false, peek: a[0] as 'Left', throw: a[1] as 'Left', hitOpponent: a[2] },
      { seat: 1, reactionMs: null, falseStart: false, peek: b[0] as 'Left', throw: b[1] as 'Left', hitOpponent: b[2] },
    ],
  })

  it('describes snowball rounds per perspective', () => {
    const hit = snow(['Left', 'Top', true], ['Top', 'Right', false], 0)
    expect(duelRoundText(hit, 'SnowballDuel', 0, names).title).toBe('Treffer! Du hast Mama erwischt.')
    expect(duelRoundText(hit, 'SnowballDuel', 1, names).title).toBe('Papa hat dich getroffen!')
    expect(duelRoundText(hit, 'SnowballDuel', 2, names).title).toBe('Papa trifft Mama!')
    expect(duelRoundText(hit, 'SnowballDuel', 0, names).detail).toBe('Du: raus Links, Wurf Oben · Mama: raus Oben, Wurf Rechts')
    expect(duelRoundText(snow(['Left', 'Top', true], ['Top', 'Left', true], null), 'SnowballDuel', 0, names).title).toBe(
      'Beide getroffen – nochmal!',
    )
    expect(duelRoundText(snow(['Left', 'Left', false], ['Top', 'Top', false], null), 'SnowballDuel', 2, names).title).toBe(
      'Beide daneben – nochmal!',
    )
    expect(duelRoundText({ round: 2, outcome: 'Aborted', winnerSeat: null, entries: [] }, 'SnowballDuel', 0, names).title).toBe(
      'Runde abgebrochen',
    )
    expect(spotLabel('Top')).toBe('Oben')
  })

  it('describes reaction rounds', () => {
    const r = (a: number | null, b: number | null, winnerSeat: number | null): DuelRound => ({
      round: 1,
      outcome: winnerSeat === null ? 'NoWinner' : 'Win',
      winnerSeat,
      entries: [
        { seat: 0, reactionMs: a, falseStart: a === null, peek: null, throw: null, hitOpponent: false },
        { seat: 1, reactionMs: b, falseStart: b === null, peek: null, throw: null, hitOpponent: false },
      ],
    })
    expect(duelRoundText(r(312, null, 0), 'ReactionDuel', 0, names)).toEqual({ title: 'Runde an dich!', detail: 'Du: 312 ms · Mama: zu früh' })
    expect(duelRoundText(r(312, 290, 1), 'ReactionDuel', 2, names).title).toBe('Runde an Mama')
    expect(duelRoundText(r(null, null, null), 'ReactionDuel', 0, names).title).toBe('Beide zu früh – nochmal!')
    expect(duelRoundText(r(300, 300, null), 'ReactionDuel', 0, names).title).toBe('Gleich schnell – nochmal!')
  })

  it('reveals winner, own stars and the tip result', () => {
    const won = duel({ stage: 'Decided', outcome: 'Winner', winnerSeat: 0, myAward: 2 })
    expect(duelRevealText(won, 0, names)).toEqual({ title: 'Du hast das Duell gewonnen!', award: '+2 ★ für dich', tip: null })
    expect(duelRevealText({ ...won, myAward: 0 }, 1, names).title).toBe('Papa gewinnt das Duell!')
    expect(duelRevealText({ ...won, myAward: 0 }, 1, names).award).toBe('Diesmal kein Stern für dich')
    const right = spectator({ stage: 'Decided', outcome: 'Winner', winnerSeat: 0, myTip: 0, myAward: 1 })
    expect(duelRevealText(right, 2, names)).toEqual({
      title: 'Papa gewinnt das Duell!',
      award: '+1 ★ für dich',
      tip: 'Dein Tipp auf Papa war richtig!',
    })
    expect(duelRevealText({ ...right, myTip: 1, myAward: 0 }, 2, names).tip).toBe('Dein Tipp auf Mama lag daneben.')
    expect(duelRevealText({ ...right, myTip: null, myAward: 0 }, 2, names).tip).toBe('Du hattest nicht getippt.')
    const draw = spectator({ stage: 'Decided', outcome: 'Draw', myTip: 1, myAward: 0 })
    expect(duelRevealText(draw, 2, names).title).toBe('Unentschieden!')
    expect(duelRevealText(draw, 2, names).tip).toContain('kein Tipp zählt')
    const cancelled = duelRevealText(spectator({ stage: 'Decided', outcome: 'Cancelled', myTip: 1, myAward: 0 }), 2, names)
    expect(cancelled).toEqual({ title: 'Duell ohne Wertung beendet', award: null, tip: null })
  })
})
