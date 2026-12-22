/**
 * Plays the background carols: schedules the notes of an arrangement a moment
 * ahead on the audio clock. Instrument samples are rendered in small steps
 * before a song starts, so the board never stutters.
 */
import { arrange, type Arrangement } from './arrange'
import { baseNote, HOLD, INSTRUMENTS, renderInstrument, type Instrument } from './instruments'
import { hz } from './dsp'
import { PLAYLISTS, type Mood } from './mood'
import { SONGS, type SongId } from './songs'

const RATE = 32000
const TICK_MS = 250
/** Wide enough for a busy or throttled page. */
const AHEAD = 1.3
/** Rest between two songs. */
const BREATHER = 7
const FADE_IN = 0.8
const FADE_OUT = 0.45

interface Playing {
  id: SongId
  score: Arrangement
  startedAt: number
  next: number
}

export class MusicPlayer {
  private readonly mix: GainNode
  private readonly duckGain: GainNode
  private songGain: GainNode | null = null
  private readonly pans = new Map<Instrument, AudioNode>()
  private readonly samples = new Map<string, { buffer: AudioBuffer; freq: number }>()
  private mood: Mood | null = null
  private volume = 0
  private playing: Playing | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  /** Position in each playlist, so moods resume with a new song. */
  private readonly position = { calm: 0, lively: 0, finale: 0 }
  private generation = 0

  constructor(
    private readonly ctx: AudioContext,
    output: AudioNode,
    reverb: AudioNode | null,
  ) {
    this.mix = ctx.createGain()
    this.mix.gain.value = 0
    this.duckGain = ctx.createGain()
    this.mix.connect(this.duckGain)
    this.duckGain.connect(output)
    if (reverb) {
      const send = ctx.createGain()
      send.gain.value = 0.35
      this.duckGain.connect(send).connect(reverb)
    }
  }

  /** `volume` 0 = off. */
  set(mood: Mood | null, volume: number): void {
    const before = this.active()
    const list = this.mood?.playlist
    this.mood = mood
    this.volume = volume
    const now = this.ctx.currentTime
    const level = mood ? volume * mood.level : 0
    this.mix.gain.cancelScheduledValues(now)
    this.mix.gain.setTargetAtTime(level, now, level > 0 ? FADE_IN : FADE_OUT)
    if (!this.active()) {
      if (before) this.stop()
      return
    }
    if (!before || !this.songGain || (list && list !== mood!.playlist)) this.start(list && before ? 0.6 : 0)
  }

  /** Steps back for `seconds` while an effect takes the stage. */
  duck(at: number, seconds: number): void {
    const t = this.ctx.currentTime + at
    const g = this.duckGain.gain
    g.setTargetAtTime(0.28, t, 0.06)
    g.setTargetAtTime(1, t + seconds, 0.5)
  }

  private active() {
    return this.mood !== null && this.volume > 0
  }

  private stop() {
    this.generation++
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.playing = null
    const old = this.songGain
    this.songGain = null
    this.pans.clear()
    if (!old) return
    old.gain.setTargetAtTime(0, this.ctx.currentTime, FADE_OUT)
    // Scheduled notes die with their group once it is silent.
    setTimeout(() => old.disconnect(), 4000)
  }

  private start(delay: number) {
    this.stop()
    const { playlist } = this.mood!
    const songs = PLAYLISTS[playlist]
    const id = songs[this.position[playlist]++ % songs.length]!
    const gain = this.ctx.createGain()
    gain.connect(this.mix)
    this.songGain = gain
    const score = arrange(SONGS[id], playlist === 'calm' ? 'calm' : 'lively')
    const missing = [...new Map(score.notes.map((n) => [this.key(n.inst, n.midi), n])).values()].filter((n) => !this.samples.has(this.key(n.inst, n.midi)))
    const generation = this.generation
    const prepare = () => {
      if (generation !== this.generation) return
      const n = missing.shift()
      if (n) {
        this.load(n.inst, n.midi)
        this.timer = setTimeout(prepare, 30)
        return
      }
      this.playing = { id, score, startedAt: this.ctx.currentTime + 0.15 + delay, next: 0 }
      this.tick()
    }
    prepare()
  }

  private tick = () => {
    const p = this.playing
    if (!p) return
    const now = this.ctx.currentTime
    const { notes, duration } = p.score
    while (p.next < notes.length && p.startedAt + notes[p.next]!.at < now + AHEAD) {
      const n = notes[p.next++]!
      const at = p.startedAt + n.at
      // The page slept: skip what is already over instead of playing it in a burst.
      if (at > now - 0.03) this.note(n.inst, n.midi, Math.max(now, at), n.dur, n.gain)
    }
    if (p.next >= notes.length && now > p.startedAt + duration + BREATHER) {
      this.start(0)
      return
    }
    this.timer = setTimeout(this.tick, TICK_MS)
  }

  private key(inst: Instrument, midi: number) {
    return `${inst}${baseNote(inst, midi)}`
  }

  private load(inst: Instrument, midi: number) {
    const s = renderInstrument(inst, baseNote(inst, midi), RATE)
    const buffer = this.ctx.createBuffer(1, s.data.length, RATE)
    buffer.copyToChannel(s.data as Float32Array<ArrayBuffer>, 0)
    this.samples.set(this.key(inst, midi), { buffer, freq: s.freq })
  }

  private panFor(inst: Instrument): AudioNode {
    let node = this.pans.get(inst)
    if (!node) {
      const { pan } = INSTRUMENTS[inst]
      if (typeof this.ctx.createStereoPanner === 'function') {
        const p = this.ctx.createStereoPanner()
        p.pan.value = pan
        node = p
      } else node = this.ctx.createGain()
      node.connect(this.songGain!)
      this.pans.set(inst, node)
    }
    return node
  }

  private note(inst: Instrument, midi: number, at: number, dur: number, gain: number) {
    const sample = this.samples.get(this.key(inst, midi))
    if (!sample || !this.songGain) return
    const spec = INSTRUMENTS[inst]
    const src = this.ctx.createBufferSource()
    src.buffer = sample.buffer
    src.playbackRate.value = inst === 'sleigh' ? 1 : hz(midi) / sample.freq
    const g = this.ctx.createGain()
    const level = gain * spec.level
    g.gain.setValueAtTime(level, at)
    if (spec.held) {
      const end = at + Math.min(dur, HOLD - 0.5)
      g.gain.setValueAtTime(level, end)
      g.gain.linearRampToValueAtTime(0, end + spec.release)
    }
    src.connect(g).connect(this.panFor(inst))
    src.onended = () => g.disconnect()
    src.start(at)
    if (spec.held) src.stop(at + Math.min(dur, HOLD - 0.5) + spec.release + 0.02)
  }
}
