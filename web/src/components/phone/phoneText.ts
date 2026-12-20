/**
 * Pure helpers for the phone controller (/play): texts and input normalisation.
 * No Vue, no three.js – keeps the phone bundle small and the logic unit-testable.
 */
import type { Figure, InputKind, MinigameFormat, PlayerView } from '../../types/views'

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
        return { title: 'Duell!', detail: 'Duell – Anzeige folgt. Schau aufs iPad.' }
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

