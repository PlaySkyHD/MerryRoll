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
 * terms of other seats, reaction/snowball inputs of an open round) must never appear in
 * `BoardView`.
 */
import type { FieldOutcome } from '../net/commands'
import type { SkillGameId } from '../components/skill/contract'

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

/** Minigame formats; `FinalQuiz` is used for the three final questions. The `*Duel` formats are duels of two seats. */
export type MinigameFormat =
  | 'Estimate'
  | 'WouldRather'
  | 'Pantomime'
  | 'FinalQuiz'
  | 'ReactionDuel'
  | 'SnowballDuel'
  | 'TableDuel'
  | 'TargetThrow'
  | 'CookieFlick'
  | 'BaublePong'
  | 'SledGolf'

/** Skill duels: both duelists play the same seeded phone game (web/src/components/skill), more points win. */
export type SkillDuelFormat = 'TargetThrow' | 'CookieFlick' | 'BaublePong' | 'SledGolf'

export type DuelFormat = 'ReactionDuel' | 'SnowballDuel' | 'TableDuel' | SkillDuelFormat

export const SKILL_DUEL_FORMATS: readonly SkillDuelFormat[] = ['TargetThrow', 'CookieFlick', 'BaublePong', 'SledGolf']

export const DUEL_FORMATS: readonly DuelFormat[] = ['ReactionDuel', 'SnowballDuel', 'TableDuel', ...SKILL_DUEL_FORMATS]

export function isSkillDuelFormat(format: MinigameFormat | null | undefined): format is SkillDuelFormat {
  return format === 'TargetThrow' || format === 'CookieFlick' || format === 'BaublePong' || format === 'SledGolf'
}

export function isDuelFormat(format: MinigameFormat | null | undefined): format is DuelFormat {
  return format === 'ReactionDuel' || format === 'SnowballDuel' || format === 'TableDuel' || isSkillDuelFormat(format)
}

/**
 * Progress inside a duel (the game phase stays MinigameIntro → GroupInput → GroupReveal):
 * - `Tipping`: GroupInput after OpenMinigameInput; spectators tip (tips are also accepted in MinigameIntro).
 * - `RoundOpen`: a round runs. Reaction/Snowball: duelists submit. TableDuel: played at the table, host decides.
 * - `BetweenRounds`: last round resolved without deciding the duel; host starts the next round.
 * - `Decided`: phase is GroupReveal (winner, draw or cancelled).
 */
export type DuelStage = 'Tipping' | 'RoundOpen' | 'BetweenRounds' | 'Decided'

/** `Win`: round winner in `winnerSeat`. `NoWinner`: both/no hit, both false starts or equal ms. `Aborted`: host restarted or ended the round (no inputs shown). */
export type DuelRoundOutcome = 'Win' | 'NoWinner' | 'Aborted'

/** `Cancelled`: host ended the duel via CloseInput („Ohne Wertung beenden“), nobody gets stars. */
export type DuelOutcome = 'Winner' | 'Draw' | 'Cancelled'

/** Snowball positions „Links“ / „Rechts“ / „Oben“. A throw names the opponent's position from the thrower's view. */
export type SnowballSpot = 'Left' | 'Right' | 'Top'

export type DuelRole = 'Duelist' | 'Spectator'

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
  /** Gift count configured in the lobby (4–15; 1 in the trial). */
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

/** One duelist's input of a resolved round. Only ever sent after the round resolved. */
export interface DuelEntry {
  seat: number
  /** ReactionDuel: measured ms, null on a false start. Null for other formats. */
  reactionMs: number | null
  /** ReactionDuel: tapped before „JETZT!“. */
  falseStart: boolean
  /** SnowballDuel: where this duelist popped out of cover, else null. */
  peek: SnowballSpot | null
  /** SnowballDuel: where this duelist threw, else null. */
  throw: SnowballSpot | null
  /** SnowballDuel: this duelist's throw hit the opponent (throw === opponent.peek). */
  hitOpponent: boolean
  /** Skill duel: final points, else null (optional only for older fixtures; the server always sends it). */
  score?: number | null
  /** Skill duel: points per attempt (empty when the host entered a total), else null. */
  attemptPoints?: number[] | null
}

