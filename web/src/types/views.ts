/**
 * View contracts between server and web clients.
 *
 * Source of truth for the meaning is docs/architecture.md ("Ansichten (DTOs)")
 * and docs/game-design.md. The server (`ViewProjector` in MerryRoll.Domain)
 * mirrors these shapes as camelCase JSON:
 *
 * - Property names: camelCase.
 * - Enums are serialized as strings, never as numbers:
 *   `Phase`, `FieldKind`, `MinigameFormat`, `SessionKind` use PascalCase member
 *   names (C# default `JsonStringEnumConverter` without naming policy);
 *   `Figure` uses lowercase ids (`santa`, `elf`, ...), as they are content ids.
 * - Absent optional data is `null` (not omitted), so clients can rely on keys.
 * - Seats are 0-based integers (0 = Platz 0 / Papa). `players` is ordered by seat.
 * - Field indices are 0-based, 0..boardSize-1 (boardSize = 24, field 0 = Start).
 *
 * Secrets (solutions before reveal, vote assignments, missions, pantomime
 * terms of other seats) must never appear in `BoardView`.
 */

/** Game phases, see docs/architecture.md "Phasen". */
export type Phase =
  | 'Lobby'
  | 'AwaitRoll'
  | 'ResolveField'
  | 'MinigameIntro'
  | 'GroupInput'
  | 'GroupReveal'
  | 'GiftOpening'
  | 'MissionReveal'
  | 'FinalQuiz'
  | 'Finished'
  | 'Paused'

export const PHASES: readonly Phase[] = [
  'Lobby',
  'AwaitRoll',
  'ResolveField',
  'MinigameIntro',
  'GroupInput',
  'GroupReveal',
  'GiftOpening',
  'MissionReveal',
  'FinalQuiz',
  'Finished',
  'Paused',
]

/** Player figures. Unique per session (ConfigurePlayers validates). */
export type Figure = 'santa' | 'elf' | 'reindeer' | 'snowman' | 'gingerbread'

export const FIGURES: readonly Figure[] = ['santa', 'elf', 'reindeer', 'snowman', 'gingerbread']

/** Board field kinds. There are deliberately no gift fields. */
export type FieldKind = 'Star' | 'Question' | 'Action' | 'Elf' | 'Snow'

export type SessionKind = 'Main' | 'Trial'

/** Minigame formats; `FinalQuiz` is used for the three final questions. */
export type MinigameFormat = 'Estimate' | 'WouldRather' | 'Pantomime' | 'FinalQuiz'

/** One field of the circular board. */
export interface BoardField {
  /** 0..boardSize-1; 0 is the start field. */
  index: number
  kind: FieldKind
}

/** Public summary of one seat, as shown on the iPad. */
export interface PlayerSummary {
  /** 0-based seat; equals the index in `BoardView.players`. */
  seat: number
  /** 1–20 characters. */
  name: string
  figure: Figure
  /** Current field index 0..boardSize-1. */
  position: number
  /** Total stars, never negative. */
  stars: number
  giftsOpened: number
  /** Gift count configured in the lobby (4–6). */
  giftsTotal: number
  /** True while a controller device for this seat is connected. */
  connected: boolean
}

/** Result of the most recent roll; the board animates from `from` to `to`. */
export interface LastRoll {
  /** Turn id `s{stage}-r{round}-p{seat}`; lets clients animate each roll exactly once. */
  turnId: string
  seat: number
  /** Die value 1..6. */
  value: number
  /** Field index before the move. */
  from: number
  /** Field index after the move: (from + value) mod boardSize. */
  to: number
  /** True if the roll earned the bonus star (a six). */
  isBonus: boolean
}

/**
 * Public card for the field action of the current turn (question/action/snow).
 * Read aloud at the table, therefore public – but never contains a solution.
 */
export interface FieldCard {
  turnId: string
  kind: FieldKind
  /** Stable content id of the drawn card, or null for Star/Elf fields. */
  cardId: string | null
  /** Card text in German, or null if the field has no card. */
  text: string | null
  /** Trivia solution; the iPad hides it until the host taps „Lösung zeigen“. */
  answer: string | null
  /** Easier variant for action cards. */
  alternative: string | null
  /** Snow effect applied (None, StarsAll, StarsSelf, StarsLowest, Blizzard, StealFromLeader), else null. Awards may be negative for a snowball. */
  snowEffect: string | null
  /** Stars booked automatically on landing (star field, snow card). */
  awards: { seat: number; amount: number }[]
}

export interface MinigameTimer {
  durationSeconds: number
  remainingSeconds: number
  running: boolean
}

