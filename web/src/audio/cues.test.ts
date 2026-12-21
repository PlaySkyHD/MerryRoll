import { describe, expect, it } from 'vitest'
import type { BoardView, DuelBlock, FieldKind, MinigameBlock, Phase, PlayerDuelView, PlayerView } from '../types/views'
import { boardCues, countdownCue, phoneCues, ROLL_TIMING_3D, ROLL_TIMING_SHORT, type Cue } from './cues'

const NAMES = ['Papa', 'Mama', 'Nic', 'Bruder', 'Schwester']
const FIGS = ['santa', 'elf', 'reindeer', 'snowman', 'gingerbread'] as const

function view(phase: Phase, extra: Partial<BoardView> = {}): BoardView {
  return {
    sessionId: 's',
    sessionKind: 'Main',
    version: 10,
    phase,
    previousPhase: null,
    stage: 1,
    stageCount: 5,
    round: 1,
    turnId: 's1-r1-p0',
    activeSeat: 0,
    players: NAMES.map((name, seat) => ({
      seat,
      name,
      figure: FIGS[seat]!,
      position: 0,
      stars: 0,
      giftsOpened: 0,
      giftsTotal: 5,
      connected: false,
    })),
    fields: Array.from({ length: 24 }, (_, index) => ({ index, kind: 'Star' as FieldKind })),
    lastRoll: null,
    fieldCard: null,
    lightsLit: 0,
    snowstormActive: false,
    minigame: null,
    gifts: null,
    missionsEnabled: false,
    results: null,
    joinCode: 'ABC123',
    ...extra,
  }
}

/** `next` = `prev` with a higher version plus overrides. */
function after(prev: BoardView, extra: Partial<BoardView>): BoardView {
  return { ...prev, version: prev.version + 1, ...extra }
}

function minigame(extra: Partial<MinigameBlock> = {}): MinigameBlock {
  return {
    taskId: 'mg1',
    number: 1,
    format: 'Estimate',
    question: 'Wie viele?',
    options: null,
    performerSeat: null,
    submitted: [false, false, false, false, false],
    timer: null,
    doubled: false,
    paperVotes: false,
    reveal: null,
    duel: null,
    ...extra,
  }
}

const sounds = (cues: Cue[]) => cues.map((c) => c.sound)

function rolled(kind: FieldKind, value = 3, extra: Partial<BoardView> = {}): [BoardView, BoardView] {
  const prev = view('AwaitRoll')
  const next = after(prev, {
    phase: 'ResolveField',
    lastRoll: { turnId: 's1-r1-p0', seat: 0, value, from: 0, to: value, isBonus: value === 6 },
    fieldCard: {
      turnId: 's1-r1-p0',
      kind,
      cardId: null,
      text: null,
      answer: null,
      alternative: null,
      snowEffect: null,
      awards: [],
    },
    ...extra,
  })
  return [prev, next]
}

describe('boardCues – basics', () => {
  it('stays silent on the first view after load or reconnect', () => {
    expect(boardCues(null, view('ResolveField'), ROLL_TIMING_3D)).toEqual([])
  })

  it('stays silent when the version did not advance (duplicate push)', () => {
    const v = view('AwaitRoll')
    expect(boardCues(v, { ...v, phase: 'MinigameIntro' }, ROLL_TIMING_3D)).toEqual([])
  })
})

