import { describe, expect, it } from 'vitest'
import { PHASES, type BoardView, type MinigameFormat } from '../types/views'
import { moodFor } from './mood'

const at = (phase: BoardView['phase'], format?: MinigameFormat) =>
  moodFor({ phase, minigame: format ? ({ format } as BoardView['minigame']) : null })

describe('moodFor (TU-25)', () => {
  it('plays in every phase except the pause', () => {
    for (const phase of PHASES) expect(at(phase) === null, phase).toBe(phase === 'Paused')
  })

  it('is silent while the reaction duel waits for „JETZT!“', () => {
    expect(at('GroupInput', 'ReactionDuel')).toBeNull()
    expect(at('GroupReveal', 'ReactionDuel')).not.toBeNull()
  })

  it('steps back while people read, guess or act', () => {
    for (const format of ['Estimate', 'WouldRather', 'Pantomime'] as const) {
      expect(at('GroupInput', format)!.level).toBeLessThan(at('AwaitRoll')!.level)
    }
  })

  it('livens up for skill duels and presents, and ends festively', () => {
    expect(at('GroupInput', 'SledGolf')!.playlist).toBe('lively')
    expect(at('GiftOpening')!.playlist).toBe('lively')
    expect(at('Finished')!.playlist).toBe('finale')
  })
})
