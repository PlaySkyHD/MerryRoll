import { describe, expect, it } from 'vitest'
import type { DuelBlock, DuelEntry, DuelRound, SkillDuel } from '../../types/views'
import {
  correctTipSeats,
  duelHeadline,
  duelStatusText,
  lastPlayedRound,
  leadText,
  measureReaction,
  phonelessDuelists,
  raceShares,
  reactionBars,
  reactionNeedsIpad,
  reactionText,
  roundsLeftText,
  roundText,
  scoreText,
  snowballSounds,
  snowballThrows,
  snowballVerdict,
  spotPoint,
  tipText,
  REACTION_MAX_MS,
} from './duel'

const NAMES = ['Papa', 'Mama', 'Nic', 'Bruder', 'Schwester']
const players = (connected: number[] = []) => ({
  players: NAMES.map((name, seat) => ({
    seat,
    name,
    figure: 'santa' as const,
    position: 0,
    stars: 0,
    giftsOpened: 0,
    giftsTotal: 5,
    connected: connected.includes(seat),
  })),
})
const v = players()

function duel(extra: Partial<DuelBlock> = {}): DuelBlock {
  return {
    seats: [0, 1],
    stage: 'Tipping',
    tips: [
      { seat: 2, tipSeat: null },
      { seat: 3, tipSeat: null },
      { seat: 4, tipSeat: null },
    ],
    tipsLocked: false,
    round: 0,
    submitted: [false, false],
    goDelayMs: null,
    roundWins: [0, 0],
    winsNeeded: null,
    roundLimit: null,
    noWinnerRounds: 0,
    rounds: [],
    card: null,
    outcome: null,
    winnerSeat: null,
    ...extra,
  }
}

const entry = (seat: number, e: Partial<DuelEntry>): DuelEntry => ({
  seat,
  reactionMs: null,
  falseStart: false,
  peek: null,
  throw: null,
  hitOpponent: false,
  ...e,
})
const round = (n: number, outcome: DuelRound['outcome'], winnerSeat: number | null, entries: DuelEntry[]): DuelRound => ({
  round: n,
  outcome,
  winnerSeat,
  entries,
})

describe('fallback needed', () => {
  it('lists duelists without a connected phone', () => {
    expect(phonelessDuelists(players([0, 1]), duel())).toEqual([])
    expect(phonelessDuelists(players([1, 2]), duel())).toEqual([0])
    expect(phonelessDuelists(players(), duel({ seats: [3, 4] }))).toEqual([3, 4])
  })
  it('splits the iPad for the reaction duel as soon as one phone is missing', () => {
    expect(reactionNeedsIpad(players([0, 1]), duel())).toBe(false)
    expect(reactionNeedsIpad(players([0]), duel())).toBe(true)
    expect(reactionNeedsIpad(players(), duel())).toBe(true)
  })
})

describe('tips', () => {
  it('tells who tipped on whom (TU-11)', () => {
    expect(tipText(v, { seat: 3, tipSeat: 0 })).toBe('Bruder tippt auf Papa')
    expect(tipText(v, { seat: 2, tipSeat: null })).toBe('Nic hat noch nicht getippt')
  })
  it('counts right tips only for a won duel', () => {
    const tips = [
      { seat: 2, tipSeat: 0 },
      { seat: 3, tipSeat: 1 },
      { seat: 4, tipSeat: 0 },
    ]
    expect(correctTipSeats(duel({ tips, outcome: 'Winner', winnerSeat: 0 }))).toEqual([2, 4])
    expect(correctTipSeats(duel({ tips, outcome: 'Draw', winnerSeat: null }))).toEqual([])
    expect(correctTipSeats(duel({ tips, outcome: 'Cancelled', winnerSeat: null }))).toEqual([])
  })
})

describe('reaction measurement on the split iPad', () => {
  it('measures from the own „JETZT!“ to the tap', () => {
    expect(measureReaction(1000, 1312.4)).toEqual({ falseStart: false, reactionMs: 312 })
    expect(measureReaction(1000, 1000)).toEqual({ falseStart: false, reactionMs: 0 })
  })
  it('treats a tap before „JETZT!“ as a false start', () => {
    expect(measureReaction(null, 500)).toEqual({ falseStart: true, reactionMs: null })
    expect(measureReaction(1000, 999)).toEqual({ falseStart: true, reactionMs: null })
  })
  it('caps very late taps at the server limit', () => {
    expect(measureReaction(0, 999_999).reactionMs).toBe(REACTION_MAX_MS)
  })
})

