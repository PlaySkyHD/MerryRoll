/**
 * Reads sentences aloud with the speech output of the device (TU-39).
 *
 * One utterance per sentence: long texts are cut off in some browsers, and the page can highlight
 * what is being said. Pause cancels and starts the sentence again later, because
 * speechSynthesis.pause()/resume() is unreliable on iOS.
 */
export interface UtteranceLike {
  text: string
  lang: string
  rate: number
  voice: SpeechSynthesisVoice | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}

export interface SpeechLike {
  getVoices(): SpeechSynthesisVoice[]
  speak(u: UtteranceLike): void
  cancel(): void
}

export interface NarratorState {
  status: 'idle' | 'playing' | 'paused' | 'failed'
  /** Sentence that is (or will be) read. */
  index: number
}

export interface Narrator {
  state(): NarratorState
  play(from: number): void
  pause(): void
  resume(): void
  stop(): void
}

/** A little slower than normal: everybody at the table listens. */
const RATE = 0.95

/** Robotic or joke voices that iOS offers in German as well. */
const ODD_VOICES = /^(Eddy|Flo|Grandma|Grandpa|Oma|Opa|Reed|Rocko|Sandy|Shelley)\b/i

/** Most natural German voice, preferably one on the device itself; null = let the browser choose. */
export function pickVoice(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const score = (v: SpeechSynthesisVoice) =>
    (/premium|enhanced|erweitert|natural|siri/i.test(v.name) ? 8 : 0) +
    (ODD_VOICES.test(v.name) ? -16 : 0) +
    (v.localService ? 4 : 0) +
    (/^de[-_]DE/i.test(v.lang) ? 2 : 0)
  return voices.filter((v) => /^de\b|^de_/i.test(v.lang)).reduce<SpeechSynthesisVoice | null>((best, v) => (!best || score(v) > score(best) ? v : best), null)
}

export function createNarrator(
  sentences: readonly string[],
  speech: SpeechLike,
  utter: (text: string) => UtteranceLike,
  onChange: (s: NarratorState) => void,
): Narrator {
  let state: NarratorState = { status: 'idle', index: 0 }
  // Events of cancelled sentences arrive late; only the current one counts. Also keeps it from being garbage collected.
  let current: UtteranceLike | null = null

  function set(status: NarratorState['status'], index: number) {
    state = { status, index }
    onChange(state)
  }

  function silence() {
    const busy = current !== null
    current = null
    if (busy) speech.cancel()
  }

  function say(index: number) {
    const text = sentences[index]
    if (text === undefined) {
      current = null
      set('idle', 0)
      return
    }
    const u = utter(text)
    u.lang = 'de-DE'
    u.rate = RATE
    const voice = pickVoice(speech.getVoices())
    if (voice) u.voice = voice
    u.onend = () => {
      if (current === u) say(index + 1)
    }
    u.onerror = () => {
      if (current !== u) return
      current = null
      set('failed', index)
    }
    current = u
    set('playing', index)
    speech.speak(u)
  }

  return {
    state: () => state,
    play(from) {
      silence()
      say(from)
    },
    pause() {
      if (state.status !== 'playing') return
      silence()
      set('paused', state.index)
    },
    resume() {
      if (state.status === 'paused') say(state.index)
    },
    stop() {
      silence()
      set('idle', 0)
    },
  }
}
