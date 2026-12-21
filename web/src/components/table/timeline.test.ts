import { describe, expect, it } from 'vitest'
import type { PlayerSummary, StarChange, TimelineEntry } from '../../types/views'
import { describeEntry, groupTimeline, involves, starChips, starLabel } from './timeline'

const NAMES = ['Papa', 'Mama', 'Nic', 'Bruder', 'Schwester']
const FIGS = ['santa', 'elf', 'reindeer', 'snowman', 'gingerbread'] as const
const view = {
  players: NAMES.map(
    (name, seat): PlayerSummary => ({
      seat,
      name,
      figure: FIGS[seat]!,
      position: 0,
      stars: 0,
      giftsOpened: 0,
      giftsTotal: 5,
      connected: false,
    }),
  ),
}

function entry(extra: Partial<TimelineEntry>): TimelineEntry {
  return {
    kind: 'Turn',
    stage: 1,
    round: 1,
    seat: null,
    roll: null,
    from: null,
    to: null,
    field: null,
    outcome: null,
    hasSolution: null,
    targetSeat: null,
    text: null,
    snow: null,
    number: null,
    format: null,
    solution: null,
    guesser: null,
    duelists: null,
    roundWins: null,
    duelOutcome: null,
    winners: [],
    chosen: null,
    doubled: false,
    lights: null,
    gifts: null,
    stars: [],
    ...extra,
  }
}

const turn = (extra: Partial<TimelineEntry>) => entry({ kind: 'Turn', seat: 0, roll: 3, from: 4, to: 7, ...extra })

describe('describeEntry: turns', () => {
  it('names roll and fields, start is „Start“, a six mentions the bonus', () => {
    expect(describeEntry(view, turn({ roll: 6, from: 0, to: 6, field: 'Question', outcome: 'Correct', hasSolution: true })).text).toBe(
      'Papa würfelt eine 6 (Sechser-Bonus): Start → Feld 6. Frage richtig beantwortet.',
    )
  })

  it('shows question results and the card text, but never a solution', () => {
    const d = describeEntry(view, turn({ field: 'Question', outcome: 'Wrong', hasSolution: true, text: 'Wie heißt …?' }))
    expect(d.text).toBe('Papa würfelt eine 3: Feld 4 → Feld 7. Frage falsch beantwortet.')
    expect(d.detail).toBe('Wie heißt …?')
    expect(describeEntry(view, turn({ field: 'Question', outcome: 'Correct', hasSolution: false })).text).toContain(
      'Erzählfrage erzählt.',
    )
  })

  it('elf: who got the star, or none', () => {
    expect(describeEntry(view, turn({ field: 'Elf', outcome: 'Done', targetSeat: 1 })).text).toContain(
      'Wichtelzeit: Papa schenkt Mama einen Stern.',
    )
    expect(describeEntry(view, turn({ field: 'Elf', outcome: 'Skip' })).text).toContain('Wichtelzeit: kein Stern verschenkt.')
  })

  it('snowball: who took a star from whom, with the card text', () => {
    const d = describeEntry(
      view,
      turn({
        field: 'Snow',
        snow: 'StealFromLeader',
        text: 'Schneeballtreffer!',
        stars: [
          { seat: 1, amount: -1, reason: 'Snow', fromSeat: 0 },
          { seat: 0, amount: 1, reason: 'Snow', fromSeat: 1 },
        ],
      }),
    )
    expect(d.text).toBe('Papa würfelt eine 3: Feld 4 → Feld 7. Schneekarte: Papa nimmt Mama 1 Stern ab.')
    expect(d.detail).toBe('Schneeballtreffer!')
  })

  it('action and star field', () => {
    expect(describeEntry(view, turn({ field: 'Action', outcome: 'Done' })).text).toContain('Aktion geschafft.')
    expect(describeEntry(view, turn({ field: 'Action', outcome: 'Skip' })).text).toContain('Aktion übersprungen.')
    expect(describeEntry(view, turn({ field: 'Star', outcome: 'Done' })).text).toContain('Sternenfeld.')
  })
})