describe('boardCues – roll', () => {
  it('plays shake, landing, one hop per field and the field sound in animation order', () => {
    const [prev, next] = rolled('Star', 3)
    const cues = boardCues(prev, next, ROLL_TIMING_3D)
    expect(sounds(cues).filter((s) => s !== 'dieTap')).toEqual(['dieShake', 'dieLand', 'hop', 'hop', 'hop', 'fieldStar'])
    const at = cues.map((c) => c.at)
    expect(at).toEqual([...at].sort((a, b) => a - b))
    expect(cues[0]!.at).toBe(0)
    // hops land at the end of each 0.3 s hop after toss + hold
    const hopStart = ROLL_TIMING_3D.hopStart
    const hops = cues.filter((c) => c.sound === 'hop')
    expect(hops[0]!.at).toBeCloseTo(hopStart + ROLL_TIMING_3D.hop)
    expect(hops[2]!.at).toBeCloseTo(hopStart + 3 * ROLL_TIMING_3D.hop)
    expect(cues.at(-1)!.at).toBeGreaterThan(hops[2]!.at)
  })

  it('clacks at every ground contact of the die, quieter the softer it hits', () => {
    const [prev, next] = rolled('Star', 3)
    const { impacts, restAt } = ROLL_TIMING_3D.die(next.lastRoll!)
    const clacks = boardCues(prev, next, ROLL_TIMING_3D).filter((c) => c.sound === 'dieLand' || c.sound === 'dieTap')
    expect(clacks.map((c) => c.at)).toEqual(impacts.map((i) => i.at))
    expect(clacks.slice(1).every((c) => c.sound === 'dieTap' && c.gain! > 0 && c.gain! <= 1)).toBe(true)
    expect(restAt).toBeLessThan(ROLL_TIMING_3D.hopStart)
  })

  it.each([
    ['Star', 'fieldStar'],
    ['Question', 'fieldQuestion'],
    ['Action', 'fieldAction'],
    ['Elf', 'fieldElf'],
    ['Snow', 'fieldSnow'],
  ] as const)('maps landing on %s to %s', (kind, sound) => {
    const [prev, next] = rolled(kind, 2)
    expect(sounds(boardCues(prev, next, ROLL_TIMING_3D)).at(-1)).toBe(sound)
  })

  it('counts hops across the start field (23 -> 1)', () => {
    const prev = view('AwaitRoll')
    const next = after(prev, {
      phase: 'ResolveField',
      lastRoll: { turnId: 's1-r1-p0', seat: 0, value: 2, from: 23, to: 1, isBonus: false },
    })
    expect(sounds(boardCues(prev, next, ROLL_TIMING_3D)).filter((s) => s === 'hop')).toHaveLength(2)
  })

  it('adds a bonus sparkle for a six once the die lies still', () => {
    const [prev, next] = rolled('Question', 6)
    const cues = boardCues(prev, next, ROLL_TIMING_3D)
    const bonus = cues.find((c) => c.sound === 'sixBonus')!
    expect(bonus.at).toBeCloseTo(ROLL_TIMING_3D.die(next.lastRoll!).restAt)
    expect(bonus.at).toBeLessThan(cues.find((c) => c.sound === 'hop')!.at)
  })

  it('uses the short profile without hops (reduced motion / 2D board)', () => {
    const [prev, next] = rolled('Action', 4)
    const cues = boardCues(prev, next, ROLL_TIMING_SHORT)
    expect(sounds(cues)).toEqual(['dieShake', 'dieLand', 'fieldAction'])
    expect(cues.at(-1)!.at).toBeLessThan(1)
  })

  it('does not add a separate star cue for stars booked on landing', () => {
    const [prev, next] = rolled('Star', 1)
    next.players = next.players.map((p) => (p.seat === 0 ? { ...p, stars: 1 } : p))
    expect(sounds(boardCues(prev, next, ROLL_TIMING_3D))).not.toContain('stars')
  })

  it('animates each roll only once', () => {
    const [, next] = rolled('Star', 1)
    const again = after(next, {})
    expect(sounds(boardCues(next, again, ROLL_TIMING_3D))).not.toContain('dieShake')
  })
})