describe('round history', () => {
  it('formats reaction rounds with times, false starts and winner', () => {
    const r = round(1, 'Win', 0, [entry(0, { reactionMs: 312 }), entry(1, { falseStart: true })])
    expect(reactionText(r.entries[1]!)).toBe('Fehlstart')
    expect(roundText(v, 'ReactionDuel', [0, 1], r)).toBe('Papa 312 ms, Mama Fehlstart – Papa gewinnt die Runde.')
    expect(
      roundText(v, 'ReactionDuel', [0, 1], round(2, 'NoWinner', null, [entry(0, { falseStart: true }), entry(1, { falseStart: true })])),
    ).toBe('Papa Fehlstart, Mama Fehlstart – beide zu früh, kein Rundensieg.')
    expect(
      roundText(v, 'ReactionDuel', [0, 1], round(3, 'NoWinner', null, [entry(0, { reactionMs: 300 }), entry(1, { reactionMs: 300 })])),
    ).toBe('Papa 300 ms, Mama 300 ms – gleich schnell, kein Rundensieg.')
  })
  it('formats snowball rounds without hiding anything after the resolution (MG-16)', () => {
    const r = round(1, 'Win', 0, [
      entry(0, { peek: 'Left', throw: 'Top', hitOpponent: true }),
      entry(1, { peek: 'Top', throw: 'Right', hitOpponent: false }),
    ])
    expect(roundText(v, 'SnowballDuel', [0, 1], r)).toBe(
      'Papa kommt Links raus und wirft auf Oben, Mama kommt Oben raus und wirft auf Rechts – Papa trifft!',
    )
    const both = round(2, 'NoWinner', null, [entry(0, { hitOpponent: true }), entry(1, { hitOpponent: true })])
    const none = round(3, 'NoWinner', null, [entry(0, {}), entry(1, {})])
    expect(snowballVerdict(v, both)).toBe('Beide getroffen!')
    expect(snowballVerdict(v, none)).toBe('Beide daneben!')
  })
  it('mentions restarted rounds and skips them as „last round“', () => {
    const aborted = round(2, 'Aborted', null, [])
    expect(roundText(v, 'SnowballDuel', [0, 1], aborted)).toBe('Runde 2 wurde neu gestartet.')
    const first = round(1, 'NoWinner', null, [entry(0, {}), entry(1, {})])
    expect(lastPlayedRound(duel({ rounds: [first, aborted] }))).toBe(first)
    expect(lastPlayedRound(duel())).toBeNull()
  })
  it('shows score, rounds left and status', () => {
    expect(scoreText(duel({ roundWins: [1, 0] }))).toBe('1 : 0')
    expect(roundsLeftText(duel({ roundLimit: 5, noWinnerRounds: 2 }))).toBe('Noch 3 Runden bis zum Unentschieden')
    expect(roundsLeftText(duel({ roundLimit: 5, noWinnerRounds: 4 }))).toBe('Letzte Runde vor dem Unentschieden')
    expect(roundsLeftText(duel())).toBeNull()
    // Only who has chosen, never what (TU-13).
    expect(duelStatusText(v, 'SnowballDuel', duel({ stage: 'RoundOpen', submitted: [false, true] }))).toBe('Mama hat gewählt.')
    expect(duelStatusText(v, 'ReactionDuel', duel({ stage: 'RoundOpen', submitted: [true, true] }))).toBe('Papa und Mama haben getippt.')
  })
  it('headlines winner, draw and escape hatch', () => {
    expect(duelHeadline(v, { outcome: 'Winner', winnerSeat: 1 })).toBe('Mama gewinnt das Duell!')
    expect(duelHeadline(v, { outcome: 'Draw', winnerSeat: null })).toBe('Unentschieden!')
    expect(duelHeadline(v, { outcome: 'Cancelled', winnerSeat: null })).toBe('Duell ohne Wertung beendet.')
  })
})

