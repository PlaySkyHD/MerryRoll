/**
 * Pure helpers for the iPad table flow (no Vue, no DOM) – unit tested in logic.test.ts.
 */
import type { GameCommand, PlayerSetup } from '../../net/commands'
import type { SessionInfo } from '../../net/api'
import type { HostCredentials } from '../../net/storage'
import type { BoardView, DuelBlock, Figure, MinigameFormat, MinigameReveal, PlayerSummary } from '../../types/views'

/** Gift count range offered in the lobby (GameRules.Default). */
export const MIN_GIFTS = 4
export const MAX_GIFTS = 15
export const MAX_NAME_LENGTH = 20

export type PrimaryCommand = GameCommand | 'home' | null

export interface PrimaryAction {
  label: string
  /** Command to send, `'home'` to leave the board, or null if the action needs a local choice first. */
  command: PrimaryCommand
}

/** The one highlighted next action per phase (TU-02). Returns null if there is none (e.g. Wichtel needs a pick). */
export function primaryAction(view: BoardView): PrimaryAction | null {
  const mg = view.minigame
  switch (view.phase) {
    case 'Lobby':
      return { label: "Los geht's!", command: { type: 'StartGame' } }
    case 'AwaitRoll':
      return view.turnId ? { label: 'Würfeln', command: { type: 'Roll', turnId: view.turnId } } : null
    case 'ResolveField': {
      const card = view.fieldCard
      if (!card || !view.turnId) return null
      switch (card.kind) {
        case 'Star':
        case 'Snow':
          return { label: 'Weiter', command: { type: 'ResolveField', turnId: view.turnId, outcome: 'Done' } }
        case 'Question':
          return {
            label: card.answer ? 'Richtig' : 'Erzählt',
            command: { type: 'ResolveField', turnId: view.turnId, outcome: 'Correct' },
          }
        case 'Action':
          return { label: 'Geschafft', command: { type: 'ResolveField', turnId: view.turnId, outcome: 'Done' } }
        case 'Elf':
          return { label: 'Person wählen', command: null }
      }
      return null
    }
    case 'MinigameIntro':
      if (!mg) return null
      return { label: mg.duel ? 'Weiter zu den Tipps' : 'Eingabe starten', command: { type: 'OpenMinigameInput', taskId: mg.taskId } }
    case 'GroupInput':
      if (!mg) return null
      if (mg.duel) {
        // Duels: the host starts rounds; during a round the duelists (or the table) decide.
        if (mg.duel.stage === 'Tipping') return { label: 'Duell starten', command: { type: 'StartDuelRound', taskId: mg.taskId } }
        if (mg.duel.stage === 'BetweenRounds') return { label: 'Nächste Runde', command: { type: 'StartDuelRound', taskId: mg.taskId } }
        return null
      }
      return { label: 'Auflösen', command: { type: 'CloseInput', taskId: mg.taskId } }
    case 'GroupReveal':
      if (!mg) return null
      if (mg.duel) return { label: mg.duel.outcome === 'Cancelled' ? 'Weiter' : 'Wertung bestätigen', command: { type: 'ConfirmMinigame', taskId: mg.taskId } }
      return { label: 'Sterne vergeben', command: { type: 'ConfirmMinigame', taskId: mg.taskId } }
    case 'GiftOpening': {
      const g = giftProgress(view)
      if (!g) return null
      if (g.current) return { label: 'Geschenk geöffnet', command: { type: 'ConfirmGift', giftId: g.current.giftId } }
      return { label: g.finishLabel, command: { type: 'FinishGifting' } }
    }
    case 'MissionReveal':
      return { label: 'Weiter zum Quiz', command: { type: 'Continue' } }
    case 'FinalQuiz':
      return { label: 'Abschlussquiz starten', command: { type: 'Continue' } }
    case 'Finished':
      return { label: 'Zur Startseite', command: 'home' }
    case 'Paused':
      return { label: 'Weiterspielen', command: { type: 'Resume' } }
  }
  return null
}

