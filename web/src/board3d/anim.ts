// `gsap.core.*` types come from the global namespace declared by the gsap package.

/** A running animation plus a function that applies its end state. */
export interface Animated {
  anim: gsap.core.Animation
  /** Applies the final state immediately. Must be idempotent. */
  finish: () => void
}

/**
 * Tracks running GSAP animations so they can be skipped (jump to end state)
 * or killed on dispose. Skipping does not rely on GSAP callbacks: every
 * animation carries an explicit `finish` that sets its end state.
 */
export class AnimationTracker {
  private readonly entries = new Set<Animated>()

  add(entry: Animated | null): void {
    if (!entry) return
    this.entries.add(entry)
    void entry.anim.then(() => {
      if (this.entries.delete(entry)) entry.finish()
    })
  }

  get size(): number {
    return this.entries.size
  }

  /** Jumps every running animation to its end state. */
  skipAll(): void {
    // finish() may start follow-up animations; drain a few rounds.
    for (let round = 0; round < 5 && this.entries.size > 0; round++) {
      const batch = [...this.entries]
      this.entries.clear()
      for (const e of batch) {
        e.anim.kill()
        e.finish()
      }
    }
  }

  /** Stops everything without applying end states (dispose). */
  killAll(): void {
    for (const e of this.entries) e.anim.kill()
    this.entries.clear()
  }
}