export interface DuelRound {
  /** Round attempt number (1-based, every started round counts, also aborted ones). */
  round: number
  outcome: DuelRoundOutcome
  /** Only for `Win`. */
  winnerSeat: number | null
  /** Two entries ordered like `DuelBlock.seats`; empty for `Aborted`. */
  entries: DuelEntry[]
}

export interface DuelTip {
  /** Spectator seat. */
  seat: number
  /** Tipped duelist, or null if this spectator has not tipped. */
  tipSeat: number | null
}

export interface TableDuelCard {
  cardId: string
  title: string
  text: string
  /** What must be ready on the table, or null. */
  material: string | null
}

/** Public live score of one duelist in a skill duel. */
export interface SkillLane {
  seat: number
  score: number
  /** Points per finished attempt so far (empty when the host entered a total). */
  attemptPoints: number[]
  /** Final result is in. */
  finished: boolean
}

/** Skill duel game (public in BoardView and PlayerView). */
export interface SkillDuel {
  /** Game component id, see web/src/components/skill/contract.ts. */
  game: SkillGameId
  /** Seed of the open round's game (same for both duelists); null when no round is open. */
  seed: number | null
  attempts: number
  /** Ordered like the duel seats. During the open round: final or live score; afterwards: the last resolved round. */
  lanes: SkillLane[]
}

/** Public duel state (iPad). Arrays of length 2 (`submitted`, `roundWins`) are indexed like `seats`. */
export interface DuelBlock {
  /** The two duelists, ascending. Index 0 = left half of the iPad. */
  seats: number[]
  stage: DuelStage
  /** All three spectators ordered by seat; public, locked once `tipsLocked`. */
  tips: DuelTip[]
  tipsLocked: boolean
  /** Current (or last) round attempt; 0 before the first `StartDuelRound`. */
  round: number
  /** Duelist has locked in the open round (value stays secret). */
  submitted: boolean[]
  /** ReactionDuel while `RoundOpen`: delay from receiving the round until „JETZT!“, 2000–5000 ms. Else null. */
  goDelayMs: number | null
  roundWins: number[]
  /** ReactionDuel: round wins needed (2), else null. */
  winsNeeded: number | null
  /** SnowballDuel: undecided rounds until draw (5), else null. */
  roundLimit: number | null
  /** Number of `NoWinner` rounds so far. */
  noWinnerRounds: number
  /** Resolved and aborted rounds, oldest first – drives the round animation. */
  rounds: DuelRound[]
  /** TableDuel card, else null. */
  card: TableDuelCard | null
  /** Set in `Decided`, else null. */
  outcome: DuelOutcome | null
  winnerSeat: number | null
  /** Skill duels only, else null (always sent by the server). */
  skill?: SkillDuel | null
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
  /** Submission status per seat, ordered by seat. Duels: true for a duelist who locked in the open round. */
  submitted: boolean[]
  /** Pantomime timer, else null. */
  timer: MinigameTimer | null
  /** True if a snowstorm doubles this minigame. */
  doubled: boolean
  /** Would-rather: host entered paper vote totals (no per-person votes). */
  paperVotes: boolean
  /** Only in GroupReveal (or FinalQuiz reveal), else null. Duels: winners = [winner] (empty on draw/cancel), points incl. tips. */
  reveal: MinigameReveal | null
  /** Only for duel formats, else null. */
  duel: DuelBlock | null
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
  /** Wins in group minigames only (Estimate, WouldRather, Pantomime). */
  minigameWins: number
  /** Won duels; draws do not count. */
  duelWins: number
  /** Correct spectator tips in duels. */
  duelTipsCorrect: number
  elfStarsGiven: number
  quizCorrect: number
}

/** Ledger reason of a star booking. */
export type ScoreReason = 'Six' | 'Field' | 'Elf' | 'Snow' | 'Minigame' | 'Quiz' | 'DuelTip' | 'DuelDraw'

export type SnowEffect = 'StarsAll' | 'StarsSelf' | 'StarsLowest' | 'Blizzard' | 'StealFromLeader' | 'None'

/** One star booking of a timeline entry; negative when a snowball took a star (`fromSeat` = who took it). */
export interface StarChange {
  seat: number
  amount: number
  reason: ScoreReason
  /** Elf: giver. Snowball: the other side of the steal. */
  fromSeat: number | null
}

