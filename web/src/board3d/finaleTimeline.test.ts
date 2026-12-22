import { describe, expect, it } from 'vitest'
import { BURST_SECONDS, burning, CALM_PERIOD, CALM_ROCKETS, CEREMONY_ROCKETS, FINALE, FINALE_GUARD_MS, flashAt } from './finaleTimeline'

describe('finale timeline (TU-32)', () => {
  it('lasts 8 to 12 seconds and the guard follows shortly after', () => {
    expect(FINALE.end).toBeGreaterThanOrEqual(8)
    expect(FINALE.end).toBeLessThanOrEqual(12)
    expect(FINALE_GUARD_MS).toBeGreaterThan(FINALE.end * 1000)
    expect(FINALE_GUARD_MS).toBeLessThanOrEqual(13_000)
  })

  it('fires in a fixed order, only after the winners have landed, and is over soon after the end', () => {
    const bursts = CEREMONY_ROCKETS.map((r) => r.burst)
    expect(bursts).toEqual([...bursts].sort((a, b) => a - b))
    expect(bursts[0]).toBeGreaterThan(FINALE.climax)
    expect(bursts[bursts.length - 1]).toBeLessThan(FINALE.end)
    for (const r of [...CEREMONY_ROCKETS, ...CALM_ROCKETS]) expect(r.launch).toBeLessThan(r.burst)
    expect(burning(CEREMONY_ROCKETS, 1)).toBe(false)
    expect(burning(CEREMONY_ROCKETS, 5)).toBe(true)
    expect(burning(CEREMONY_ROCKETS, FINALE.end + BURST_SECONDS)).toBe(false)
  })

  it('is the same every time', async () => {
    const { vi } = await import('vitest')
    vi.resetModules()
    const again = await import('./finaleTimeline')
    expect(again.CEREMONY_ROCKETS).toEqual(CEREMONY_ROCKETS)
    expect(again.CALM_ROCKETS).toEqual(CALM_ROCKETS)
  })

  it('stays calm behind the results: one small rocket at a time, mostly dark, seamless repeat', () => {
    let lit = 0
    for (let t = 0; t < CALM_PERIOD; t += 0.1) {
      const flying = CALM_ROCKETS.filter((r) => t > r.launch && t < r.burst + BURST_SECONDS).length
      expect(flying).toBeLessThanOrEqual(1)
      if (flying) lit++
    }
    expect(lit * 0.1).toBeLessThan(CALM_PERIOD * 0.6)
    for (const r of CALM_ROCKETS) {
      expect(r.launch).toBeGreaterThan(0)
      expect(r.burst + BURST_SECONDS).toBeLessThan(CALM_PERIOD)
      expect(r.radius).toBeLessThan(1.5)
    }
  })

  it('lights the snow only while something burns, never beyond a gentle level', () => {
    const out: [number, number, number] = [0, 0, 0]
    expect(flashAt(CEREMONY_ROCKETS, 2, out)).toEqual([0, 0, 0])
    expect(Math.max(...flashAt(CEREMONY_ROCKETS, CEREMONY_ROCKETS[0]!.burst + 0.1, out))).toBeGreaterThan(0.3)
    for (let t = 0; t < 14; t += 0.02) expect(Math.max(...flashAt(CEREMONY_ROCKETS, t, out))).toBeLessThan(3)
  })
})
