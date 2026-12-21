/**
 * Pure helpers for the phone controller (/play): texts and input normalisation.
 * No Vue, no three.js – keeps the phone bundle small and the logic unit-testable.
 */
import type {
  DuelFormat,
  DuelRound,
  Figure,
  InputKind,
  MinigameFormat,
  PlayerDuelView,
  PlayerView,
  SnowballSpot,
} from '../../types/views'

export interface StatusText {
  title: string
  detail: string
}

type StatusSource = Pick<PlayerView, 'phase' | 'previousPhase' | 'activeSeat' | 'seat' | 'seatNames'> &
  Partial<Pick<PlayerView, 'minigameFormat'>>

/** Answers „Wer ist dran? Was passiert gerade?“ for the calm waiting screen. */
export function waitingStatus(v: StatusSource): StatusText {
  const active = v.activeSeat
  const isMe = active !== null && active === v.seat
  const activeName = active !== null ? (v.seatNames[active] ?? `Platz ${active + 1}`) : null
  switch (v.phase) {
    case 'Lobby':
      return { title: 'Gleich geht’s los', detail: 'Die Spielleitung bereitet das Spiel am iPad vor.' }
    case 'AwaitRoll':
      if (isMe) return { title: 'Du bist dran!', detail: 'Würfle am iPad.' }
      return activeName
        ? { title: `${activeName} ist dran`, detail: 'Schau aufs iPad.' }
        : { title: 'Es wird gewürfelt', detail: 'Schau aufs iPad.' }
    case 'ResolveField':
      if (isMe) return { title: 'Dein Feld', detail: 'Schau aufs iPad – dort steht, was zu tun ist.' }
      return activeName
        ? { title: `${activeName} ist dran`, detail: 'Das Feld wird gerade aufgelöst – schau aufs iPad.' }
        : { title: 'Feld wird aufgelöst', detail: 'Schau aufs iPad.' }
    case 'MinigameIntro':
      return { title: 'Minispiel!', detail: 'Die Aufgabe wird gerade am iPad erklärt.' }
    case 'GroupInput':
      if (v.minigameFormat === 'ReactionDuel' || v.minigameFormat === 'SnowballDuel' || v.minigameFormat === 'TableDuel')
        return { title: 'Duell!', detail: 'Zwei treten gegeneinander an – schau aufs iPad.' }
      if (v.minigameFormat === 'WouldRather')
        return { title: 'Abstimmung auf Papier', detail: 'Diesmal wird am Tisch auf Zetteln abgestimmt.' }
      if (v.minigameFormat === 'Estimate' || v.minigameFormat === 'FinalQuiz')
        return { title: 'Eingabe am iPad', detail: 'Deine Antwort wird diesmal am iPad eingetragen.' }
      // Pantomime has no phone input (performer sees the term separately).
      return { title: 'Pantomime läuft', detail: 'Rate laut mit – wer zuerst richtig liegt, bekommt Sterne.' }
    case 'GroupReveal':
      return { title: 'Auflösung', detail: 'Das Ergebnis steht auf dem iPad.' }
    case 'GiftOpening':
      return { title: 'Bescherung läuft', detail: 'Die Geschenke werden am iPad der Reihe nach geöffnet.' }
    case 'MissionReveal':
      return { title: 'Missionen', detail: 'Jetzt werden die geheimen Missionen aufgedeckt.' }
    case 'FinalQuiz':
      return { title: 'Großes Finale!', detail: 'Die Finalfragen kommen gleich.' }
    case 'Finished':
      return { title: 'Siegerehrung', detail: 'Die Siegerehrung läuft auf dem iPad. Frohe Weihnachten!' }
    case 'Paused':
      return { title: 'Pause', detail: 'Das Spiel geht gleich weiter.' }
    default:
      return { title: 'Schau aufs iPad', detail: '' }
  }
}

/**
 * Normalises an estimate typed on the phone: accepts German thousands separators
 * („1.440“, „1 440“, „1’440“) like the server (`ParseEstimate`). Returns the integer
 * as plain digit string, or null if it is not a whole number.
 */