export type TimelineKind = 'Turn' | 'Minigame' | 'Lights' | 'Gifts' | 'Quiz'

/**
 * One public event of the evening (FR-07), in chronological order. Only public data: no missions,
 * single votes or answers, field solutions or duel inputs. Fields not used by a kind are null.
 */
export interface TimelineEntry {
  kind: TimelineKind
  stage: number
  /** 1..2 for turns and minigames; 0 for lights, gifts and quiz. */
  round: number
  /** Turn: rolling seat. Pantomime: performer. */
  seat: number | null
  roll: number | null
  from: number | null
  to: number | null
  field: FieldKind | null
  outcome: FieldOutcome | null
  /** Question field: false = tell question („Erzähl …“), so `Correct` means told. */
  hasSolution: boolean | null
  /** Elf field: who got the star. */
  targetSeat: number | null
  /** Card text (question, action, snow), minigame prompt / table duel title, quiz question. */
  text: string | null
  snow: SnowEffect | null
  number: number | null
  format: MinigameFormat | null
  /** Public solution: estimate answer, pantomime term, correct quiz option. */
  solution: string | null
  guesser: number | null
  duelists: number[] | null
  /** Round wins per duelist (reaction/snowball duel), ordered like `duelists`. */
  roundWins: number[] | null
  duelOutcome: DuelOutcome | null
  winners: number[]
  /** WouldRather: the most voted seat(s). */
  chosen: number[] | null
  /** Snowstorm doubled the stars. */
  doubled: boolean
  lights: number | null
  gifts: { seat: number; number: number }[] | null
  stars: StarChange[]
}

export interface ResultsBlock {
  /** Ordered by rank, then seat. */
  standings: Standing[]
  /** All seats with the highest star count (shared winners on ties). */
  winners: number[]
  /** The whole evening in order. */
  timeline: TimelineEntry[]
}

/** Host-only hand-over view, requested via hub `RequestSecret(seat)`. */
export interface HostSecretView {
  seat: number
  pantomimeTerm: string | null
  mission: string | null
}

/** Own input for the open round – only in the submitting seat's PlayerView. */
export interface DuelSubmission {
  round: number
  reactionMs: number | null
  falseStart: boolean
  peek: SnowballSpot | null
  throw: SnowballSpot | null
  /** Skill duel: own final points, else null. */
  score?: number | null
  attemptPoints?: number[] | null
}

/** Duel controls for one seat (phone). */
export interface PlayerDuelView {
  taskId: string
  format: DuelFormat
  /** The two duelists, ascending. */
  seats: number[]
  role: DuelRole
  /** For duelists: the other duelist; null for spectators. */
  opponentSeat: number | null
  stage: DuelStage
  /** Current round attempt; a new number means a new round (reaction: restart the local wait). */
  round: number
  roundOpen: boolean
  tipsLocked: boolean
  /** Spectator may (re)tip now: send SubmitDuelTip. */
  canTip: boolean
  /** Own tip (also when entered by the host), else null. */
  myTip: number | null
  /** Duelist may submit for `round` now (Reaction/Snowball/skill game, round open, nothing submitted yet). */
  canSubmit: boolean
  /** ReactionDuel duelist while the round is open, else null. */
  goDelayMs: number | null
  /** Own locked-in input for the open round, else null. */
  mySubmission: DuelSubmission | null
  roundWins: number[]
  /** Resolved rounds (public, same as BoardView). */
  rounds: DuelRound[]
  outcome: DuelOutcome | null
  winnerSeat: number | null
  /** Figures of `seats` (same order), for the tip buttons. */
  figures: Figure[]
  /** Duelist: the opponent has locked in the open round („<Name> hat gewählt“); never the value. */
  opponentSubmitted: boolean
  /** TableDuel card (public), else null. */
  card: TableDuelCard | null
  /** Snowstorm doubles all duel stars. */
  doubled: boolean
  /** Stars this seat gets on ConfirmMinigame (winner/draw/tip, incl. snowstorm); null until decided. */
  myAward: number | null
  /** Skill duels only (same as DuelBlock.skill), else null (always sent by the server). */
  skill?: SkillDuel | null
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
  /** Duel controls while a duel is the current minigame (intro to reveal), else null. `input` stays null during duels. */
  duel: PlayerDuelView | null
}
