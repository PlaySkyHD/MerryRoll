/**
 * Glue between incoming views and a SoundOutput: remembers the previous view,
 * plays the cues from `cues.ts` and handles "Überspringen" during a roll.
 * No Vue, no Web Audio – unit tested with a mock output (director.test.ts).
 */
import type { BoardView, PlayerView } from '../types/views'
import { boardCues, finaleCues, phoneCues, type BoardSound, type RollTiming } from './cues'
import { moodFor } from './mood'
import type { SoundOutput } from './output'

const FIELD_SOUNDS: ReadonlySet<BoardSound> = new Set(['fieldStar', 'fieldQuestion', 'fieldAction', 'fieldElf', 'fieldSnow'])

export class BoardSoundDirector {
  private prev: BoardView | null = null
  /** Field sound of the running roll and when (clock ms) it will sound. */
  private pendingField: { sound: BoardSound; dueMs: number } | null = null

  constructor(
    private readonly output: SoundOutput,
    private readonly timing: () => RollTiming,
    private readonly clock: () => number = () => performance.now(),
  ) {}

  onView(view: BoardView): void {
    this.output.setMood(moodFor(view))
    const cues = boardCues(this.prev, view, this.timing())
    this.prev = view
    for (const c of cues) {
      this.output.play(c.sound, c.at, c.gain, c.pitch)
      if (FIELD_SOUNDS.has(c.sound) && c.at > 0) this.pendingField = { sound: c.sound, dueMs: this.clock() + c.at * 1000 }
    }
  }

  /** The ceremony starts (TU-32); `replay` = shown again from the results. */
  finale(replay: boolean): void {
    for (const c of finaleCues(replay)) this.output.play(c.sound, c.at, c.gain, c.pitch)
  }

  /** The roll animation was skipped: drop the remaining hops, land at once. */
  skip(): void {
    this.output.cancelScheduled()
    const p = this.pendingField
    this.pendingField = null
    if (p && this.clock() < p.dueMs) this.output.play(p.sound, 0)
  }

  /** Forget the previous view (e.g. after a reconnect the next view is silent). */
  reset(): void {
    this.prev = null
    this.pendingField = null
  }
}

export class PhoneSoundDirector {
  private prev: PlayerView | null = null

  constructor(private readonly output: SoundOutput) {}

  onView(view: PlayerView): void {
    const sounds = phoneCues(this.prev, view)
    this.prev = view
    for (const s of sounds) this.output.play(`phone.${s}`, 0)
  }
}
