import { describe, expect, it } from 'vitest'
import type { FieldCard } from '../../types/views'
import { cardGoal, cardSeconds } from './cardTools'

const card = (kind: FieldCard['kind'], text: string | null, answer: string | null = null) => ({ kind, text, answer }) as FieldCard

describe('timer on cards that name a time (TU-36)', () => {
  it('takes the duration from the text', () => {
    expect(cardSeconds(card('Action', 'Nenne in 20 Sekunden vier Gewürze.'))).toBe(20)
    expect(cardSeconds(card('Action', 'Steh 15 Sekunden auf einem Bein.'))).toBe(15)
    expect(cardSeconds(card('Question', 'Erzähl sie in 20 Sekunden.'))).toBe(20)
    expect(cardSeconds(card('Action', 'Sing 1 Minute lang.'))).toBe(60)
    expect(cardSeconds(card('Action', 'Schweige 2 Minuten.'))).toBe(120)
  })

  it('has no timer without a usable time', () => {
    expect(cardSeconds(null)).toBeNull()
    expect(cardSeconds(card('Action', null))).toBeNull()
    expect(cardSeconds(card('Action', 'Nenne vier Gewürze.'))).toBeNull()
    expect(cardSeconds(card('Action', 'Warte 0 Sekunden.'))).toBeNull()
    expect(cardSeconds(card('Action', 'Schweige 90 Minuten.'))).toBeNull()
  })

  it('has no timer on questions with an answer and on other fields', () => {
    expect(cardSeconds(card('Question', 'Was dauert 20 Sekunden?', 'x'))).toBeNull()
    expect(cardSeconds(card('Snow', 'Es schneit 20 Sekunden.'))).toBeNull()
  })
})

describe('counter on cards that ask for a number of things (TU-37)', () => {
  it('takes the number after „Nenne“', () => {
    expect(cardGoal(card('Action', 'Nenne in 20 Sekunden vier Gewürze.'))).toBe(4)
    expect(cardGoal(card('Action', 'Nenne in 20 Sekunden acht Wörter, die mit „Schnee“ anfangen.'))).toBe(8)
    expect(cardGoal(card('Action', 'Nenne fünf rote Dinge.'))).toBe(5)
    expect(cardGoal(card('Action', 'Nenne in 30 Sekunden 6 Tiere.'))).toBe(6)
    expect(cardGoal(card('Question', 'Erzähl mal: Nenne drei Dinge, für die du dankbar bist.'))).toBe(3)
  })

  it('ignores other numbers', () => {
    expect(cardGoal(null)).toBeNull()
    expect(cardGoal(card('Action', 'Lobe dein Lieblingsessen in drei Sätzen.'))).toBeNull()
    expect(cardGoal(card('Action', 'Steh 10 Sekunden auf einem Bein.'))).toBeNull()
    expect(cardGoal(card('Action', 'Nenne in 10 Sekunden Weihnachtslieder.'))).toBeNull()
    expect(cardGoal(card('Action', 'Nenne ein Lied. Dann singt drei Zeilen.'))).toBeNull()
    expect(cardGoal(card('Action', 'Nenne 24 Dinge.'))).toBeNull()
    expect(cardGoal(card('Question', 'Nenne drei Könige.', 'x'))).toBeNull()
  })
})
