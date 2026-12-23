/**
 * Thin Web Audio layer behind the SoundOutput interface.
 *
 * - WebAudioOutput: one AudioContext, created inside the first user gesture
 *   (iOS Safari), buffers rendered once by synth.ts and reused; master gain →
 *   compressor; a small generated reverb; optional crackle loop.
 * - RecordingOutput: no audio at all, only logs cues (tests / automation).
 *
 * Nothing here runs in the render loop; playing a cue is one buffer source.
 */
import type { SoundId } from './cues'
import type { Mood } from './mood'
import { MusicPlayer } from './music'
import { clockGain, type SoundSettings } from './settings'
import { renderAmbient, renderImpulse, renderSound } from './synth'

export interface SoundOutput {
  /** Call from a user gesture: creates or resumes the audio context. Never throws. */
  unlock(): void
  /** Resume after the tab came back or the system interrupted audio. Never throws. */
  resume(): void
  /** Render the given sounds ahead of time, spread over idle timer tasks. */
  prewarm(ids: readonly SoundId[]): void
  apply(settings: SoundSettings): void
  /** Plays `sound` in `at` seconds at `gain` (default 1), transposed by `pitch` semitones. Dropped silently while muted or not yet unlocked. */
  play(sound: SoundId, at?: number, gain?: number, pitch?: number): void
  /** Background music for the moment; `null` = silence. */
  setMood(mood: Mood | null): void
  /** Stops sounds that are scheduled but have not started yet. */
  cancelScheduled(): void
}

/** Automation (Playwright: navigator.webdriver) or `?instant`: no audio (TU-10). */
export function isSoundTestMode(nav: { webdriver?: boolean } | undefined, search: string): boolean {
  if (nav?.webdriver) return true
  return new URLSearchParams(search).has('instant')
}

export interface LoggedCue {
  sound: SoundId
  at: number
  gain?: number
}

/** Test double: never touches Web Audio, only logs what would play (respecting mute). */
export class RecordingOutput implements SoundOutput {
  private enabled = true
  constructor(readonly log: LoggedCue[] = []) {}
  unlock() {}
  resume() {}
  prewarm() {}
  apply(settings: SoundSettings) {
    this.enabled = settings.enabled
  }
  play(sound: SoundId, at = 0, gain = 1) {
    if (this.enabled) this.log.push(gain === 1 ? { sound, at } : { sound, at, gain })
  }
  setMood() {}
  cancelScheduled() {}
}

/** Sample rate for rendered buffers: enough for bells, ~2/3 of the work of 48 kHz. */
const RENDER_RATE = 32000
const REVERB_SEND = 0.22
const AMBIENT_LEVEL = 0.12
/** Music level at full music volume, relative to the effects. */
const MUSIC_LEVEL = 0.9
/** Effects that take the stage: the music steps back for so many seconds. */
const DUCK: Partial<Record<SoundId, number>> = {
  sixBonus: 1.2,
  fieldStar: 1.2,
  fieldQuestion: 1.2,
  fieldAction: 1.4,
  fieldElf: 1.2,
  fieldSnow: 1.6,
  minigameIntro: 2.4,
  timeUp: 2.2,
  reveal: 2.8,
  lights: 2.4,
  giftsStart: 2.8,
  giftOpened: 1.6,
  finale: 5.4,
}
/** Physical sounds never repeat exactly: slight random pitch. Never for submissions or results (TU-09). */
const VARIED: ReadonlySet<SoundId> = new Set<SoundId>(['dieLand', 'dieTap', 'skill.bounce', 'skill.splat', 'skill.bump', 'skill.clink', 'skill.whoosh'])

type AudioCtor = typeof AudioContext

export class WebAudioOutput implements SoundOutput {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private bus: GainNode | null = null
  private ambientGain: GainNode | null = null
  private ambientSource: AudioBufferSourceNode | null = null
  private ambientBuffer: AudioBuffer | null = null
  private primed = false
  private settings: SoundSettings = { enabled: false, volume: 0, ambient: false, music: false, musicVolume: 0, clockVolume: 0 }
  private music: MusicPlayer | null = null
  private mood: Mood | null = null
  private readonly pcm = new Map<SoundId, Float32Array>()
  private readonly buffers = new Map<SoundId, AudioBuffer>()
  /** Sources started in the future and when they sound (context time). */
  private readonly scheduled = new Map<AudioBufferSourceNode, number>()
  private readonly queue: SoundId[] = []
  private warming = false

  constructor(private readonly Ctor: AudioCtor | undefined) {}

  unlock(): void {
    try {
      if (!this.ctx) {
        if (!this.Ctor) return
        this.ctx = new this.Ctor({ latencyHint: 'interactive' })
        this.buildGraph(this.ctx)
      }
      const ctx = this.ctx
      if (ctx.state !== 'running') void ctx.resume().catch(() => {})
      if (!this.primed) {
        // iOS: starting a (silent) source inside the gesture unlocks output.
        const src = ctx.createBufferSource()
        src.buffer = ctx.createBuffer(1, 1, 22050)
        src.connect(ctx.destination)
        src.start(0)
        this.primed = true
      }
      this.syncAmbient()
    } catch {
      // No audio – the game works without it.
    }
  }

  resume(): void {
    const ctx = this.ctx
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return
    void ctx
      .resume()
      .then(() => this.syncAmbient())
      .catch(() => {})
  }

