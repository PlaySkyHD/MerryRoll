import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoardView } from '../../types/views'
import { createMockBoardView } from '../../dev/mockBoard'
import { FINALE_GUARD_MS } from '../../board3d/finaleTimeline'
import { createFinaleShow, shouldPlayFinale, type FinaleSetting } from './finaleShow'

const view = (over: Partial<BoardView>): BoardView => ({ ...createMockBoardView(), ...over })
const results = { standings: [], winners: [2], timeline: [] }
const before = view({ phase: 'FinalQuiz', version: 7 })
const after = view({ phase: 'Finished', version: 8, results })
const on: FinaleSetting = { renderer: '3d', reducedMotion: false, instant: false }

describe('when the ceremony plays (TU-32)', () => {
  it('plays when the running game finishes on the 3D board', () => {
    expect(shouldPlayFinale(before, after, on)).toBe(true)
    expect(shouldPlayFinale(view({ phase: 'MinigameIntro' }), after, on)).toBe(true)
  })
  it('does not play after a reload or reconnect', () => {
    expect(shouldPlayFinale(null, after, on)).toBe(false)
    expect(shouldPlayFinale(after, view({ phase: 'Finished', version: 9, results }), on)).toBe(false)
  })
  it('does not play for another session, without results or before the end', () => {
    expect(shouldPlayFinale({ ...before, sessionId: 'other' }, after, on)).toBe(false)
    expect(shouldPlayFinale(before, { ...after, results: null }, on)).toBe(false)
    expect(shouldPlayFinale(before, { ...before, version: 8 }, on)).toBe(false)
  })
  it('does not play in 2D, with reduced motion or in instant mode', () => {
    expect(shouldPlayFinale(before, after, { ...on, renderer: '2d' })).toBe(false)
    expect(shouldPlayFinale(before, after, { ...on, reducedMotion: true })).toBe(false)
    expect(shouldPlayFinale(before, after, { ...on, instant: true })).toBe(false)
  })
})

describe('ceremony and results panel', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())
  const setup = (play: () => Promise<void>) => {
    const states: boolean[] = []
    const skip = vi.fn()
    const show = createFinaleShow({ play, skip, onChange: (playing) => states.push(playing) })
    return { show, skip, states }
  }

  it('opens the results when the board is done', async () => {
    let end = () => {}
    const { show, states } = setup(() => new Promise<void>((r) => (end = r)))
    show.start()
    expect(show.playing).toBe(true)
    end()
    await vi.advanceTimersByTimeAsync(0)
    expect(states).toEqual([true, false])
    await vi.advanceTimersByTimeAsync(FINALE_GUARD_MS * 2)
    expect(states).toEqual([true, false])
  })

  it('opens the results by the guard when the board never answers', async () => {
    const { show, skip } = setup(() => new Promise<void>(() => {}))
    show.start()
    await vi.advanceTimersByTimeAsync(FINALE_GUARD_MS - 1)
    expect(show.playing).toBe(true)
    await vi.advanceTimersByTimeAsync(1)
    expect(show.playing).toBe(false)
    expect(skip).toHaveBeenCalledOnce()
  })

  it('opens the results when the board fails, at once or later', async () => {
    const thrown = setup(() => {
      throw new Error('no scene')
    })
    thrown.show.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(thrown.show.playing).toBe(false)
    const rejected = setup(() => Promise.reject(new Error('lost')))
    rejected.show.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(rejected.show.playing).toBe(false)
  })

  it('opens them even if skipping itself fails', () => {
    const show = createFinaleShow({
      play: () => new Promise<void>(() => {}),
      skip: () => {
        throw new Error('gone')
      },
      onChange: () => {},
    })
    show.start()
    show.finish()
    expect(show.playing).toBe(false)
  })

  it('can be skipped and watched again; the first run cannot end the second', async () => {
    const ends: (() => void)[] = []
    const { show, states } = setup(() => new Promise<void>((r) => ends.push(r)))
    show.start()
    show.finish()
    show.finish()
    expect(states).toEqual([true, false])
    show.start()
    await vi.advanceTimersByTimeAsync(0)
    ends[0]!()
    await vi.advanceTimersByTimeAsync(0)
    expect(show.playing).toBe(true)
    ends[1]!()
    await vi.advanceTimersByTimeAsync(0)
    expect(states).toEqual([true, false, true, false])
  })
})
