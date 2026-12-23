import { describe, expect, it, vi } from 'vitest'
import { createNarrator, pickVoice, type SpeechLike, type UtteranceLike } from './narrator'

class FakeSpeech implements SpeechLike {
  spoken: UtteranceLike[] = []
  cancelled = 0
  getVoices() {
    return []
  }
  speak(u: UtteranceLike) {
    this.spoken.push(u)
  }
  /** Browsers report a cancelled sentence as an error afterwards. */
  cancel() {
    this.cancelled++
    this.last?.onerror?.({ error: 'interrupted' })
  }
  get last() {
    return this.spoken.at(-1)
  }
}
const utter = (text: string): UtteranceLike => ({ text, lang: '', rate: 1, voice: null, onend: null, onerror: null })

function setup() {
  const speech = new FakeSpeech()
  const onChange = vi.fn()
  return { speech, onChange, narrator: createNarrator(['Eins.', 'Zwei.', 'Drei.'], speech, utter, onChange) }
}

describe('reading the help aloud (TU-39)', () => {
  it('reads one German sentence after the other and stops at the end', () => {
    const { speech, narrator } = setup()
    narrator.play(0)
    expect(narrator.state()).toEqual({ status: 'playing', index: 0 })
    expect(speech.last).toMatchObject({ text: 'Eins.', lang: 'de-DE' })
    speech.last!.onend!()
    speech.last!.onend!()
    expect(narrator.state()).toEqual({ status: 'playing', index: 2 })
    speech.last!.onend!()
    expect(narrator.state()).toEqual({ status: 'idle', index: 0 })
    expect(speech.spoken.map((u) => u.text)).toEqual(['Eins.', 'Zwei.', 'Drei.'])
  })

  it('goes on with the interrupted sentence after a pause', () => {
    const { speech, narrator } = setup()
    narrator.play(0)
    speech.last!.onend!()
    const interrupted = speech.last!
    narrator.pause()
    interrupted.onend?.()
    expect(narrator.state()).toEqual({ status: 'paused', index: 1 })
    narrator.resume()
    expect(speech.spoken.map((u) => u.text)).toEqual(['Eins.', 'Zwei.', 'Zwei.'])
    expect(narrator.state()).toEqual({ status: 'playing', index: 1 })
  })

  it('jumps while reading without the old sentence interfering', () => {
    const { speech, narrator } = setup()
    narrator.play(0)
    const old = speech.last!
    narrator.play(2)
    old.onend?.()
    expect(narrator.state()).toEqual({ status: 'playing', index: 2 })
    expect(speech.spoken).toHaveLength(2)
  })

  it('stops for good and reports a device that cannot speak', () => {
    const { speech, narrator } = setup()
    narrator.play(1)
    narrator.stop()
    expect(narrator.state()).toEqual({ status: 'idle', index: 0 })
    narrator.play(0)
    speech.last!.onerror!({ error: 'synthesis-failed' })
    expect(narrator.state().status).toBe('failed')
  })
})

describe('choice of the voice', () => {
  const v = (name: string, lang: string, localService = true) => ({ name, lang, localService }) as SpeechSynthesisVoice
  it('takes a natural German voice of the device', () => {
    expect(pickVoice([v('Samantha', 'en-US'), v('Eddy (Deutsch)', 'de-DE'), v('Anna', 'de-DE')])?.name).toBe('Anna')
    expect(pickVoice([v('Anna', 'de-DE'), v('Petra (Premium)', 'de-DE')])?.name).toBe('Petra (Premium)')
    expect(pickVoice([v('Google Deutsch', 'de-DE', false), v('Microsoft Katja', 'de-DE')])?.name).toBe('Microsoft Katja')
    expect(pickVoice([v('Deutsch', 'de_AT')])?.name).toBe('Deutsch')
  })
  it('has none without a German voice', () => {
    expect(pickVoice([v('Samantha', 'en-US')])).toBeNull()
  })
})