describe('describeEntry: minigames, stage end, quiz', () => {
  it('duel with winner, round score and correct tips', () => {
    const d = describeEntry(
      view,
      entry({
        kind: 'Minigame',
        number: 4,
        format: 'ReactionDuel',
        duelists: [0, 1],
        roundWins: [2, 1],
        duelOutcome: 'Winner',
        winners: [0],
        stars: [
          { seat: 0, amount: 2, reason: 'Minigame', fromSeat: null },
          { seat: 2, amount: 1, reason: 'DuelTip', fromSeat: null },
        ],
      }),
    )
    expect(d.title).toBe('Minispiel 4: Reaktionsduell')
    expect(d.text).toBe('Papa gegen Mama: Papa gewinnt 2:1. Richtig getippt: Nic.')
  })

  it('duel draw and cancelled', () => {
    const base: Partial<TimelineEntry> = { kind: 'Minigame', number: 6, format: 'TableDuel', duelists: [0, 1], text: 'Stapeln' }
    expect(describeEntry(view, entry({ ...base, duelOutcome: 'Draw' })).text).toBe('Papa gegen Mama: Unentschieden.')
    expect(describeEntry(view, entry({ ...base, duelOutcome: 'Cancelled' })).text).toBe('Papa gegen Mama: ohne Wertung beendet.')
    expect(describeEntry(view, entry({ ...base, duelOutcome: 'Draw' })).detail).toBe('Stapeln')
  })

  it('estimate, would-rather, pantomime and snowstorm', () => {
    expect(
      describeEntry(view, entry({ kind: 'Minigame', number: 1, format: 'Estimate', solution: '1.440 Minuten', winners: [2] })).text,
    ).toBe('Lösung: 1.440 Minuten. Am nächsten dran: Nic.')
    expect(
      describeEntry(view, entry({ kind: 'Minigame', number: 3, format: 'WouldRather', chosen: [2], winners: [0, 1] })).text,
    ).toBe('Die meisten Stimmen: Nic. Mit der Mehrheit gestimmt: Papa und Mama.')
    expect(
      describeEntry(view, entry({ kind: 'Minigame', number: 5, format: 'Pantomime', seat: 0, guesser: 3, solution: 'Schlitten' })).text,
    ).toBe('Papa stellt „Schlitten“ dar – Bruder hat es erraten.')
    expect(
      describeEntry(view, entry({ kind: 'Minigame', number: 9, format: 'Pantomime', seat: 1, solution: 'Rentier', doubled: true })).text,
    ).toBe('Mama stellt „Rentier“ dar – nicht erraten. Schneesturm: doppelte Sterne!')
  })

  it('lights, gifts in order (several per person in the last stage) and quiz', () => {
    expect(describeEntry(view, entry({ kind: 'Lights', round: 0, lights: 2 })).text).toBe('Die 2. Lichterkette am Baum leuchtet.')
    const gifts = describeEntry(
      view,
      entry({
        kind: 'Gifts',
        round: 0,
        stage: 5,
        gifts: [
          { seat: 4, number: 5 },
          { seat: 0, number: 5 },
          { seat: 4, number: 6 },
        ],
      }),
    )
    expect(gifts.title).toBe('Bescherung')
    expect(gifts.text).toBe('Schwester öffnet Geschenk 5 und 6, Papa Geschenk 5.')
    const quiz = describeEntry(
      view,
      entry({ kind: 'Quiz', round: 0, number: 2, format: 'FinalQuiz', text: 'Wer?', solution: 'B', winners: [0, 1] }),
    )
    expect(quiz.title).toBe('Quizfrage 2')
    expect(quiz.detail).toBe('Wer?')
    expect(quiz.text).toBe('Richtige Antwort: B. Richtig: Papa und Mama.')
  })
})

