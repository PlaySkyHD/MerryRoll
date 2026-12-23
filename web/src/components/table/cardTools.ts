/**
 * Timer (TU-36) and counter (TU-37) on action and storytelling cards. Duration and number
 * stand in the card text, so own cards get them as well.
 */
import type { FieldCard } from '../../types/views'

type CardText = Pick<FieldCard, 'kind' | 'text' | 'answer'> | null

const MAX_SECONDS = 300
const MIN_GOAL = 2
const MAX_GOAL = 12
const WORDS = ['zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf']

/** Text of a card that asks somebody to do something; trivia questions may mention numbers without meaning them. */
function taskText(card: CardText): string | null {
  if (!card?.text) return null
  return card.kind === 'Action' || (card.kind === 'Question' && !card.answer) ? card.text : null
}

/** Seconds named in the card text („in 20 Sekunden“, „1 Minute“), or null if the card has no timer. */
export function cardSeconds(card: CardText): number | null {
  const m = /(\d+)\s+(Sekunde|Minute)/.exec(taskText(card) ?? '')
  if (!m) return null
  const seconds = Number(m[1]) * (m[2] === 'Minute' ? 60 : 1)
  return seconds > 0 && seconds <= MAX_SECONDS ? seconds : null
}

/** How many things „Nenne …“ asks for, or null if there is nothing to count. */
export function cardGoal(card: CardText): number | null {
  const sentence = /Nenne\s([^.!?]*)/.exec(taskText(card) ?? '')?.[1]
  if (!sentence) return null
  for (const token of sentence.replace(/\d+\s+(Sekunde|Minute)n?/g, '').split(/[\s,:]+/)) {
    const n = /^\d+$/.test(token) ? Number(token) : WORDS.indexOf(token) + 2
    if (n >= MIN_GOAL && (/^\d+$/.test(token) || WORDS.includes(token))) return n <= MAX_GOAL ? n : null
  }
  return null
}
