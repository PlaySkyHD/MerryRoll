import { describe, expect, it } from 'vitest'
import type { BoardView, MinigameBlock, Phase } from '../../types/views'
import {
  duelResultText,
  formatClock,
  giftProgress,
  groupDigits,
  joinNames,
  keypad,
  lobbyError,
  panelCover,
  pickFigure,
  primaryAction,
  sortEstimates,
  startOptions,
  timerSeconds,
  closeQuestion,
  winnersChosenText,
  winnersText,
} from './logic'

const NAMES = ['Papa', 'Mama', 'Nic', 'Bruder', 'Schwester']
const FIGS = ['santa', 'elf', 'reindeer', 'snowman', 'gingerbread'] as const

function view(phase: Phase, extra: Partial<BoardView> = {}): BoardView {
  return {
    sessionId: 's',
    sessionKind: 'Main',
    version: 3,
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
    fields: [],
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

const mg = (format: MinigameBlock['format']): MinigameBlock => ({
  taskId: 'mg1',
  number: 1,
  format,
  question: 'Wie viele?',
  options: null,
  performerSeat: null,
  submitted: [false, false, false, false, false],
  timer: null,
  doubled: false,
  paperVotes: false,
  reveal: null,
  duel: null,
})

describe('primaryAction', () => {
  it('rolls with the current turn id', () => {
    expect(primaryAction(view('AwaitRoll'))).toEqual({ label: 'Würfeln', command: { type: 'Roll', turnId: 's1-r1-p0' } })
  })

  it('maps field kinds to their confirming button', () => {
    const card = (kind: 'Star' | 'Question' | 'Action' | 'Elf' | 'Snow') =>
      view('ResolveField', {
        fieldCard: { turnId: 's1-r1-p0', kind, cardId: null, text: null, answer: null, alternative: null, snowEffect: null, awards: [] },
      })
    expect(primaryAction(card('Star'))?.label).toBe('Weiter')
    expect(primaryAction(card('Snow'))?.label).toBe('Weiter')
    // No solution = „Erzähl mal“ card: nothing to guess, the table only confirms it was told.
    expect(primaryAction(card('Question'))?.label).toBe('Erzählt')
    const trivia = view('ResolveField', {
      fieldCard: { turnId: 's1-r1-p0', kind: 'Question', cardId: 'q-1', text: 'Frage?', answer: 'Antwort', alternative: null, snowEffect: null, awards: [] },
    })
    expect(primaryAction(trivia)?.label).toBe('Richtig')
    expect(primaryAction(card('Action'))).toEqual({
      label: 'Geschafft',
      command: { type: 'ResolveField', turnId: 's1-r1-p0', outcome: 'Done' },
    })
    expect(primaryAction(card('Elf'))?.command).toBeNull()
  })

  it('walks the minigame steps with the task id', () => {
    expect(primaryAction(view('MinigameIntro', { minigame: mg('Estimate') }))?.command).toEqual({ type: 'OpenMinigameInput', taskId: 'mg1' })
    expect(primaryAction(view('GroupInput', { minigame: mg('Estimate') }))?.label).toBe('Auflösen')
    expect(primaryAction(view('GroupReveal', { minigame: mg('Estimate') }))?.command).toEqual({ type: 'ConfirmMinigame', taskId: 'mg1' })
  })

  it('confirms the next gift, then finishes gifting with stage-dependent label', () => {
    const order = [
      { giftId: 'g0-1', seat: 0, number: 1 },
      { giftId: 'g1-1', seat: 1, number: 1 },
    ]
    const g = (openedCount: number, stage = 1) =>
      view('GiftOpening', { gifts: { stage, order, openedCount, lastConfirmedGiftId: null } })
    expect(primaryAction(g(1))?.command).toEqual({ type: 'ConfirmGift', giftId: 'g1-1' })
    expect(primaryAction(g(2))).toEqual({ label: 'Weiter zur nächsten Etappe', command: { type: 'FinishGifting' } })
    expect(primaryAction(g(2, 5))?.label).toBe('Weiter zum Finale')
  })

  it('covers finale, pause and finished', () => {
    expect(primaryAction(view('MissionReveal'))?.label).toBe('Weiter zum Quiz')
    expect(primaryAction(view('FinalQuiz'))?.label).toBe('Abschlussquiz starten')
    expect(primaryAction(view('Paused'))?.command).toEqual({ type: 'Resume' })
    expect(primaryAction(view('Finished'))?.command).toBe('home')
  })
})

describe('giftProgress', () => {
  it('reports trial (one stage) as last stage', () => {
    const v = view('GiftOpening', { stageCount: 1, gifts: { stage: 1, order: [], openedCount: 0, lastConfirmedGiftId: null } })
    expect(giftProgress(v)?.isLastStage).toBe(true)
  })
})

describe('sortEstimates', () => {
  it('sorts by distance, then seat', () => {
    const r = sortEstimates([
      { seat: 0, value: 10, distance: 5 },
      { seat: 3, value: 14, distance: 1 },
      { seat: 1, value: 16, distance: 1 },
    ])
    expect(r.map((e) => e.seat)).toEqual([1, 3, 0])
  })
})

describe('texts', () => {
  it('joins German name lists', () => {
    expect(joinNames(['A'])).toBe('A')
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B und C')
  })
  it('summarizes winners', () => {
    const v = view('GroupReveal')
    expect(winnersText(v, { winners: [], points: [] })).toBe('Diesmal gibt es keine Sterne.')
    expect(winnersText(v, { winners: [0, 2], points: [{ seat: 0, amount: 2 }, { seat: 2, amount: 2 }] })).toBe(
      'Papa und Nic: je +2 Sterne',
    )
    expect(winnersText(v, { winners: [1], points: [{ seat: 1, amount: 1 }] })).toBe('Mama: +1 Stern')
  })
})

describe('timer', () => {
  it('counts down locally only while running', () => {
    expect(timerSeconds(45, false, 0, 10_000)).toBe(45)
    expect(timerSeconds(45, true, 0, 10_000)).toBe(35)
    expect(timerSeconds(45, true, 0, 100_000)).toBe(0)
    expect(formatClock(45)).toBe('0:45')
    expect(formatClock(5)).toBe('0:05')
  })
})

describe('startOptions', () => {
  const main = { sessionId: 'a', kind: 'Main' as const, phase: 'AwaitRoll' as const, version: 3, updatedAt: '' }
  it('offers continue only with matching host token', () => {
    expect(startOptions(null, null)).toEqual({ canContinue: false, foreignGame: false })
    expect(startOptions(main, null)).toEqual({ canContinue: false, foreignGame: true })
    expect(startOptions(main, { sessionId: 'b', hostToken: 't', joinCode: 'X', kind: 'Main' }).canContinue).toBe(false)
    expect(startOptions(main, { sessionId: 'a', hostToken: 't', joinCode: 'X', kind: 'Main' })).toEqual({
      canContinue: true,
      foreignGame: false,
    })
  })
})

describe('lobby', () => {
  const draft = NAMES.map((name, i) => ({ name, figure: FIGS[i]!, giftCount: 5 }))
  it('swaps figures so each stays unique', () => {
    const r = pickFigure(draft, 0, 'elf')
    expect(r[0]!.figure).toBe('elf')
    expect(r[1]!.figure).toBe('santa')
    expect(new Set(r.map((p) => p.figure)).size).toBe(5)
    expect(draft[0]!.figure).toBe('santa')
  })
  it('validates names and gifts', () => {
    expect(lobbyError(draft)).toBeNull()
    expect(lobbyError(draft.map((p, i) => (i === 2 ? { ...p, name: '  ' } : p)))).toBe('Platz 3 braucht einen Namen.')
    expect(lobbyError(draft.map((p, i) => (i === 2 ? { ...p, giftCount: 16 } : p)))).toMatch(/Geschenke/)
    expect(lobbyError(draft.map((p, i) => (i === 2 ? { ...p, giftCount: 15 } : p)))).toBeNull()
  })
})

describe('keypad', () => {
  it('edits digits', () => {
    let v = ''
    for (const k of ['0', '1', '2', '3', '4']) v = keypad(v, k)
    expect(v).toBe('1234')
    expect(keypad(v, 'back')).toBe('123')
    expect(keypad(v, '-')).toBe('-1234')
    expect(keypad('-1234', '-')).toBe('1234')
    expect(groupDigits('1234567')).toBe('1.234.567')
    expect(groupDigits(-1500)).toBe('−1.500')
  })
})

describe('panelCover', () => {
  it('is 0 without a panel or when the panel fits into the regular HUD inset', () => {
    expect(panelCover(1024, [], 172)).toBe(0)
    expect(panelCover(1024, [866], 172)).toBe(0)
    expect(panelCover(1024, [852], 172)).toBe(0)
  })

  it('reports the covered height of a taller panel, rounded', () => {
    expect(panelCover(1024, [733.4], 172)).toBe(291)
    expect(panelCover(1024, [900, 700], 172)).toBe(324)
  })

  it('never exceeds the page height', () => {
    expect(panelCover(1024, [-20], 172)).toBe(1024)
    expect(panelCover(0, [10], 172)).toBe(0)
  })
})

describe('duelResultText (TU-15)', () => {
  const v = { players: view('GroupReveal').players }
  it('nennt Sieger und alle Punkte, Tipps markiert', () => {
    expect(
      duelResultText(v, { outcome: 'Winner', winnerSeat: 0, seats: [0, 1] }, { points: [{ seat: 0, amount: 2 }, { seat: 2, amount: 1 }] }),
    ).toBe('Papa gewinnt das Duell. +2 ★ Papa, +1 ★ Nic (Tipp)')
  })
  it('zeigt Unentschieden mit Punkten statt „keine Sterne“', () => {
    expect(duelResultText(v, { outcome: 'Draw', winnerSeat: null }, { points: [{ seat: 1, amount: 1 }] })).toBe('Unentschieden. +1 ★ Mama')
  })
  it('meldet den Notausgang', () => {
    expect(duelResultText(v, { outcome: 'Cancelled', winnerSeat: null }, { points: [] })).toBe(
      'Duell ohne Wertung beendet. Niemand bekommt Sterne.',
    )
  })
})

describe('primaryAction in duels', () => {
  const duel = (stage: 'Tipping' | 'RoundOpen' | 'BetweenRounds' | 'Decided', outcome: 'Winner' | 'Cancelled' | null = null) => ({
    ...mg('SnowballDuel'),
    duel: {
      seats: [0, 1],
      stage,
      tips: [],
      tipsLocked: stage !== 'Tipping',
      round: 1,
      submitted: [false, false],
      goDelayMs: null,
      roundWins: [0, 0],
      winsNeeded: null,
      roundLimit: 5,
      noWinnerRounds: 0,
      rounds: [],
      card: null,
      outcome,
      winnerSeat: null,
    },
  })
  it('starts rounds and confirms the duel', () => {
    expect(primaryAction(view('MinigameIntro', { minigame: duel('Tipping') }))?.label).toBe('Weiter zu den Tipps')
    expect(primaryAction(view('GroupInput', { minigame: duel('Tipping') }))?.command).toEqual({ type: 'StartDuelRound', taskId: 'mg1' })
    expect(primaryAction(view('GroupInput', { minigame: duel('BetweenRounds') }))?.label).toBe('Nächste Runde')
    expect(primaryAction(view('GroupInput', { minigame: duel('RoundOpen') }))).toBeNull()
    expect(primaryAction(view('GroupReveal', { minigame: duel('Decided', 'Winner') }))?.label).toBe('Wertung bestätigen')
    expect(primaryAction(view('GroupReveal', { minigame: duel('Decided', 'Cancelled') }))?.label).toBe('Weiter')
  })
})

describe('closing the group input (TU-28)', () => {
  const base = { paperVotes: false, winners: 0, submitted: 5, players: 5 }

  it('asks before resolving paper votes without any winner', () => {
    expect(closeQuestion({ ...base, paperVotes: true, submitted: 0 })?.title).toBe('Noch keine Gewinner gewählt')
  })
  it('resolves paper votes with a winner without asking, whatever was submitted by phone', () => {
    expect(closeQuestion({ ...base, paperVotes: true, winners: 1, submitted: 2 })).toBeNull()
  })
  it('still asks when submissions are missing', () => {
    expect(closeQuestion({ ...base, submitted: 3 })?.text).toBe('Erst 3 von 5 haben abgegeben. Trotzdem auflösen?')
    expect(closeQuestion(base)).toBeNull()
  })
  it('counts the chosen winners', () => {
    expect([0, 1, 2].map(winnersChosenText)).toEqual(['Noch niemand gewählt', '1 Gewinner gewählt', '2 Gewinner gewählt'])
  })
})
