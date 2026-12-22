import { describe, expect, it } from 'vitest'
import { ALL_SOUNDS, renderAmbient, renderImpulse, renderSound } from './synth'

const RATE = 16000

function stats(buf: Float32Array) {
  let peak = 0
  let finite = true
  for (const s of buf) {
    if (!Number.isFinite(s)) finite = false
    peak = Math.max(peak, Math.abs(s))
  }
  return { peak, finite }
}

describe('synth', () => {
  it.each(ALL_SOUNDS)('renders %s as a short, finite, non-clipping buffer', (id) => {
    const buf = renderSound(id, RATE)
    const { peak, finite } = stats(buf)
    expect(finite).toBe(true)
    expect(peak).toBeGreaterThan(0.05)
    expect(peak).toBeLessThanOrEqual(1)
    expect(buf.length / RATE).toBeLessThanOrEqual(id === 'finale' ? 7 : 4.5)
  })

  it('keeps the frequent sounds short', () => {
    for (const id of ['hop', 'tick', 'submitted', 'phone.sent'] as const) {
      expect(renderSound(id, RATE).length / RATE).toBeLessThanOrEqual(0.5)
    }
  })

  it('is deterministic (no Math.random)', () => {
    expect(renderSound('giftsStart', RATE)).toEqual(renderSound('giftsStart', RATE))
    expect(renderAmbient(RATE)).toEqual(renderAmbient(RATE))
  })

  it('fades the end of every sound to silence (no click)', () => {
    for (const id of ALL_SOUNDS) {
      const buf = renderSound(id, RATE)
      expect(Math.abs(buf[buf.length - 1]!), id).toBeLessThan(0.01)
    }
  })

  it('renders a decaying stereo impulse response and a quiet ambient loop', () => {
    const [l, r] = renderImpulse(RATE, 1.5)
    expect(l.length).toBe(1.5 * RATE)
    expect(l).not.toEqual(r)
    const head = stats(l.subarray(0, RATE / 10)).peak
    const tail = stats(l.subarray(l.length - RATE / 10)).peak
    expect(tail).toBeLessThan(head / 10)
    const amb = renderAmbient(RATE)
    expect(amb.length / RATE).toBeGreaterThanOrEqual(4)
    expect(stats(amb).peak).toBeLessThanOrEqual(0.6)
  })
})
