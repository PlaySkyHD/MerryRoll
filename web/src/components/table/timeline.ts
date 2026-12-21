/**
 * Pure helpers for the evening timeline on the results screen (FR-07, TU-17): German sentences,
 * grouping by stage/round and the per-person filter. No Vue, no DOM – unit tested in timeline.test.ts.
 * The server only sends public data; nothing here may reveal more than an entry contains.
 */
import type { BoardView, StarChange, TimelineEntry } from '../../types/views'
import { FORMAT_INFO, joinNames, nameOf } from './logic'

type Players = Pick<BoardView, 'players'>

export interface EntryText {
  /** Short heading (minigame, quiz, stage end); null for turns. */
  title: string | null
  text: string
  /** Public card text or prompt, shown smaller; null if none. */
  detail: string | null
}

export interface TimelineItem extends EntryText {
  key: string
  kind: TimelineEntry['kind']
  /** Figure shown in front of the entry; null = neutral symbol. */
  seat: number | null
  stars: { key: string; label: string; negative: boolean }[]
}

export interface TimelineSection {
  title: string
  items: TimelineItem[]
}

export interface TimelineGroup {
  key: string
  title: string
  sections: TimelineSection[]
}

const fieldName = (i: number | null) => (i === 0 ? 'Start' : `Feld ${i ?? '?'}`)
const stars = (n: number) => `${n} ${n === 1 ? 'Stern' : 'Sterne'}`

/** „+2 ★ Papa“ / „−1 ★ Mama“ (typographic minus). */
export function starLabel(view: Players, s: StarChange): string {
  return `${s.amount < 0 ? '−' : '+'}${Math.abs(s.amount)} ★ ${nameOf(view, s.seat)}`
}

/**
 * Compact chips: a reason that gave every player the same amount becomes one „+1 ★ alle“ chip;
 * everything else is summed per person (in order of first appearance), zero sums are dropped.
 */
export function starChips(view: Players, changes: readonly StarChange[]): { label: string; negative: boolean }[] {
  const seats = view.players.length
  const chips: { label: string; negative: boolean }[] = []
  let rest = [...changes]
  for (const reason of new Set(changes.map((c) => c.reason))) {
    const same = rest.filter((c) => c.reason === reason)
    const amount = same[0]?.amount ?? 0
    if (seats > 1 && same.length === seats && new Set(same.map((c) => c.seat)).size === seats && same.every((c) => c.amount === amount)) {
      chips.push({ label: `${amount < 0 ? '−' : '+'}${Math.abs(amount)} ★ alle`, negative: amount < 0 })
      rest = rest.filter((c) => c.reason !== reason)
    }
  }
  const sums = new Map<number, number>()
  for (const c of rest) sums.set(c.seat, (sums.get(c.seat) ?? 0) + c.amount)
  for (const [seat, amount] of sums) {
    if (amount !== 0) chips.push({ label: starLabel(view, { seat, amount, reason: 'Field', fromSeat: null }), negative: amount < 0 })
  }
  return chips
}

function fieldResult(view: Players, e: TimelineEntry): string {
  const who = nameOf(view, e.seat)
  switch (e.field) {
    case 'Star':
      return 'Sternenfeld.'
    case 'Question':
      if (e.hasSolution === false) {
        return e.outcome === 'Correct' || e.outcome === 'Done'
          ? 'Erzählfrage erzählt.'
          : e.outcome === 'Wrong'
            ? 'Erzählfrage nicht erzählt.'
            : 'Erzählfrage übersprungen.'
      }
      return e.outcome === 'Correct'
        ? 'Frage richtig beantwortet.'
        : e.outcome === 'Wrong'
          ? 'Frage falsch beantwortet.'
          : e.outcome === 'Skip'
            ? 'Frage übersprungen.'
            : 'Frage ohne Wertung.'
    case 'Action':
      return e.outcome === 'Correct' || e.outcome === 'Done'
        ? 'Aktion geschafft.'
        : e.outcome === 'Wrong'
          ? 'Aktion nicht geschafft.'
          : 'Aktion übersprungen.'
    case 'Elf':
      return e.targetSeat !== null
        ? `Wichtelzeit: ${who} schenkt ${nameOf(view, e.targetSeat)} einen Stern.`
        : 'Wichtelzeit: kein Stern verschenkt.'
    case 'Snow': {
      if (e.snow === 'StealFromLeader') {
        const lost = e.stars.find((s) => s.amount < 0)
        return lost
          ? `Schneekarte: ${who} nimmt ${nameOf(view, lost.seat)} ${stars(-lost.amount)} ab.`
          : 'Schneekarte: Der Schneeball fliegt ins Leere.'
      }
      if (e.snow === 'Blizzard') return 'Schneekarte: Schneesturm – das nächste Minispiel zählt doppelt.'
      return 'Schneekarte gezogen.'
    }
    default:
      return ''
  }
}

