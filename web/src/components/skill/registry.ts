/**
 * Registry of the skill duel games (SkillGameId → lazy component + German texts).
 *
 * Games are discovered by file name: `<PascalId>Game.vue` next to this file (e.g. `CookieFlickGame.vue`
 * for `cookieFlick`). Dropping the file in is enough – no edit here needed. A missing game falls back
 * to the clearly marked `SkillPlaceholder.vue` (test points only) so the evening stays playable.
 */
import { defineAsyncComponent, type Component } from 'vue'
import type { SkillDuelFormat } from '../../types/views'
import type { SkillGameId } from './contract'
import SkillPlaceholder from './SkillPlaceholder.vue'

export interface SkillGameInfo {
  id: SkillGameId
  format: SkillDuelFormat
  title: string
  /** Singular/plural of one attempt („Wurf“/„Würfe“). */
  attempt: [string, string]
  /** One-line rule for phone and iPad (German). */
  rules: string
}

export const SKILL_GAMES: Record<SkillGameId, SkillGameInfo> = {
  targetThrow: {
    id: 'targetThrow',
    format: 'TargetThrow',
    title: 'Schneeball-Zielwurf',
    attempt: ['Wurf', 'Würfe'],
    rules: 'Wische den Schneeball nach oben auf die Zielscheibe des Schneemanns. Achte auf den Wind! Mitte 10, dann 5, 3, 1 Punkt.',
  },
  cookieFlick: {
    id: 'cookieFlick',
    format: 'CookieFlick',
    title: 'Plätzchen-Schnippen',
    attempt: ['Schnipser', 'Schnipser'],
    rules: 'Schnipp die Plätzchen in die Punktzonen (1, 2, 3, 5). Zucker ist rutschig, über die Kante gibt’s 0 – und Plätzchen können sich gegenseitig wegstoßen.',
  },
  baublePong: {
    id: 'baublePong',
    format: 'BaublePong',
    title: 'Kugel-Pong',
    attempt: ['Wurf', 'Würfe'],
    rules: 'Wisch die Christbaumkugel nach oben in die Tassen – jede getroffene Tasse zählt 1 Punkt. Achte auf den Wind!',
  },
  sledGolf: {
    id: 'sledGolf',
    format: 'SledGolf',
    title: 'Rodel-Golf',
    attempt: ['Bahn', 'Bahnen'],
    rules: 'Zieh den Schlitten zurück und lass los – sanft ins Loch, zu schnell rauscht er drüber. Im 1. Stoß im Ziel 4 Punkte, dann 3, 2, 1. Eis gleitet, Tiefschnee bremst, Glocken federn.',
  },
}

const BY_FORMAT = Object.fromEntries(Object.values(SKILL_GAMES).map((g) => [g.format, g])) as Record<SkillDuelFormat, SkillGameInfo>

export function skillGameOfFormat(format: SkillDuelFormat): SkillGameInfo {
  return BY_FORMAT[format]
}

/** „TargetThrow“ file stem for an id: `targetThrow` → `./TargetThrowGame.vue`. */
export function gameFile(id: SkillGameId): string {
  return `./${id.charAt(0).toUpperCase()}${id.slice(1)}Game.vue`
}

const modules = import.meta.glob<{ default: Component }>('./*Game.vue')

/** True if the real game is present (else the placeholder is used). */
export function hasRealGame(id: SkillGameId, available: Record<string, unknown> = modules): boolean {
  return gameFile(id) in available
}

const cache = new Map<SkillGameId, Component>()

/** Lazy component for a game id; the placeholder if the game file does not exist yet. */
export function skillGameComponent(id: SkillGameId): Component {
  let c = cache.get(id)
  if (!c) {
    const loader = modules[gameFile(id)]
    c = loader ? defineAsyncComponent({ loader, delay: 0, errorComponent: SkillPlaceholder }) : SkillPlaceholder
    cache.set(id, c)
  }
  return c
}

/** Upper bound of one attempt's points (GameRules.SkillMaxPointsPerAttempt). */
export const SKILL_MAX_POINTS_PER_ATTEMPT = 100

/** „3 Würfe“ / „1 Bahn“. */
export function attemptsText(id: SkillGameId, n: number): string {
  const [one, many] = SKILL_GAMES[id].attempt
  return `${n} ${n === 1 ? one : many}`
}

/** „Letzter Wurf!“ / „Letzte Bahn!“. */
export const lastAttemptText = (id: SkillGameId): string => `Letzte${id === 'sledGolf' ? '' : 'r'} ${SKILL_GAMES[id].attempt[0]}!`

/** „5 Punkte (1/3)“, „18 Punkte – fertig“. */
export function laneText(lane: { score: number; attemptPoints: readonly number[]; finished: boolean }, attempts: number): string {
  const pts = `${lane.score} ${lane.score === 1 ? 'Punkt' : 'Punkte'}`
  if (lane.finished) return `${pts} – fertig`
  return `${pts} (${lane.attemptPoints.length}/${attempts})`
}
