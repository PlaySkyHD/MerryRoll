import { describe, expect, it } from 'vitest'
import type { DuelRound, PlayerDuelView, SkillDuel } from '../../types/views'
import { duelRoundText, skillLaneLines } from '../phone/phoneText'
import { duelStatusText, roundText, skillPointsText } from '../table/duel'
import { FORMAT_INFO } from '../table/logic'
import { attemptsText, gameFile, hasRealGame, laneText, SKILL_GAMES, skillGameComponent, skillGameOfFormat } from './registry'
import SkillPlaceholder from './SkillPlaceholder.vue'

const names = ['Papa', 'Mama', 'Nic', 'Bruder', 'Schwester']
const view = { players: names.map((name, seat) => ({ seat, name, figure: 'santa' as const, position: 0, stars: 0, giftsOpened: 0, giftsTotal: 5, connected: true })) }

describe('skill registry', () => {
  it('maps ids to game files and formats', () => {
    expect(gameFile('targetThrow')).toBe('./TargetThrowGame.vue')
    expect(gameFile('sledGolf')).toBe('./SledGolfGame.vue')
    expect(skillGameOfFormat('BaublePong').id).toBe('baublePong')
    for (const g of Object.values(SKILL_GAMES)) expect(FORMAT_INFO[g.format].title).toBe(g.title)
  })

  it('finds the real target throw game and falls back to the placeholder for missing games', () => {
    expect(hasRealGame('targetThrow')).toBe(true)
    expect(hasRealGame('cookieFlick', {})).toBe(false)
    expect(hasRealGame('cookieFlick', { './CookieFlickGame.vue': () => null })).toBe(true)
    if (!hasRealGame('cookieFlick')) expect(skillGameComponent('cookieFlick')).toBe(SkillPlaceholder)
    expect(skillGameComponent('targetThrow')).not.toBe(SkillPlaceholder)
  })

  it('writes attempts and lanes in German', () => {
    expect(attemptsText('targetThrow', 3)).toBe('3 Würfe')
    expect(attemptsText('sledGolf', 1)).toBe('1 Bahn')
    expect(laneText({ score: 5, attemptPoints: [5], finished: false }, 3)).toBe('5 Punkte (1/3)')
    expect(laneText({ score: 1, attemptPoints: [1, 0, 0], finished: true }, 3)).toBe('1 Punkt – fertig')
  })
})

const skill = (lanes: SkillDuel['lanes']): SkillDuel => ({ game: 'targetThrow', seed: 7, attempts: 3, lanes })

describe('skill duel texts', () => {
  it('shows the live score to spectators (CO-08)', () => {
    const duel = {
      seats: [0, 1],
      roundOpen: true,
      skill: skill([
        { seat: 0, score: 5, attemptPoints: [5], finished: false },
        { seat: 1, score: 0, attemptPoints: [], finished: false },
      ]),
    } as unknown as PlayerDuelView
    expect(skillLaneLines(duel, 2, names)).toEqual(['Papa: 5 Punkte (1/3)', 'Mama: spielt …'])
    expect(skillLaneLines(duel, 0, names)[0]).toBe('Du: 5 Punkte (1/3)')
  })

  const round = (a: number, b: number, winner: number | null): DuelRound => ({
    round: 1,
    outcome: winner === null ? 'NoWinner' : 'Win',
    winnerSeat: winner,
    entries: [
      { seat: 0, reactionMs: null, falseStart: false, peek: null, throw: null, hitOpponent: false, score: a, attemptPoints: [a, 0, 0] },
      { seat: 1, reactionMs: null, falseStart: false, peek: null, throw: null, hitOpponent: false, score: b, attemptPoints: [] },
    ],
  })

  it('describes the result on phone and iPad', () => {
    expect(duelRoundText(round(18, 13, 0), 'TargetThrow', 0, names).title).toBe('Du hast mehr Punkte!')
    expect(duelRoundText(round(5, 5, null), 'TargetThrow', 2, names).title).toBe('Gleich viele Punkte – Unentschieden!')
    expect(roundText(view, 'TargetThrow', [0, 1], round(18, 13, 0))).toBe('Papa 18 Punkte (18 + 0 + 0), Mama 13 Punkte – Papa gewinnt.')
    expect(skillPointsText({ score: 1, attemptPoints: [] })).toBe('1 Punkt')
  })

  it('names who is done while the game runs', () => {
    const block = {
      seats: [0, 1],
      stage: 'RoundOpen',
      skill: skill([
        { seat: 0, score: 18, attemptPoints: [10, 5, 3], finished: true },
        { seat: 1, score: 3, attemptPoints: [3], finished: false },
      ]),
    } as never
    expect(duelStatusText(view, 'TargetThrow', block)).toBe('Papa ist fertig.')
  })
})