function minigameText(view: Players, e: TimelineEntry): string {
  const names = (seats: readonly number[] | null) => joinNames((seats ?? []).map((s) => nameOf(view, s)))
  let text: string
  if (e.duelists && e.duelists.length === 2) {
    const [a, b] = e.duelists as [number, number]
    const versus = `${nameOf(view, a)} gegen ${nameOf(view, b)}`
    if (e.duelOutcome === 'Winner') {
      const w = e.winners[0] ?? null
      const wi = w === null ? -1 : e.duelists.indexOf(w)
      const score =
        e.roundWins && e.roundWins.length === 2 && wi >= 0 ? ` ${e.roundWins[wi]}:${e.roundWins[1 - wi]}` : ''
      text = `${versus}: ${nameOf(view, w)} gewinnt${score}.`
      const tips = e.stars.filter((s) => s.reason === 'DuelTip').map((s) => s.seat)
      if (tips.length > 0) text += ` Richtig getippt: ${names(tips)}.`
    } else if (e.duelOutcome === 'Draw') {
      text = `${versus}: Unentschieden.`
    } else {
      text = `${versus}: ohne Wertung beendet.`
    }
  } else {
    switch (e.format) {
      case 'Estimate':
        text = `Lösung: ${e.solution ?? '–'}. ${e.winners.length ? `Am nächsten dran: ${names(e.winners)}.` : 'Niemand hat getippt.'}`
        break
      case 'WouldRather':
        text = e.chosen && e.chosen.length ? `Die meisten Stimmen: ${names(e.chosen)}.` : 'Keine Stimmen.'
        text += e.winners.length ? ` Mit der Mehrheit gestimmt: ${names(e.winners)}.` : ''
        break
      case 'Pantomime':
        text = `${nameOf(view, e.seat)} stellt „${e.solution ?? '?'}“ dar – ${
          e.guesser !== null ? `${nameOf(view, e.guesser)} hat es erraten.` : 'nicht erraten.'
        }`
        break
      default:
        text = e.winners.length ? `Gewonnen: ${names(e.winners)}.` : 'Diesmal gibt es keine Sterne.'
    }
  }
  return e.doubled ? `${text} Schneesturm: doppelte Sterne!` : text
}

/** „Schwester öffnet Geschenk 5 und 6, Papa Geschenk 5.“ – people in order of their first gift. */
function giftsText(view: Players, e: TimelineEntry): string {
  const bySeat = new Map<number, number[]>()
  for (const g of e.gifts ?? []) bySeat.set(g.seat, [...(bySeat.get(g.seat) ?? []), g.number])
  const parts = [...bySeat].map(
    ([seat, nums], i) => `${nameOf(view, seat)} ${i === 0 ? 'öffnet ' : ''}Geschenk ${joinNames(nums.map(String))}`,
  )
  return parts.length ? `${parts.join(', ')}.` : 'Keine Geschenke.'
}

export function describeEntry(view: Players, e: TimelineEntry): EntryText {
  switch (e.kind) {
    case 'Turn': {
      const six = e.roll === 6 ? ' (Sechser-Bonus)' : ''
      const head = `${nameOf(view, e.seat)} würfelt eine ${e.roll ?? '?'}${six}: ${fieldName(e.from)} → ${fieldName(e.to)}.`
      return { title: null, text: `${head} ${fieldResult(view, e)}`.trim(), detail: e.text }
    }
    case 'Minigame': {
      const format = e.format ? FORMAT_INFO[e.format].title : 'Minispiel'
      return { title: `Minispiel ${e.number ?? '?'}: ${format}`, text: minigameText(view, e), detail: e.text }
    }
    case 'Lights':
      return { title: 'Lichterkette', text: `Die ${e.lights ?? '?'}. Lichterkette am Baum leuchtet.`, detail: null }
    case 'Gifts':
      return { title: 'Bescherung', text: giftsText(view, e), detail: null }
    case 'Quiz':
      return {
        title: `Quizfrage ${e.number ?? '?'}`,
        text: `Richtige Antwort: ${e.solution ?? '–'}. ${
          e.winners.length ? `Richtig: ${joinNames(e.winners.map((s) => nameOf(view, s)))}.` : 'Niemand lag richtig.'
        }`,
        detail: e.text,
      }
  }
}

/** Does this entry concern `seat` (actor, target, guesser, duelist, winner, chosen, gift opener or star change)? */
export function involves(e: TimelineEntry, seat: number): boolean {
  return (
    e.seat === seat ||
    e.targetSeat === seat ||
    e.guesser === seat ||
    (e.duelists?.includes(seat) ?? false) ||
    e.winners.includes(seat) ||
    (e.chosen?.includes(seat) ?? false) ||
    (e.gifts?.some((g) => g.seat === seat) ?? false) ||
    e.stars.some((s) => s.seat === seat)
  )
}

function primarySeat(e: TimelineEntry): number | null {
  switch (e.kind) {
    case 'Turn':
      return e.seat
    case 'Minigame':
      if (e.duelists && e.duelists.length > 0) return e.winners[0] ?? e.duelists[0] ?? null
      return e.seat ?? (e.winners.length === 1 ? (e.winners[0] ?? null) : null)
    default:
      return null
  }
}

/** Groups (already chronological) entries: „Etappe n“ → „Runde 1/2“, „Lichterkette und Bescherung“; quiz → „Finale“. */
export function groupTimeline(view: Players, entries: readonly TimelineEntry[], filterSeat: number | null): TimelineGroup[] {
  const groups: TimelineGroup[] = []
  entries.forEach((e, index) => {
    if (filterSeat !== null && !involves(e, filterSeat)) return
    const finale = e.kind === 'Quiz'
    const groupKey = finale ? 'finale' : `s${e.stage}`
    let group = groups.find((g) => g.key === groupKey)
    if (!group) {
      group = { key: groupKey, title: finale ? 'Finale' : `Etappe ${e.stage}`, sections: [] }
      groups.push(group)
    }
    const sectionTitle = finale ? 'Abschlussquiz' : e.round > 0 ? `Runde ${e.round}` : 'Lichterkette und Bescherung'
    let section = group.sections[group.sections.length - 1]
    if (!section || section.title !== sectionTitle) {
      section = { title: sectionTitle, items: [] }
      group.sections.push(section)
    }
    section.items.push({
      key: `${index}`,
      kind: e.kind,
      seat: primarySeat(e),
      ...describeEntry(view, e),
      stars: starChips(view, e.stars).map((c, i) => ({ key: `${i}`, ...c })),
    })
  })
  return groups
}
