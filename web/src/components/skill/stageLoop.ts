/**
 * Frame loop of the skill games. For the player it is a plain requestAnimationFrame loop. On the duel
 * stage it sleeps when nothing has moved for a while; `now()` stands still meanwhile, so falling snow
 * and twinkling continue where they stopped. An error there ends only this picture (`fail`).
 */
export const LINGER_MS = 4500

export interface StageLoopOptions {
  /** Duel stage on the iPad. */
  watch: boolean
  draw: (now: number) => void
  /** No loop at all (reduced motion): every change is drawn once. */
  still?: () => boolean
  /** Something is still on its way. */
  busy?: () => boolean
  fail?: () => void
}

export class StageLoop {
  private frame = 0
  private until = 0
  private asleep: number | null = null
  private slept = 0
  private broken = false

  constructor(private readonly o: StageLoopOptions) {}

  now(): number {
    return (this.asleep ?? performance.now()) - this.slept
  }

  /** Keeps the picture alive for a while. */
  wake(): void {
    if (this.broken) return
    this.rouse()
    if (!this.frame && !this.o.still?.()) this.frame = requestAnimationFrame(this.tick)
  }

  /** Draws right now and goes on from there. */
  kick(): void {
    if (this.broken) return
    cancelAnimationFrame(this.frame)
    this.rouse()
    this.tick(performance.now())
  }

  stop(): void {
    cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  /** Runs a callback of the game; on the stage an error ends the picture instead of escaping. */
  guard(fn: () => void): void {
    if (!this.o.watch) return fn()
    if (this.broken) return
    try {
      fn()
    } catch {
      this.broken = true
      this.stop()
      this.o.fail?.()
    }
  }

  private rouse() {
    const t = performance.now()
    if (this.asleep !== null) this.slept += t - this.asleep
    this.asleep = null
    this.until = t + LINGER_MS
  }

  private readonly tick = (time: number) => {
    // First, so that nothing below can stop the game.
    this.frame = this.o.still?.() ? 0 : requestAnimationFrame(this.tick)
    if (!this.o.watch) return this.o.draw(time)
    this.guard(() => this.o.draw(time - this.slept))
    if (this.o.busy?.()) this.until = time + LINGER_MS
    else if (time > this.until && this.frame) {
      this.stop()
      this.asleep = performance.now()
    }
  }
}

/** Device pixels per CSS pixel: the player gets up to 2, each of the two stages at most 1.5. */
export const pixelRatio = (watch = false): number => Math.min(watch ? 1.5 : 2, window.devicePixelRatio || 1)

/** Gives canvas memory back at once (Safari keeps it for a long time otherwise). */
export function releaseCanvas(...list: (HTMLCanvasElement | null | undefined)[]): void {
  for (const c of list) if (c) c.width = c.height = 0
}