  prewarm(ids: readonly SoundId[]): void {
    for (const id of ids) if (!this.pcm.has(id) && !this.queue.includes(id)) this.queue.push(id)
    if (this.warming) return
    this.warming = true
    const step = () => {
      const id = this.queue.shift()
      if (!id) {
        this.warming = false
        return
      }
      this.samples(id)
      setTimeout(step, 40)
    }
    setTimeout(step, 40)
  }

  apply(settings: SoundSettings): void {
    this.settings = { ...settings }
    const ctx = this.ctx
    if (ctx && this.master) {
      const g = settings.enabled ? settings.volume * settings.volume : 0
      this.master.gain.cancelScheduledValues(ctx.currentTime)
      this.master.gain.setTargetAtTime(g, ctx.currentTime, 0.02)
    }
    if (!settings.enabled) this.cancelScheduled()
    this.syncAmbient()
    this.syncMusic()
  }

  setMood(mood: Mood | null): void {
    this.mood = mood
    this.syncMusic()
  }

  play(sound: SoundId, at = 0, gain = 1, pitch = 0): void {
    if (sound === 'tick' || sound === 'timeUp') gain *= clockGain(sound, this.settings.clockVolume)
    const ctx = this.ctx
    if (!ctx || !this.bus || !this.settings.enabled || ctx.state !== 'running' || gain <= 0) return
    try {
      const src = ctx.createBufferSource()
      src.buffer = this.buffer(ctx, sound)
      const cents = pitch * 100 + (VARIED.has(sound) ? (Math.random() - 0.5) * 120 : 0)
      if (cents) src.playbackRate.value = 2 ** (cents / 1200)
      const duck = DUCK[sound]
      if (duck) this.music?.duck(Math.max(0, at), duck)
      if (gain !== 1) {
        const g = ctx.createGain()
        g.gain.value = gain
        src.connect(g).connect(this.bus)
      } else src.connect(this.bus)
      src.start(ctx.currentTime + Math.max(0, at))
      if (at > 0) {
        this.scheduled.set(src, ctx.currentTime + at)
        src.onended = () => this.scheduled.delete(src)
      }
    } catch {
      // ignore
    }
  }

  cancelScheduled(): void {
    const now = this.ctx?.currentTime ?? 0
    for (const [src, at] of this.scheduled) {
      // What already sounds rings out; cutting it off would click.
      if (at <= now) continue
      try {
        src.stop()
      } catch {
        // already stopped
      }
    }
    this.scheduled.clear()
  }

  private buildGraph(ctx: AudioContext) {
    const master = ctx.createGain()
    master.gain.value = this.settings.enabled ? this.settings.volume ** 2 : 0
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -6
    limiter.ratio.value = 8
    master.connect(limiter).connect(ctx.destination)

    const bus = ctx.createGain()
    bus.connect(master)

    const ambientGain = ctx.createGain()
    ambientGain.gain.value = AMBIENT_LEVEL
    ambientGain.connect(master)

    this.master = master
    this.bus = bus
    this.ambientGain = ambientGain

    let room: ConvolverNode | null = null
    // Reverb is a nicety: without it the dry sounds still play.
    try {
      // A convolver needs its impulse at the context's own sample rate.
      const [l, r] = renderImpulse(ctx.sampleRate, 2.1)
      const ir = ctx.createBuffer(2, l.length, ctx.sampleRate)
      ir.copyToChannel(l as Float32Array<ArrayBuffer>, 0)
      ir.copyToChannel(r as Float32Array<ArrayBuffer>, 1)
      const reverb = ctx.createConvolver()
      reverb.buffer = ir
      const send = ctx.createGain()
      send.gain.value = REVERB_SEND
      bus.connect(send).connect(reverb).connect(master)
      room = reverb
    } catch {
      // dry only
    }
    this.music = new MusicPlayer(ctx, master, room)
    this.syncMusic()
  }

  private samples(id: SoundId): Float32Array {
    let s = this.pcm.get(id)
    if (!s) {
      s = renderSound(id, RENDER_RATE)
      this.pcm.set(id, s)
    }
    return s
  }

  private buffer(ctx: AudioContext, id: SoundId): AudioBuffer {
    let b = this.buffers.get(id)
    if (!b) {
      const s = this.samples(id)
      b = ctx.createBuffer(1, s.length, RENDER_RATE)
      b.copyToChannel(s as Float32Array<ArrayBuffer>, 0)
      this.buffers.set(id, b)
    }
    return b
  }

  private syncMusic() {
    if (!this.music) return
    const { enabled, music, musicVolume } = this.settings
    try {
      this.music.set(this.mood, enabled && music ? musicVolume * MUSIC_LEVEL : 0)
    } catch {
      // The game goes on without music.
    }
  }

  private syncAmbient() {
    const ctx = this.ctx
    if (!ctx || !this.ambientGain) return
    const want = this.settings.enabled && this.settings.ambient && ctx.state !== 'closed'
    if (want && !this.ambientSource) {
      try {
        if (!this.ambientBuffer) {
          const s = renderAmbient(RENDER_RATE)
          this.ambientBuffer = ctx.createBuffer(1, s.length, RENDER_RATE)
          this.ambientBuffer.copyToChannel(s as Float32Array<ArrayBuffer>, 0)
        }
        const src = ctx.createBufferSource()
        src.buffer = this.ambientBuffer
        src.loop = true
        src.connect(this.ambientGain)
        src.start()
        this.ambientSource = src
      } catch {
        // ignore
      }
    } else if (!want && this.ambientSource) {
      try {
        this.ambientSource.stop()
      } catch {
        // ignore
      }
      this.ambientSource.disconnect()
      this.ambientSource = null
    }
  }
}