export interface GiftProgress {
  /** Next gift to open, or null when all are opened. */
  current: { giftId: string; seat: number; number: number } | null
  opened: number
  total: number
  isLastStage: boolean
  finishLabel: string
}

export function giftProgress(view: BoardView): GiftProgress | null {
  const g = view.gifts
  if (!g) return null
  const isLastStage = g.stage >= view.stageCount
  return {
    current: g.order[g.openedCount] ?? null,
    opened: g.openedCount,
    total: g.order.length,
    isLastStage,
    finishLabel: isLastStage ? 'Weiter zum Finale' : 'Weiter zur nächsten Etappe',
  }
}

/** Released estimates, closest first (ties by seat). */
export function sortEstimates<T extends { seat: number; distance: number }>(estimates: readonly T[]): T[] {
  return [...estimates].sort((a, b) => a.distance - b.distance || a.seat - b.seat)
}

export const FORMAT_INFO: Record<MinigameFormat, { title: string; explanation: string }> = {
  Estimate: {
    title: 'Schätzfrage',
    explanation: 'Alle tippen geheim eine Zahl. Wer am nächsten dran ist, bekommt 2 Sterne – bei Gleichstand alle.',
  },
  WouldRather: {
    title: 'Wer würde eher …?',
    explanation:
      'Alle stimmen geheim für eine Person. Gezeigt wird nur, wie viele Stimmen jemand bekommt. Wer mit der Mehrheit stimmt, bekommt 2 Sterne.',
  },
  Pantomime: {
    title: 'Pantomime',
    explanation:
      'Nur die darstellende Person sieht den Begriff und stellt ihn ohne Worte dar. Wer zuerst richtig rät, bekommt mit ihr je 2 Sterne. 45 Sekunden Zeit.',
  },
  FinalQuiz: {
    title: 'Abschlussquiz',
    explanation: 'Alle antworten geheim. Jede richtige Antwort bringt 1 Stern.',
  },
  ReactionDuel: {
    title: 'Reaktionsduell',
    explanation:
      'Zwei treten gegeneinander an: Wer nach „JETZT!“ schneller tippt, gewinnt die Runde – zu früh ist ein Fehlstart. Zwei Rundensiege entscheiden. Sieg 2 Sterne, richtiger Tipp 1 Stern.',
  },
  SnowballDuel: {
    title: 'Schneeballduell hinter dem Fass',
    explanation:
      'Beide wählen geheim, wo sie hinter dem Fass rauskommen und wohin sie werfen – geraten wird, wo das Gegenüber rauskommt. Wer als Einzige(r) trifft, gewinnt. Nach fünf Runden ohne Entscheidung: Unentschieden. Sieg 2 Sterne, richtiger Tipp 1 Stern.',
  },
  TableDuel: {
    title: 'Tischduell',
    explanation:
      'Zwei treten am Tisch gegeneinander an, die Spielleitung wählt den Sieger. Sieg 2 Sterne, richtiger Tipp 1 Stern, Unentschieden je 1 Stern.',
  },
  TargetThrow: {
    title: 'Schneeball-Zielwurf',
    explanation:
      'Beide werfen am eigenen Handy je 3 Schneebälle per Wisch auf die Zielscheibe des Schneemanns – der Wind weht bei beiden gleich. Mitte 10, dann 5, 3, 1 Punkt. Gleiche Bedingungen für beide, mehr Punkte gewinnt. Sieg 2 Sterne, richtiger Tipp 1 Stern, Gleichstand je 1 Stern.',
  },
  CookieFlick: {
    title: 'Plätzchen-Schnippen',
    explanation: 'Beide schnippen am eigenen Handy Plätzchen mit dem Finger – 3 Versuche. Gleiche Bedingungen für beide, mehr Punkte gewinnt. Sieg 2 Sterne, richtiger Tipp 1 Stern, Gleichstand je 1 Stern.',
  },
  BaublePong: {
    title: 'Kugel-Pong',
    explanation: 'Beide werfen am eigenen Handy Christbaumkugeln per Wisch in die Becher – 6 Würfe. Gleiche Bedingungen für beide, mehr Punkte gewinnt. Sieg 2 Sterne, richtiger Tipp 1 Stern, Gleichstand je 1 Stern.',
  },
  SledGolf: {
    title: 'Rodel-Golf',
    explanation: 'Beide schubsen am eigenen Handy den Schlitten über 2 Bahnen ins Ziel – wenige Stöße bringen viele Punkte. Gleiche Bedingungen für beide, mehr Punkte gewinnt. Sieg 2 Sterne, richtiger Tipp 1 Stern, Gleichstand je 1 Stern.',
  },
}