describe('boardCues – events', () => {
  it('plays the ledger sound when stars are booked', () => {
    const prev = view('ResolveField')
    const next = after(prev, { players: prev.players.map((p) => (p.seat === 2 ? { ...p, stars: 2 } : p)) })
    expect(sounds(boardCues(prev, next, ROLL_TIMING_3D))).toEqual(['stars'])
  })

  it('announces the next turn', () => {
    const prev = view('ResolveField')
    const next = after(prev, { phase: 'AwaitRoll', turnId: 's1-r1-p1', activeSeat: 1 })
    expect(sounds(boardCues(prev, next, ROLL_TIMING_3D))).toEqual(['turn'])
  })

  it('plays stars first, then the turn after a minigame', () => {
    const prev = view('GroupReveal', { turnId: null, activeSeat: null, minigame: minigame() })
    const next = after(prev, {
      phase: 'AwaitRoll',
      turnId: 's1-r2-p0',
      activeSeat: 0,
      minigame: null,
      players: prev.players.map((p) => ({ ...p, stars: 3 })),
    })
    const cues = boardCues(prev, next, ROLL_TIMING_3D)
    expect(sounds(cues)).toEqual(['stars', 'turn'])
    expect(cues[1]!.at).toBeGreaterThan(cues[0]!.at)
  })

  it.each([
    ['MinigameIntro', 'minigameIntro'],
    ['GroupInput', 'inputOpen'],
    ['GroupReveal', 'reveal'],
    ['MissionReveal', 'reveal'],
    ['FinalQuiz', 'minigameIntro'],
    ['Finished', 'finale'],
  ] as const)('maps entering %s to %s', (phase, sound) => {
    const prev = view('ResolveField')
    const next = after(prev, { phase, turnId: null, activeSeat: null, minigame: minigame() })
    expect(sounds(boardCues(prev, next, ROLL_TIMING_3D))).toContain(sound)
  })

  it('plays a neutral pling for each new submission', () => {
    const prev = view('GroupInput', { minigame: minigame() })
    const next = after(prev, { minigame: minigame({ submitted: [true, false, true, false, false] }) })
    expect(sounds(boardCues(prev, next, ROLL_TIMING_3D))).toEqual(['submitted'])
  })

  it('lights the garland and starts the gift opening with sleigh bells', () => {
    const prev = view('GroupReveal', { minigame: minigame() })
    const next = after(prev, {
      phase: 'GiftOpening',
      lightsLit: 1,
      gifts: { stage: 1, order: [], openedCount: 0, lastConfirmedGiftId: null },
    })
    const cues = boardCues(prev, next, ROLL_TIMING_3D)
    expect(sounds(cues)).toEqual(['lights', 'giftsStart'])
    expect(cues[1]!.at).toBeGreaterThan(cues[0]!.at)
  })

  it('plays the gift sound for each opened gift', () => {
    const gifts = { stage: 1, order: [], openedCount: 0, lastConfirmedGiftId: null }
    const prev = view('GiftOpening', { gifts })
    const next = after(prev, { gifts: { ...gifts, openedCount: 1, lastConfirmedGiftId: 'g1' } })
    expect(sounds(boardCues(prev, next, ROLL_TIMING_3D))).toEqual(['giftOpened'])
  })

  it('plays only pause / resume around a pause', () => {
    const prev = view('GroupInput', { minigame: minigame() })
    const paused = after(prev, { phase: 'Paused', previousPhase: 'GroupInput' })
    expect(sounds(boardCues(prev, paused, ROLL_TIMING_3D))).toEqual(['pause'])
    const resumed = after(paused, { phase: 'GroupInput', previousPhase: null })
    expect(sounds(boardCues(paused, resumed, ROLL_TIMING_3D))).toEqual(['resume'])
  })
})

describe('boardCues – no secrets (TU-09)', () => {
  it('sounds the same for a submission from any seat', () => {
    const prev = view('GroupInput', { minigame: minigame({ format: 'FinalQuiz' }) })
    const a = after(prev, { minigame: minigame({ format: 'FinalQuiz', submitted: [true, false, false, false, false] }) })
    const b = after(prev, { minigame: minigame({ format: 'FinalQuiz', submitted: [false, false, false, false, true] }) })
    expect(boardCues(prev, a, ROLL_TIMING_3D)).toEqual(boardCues(prev, b, ROLL_TIMING_3D))
  })

  it('sounds the same for every reveal, whoever won', () => {
    const prev = view('GroupInput', { minigame: minigame() })
    const reveal = (winners: number[], correctSeats: number[] | null) =>
      after(prev, {
        phase: 'GroupReveal',
        minigame: minigame({
          reveal: {
            estimates: null,
            voteTotals: null,
            solution: '42',
            explanation: null,
            guesserSeat: null,
            correctSeats,
            winners,
            points: winners.map((seat) => ({ seat, amount: 2 })),
          },
        }),
      })
    expect(boardCues(prev, reveal([0], [0]), ROLL_TIMING_3D)).toEqual(boardCues(prev, reveal([], []), ROLL_TIMING_3D))
    expect(boardCues(prev, reveal([1, 2, 3], null), ROLL_TIMING_3D)).toEqual(boardCues(prev, reveal([4], [4]), ROLL_TIMING_3D))
  })

  it('ignores the hidden trivia answer', () => {
    const [prev, next] = rolled('Question', 2)
    const withAnswer = { ...next, fieldCard: { ...next.fieldCard!, answer: 'Berlin', text: 'Hauptstadt?' } }
    expect(boardCues(prev, withAnswer, ROLL_TIMING_3D)).toEqual(boardCues(prev, next, ROLL_TIMING_3D))
  })
})

