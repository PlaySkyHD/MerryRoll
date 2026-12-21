/**
 * Pure helpers for the duel views on the iPad (no Vue, no DOM) – unit tested in duel.test.ts.
 *
 * Secrecy: everything here reads only public duel data (`DuelBlock`): who has submitted, tips,
 * resolved rounds. Inputs of an open round never reach the board, so nothing here can leak them.
 */
import type { BoardView, DuelBlock, DuelEntry, DuelRound, DuelTip, MinigameFormat, SnowballSpot } from '../../types/views'
import type { BoardSound } from '../../audio/cues'
import { joinNames, nameOf } from './logic'

type Players = Pick<BoardView, 'players'>

export const SPOTS: readonly SnowballSpot[] = ['Left', 'Top', 'Right']
export const SPOT_LABEL: Record<SnowballSpot, string> = { Left: 'Links', Right: 'Rechts', Top: 'Oben' }

/** Upper bound of a reported reaction time (GameRules.ReactionMaxMs). */
export const REACTION_MAX_MS = 60_000

/** Duelists that have no connected phone (they need the iPad fallback). */
export function phonelessDuelists(view: Players, duel: Pick<DuelBlock, 'seats'>): number[] {
  return duel.seats.filter((s) => !view.players[s]?.connected)
}

/** Reaction duel: the split iPad screen is needed as soon as one duelist has no phone (TU-12). */
export function reactionNeedsIpad(view: Players, duel: Pick<DuelBlock, 'seats'>): boolean {
  return phonelessDuelists(view, duel).length > 0
}

/** „Bruder tippt auf Papa“ / „Bruder hat noch nicht getippt“. */
export function tipText(view: Players, tip: DuelTip): string {
  const who = nameOf(view, tip.seat)
  return tip.tipSeat === null ? `${who} hat noch nicht getippt` : `${who} tippt auf ${nameOf(view, tip.tipSeat)}`
}

/** Spectators whose tip was right (only for a won duel; a draw has no right tips). */
export function correctTipSeats(duel: Pick<DuelBlock, 'tips' | 'outcome' | 'winnerSeat'>): number[] {
  if (duel.outcome !== 'Winner' || duel.winnerSeat === null) return []
  return duel.tips.filter((t) => t.tipSeat === duel.winnerSeat).map((t) => t.seat)
}

/** Resolved rounds (aborted restarts are left out), oldest first. */
export function playedRounds(duel: Pick<DuelBlock, 'rounds'>): DuelRound[] {
  return duel.rounds.filter((r) => r.outcome !== 'Aborted')
}

export function lastPlayedRound(duel: Pick<DuelBlock, 'rounds'>): DuelRound | null {
  const played = playedRounds(duel)
  return played[played.length - 1] ?? null
}

/** „1 : 0“ in the order of `duel.seats`. */
export function scoreText(duel: Pick<DuelBlock, 'roundWins'>): string {
  return `${duel.roundWins[0] ?? 0} : ${duel.roundWins[1] ?? 0}`
}

/** „312 ms“ or „Fehlstart“. */
export function reactionText(entry: Pick<DuelEntry, 'reactionMs' | 'falseStart'>): string {
  if (entry.falseStart) return 'Fehlstart'
  return entry.reactionMs === null ? '–' : `${entry.reactionMs} ms`
}

function entryOf(round: DuelRound, seat: number): DuelEntry | undefined {
  return round.entries.find((e) => e.seat === seat)
}