export function normalizeEstimate(raw: string): string | null {
  const cleaned = raw.trim().replace(/[.\s'’  ]/g, '')
  if (!/^-?\d{1,15}$/.test(cleaned)) return null
  const n = Number(cleaned)
  return Number.isSafeInteger(n) ? String(n) : null
}

/** German number formatting with thousands separators (1440 → „1.440“). */
export function formatNumber(value: string): string {
  const n = Number(value)
  return Number.isFinite(n) && value.trim() !== '' ? n.toLocaleString('de-DE') : value
}

/** Human-readable own submission (number, name or option text). */
export function describeSubmission(
  kind: InputKind,
  value: string,
  seatNames: readonly string[],
  options: readonly string[] | null,
): string {
  const idx = Number(value)
  switch (kind) {
    case 'Number':
      return formatNumber(value)
    case 'Seat':
      return seatNames[idx] ?? value
    case 'Choice':
      return options?.[idx] ?? value
    default:
      return value
  }
}

/** Short headline for the pending input. */
export function inputTitle(format: MinigameFormat): string {
  switch (format) {
    case 'Estimate':
      return 'Schätzfrage'
    case 'WouldRather':
      return 'Wer würde eher …?'
    case 'FinalQuiz':
      return 'Finalfrage'
    default:
      return 'Deine Eingabe'
  }
}

/** Figure badge data (CSS badge, no 3D and no emoji font needed). */
export const FIGURE_BADGE: Record<Figure, { label: string; initial: string; color: string }> = {
  santa: { label: 'Weihnachtsmann', initial: 'W', color: '#b3202e' },
  elf: { label: 'Elf', initial: 'E', color: '#2f8a3c' },
  reindeer: { label: 'Rentier', initial: 'R', color: '#8a5a36' },
  snowman: { label: 'Schneemann', initial: 'S', color: '#5b84b8' },
  gingerbread: { label: 'Lebkuchen', initial: 'L', color: '#b8733a' },
}

/** Normalises a join code as typed: uppercase, only letters/digits, max 6 chars. */
export function normalizeCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6)
}


// ---------- Duels (CO-05 … CO-07) ----------

export const DUEL_NAMES: Record<DuelFormat, string> = {
  ReactionDuel: 'Reaktionsduell',
  SnowballDuel: 'Schneeballduell hinter dem Fass',
  TableDuel: 'Tischduell',
  TargetThrow: 'Schneeball-Zielwurf',
  CookieFlick: 'Plätzchen-Schnippen',
  BaublePong: 'Kugel-Pong',
  SledGolf: 'Rodel-Golf',
}

export const SPOTS: readonly SnowballSpot[] = ['Left', 'Top', 'Right']

const SPOT_LABEL: Record<SnowballSpot, string> = { Left: 'Links', Top: 'Oben', Right: 'Rechts' }

export function spotLabel(spot: SnowballSpot | null): string {
  return spot ? SPOT_LABEL[spot] : '–'
}

const nameOf = (names: readonly string[], seat: number | null) =>
  seat === null ? '' : (names[seat] ?? `Platz ${seat + 1}`)

const stars = (n: number) => (n === 1 ? '1 Stern' : `${n} Sterne`)

export interface DuelHeader {
  kicker: string
  title: string
  detail: string
}

/** Headline of the duel screen for this seat (before the decision). */
export function duelHeader(duel: PlayerDuelView, names: readonly string[]): DuelHeader {
  const kicker = DUEL_NAMES[duel.format] + (duel.doubled ? ' · Schneesturm: doppelte Sterne' : '')
  const [a, b] = [nameOf(names, duel.seats[0] ?? null), nameOf(names, duel.seats[1] ?? null)]
  if (duel.role === 'Spectator') {
    const tipStars = stars(duel.doubled ? 2 : 1)
    if (duel.canTip)
      return {
        kicker,
        title: 'Wer gewinnt das Duell?',
        detail: `${a} gegen ${b}. Richtiger Tipp: ${tipStars}. Du kannst bis zum Start umentscheiden.`,
      }
    return {
      kicker,
      title: duel.myTip === null ? 'Kein Tipp abgegeben' : `Dein Tipp: ${nameOf(names, duel.myTip)}`,
      detail: duel.tipsLocked ? `Tipps sind gesperrt. ${a} gegen ${b} – schau aufs iPad.` : `${a} gegen ${b} – schau aufs iPad.`,
    }
  }
  const opp = nameOf(names, duel.opponentSeat)
  const title = `Du bist im Duell gegen ${opp}`
  switch (duel.format) {
    case 'ReactionDuel':
      return { kicker, title, detail: 'Warte auf „JETZT!“ und tippe dann so schnell du kannst. Wer zuerst 2 Runden gewinnt, siegt.' }
    case 'SnowballDuel':
      return { kicker, title, detail: `Du entscheidest, wo du hinter deinem Fass rauskommst und wohin du wirfst. Wer ${opp} trifft, ohne selbst getroffen zu werden, gewinnt.` }
    case 'TableDuel':
      return { kicker, title, detail: 'Spielt es am Tisch aus – das iPad entscheidet.' }
    default:
      return {
        kicker,
        title,
        detail: `Gleich spielst du hier auf deinem Handy, ${opp} auf dem eigenen – mit denselben Bedingungen. Mehr Punkte gewinnt.`,
      }
  }
}

/** Skill duel live score per duelist, e.g. „Papa: 5 Punkte (1/3)“, „Mama: 18 Punkte – fertig“. */
export function skillLaneLines(duel: PlayerDuelView, me: number, names: readonly string[]): string[] {
  const skill = duel.skill
  if (!skill) return []
  return skill.lanes.map((l) => {
    const who = l.seat === me ? 'Du' : nameOf(names, l.seat)
    const pts = `${l.score} ${l.score === 1 ? 'Punkt' : 'Punkte'}`
    if (l.finished) return `${who}: ${pts} – fertig`
    if (l.attemptPoints.length === 0) return `${who}: ${duel.roundOpen ? 'spielt …' : 'noch nicht gespielt'}`
    return `${who}: ${pts} (${l.attemptPoints.length}/${skill.attempts})`
  })
}

