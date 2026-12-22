/**
 * Which music fits the moment (pure). Reads only public state – phase, format
 * and duel stage – so the music can never hint at a secret (TU-09).
 */
import type { BoardView } from '../types/views'
import { isDuelFormat, isSkillDuelFormat } from '../types/views'
import type { SongId } from './songs'

export interface Mood {
  playlist: 'calm' | 'lively' | 'finale'
  /** 1 = normal background level. */
  level: number
}

export const PLAYLISTS: Readonly<Record<Mood['playlist'], readonly SongId[]>> = {
  calm: ['silent', 'tannenbaum', 'kinderlein', 'greensleeves', 'morgen'],
  lively: ['jingle', 'deck'],
  finale: ['wish', 'joy'],
}

/** `null` = silence. */
export function moodFor(view: Pick<BoardView, 'phase' | 'minigame'>): Mood | null {
  const game = view.minigame
  switch (view.phase) {
    case 'Paused':
      return null
    case 'GroupInput':
      // Reaction duel: ears are for „JETZT!“ only.
      if (game?.format === 'ReactionDuel') return null
      if (isSkillDuelFormat(game?.format)) return { playlist: 'lively', level: 0.7 }
      // Reading, guessing and acting need quiet.
      return { playlist: isDuelFormat(game?.format) ? 'lively' : 'calm', level: 0.45 }
    case 'FinalQuiz':
    case 'MissionReveal':
      return { playlist: 'calm', level: 0.45 }
    case 'MinigameIntro':
    case 'GroupReveal':
      // The tune carries on underneath; no change of song for a few seconds.
      return isDuelFormat(game?.format) ? { playlist: 'lively', level: 0.6 } : { playlist: 'calm', level: 0.6 }
    case 'GiftOpening':
      return { playlist: 'lively', level: 0.9 }
    case 'Finished':
      return { playlist: 'finale', level: 1 }
    default:
      return { playlist: 'calm', level: 0.85 }
  }
}