/** What happened in one round, in one German sentence (round history, reveal). */
export function roundText(view: Players, format: MinigameFormat, seats: readonly number[], round: DuelRound): string {
  if (round.outcome === 'Aborted') return `Runde ${round.round} wurde neu gestartet.`
  const [a, b] = seats as [number, number]
  const ea = entryOf(round, a)
  const eb = entryOf(round, b)
  if (format === 'ReactionDuel' && ea && eb) {
    const times = `${nameOf(view, a)} ${reactionText(ea)}, ${nameOf(view, b)} ${reactionText(eb)}`
    if (round.outcome === 'Win') return `${times} – ${nameOf(view, round.winnerSeat)} gewinnt die Runde.`
    return `${times} – ${ea.falseStart && eb.falseStart ? 'beide zu früh' : 'gleich schnell'}, kein Rundensieg.`
  }
  if (ea?.score != null && eb?.score != null) {
    const pts = `${nameOf(view, a)} ${skillPointsText(ea)}, ${nameOf(view, b)} ${skillPointsText(eb)}`
    return round.outcome === 'Win' ? `${pts} – ${nameOf(view, round.winnerSeat)} gewinnt.` : `${pts} – Gleichstand.`
  }
  if (format === 'SnowballDuel' && ea && eb) {
    // A throw is a guess of the opponent's pick (same labels), never a direction to mirror.
    const move = (seat: number, e: DuelEntry) =>
      `${nameOf(view, seat)} kommt ${SPOT_LABEL[e.peek ?? 'Top']} raus und wirft auf ${SPOT_LABEL[e.throw ?? 'Top']}`
    return `${move(a, ea)}, ${move(b, eb)} – ${snowballVerdict(view, round)}`
  }
  return round.outcome === 'Win' ? `${nameOf(view, round.winnerSeat)} gewinnt die Runde.` : 'Kein Rundensieg.'
}

/** „18 Punkte (10 + 5 + 3)“ or „12 Punkte“ for a host-entered total. */
export function skillPointsText(e: Pick<DuelEntry, 'score' | 'attemptPoints'>): string {
  const n = e.score ?? 0
  const pts = `${n} ${n === 1 ? 'Punkt' : 'Punkte'}`
  return e.attemptPoints && e.attemptPoints.length > 0 ? `${pts} (${e.attemptPoints.join(' + ')})` : pts
}

/** „Papa trifft!“, „Beide getroffen!“ or „Beide daneben!“. */
export function snowballVerdict(view: Players, round: DuelRound): string {
  const hits = round.entries.filter((e) => e.hitOpponent)
  if (hits.length === 1) return `${nameOf(view, hits[0]!.seat)} trifft!`
  return hits.length === 2 ? 'Beide getroffen!' : 'Beide daneben!'
}

/** Big headline of the duel reveal. */
export function duelHeadline(view: Players, duel: Pick<DuelBlock, 'outcome' | 'winnerSeat'>): string {
  if (duel.outcome === 'Winner') return `${nameOf(view, duel.winnerSeat)} gewinnt das Duell!`
  if (duel.outcome === 'Draw') return 'Unentschieden!'
  return 'Duell ohne Wertung beendet.'
}

/** Status line below the scoreboard while the duel runs. */
export function duelStatusText(view: Players, format: MinigameFormat, duel: DuelBlock): string {
  const [a, b] = duel.seats as [number, number]
  switch (duel.stage) {
    case 'Tipping':
      return format === 'TableDuel' ? 'Erst tippen, dann geht es am Tisch los.' : 'Erst tippen, dann geht es los.'
    case 'RoundOpen': {
      if (format === 'TableDuel') return 'Das Duell läuft am Tisch. Wer hat gewonnen?'
      if (duel.skill) {
        const done = duel.skill.lanes.filter((l) => l.finished).map((l) => nameOf(view, l.seat))
        if (done.length === 0) return `${nameOf(view, a)} und ${nameOf(view, b)} spielen – gleiche Bedingungen für beide.`
        return `${joinNames(done)} ${done.length > 1 ? 'sind' : 'ist'} fertig.`
      }
      const done = duel.seats.filter((_, i) => duel.submitted[i])
      const verb = `${done.length > 1 ? 'haben' : 'hat'} ${format === 'ReactionDuel' ? 'getippt' : 'gewählt'}`
      if (done.length === 0) return format === 'ReactionDuel' ? 'Achtung … gleich kommt „JETZT!“' : `${nameOf(view, a)} und ${nameOf(view, b)} wählen geheim.`
      return `${joinNames(done.map((s) => nameOf(view, s)))} ${verb}.`
    }
    case 'BetweenRounds':
      return 'Runde vorbei – bereit für die nächste?'
    case 'Decided':
      return duelHeadline(view, duel)
  }
}