/** Running score, e.g. „Papa 1 : 0 Mama“ (reaction duel), else null. */
export function duelScore(duel: PlayerDuelView, names: readonly string[]): string | null {
  if (duel.format !== 'ReactionDuel') return null
  const [a, b] = duel.seats
  return `${nameOf(names, a ?? null)} ${duel.roundWins[0] ?? 0} : ${duel.roundWins[1] ?? 0} ${nameOf(names, b ?? null)}`
}

/** Result of one resolved round from the view of `me` (duelist or spectator). */
export function duelRoundText(round: DuelRound, format: DuelFormat, me: number, names: readonly string[]): StatusText {
  if (round.outcome === 'Aborted') return { title: 'Runde abgebrochen', detail: 'Die Spielleitung startet die Runde neu.' }
  const self = round.entries.find((e) => e.seat === me) ?? null
  const other = self ? (round.entries.find((e) => e.seat !== me) ?? null) : null
  const name = (seat: number) => (seat === me ? 'Du' : nameOf(names, seat))
  const winner = round.winnerSeat
  if (round.entries.some((e) => e.score !== null && e.score !== undefined)) {
    const pts = (e: { score?: number | null }) => `${e.score ?? 0}`
    const detail = round.entries.map((e) => `${name(e.seat)}: ${pts(e)} ${e.score === 1 ? 'Punkt' : 'Punkte'}`).join(' · ')
    if (winner === null) return { title: 'Gleich viele Punkte – Unentschieden!', detail }
    return { title: winner === me ? 'Du hast mehr Punkte!' : `${nameOf(names, winner)} hat mehr Punkte`, detail }
  }
  if (format === 'ReactionDuel') {
    const ms = (e: { reactionMs: number | null; falseStart: boolean }) => (e.falseStart ? 'zu früh' : `${e.reactionMs} ms`)
    const detail = round.entries.map((e) => `${name(e.seat)}: ${ms(e)}`).join(' · ')
    if (winner === null)
      return { title: round.entries.every((e) => e.falseStart) ? 'Beide zu früh – nochmal!' : 'Gleich schnell – nochmal!', detail }
    return { title: winner === me ? 'Runde an dich!' : `Runde an ${nameOf(names, winner)}`, detail }
  }
  // Snowball
  const detail = round.entries
    .map((e) => `${name(e.seat)}: raus ${spotLabel(e.peek)}, Wurf ${spotLabel(e.throw)}`)
    .join(' · ')
  if (winner === null) {
    const both = round.entries.every((e) => e.hitOpponent)
    return { title: both ? 'Beide getroffen – nochmal!' : 'Beide daneben – nochmal!', detail }
  }
  if (self && other) {
    return winner === me
      ? { title: `Treffer! Du hast ${nameOf(names, other.seat)} erwischt.`, detail }
      : { title: `${nameOf(names, other.seat)} hat dich getroffen!`, detail }
  }
  const loser = round.entries.find((e) => e.seat !== winner)?.seat ?? null
  return { title: `${nameOf(names, winner)} trifft ${nameOf(names, loser)}!`, detail }
}

export interface DuelRevealText {
  title: string
  /** Own stars from this duel, e.g. „+2 ★ für dich“, or null if nothing to say. */
  award: string | null
  /** Spectators: whether the tip was right, else null. */
  tip: string | null
}

/** Reveal (stage Decided): winner/draw, own stars, tip result. */
export function duelRevealText(duel: PlayerDuelView, me: number, names: readonly string[]): DuelRevealText {
  const winner = duel.winnerSeat
  let title: string
  switch (duel.outcome) {
    case 'Winner':
      title = winner === me ? 'Du hast das Duell gewonnen!' : `${nameOf(names, winner)} gewinnt das Duell!`
      break
    case 'Draw':
      title = 'Unentschieden!'
      break
    default:
      title = 'Duell ohne Wertung beendet'
  }
  const award =
    duel.outcome === 'Cancelled' || duel.myAward === null
      ? null
      : duel.myAward > 0
        ? `+${duel.myAward} ★ für dich`
        : 'Diesmal kein Stern für dich'
  let tip: string | null = null
  if (duel.role === 'Spectator' && duel.outcome !== 'Cancelled') {
    if (duel.myTip === null) tip = 'Du hattest nicht getippt.'
    else if (duel.outcome === 'Draw') tip = `Unentschieden – kein Tipp zählt (dein Tipp: ${nameOf(names, duel.myTip)}).`
    else if (duel.myTip === winner) tip = `Dein Tipp auf ${nameOf(names, duel.myTip)} war richtig!`
    else tip = `Dein Tipp auf ${nameOf(names, duel.myTip)} lag daneben.`
  }
  return { title, award, tip }
}
