import { describe, expect, it } from 'vitest'
import type { Phase } from '../../types/views'
import { describeSubmission, formatNumber, normalizeCode, normalizeEstimate, waitingStatus } from './phoneText'

const names = ['Papa', 'Mama', 'Lena', 'Tim', 'Oma']
const view = (phase: Phase, activeSeat: number | null = null, seat = 0) => ({
  phase,
  previousPhase: null,
  activeSeat,
  seat,
  seatNames: names,
})

describe('waitingStatus', () => {
  it('names the active person during turns', () => {
    expect(waitingStatus(view('AwaitRoll', 1))).toEqual({ title: 'Mama ist dran', detail: 'Schau aufs iPad.' })
    expect(waitingStatus(view('ResolveField', 2)).title).toBe('Lena ist dran')
  })

  it('addresses the own seat directly', () => {
    expect(waitingStatus(view('AwaitRoll', 3, 3)).title).toBe('Du bist dran!')
    expect(waitingStatus(view('ResolveField', 3, 3)).title).toBe('Dein Feld')
  })

  it('has a calm text for every phase', () => {
    const phases: Phase[] = [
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
    for (const p of phases) {
      const s = waitingStatus(view(p))
      expect(s.title.length, p).toBeGreaterThan(0)
    }
    expect(waitingStatus(view('GiftOpening')).title).toBe('Bescherung läuft')
    expect(waitingStatus(view('Paused')).title).toBe('Pause')
    expect(waitingStatus(view('Finished')).title).toBe('Siegerehrung')
    expect(waitingStatus({ ...view('GroupInput'), minigameFormat: 'WouldRather' }).title).toBe('Abstimmung auf Papier')
    expect(waitingStatus({ ...view('GroupInput'), minigameFormat: 'Pantomime' }).title).toBe('Pantomime läuft')
    expect(waitingStatus({ ...view('GroupInput'), minigameFormat: 'SnowballDuel' }).title).toBe('Duell!')
  })

  it('falls back gracefully without an active seat', () => {
    expect(waitingStatus(view('AwaitRoll', null)).title).toBe('Es wird gewürfelt')
  })
})

describe('normalizeEstimate', () => {
  it.each([
    ['1440', '1440'],
    ['1.440', '1440'],
    ['1 440', '1440'],
    ['1 440', '1440'],
    ["1'440", '1440'],
    ['  42 ', '42'],
    ['007', '7'],
    ['-5', '-5'],
    ['1.000.000', '1000000'],
  ])('%s → %s', (raw, expected) => {
    expect(normalizeEstimate(raw)).toBe(expected)
  })

  it.each(['', '   ', 'abc', '1,5', '12a', '--1', '1e3', '9999999999999999'])('rejects %j', (raw) => {
    expect(normalizeEstimate(raw)).toBeNull()
  })
})

describe('formatting', () => {
  it('formats numbers the German way', () => {
    expect(formatNumber('1440')).toBe('1.440')
    expect(formatNumber('7')).toBe('7')
  })

  it('describes the own submission by input kind', () => {
    expect(describeSubmission('Number', '1440', names, null)).toBe('1.440')
    expect(describeSubmission('Seat', '1', names, null)).toBe('Mama')
    expect(describeSubmission('Choice', '2', names, ['A', 'B', 'C'])).toBe('C')
  })

  it('normalises join codes', () => {
    expect(normalizeCode(' abc-12 3xyz')).toBe('ABC123')
  })
})