describe('snowball scene', () => {
  it('mirrors the right barrel: „Links“ is always the outer side', () => {
    expect(spotPoint(0, 'Left').x).toBeLessThan(spotPoint(0, 'Right').x)
    expect(spotPoint(1, 'Left').x).toBeGreaterThan(spotPoint(1, 'Right').x)
    expect(spotPoint(1, 'Top').y).toBeLessThan(spotPoint(1, 'Left').y)
  })
  it('throws land on the opponent spot named by the throw', () => {
    const r = round(1, 'Win', 0, [
      entry(0, { peek: 'Left', throw: 'Top', hitOpponent: true }),
      entry(1, { peek: 'Top', throw: 'Right', hitOpponent: false }),
    ])
    const [a, b] = snowballThrows([0, 1], r)
    expect(a).toMatchObject({ side: 0, seat: 0, from: spotPoint(0, 'Left'), to: spotPoint(1, 'Top'), hit: true })
    expect(b).toMatchObject({ side: 1, seat: 1, from: spotPoint(1, 'Top'), to: spotPoint(0, 'Right'), hit: false })
    // A hit lands exactly where the opponent popped out.
    expect(a!.to).toEqual(b!.from)
  })
  it('sounds a hit or a miss only for resolved rounds, at the impact', () => {
    const hit = round(1, 'Win', 0, [entry(0, { hitOpponent: true }), entry(1, {})])
    const miss = round(1, 'NoWinner', null, [entry(0, {}), entry(1, {})])
    expect(snowballSounds(hit, true)).toEqual([{ sound: 'fieldSnow', at: 1.4 }])
    expect(snowballSounds(miss, false)).toEqual([{ sound: 'hop', at: 0 }])
    expect(snowballSounds(round(2, 'Aborted', null, []), true)).toEqual([])
  })
})

describe('reaction comparison bars', () => {
  it('scales both times to the slower one, a false start has no bar', () => {
    const r = round(1, 'Win', 0, [entry(0, { reactionMs: 300 }), entry(1, { reactionMs: 600 })])
    expect(reactionBars([0, 1], r)).toEqual([
      { seat: 0, text: '300 ms', share: 0.5, win: true },
      { seat: 1, text: '600 ms', share: 1, win: false },
    ])
    const early = round(2, 'Win', 1, [entry(0, { falseStart: true }), entry(1, { reactionMs: 250 })])
    expect(reactionBars([0, 1], early).map((b) => b.share)).toEqual([null, 1])
  })
  it('keeps very short bars visible', () => {
    const r = round(1, 'Win', 0, [entry(0, { reactionMs: 0 }), entry(1, { reactionMs: 60_000 })])
    expect(reactionBars([0, 1], r)[0]!.share).toBeGreaterThan(0)
  })
})

describe('skill duel race', () => {
  const skill = (a: number, b: number, extra: Partial<SkillDuel> = {}): SkillDuel => ({
    game: 'baublePong',
    seed: 1,
    attempts: 6,
    lanes: [
      { seat: 0, score: a, attemptPoints: a ? [a] : [], finished: false },
      { seat: 1, score: b, attemptPoints: b ? [b] : [], finished: false },
    ],
    ...extra,
  })
  it('fills the bars against a fixed scale, so both can grow', () => {
    expect(raceShares(skill(0, 0))).toEqual([0, 0])
    expect(raceShares(skill(3, 6))).toEqual([0.5, 1])
    // More than expected (host-entered totals): the leader fills the bar.
    expect(raceShares(skill(24, 12))).toEqual([1, 0.5])
  })
  it('names the leader', () => {
    expect(leadText(v, skill(0, 0))).toBe('Gleich geht’s los!')
    expect(leadText(v, skill(2, 2))).toBe('Gleichstand!')
    expect(leadText(v, skill(3, 2))).toBe('Papa führt mit 1 Punkt')
    expect(leadText(v, skill(1, 4))).toBe('Mama führt mit 3 Punkten')
  })
  it('states the final lead once both are done', () => {
    const s = skill(18, 13)
    s.lanes.forEach((l) => (l.finished = true))
    expect(leadText(v, s)).toBe('Papa: 5 Punkte Vorsprung')
  })
  it('counts a finished 0 as played', () => {
    const s = skill(0, 0)
    s.lanes[0]!.finished = true
    expect(leadText(v, s)).toBe('Gleichstand!')
  })
})