function duelBlock(extra: Partial<DuelBlock> = {}): DuelBlock {
  return {
    seats: [0, 1],
    stage: 'Tipping',
    tips: [2, 3, 4].map((seat) => ({ seat, tipSeat: null })),
    tipsLocked: false,
    round: 0,
    submitted: [false, false],
    goDelayMs: null,
    roundWins: [0, 0],
    winsNeeded: 2,
    roundLimit: null,
    noWinnerRounds: 0,
    rounds: [],
    card: null,
    outcome: null,
    winnerSeat: null,
    ...extra,
  }
}

describe('boardCues – duels', () => {
  const duelView = (format: MinigameBlock['format'], d: Partial<DuelBlock>, phase: Phase = 'GroupInput') =>
    view(phase, { turnId: null, activeSeat: null, minigame: minigame({ format, duel: duelBlock(d) }) })
  const reactionWin = {
    round: 1,
    outcome: 'Win' as const,
    winnerSeat: 0,
    entries: [
      { seat: 0, reactionMs: 300, falseStart: false, peek: null, throw: null, hitOpponent: false },
      { seat: 1, reactionMs: 400, falseStart: false, peek: null, throw: null, hitOpponent: false },
    ],
  }

  it('rings a new round', () => {
    const prev = duelView('ReactionDuel', {})
    const next = after(prev, { minigame: minigame({ format: 'ReactionDuel', duel: duelBlock({ stage: 'RoundOpen', round: 1, goDelayMs: 3000 }) }) })
    expect(sounds(boardCues(prev, next, ROLL_TIMING_3D))).toEqual(['turn'])
  })

  it('sounds a resolved reaction round and the duel winner', () => {
    const prev = duelView('ReactionDuel', { stage: 'RoundOpen', round: 1, submitted: [true, false] })
    const between = after(prev, {
      minigame: minigame({ format: 'ReactionDuel', duel: duelBlock({ stage: 'BetweenRounds', round: 1, rounds: [reactionWin], roundWins: [1, 0] }) }),
    })
    expect(sounds(boardCues(prev, between, ROLL_TIMING_3D))).toEqual(['fieldStar'])
    const decided = after(prev, {
      phase: 'GroupReveal',
      minigame: minigame({
        format: 'ReactionDuel',
        duel: duelBlock({ stage: 'Decided', round: 1, rounds: [reactionWin], outcome: 'Winner', winnerSeat: 0 }),
      }),
    })
    expect(sounds(boardCues(prev, decided, ROLL_TIMING_3D))).toEqual(['reveal', 'fieldStar', 'sixBonus'])
  })

  it('never depends on what a duelist entered in the open round (MG-16)', () => {
    const prev = duelView('SnowballDuel', { stage: 'RoundOpen', round: 1 })
    const a = after(prev, { minigame: minigame({ format: 'SnowballDuel', submitted: [true, false, false, false, false], duel: duelBlock({ stage: 'RoundOpen', round: 1, submitted: [true, false] }) }) })
    const b = after(prev, { minigame: minigame({ format: 'SnowballDuel', submitted: [false, true, false, false, false], duel: duelBlock({ stage: 'RoundOpen', round: 1, submitted: [false, true] }) }) })
    expect(boardCues(prev, a, ROLL_TIMING_3D)).toEqual(boardCues(prev, b, ROLL_TIMING_3D))
    expect(sounds(boardCues(prev, a, ROLL_TIMING_3D))).toEqual(['submitted'])
  })
})

describe('countdownCue', () => {
  it('ticks during the last ten seconds of a running timer', () => {
    expect(countdownCue(11, 10, true)).toBe('tick')
    expect(countdownCue(2, 1, true)).toBe('tick')
    expect(countdownCue(12, 11, true)).toBeNull()
  })

  it('rings once when the time is up', () => {
    expect(countdownCue(1, 0, true)).toBe('timeUp')
    expect(countdownCue(0, 0, true)).toBeNull()
    // the server may stop the timer in the same view that reaches 0
    expect(countdownCue(1, 0, false)).toBe('timeUp')
  })

  it('stays silent while paused, unchanged or reset', () => {
    expect(countdownCue(5, 5, true)).toBeNull()
    expect(countdownCue(6, 5, false)).toBeNull()
    expect(countdownCue(3, 45, false)).toBeNull()
    expect(countdownCue(null, 9, true)).toBeNull()
  })
})

function player(extra: Partial<PlayerView> = {}): PlayerView {
  return {
    sessionId: 's',
    version: 5,
    seat: 2,
    name: 'Nic',
    figure: 'reindeer',
    stars: 0,
    giftsOpened: 0,
    giftsTotal: 5,
    phase: 'AwaitRoll',
    previousPhase: null,
    activeSeat: 0,
    input: null,
    mySubmission: null,
    pantomimeTerm: null,
    mission: null,
    seatNames: NAMES,
    minigameFormat: null,
    duel: null,
    ...extra,
  }
}