/** Released results of a minigame, only present in `GroupReveal`. */
export interface MinigameReveal {
  /** Estimate: released guesses per seat (only after CloseInput). */
  estimates: { seat: number; value: number; distance: number }[] | null
  /** WouldRather: vote totals per seat, never the assignment of votes. */
  voteTotals: { seat: number; count: number }[] | null
  /** Solution text, or null if the format has none. */
  solution: string | null
  explanation: string | null
  /** Pantomime: first correct guesser, else null. */
  guesserSeat: number | null
  /** Final quiz: seats that answered correctly, else null. */
  correctSeats: number[] | null
  winners: number[]
  /** Stars to be booked on ConfirmMinigame (already doubled by snowstorm). */
  points: { seat: number; amount: number }[]
}

export interface MinigameBlock {
  /** `mg1`..`mg10` or `quiz1`..`quiz3`. */
  taskId: string
  /** 1..10 for minigames, 1..3 for the final quiz. */
  number: number
  format: MinigameFormat
  /** Public question/prompt in German. Null for pantomime (term is secret). */
  question: string | null
  /** Answer options for choice questions (final quiz), else null. */
  options: string[] | null
  /** Seat performing the pantomime, else null. */
  performerSeat: number | null
  /** Submission status per seat, ordered by seat. */
  submitted: boolean[]
  /** Pantomime timer, else null. */
  timer: MinigameTimer | null
  /** True if a snowstorm doubles this minigame. */
  doubled: boolean
  /** Would-rather: host entered paper vote totals (no per-person votes). */
  paperVotes: boolean
  /** Only in GroupReveal (or FinalQuiz reveal), else null. */
  reveal: MinigameReveal | null
}

export interface GiftOpeningBlock {
  /** Stage 1..5 this gift opening belongs to. */
  stage: number
  /** Order of gifts to open in this gift opening. */
  order: { giftId: string; seat: number; number: number }[]
  /** Number of confirmed openings in `order`; `order[openedCount]` is next. */
  openedCount: number
  /** Gift id that `UndoGift` would revert, or null. */
  lastConfirmedGiftId: string | null
}

/** Public board view (iPad / shared screen). Sent as SignalR `Board(BoardView)`. */
export interface BoardView {
  sessionId: string
  sessionKind: SessionKind
  /** Snapshot version; clients send it back as `expectedVersion`. */
  version: number
  phase: Phase
  /** Phase before pausing; only set while `phase === 'Paused'`. */
  previousPhase: Phase | null
  /** Current stage 1..stageCount; 0 in Lobby. */
  stage: number
  stageCount: number
  /** Round within stage, 1..2; 0 in Lobby. */
  round: number
  /** Current turn id, or null outside of turns. */
  turnId: string | null
  /** Seat whose turn it is, or null outside of turns. */
  activeSeat: number | null
  /** Ordered by seat (always 5 players once the game started). */
  players: PlayerSummary[]
  /** Fixed field layout, length = boardSize (24). */
  fields: BoardField[]
  lastRoll: LastRoll | null
  fieldCard: FieldCard | null
  /** Garlands lit on the tree, 0..5 (equals completed stages). */
  lightsLit: number
  /** Snowstorm announced and waiting for the next minigame. */
  snowstormActive: boolean
  minigame: MinigameBlock | null
  gifts: GiftOpeningBlock | null
  missionsEnabled: boolean
  /** Only in Finished. */
  results: ResultsBlock | null
  /** Short code phones use to join. */
  joinCode: string
}

export interface Standing {
  seat: number
  stars: number
  /** 1 = winner; ties share a rank. */
  rank: number
  sixes: number
  minigameWins: number
  elfStarsGiven: number
  quizCorrect: number
}

export interface ResultsBlock {
  /** Ordered by rank, then seat. */
  standings: Standing[]
  /** All seats with the highest star count (shared winners on ties). */
  winners: number[]
}

/** Host-only hand-over view, requested via hub `RequestSecret(seat)`. */
export interface HostSecretView {
  seat: number
  pantomimeTerm: string | null
  mission: string | null
}

/** What kind of answer a controller should collect. */
export type InputKind = 'Number' | 'Seat' | 'Choice' | 'Text'

export interface PlayerInputRequest {
  taskId: string
  format: MinigameFormat
  inputKind: InputKind
  question: string | null
  options: string[] | null
}

/** Private view for a single controller seat. Sent as SignalR `Player(PlayerView)`. */
export interface PlayerView {
  sessionId: string
  version: number
  seat: number
  name: string
  figure: Figure
  stars: number
  giftsOpened: number
  giftsTotal: number
  phase: Phase
  previousPhase: Phase | null
  activeSeat: number | null
  /** Pending input for this seat, or null. */
  input: PlayerInputRequest | null
  /** Own current submission for `input.taskId` (replaceable until CloseInput). */
  mySubmission: { taskId: string; value: string } | null
  /** Pantomime term – only for the performing seat, else null. */
  pantomimeTerm: string | null
  /** Own secret mission, or null. */
  mission: string | null
  /** Names by seat, for would-rather voting. */
  seatNames: string[]
  /** Format of the current minigame/quiz question, or null outside of minigames. */
  minigameFormat: MinigameFormat | null
}