/** "A", "A und B", "A, B und C". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`
}

export function nameOf(view: Pick<BoardView, 'players'>, seat: number | null | undefined): string {
  if (seat === null || seat === undefined) return ''
  return view.players[seat]?.name ?? `Platz ${seat + 1}`
}

/** How many paper-vote winners the host has picked (TU-28). */
export function winnersChosenText(count: number): string {
  return count === 0 ? 'Noch niemand gewählt' : `${count} Gewinner gewählt`
}

/** What to ask before the group input closes, or null when it can close right away (TU-28). */
export function closeQuestion(input: {
  paperVotes: boolean
  winners: number
  submitted: number
  players: number
}): { title: string; text: string } | null {
  if (input.paperVotes) {
    return input.winners > 0
      ? null
      : { title: 'Noch keine Gewinner gewählt', text: 'So bekommt niemand Sterne. Trotzdem auflösen?' }
  }
  return input.submitted < input.players
    ? { title: 'Noch nicht alle fertig', text: `Erst ${input.submitted} von ${input.players} haben abgegeben. Trotzdem auflösen?` }
    : null
}

/** Short German summary of who gets which stars in a reveal. */
export function winnersText(view: Pick<BoardView, 'players'>, reveal: Pick<MinigameReveal, 'winners' | 'points'>): string {
  if (reveal.winners.length === 0) return 'Diesmal gibt es keine Sterne.'
  const amounts = new Set(reveal.points.map((p) => p.amount))
  const names = joinNames(reveal.winners.map((s) => nameOf(view, s)))
  if (amounts.size === 1) {
    const n = [...amounts][0]!
    const each = reveal.winners.length > 1 ? 'je ' : ''
    return `${names}: ${each}+${n} ${n === 1 ? 'Stern' : 'Sterne'}`
  }
  return names
}

/**
 * Duel result line (TU-15): outcome plus every booked point, e.g.
 * „Papa gewinnt das Duell. +2 ★ Papa, +1 ★ Nic (Tipp)“. Points of spectators are marked as tips.
 */
export function duelResultText(
  view: Pick<BoardView, 'players'>,
  duel: Pick<DuelBlock, 'outcome' | 'winnerSeat'> & Partial<Pick<DuelBlock, 'seats'>>,
  reveal: Pick<MinigameReveal, 'points'>,
): string {
  const head =
    duel.outcome === 'Winner'
      ? `${nameOf(view, duel.winnerSeat)} gewinnt das Duell.`
      : duel.outcome === 'Draw'
        ? 'Unentschieden.'
        : 'Duell ohne Wertung beendet.'
  if (reveal.points.length === 0) return duel.outcome === 'Cancelled' ? `${head} Niemand bekommt Sterne.` : head
  const tip = (seat: number) => (duel.seats && !duel.seats.includes(seat) ? ' (Tipp)' : '')
  return `${head} ${reveal.points.map((p) => `+${p.amount} ★ ${nameOf(view, p.seat)}${tip(p.seat)}`).join(', ')}`
}