describe('phoneCues (CO-04)', () => {
  const input = { taskId: 'mg1', format: 'Estimate' as const, inputKind: 'Number' as const, question: 'Wie viele?', options: null }

  it('stays silent on the first view', () => {
    expect(phoneCues(null, player({ activeSeat: 2 }))).toEqual([])
  })

  it('says "your turn" once when the own seat comes up', () => {
    const prev = player()
    const mine = player({ version: 6, activeSeat: 2 })
    expect(phoneCues(prev, mine)).toEqual(['turn'])
    expect(phoneCues(mine, player({ version: 7, activeSeat: 2, stars: 1 }))).toEqual([])
  })

  it('announces a new input and confirms an own submission', () => {
    const open = player({ version: 6, phase: 'GroupInput', activeSeat: null, input })
    expect(phoneCues(player(), open)).toEqual(['inputOpen'])
    const sent = { ...open, version: 7, mySubmission: { taskId: 'mg1', value: '12' } }
    expect(phoneCues(open, sent)).toEqual(['sent'])
    const changed = { ...sent, version: 8, mySubmission: { taskId: 'mg1', value: '13' } }
    expect(phoneCues(sent, changed)).toEqual(['sent'])
  })

  it('duels: round start for duelists, tip and snowball pick confirmed, one neutral result sound', () => {
    const d: PlayerDuelView = {
      taskId: 'mg2', format: 'SnowballDuel', seats: [0, 1], role: 'Duelist', opponentSeat: 1, stage: 'Tipping',
      round: 0, roundOpen: false, tipsLocked: false, canTip: false, myTip: null, canSubmit: false, goDelayMs: null,
      mySubmission: null, roundWins: [0, 0], rounds: [], outcome: null, winnerSeat: null, figures: ['santa', 'elf'],
      opponentSubmitted: false, card: null, doubled: false, myAward: null,
    }
    const base = player({ phase: 'GroupInput', activeSeat: null, seat: 0, duel: d })
    const at = (v: number, duel: Partial<PlayerDuelView>) => ({ ...base, version: v, duel: { ...d, ...duel } })
    const open = at(6, { stage: 'RoundOpen', round: 1, roundOpen: true, canSubmit: true, tipsLocked: true })
    expect(phoneCues(base, open)).toEqual(['inputOpen'])
    // Opponent locked in: silent (no hint by sound).
    expect(phoneCues(open, at(7, { ...open.duel, opponentSubmitted: true }))).toEqual([])
    const picked = at(7, { ...open.duel, canSubmit: false, mySubmission: { round: 1, reactionMs: null, falseStart: false, peek: 'Left', throw: 'Top' } })
    expect(phoneCues(open, picked)).toEqual(['sent'])
    const resolved = at(8, {
      stage: 'BetweenRounds', round: 1, roundOpen: false, tipsLocked: true,
      rounds: [{ round: 1, outcome: 'NoWinner', winnerSeat: null, entries: [] }],
    })
    expect(phoneCues(picked, resolved)).toEqual(['duelResult'])
    // Reaction: the own tap stays silent.
    const r = (v: number, x: Partial<PlayerDuelView>) => at(v, { format: 'ReactionDuel', ...x })
    const rOpen = r(9, { stage: 'RoundOpen', round: 2, roundOpen: true, canSubmit: true, goDelayMs: 3000 })
    expect(phoneCues(rOpen, r(10, { ...rOpen.duel, canSubmit: false, mySubmission: { round: 2, reactionMs: 300, falseStart: false, peek: null, throw: null } }))).toEqual([])
    // Spectator tip.
    const s0 = { ...base, seat: 2, duel: { ...d, role: 'Spectator' as const, opponentSeat: null, canTip: true } }
    expect(phoneCues(s0, { ...s0, version: 6, duel: { ...s0.duel, myTip: 1 } })).toEqual(['sent'])
  })

  it('never sounds for a pantomime term or a mission', () => {
    const prev = player({ phase: 'MinigameIntro', activeSeat: null })
    expect(phoneCues(prev, { ...prev, version: 6, phase: 'GroupInput', pantomimeTerm: 'Rentier' })).toEqual([])
    expect(phoneCues(prev, { ...prev, version: 6, mission: 'Sag dreimal Lebkuchen' })).toEqual([])
  })
})
