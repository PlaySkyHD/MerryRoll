/**
 * Decides when the ceremony plays (TU-32) and makes sure that the results
 * appear whatever happens to it. No Vue, no DOM – unit tested.
 */
import type { BoardView } from '../../types/views'
import { FINALE_GUARD_MS } from '../../board3d/finaleTimeline'

export interface FinaleSetting {
  renderer: '3d' | '2d'
  reducedMotion: boolean
  /** `?instant`: tests jump to the end of every animation. */
  instant: boolean
}

export const canShowFinale = (s: FinaleSetting) => s.renderer === '3d' && !s.reducedMotion && !s.instant

/** `prev` is the last view of this connection; null after a reload or reconnect. */
export function shouldPlayFinale(prev: BoardView | null, next: BoardView, setting: FinaleSetting): boolean {
  return (
    canShowFinale(setting) &&
    prev !== null &&
    prev.sessionId === next.sessionId &&
    prev.phase !== 'Finished' &&
    next.phase === 'Finished' &&
    next.results !== null
  )
}

export interface FinaleShowOptions {
  /** Starts the ceremony; settles when it is over. */
  play(): Promise<void>
  /** Brings a running ceremony to its calm end. */
  skip(): void
  /** true = the ceremony runs, false = the results may open. */
  onChange(playing: boolean): void
}

export interface FinaleShow {
  readonly playing: boolean
  start(): void
  /** Opens the results now. */
  finish(): void
}

export function createFinaleShow(o: FinaleShowOptions): FinaleShow {
  let playing = false
  let run = 0
  let guard: ReturnType<typeof setTimeout> | undefined
  function finish() {
    if (!playing) return
    playing = false
    run++
    clearTimeout(guard)
    try {
      o.skip()
    } catch (e) {
      console.error('Finale ließ sich nicht beenden', e)
    }
    o.onChange(false)
  }
  return {
    get playing() {
      return playing
    },
    start() {
      if (playing) return
      playing = true
      const mine = ++run
      const end = () => {
        if (run === mine) finish()
      }
      // A timer of its own: it opens the results even if the board stopped drawing.
      guard = setTimeout(end, FINALE_GUARD_MS)
      o.onChange(true)
      new Promise<void>((resolve) => resolve(o.play())).then(end, (e: unknown) => {
        console.error('Finale abgebrochen', e)
        end()
      })
    },
    finish,
  }
}