/**
 * Seconds left on the pantomime timer. The server value is a snapshot taken when the view was
 * built; while running we count down locally from the moment the view arrived.
 */
export function timerSeconds(remaining: number, running: boolean, receivedAtMs: number, nowMs: number): number {
  if (!running) return Math.max(0, remaining)
  return Math.max(0, Math.ceil(remaining - (nowMs - receivedAtMs) / 1000))
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** „Fortsetzen“ is only offered if a main game exists AND this device holds its host token. */
export function startOptions(main: SessionInfo | null, host: HostCredentials | null) {
  const mine = !!main && !!host && host.sessionId === main.sessionId
  return { canContinue: mine, foreignGame: !!main && !mine }
}

export function draftFromPlayers(players: readonly PlayerSummary[]): PlayerSetup[] {
  return players.map((p) => ({ name: p.name, figure: p.figure, giftCount: p.giftsTotal }))
}

/** Picks `figure` for `seat`; whoever had it gets the seat's old figure (figures stay unique). */
export function pickFigure(draft: readonly PlayerSetup[], seat: number, figure: Figure): PlayerSetup[] {
  const next = draft.map((p) => ({ ...p }))
  const me = next[seat]
  if (!me) return next
  const other = next.find((p, i) => i !== seat && p.figure === figure)
  if (other) other.figure = me.figure
  me.figure = figure
  return next
}

export function clampGifts(n: number): number {
  return Math.min(MAX_GIFTS, Math.max(MIN_GIFTS, Math.round(n)))
}

/** German validation message for the lobby, or null if the setup can be sent. */
export function lobbyError(draft: readonly PlayerSetup[]): string | null {
  for (const [i, p] of draft.entries()) {
    const n = p.name.trim()
    if (n.length === 0) return `Platz ${i + 1} braucht einen Namen.`
    if (n.length > MAX_NAME_LENGTH) return `Namen dürfen höchstens ${MAX_NAME_LENGTH} Zeichen haben.`
    if (p.giftCount < MIN_GIFTS || p.giftCount > MAX_GIFTS) return `Geschenke: ${MIN_GIFTS} bis ${MAX_GIFTS}.`
  }
  if (new Set(draft.map((p) => p.figure)).size !== draft.length) return 'Jede Figur darf nur einmal vorkommen.'
  return null
}

export function sameDraft(a: readonly PlayerSetup[], b: readonly PlayerSetup[]): boolean {
  return a.length === b.length && a.every((p, i) => p.name.trim() === b[i]!.name && p.figure === b[i]!.figure && p.giftCount === b[i]!.giftCount)
}

/** Keypad editing for the numeric estimate input. */
export function keypad(current: string, key: string): string {
  if (key === 'back') return current.slice(0, -1)
  if (key === 'clear') return ''
  if (key === '-') return current.startsWith('-') ? current.slice(1) : `-${current}`
  if (!/^\d$/.test(key)) return current
  const digits = current.replace('-', '')
  if (digits.length >= 12) return current
  if (digits === '0') return current.replace('0', key)
  return current + key
}

/** Formats a digit string with German thousands separators for display ("12345" → "12.345"). */
export function groupDigits(value: string | number): string {
  const s = String(value)
  const neg = s.startsWith('-')
  const d = neg ? s.slice(1) : s
  return (neg ? '−' : '') + d.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/**
 * CSS px that the open dock panel covers at the bottom of the board page
 * (`panelTops`: top edges of the dock's children relative to the page), or 0
 * if there is no panel or it fits inside the regular HUD inset `hudBottom`.
 */
export function panelCover(pageHeight: number, panelTops: readonly number[], hudBottom: number): number {
  if (panelTops.length === 0 || !(pageHeight > 0)) return 0
  const cover = Math.round(pageHeight - Math.min(...panelTops))
  return cover > hudBottom ? Math.min(cover, pageHeight) : 0
}