/** Snowball duel: how many undecided rounds are left before it ends in a draw. */
export function roundsLeftText(duel: Pick<DuelBlock, 'roundLimit' | 'noWinnerRounds'>): string | null {
  if (duel.roundLimit === null) return null
  const left = duel.roundLimit - duel.noWinnerRounds
  return left === 1 ? 'Letzte Runde vor dem Unentschieden' : `Noch ${left} Runden bis zum Unentschieden`
}

/**
 * Reaction measured on the iPad half: `goAt` = the moment „JETZT!“ was shown (null = not yet),
 * `tapAt` = the touch, both in performance.now() milliseconds. A tap before GO is a false start.
 */
export function measureReaction(goAt: number | null, tapAt: number): { falseStart: boolean; reactionMs: number | null } {
  if (goAt === null || tapAt < goAt) return { falseStart: true, reactionMs: null }
  return { falseStart: false, reactionMs: Math.min(REACTION_MAX_MS, Math.max(0, Math.round(tapAt - goAt))) }
}

// ---------- Snowball scene (SVG geometry and timeline) ----------

/** SVG view box of the snowball scene. */
export const SCENE = { width: 900, height: 300, barrelY: 150, barrelW: 120, barrelH: 120 } as const
const BARREL_X = [220, 680] as const

export interface Point {
  x: number
  y: number
}

/** Centre of the barrel of side 0 (left) or 1 (right). */
export function barrelCenter(side: 0 | 1): Point {
  return { x: BARREL_X[side], y: SCENE.barrelY + SCENE.barrelH / 2 }
}

/**
 * Where a duelist pops out behind their barrel. Labels belong to the barrel's owner; the right
 * barrel is drawn mirrored („Links“ is always the outer side). A throw „auf Links“ flies to the
 * opponent's spot labelled „Links“, so a hit lands exactly where the opponent popped out.
 */
export function spotPoint(side: 0 | 1, spot: SnowballSpot): Point {
  const c = barrelCenter(side)
  if (spot === 'Top') return { x: c.x, y: SCENE.barrelY - 22 }
  const outward = side === 0 ? -1 : 1
  const dir = spot === 'Left' ? outward : -outward
  return { x: c.x + dir * (SCENE.barrelW / 2 + 32), y: c.y - 6 }
}

export interface SnowballThrow {
  side: 0 | 1
  seat: number
  /** Where this duelist appears. */
  from: Point
  /** Where the snowball lands (the opponent's spot named by the throw). */
  to: Point
  hit: boolean
}

/** Both throws of a resolved round, side 0 = `seats[0]` (left). */
export function snowballThrows(seats: readonly number[], round: DuelRound): SnowballThrow[] {
  const out: SnowballThrow[] = []
  for (const side of [0, 1] as const) {
    const e = entryOf(round, seats[side]!)
    if (!e?.peek || !e.throw) continue
    out.push({
      side,
      seat: e.seat,
      from: spotPoint(side, e.peek),
      to: spotPoint(side === 0 ? 1 : 0, e.throw),
      hit: e.hitOpponent,
    })
  }
  return out
}

/** Timeline of the snowball animation in seconds (kept < 3 s). */
export const SNOWBALL_TIMING = { pop: 0.45, throwAt: 0.6, flight: 0.8, impactAt: 1.4, verdictAt: 1.75, end: 2.4 } as const

/** Impact sounds of a resolved snowball round, timed to the animation (or all at once without motion). */
export function snowballSounds(round: DuelRound, animated: boolean): { sound: BoardSound; at: number }[] {
  if (round.outcome === 'Aborted' || round.entries.length === 0) return []
  const at = animated ? SNOWBALL_TIMING.impactAt : 0
  return [{ sound: round.entries.some((e) => e.hitOpponent) ? 'fieldSnow' : 'hop', at }]
}