describe('starLabel', () => {
  it('signs and names', () => {
    expect(starLabel(view, { seat: 1, amount: -1, reason: 'Snow', fromSeat: 0 })).toBe('−1 ★ Mama')
    expect(starLabel(view, { seat: 0, amount: 2, reason: 'Minigame', fromSeat: null })).toBe('+2 ★ Papa')
  })
})

describe('starChips', () => {
  const st = (seat: number, amount: number, reason: StarChange['reason']): StarChange => ({ seat, amount, reason, fromSeat: null })
  it('sums per person and keeps a snowball steal as − and +', () => {
    expect(starChips(view, [st(1, 1, 'Six'), st(1, 1, 'Field')]).map((c) => c.label)).toEqual(['+2 ★ Mama'])
    expect(starChips(view, [st(1, -1, 'Snow'), st(0, 1, 'Snow')])).toEqual([
      { label: '−1 ★ Mama', negative: true },
      { label: '+1 ★ Papa', negative: false },
    ])
  })
  it('a star for everybody becomes „alle“, extra stars stay per person', () => {
    const all = [0, 1, 2, 3, 4].map((s) => st(s, 1, 'Snow'))
    expect(starChips(view, [st(3, 1, 'Six'), ...all]).map((c) => c.label)).toEqual(['+1 ★ alle', '+1 ★ Bruder'])
  })
})

describe('involves and groupTimeline', () => {
  const entries: TimelineEntry[] = [
    turn({ seat: 0, round: 1, field: 'Elf', outcome: 'Done', targetSeat: 1, stars: [{ seat: 1, amount: 1, reason: 'Elf', fromSeat: 0 }] }),
    turn({ seat: 2, round: 1, field: 'Star', outcome: 'Done' }),
    entry({ kind: 'Minigame', round: 1, number: 1, format: 'SnowballDuel', duelists: [3, 4], duelOutcome: 'Draw' }),
    turn({ seat: 0, round: 2, field: 'Star', outcome: 'Done' }),
    entry({ kind: 'Lights', round: 0, lights: 1 }),
    entry({ kind: 'Gifts', round: 0, gifts: [{ seat: 1, number: 1 }] }),
    entry({ kind: 'Quiz', stage: 5, round: 0, number: 1, format: 'FinalQuiz', winners: [4] }),
  ]

  it('involves the actor, elf target, duelists, gift openers and quiz winners', () => {
    expect(entries.map((e) => involves(e, 1))).toEqual([true, false, false, false, false, true, false])
    expect(entries.map((e) => involves(e, 4))).toEqual([false, false, true, false, false, false, true])
  })

  it('groups by stage and round, stage end and finale; filter drops empty groups', () => {
    const all = groupTimeline(view, entries, null)
    expect(all.map((g) => g.title)).toEqual(['Etappe 1', 'Finale'])
    expect(all[0]!.sections.map((s) => [s.title, s.items.length])).toEqual([
      ['Runde 1', 3],
      ['Runde 2', 1],
      ['Lichterkette und Bescherung', 2],
    ])
    expect(all[1]!.sections.map((s) => s.title)).toEqual(['Abschlussquiz'])

    const mama = groupTimeline(view, entries, 1)
    expect(mama.map((g) => g.title)).toEqual(['Etappe 1'])
    expect(mama[0]!.sections.map((s) => [s.title, s.items.length])).toEqual([
      ['Runde 1', 1],
      ['Lichterkette und Bescherung', 1],
    ])
  })

  it('primary figure: actor, performer, duel winner or first duelist; none for lights, gifts and quiz', () => {
    const items = groupTimeline(view, entries, null).flatMap((g) => g.sections.flatMap((s) => s.items))
    expect(items.map((i) => i.seat)).toEqual([0, 2, 3, 0, null, null, null])
  })
})
