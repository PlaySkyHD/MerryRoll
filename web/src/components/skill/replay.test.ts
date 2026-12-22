import { describe, expect, it } from 'vitest'
import * as target from './targetThrow'
import * as cookie from './cookieFlick'
import * as pong from './baublePong'
import * as sled from './sledGolf'
import { mulberry32, type SkillGameId, type SkillShot } from './contract'
import { belongs, cheerFor, differs, ShotBook, type LiveShot } from './replay'

const SEEDS = 60
const wire = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const total = (n: number[]) => n.reduce((a, b) => a + b, 0)

/** A finger from the lower middle, `up`/`side` px over `ms`, with uneven sample times. */
function gesture(r: () => number, up: number, side: number, ms: number) {
  let t = 1000 * r()
  const x = 180 + r() * 20, y = 520 + r() * 30
  return Array.from({ length: 12 }, (_, i) => {
    const f = i / 11
    t += (ms / 12) * (0.6 + r() * 0.8)
    return { t, x: x + side * f + r(), y: y - up * f + r() }
  })
}

/** Plays the shots of `input` with the same physics the games call; returns the points per attempt. */
const play: Record<SkillGameId, (seed: number, shots: SkillShot[], attempts: number) => number[]> = {
  targetThrow: (seed, shots, attempts) =>
    shots.map((s) => target.landing({ dx: s.input[0]!, dy: s.input[1]!, ms: s.input[2]! }, target.winds(seed, attempts)[s.attempt]!).points),
  cookieFlick: (seed, shots) => {
    let cookies: cookie.Cookie[] = []
    for (const s of shots) {
      cookies = cookie.simulate([...cookies, { ...cookie.launchSpot(cookies), vx: s.input[0]!, vy: s.input[1]! }], seed).at(-1)!
    }
    return cookie.score(cookies).attempts
  },
  baublePong: (seed, shots) => shots.reduce((g, s) => pong.toss(g, s.input[0]!, s.input[1]!).next, pong.startGame(seed)).attempts,
  sledGolf: (seed, shots) => {
    const out: number[] = []
    let from: sled.Point | null = null
    for (const s of shots) {
      const hole = sled.course(seed, s.attempt)
      const shot = sled.shoot(hole, s.step === 0 || !from ? hole.start : from, { x: s.input[0]!, y: s.input[1]! })
      from = shot.end
      const p = sled.points(s.step + 1, shot.holed)
      if (p !== null) out.push(p)
    }
    return out
  },
}

/** Shots as a phone produces them, including the decision when a hole is over. */
function phoneGame(game: SkillGameId, seed: number, r: () => number): SkillShot[] {
  const out: SkillShot[] = []
  if (game === 'targetThrow')
    for (let attempt = 0; attempt < 3; attempt++) {
      const s = target.swipeFromSamples(gesture(r, 90 + r() * 220, (r() - 0.5) * 120, 90 + r() * 120), 607)!
      out.push({ attempt, step: 0, input: [s.dx, s.dy, s.ms] })
    }
  if (game === 'cookieFlick')
    for (let attempt = 0; attempt < 3; attempt++) {
      const v = cookie.flick(gesture(r, 60 + r() * 220, (r() - 0.5) * 160, 60 + r() * 120))!
      out.push({ attempt, step: 0, input: [v.vx, v.vy] })
    }
  if (game === 'baublePong')
    for (let attempt = 0; attempt < 6; attempt++) {
      const v = pong.flick(gesture(r, 80 + r() * 220, (r() - 0.5) * 90, 80 + r() * 100))!
      out.push({ attempt, step: 0, input: [v.right / 1.1, v.up / 1.1] })
    }
  if (game === 'sledGolf')
    for (let attempt = 0; attempt < 2; attempt++) {
      const hole = sled.course(seed, attempt)
      let from = hole.start
      for (let step = 0; step < 4; step++) {
        const aim = Math.atan2(from.y - hole.goal.y, from.x - hole.goal.x) + (r() - 0.5) * 0.9
        const input = [Math.cos(aim) * (20 + r() * 90), Math.sin(aim) * (20 + r() * 90)]
        const shot = sled.shoot(hole, from, { x: input[0]!, y: input[1]! })
        out.push({ attempt, step, input })
        from = shot.end
        if (sled.points(step + 1, shot.holed) !== null) break
      }
    }
  return out
}
const GAMES: SkillGameId[] = ['targetThrow', 'cookieFlick', 'baublePong', 'sledGolf']
const ATTEMPTS = { targetThrow: 3, cookieFlick: 3, baublePong: 6, sledGolf: 2 }

describe.each(GAMES)('replay of %s', (game) => {
  it('gives identical points for many seeds and inputs, also after the way over the wire', () => {
    const seen = new Set<number>()
    for (let seed = 1; seed <= SEEDS; seed++) {
      const r = mulberry32(seed * 977)
      const real = seed * 35_791_394 // as large as the server's seeds
      const shots = phoneGame(game, real, r)
      const phone = play[game](real, shots, ATTEMPTS[game])
      expect(phone).toHaveLength(ATTEMPTS[game])

      // The board works off the plans of its book, exactly in this order.
      const book = new ShotBook(game)
      const applied: SkillShot[] = []
      for (const s of shots) {
        const plan = book.take(wire(s), [])!
        expect(plan).toMatchObject({ rebuild: null, late: false, restart: false })
        applied.push(plan.shot)
      }
      expect(play[game](real, applied, ATTEMPTS[game])).toEqual(phone)
      seen.add(total(phone))
    }
    // The inputs are varied enough to mean something.
    expect(seen.size).toBeGreaterThan(3)
  })

  it('ignores duplicates and shots that are too old', () => {
    const shots = phoneGame(game, 5, mulberry32(3))
    const book = new ShotBook(game)
    book.take(shots[0]!, [])
    expect(book.take(wire(shots[0]!), [])).toBeNull()
    book.take(shots[1]!, [])
    expect(book.take({ ...shots[1]!, input: shots[1]!.input.map((n) => n + 1) }, [])).toBeNull()
    expect(book.take(wire(shots[0]!), [])).toBeNull()
    expect(book.lost).toBe(false)
  })

  it('shows a counted shot without its flight and a restarted phone from the beginning', () => {
    const shots = phoneGame(game, 5, mulberry32(3))
    const book = new ShotBook(game)
    expect(book.take(shots[0]!, [1])).toMatchObject({ late: true, restart: false })
    const again = { attempt: 0, step: 0, input: shots[0]!.input.map((n) => n * 0.9) }
    expect(book.take(again, [1])).toEqual({ shot: again, rebuild: [], late: false, restart: true })
  })
})

describe('gaps', () => {
  const s = (attempt: number, step = 0, n = 1): SkillShot => ({ attempt, step, input: [n, attempt + step] })

  it('targetThrow: every throw stands alone', () => {
    const book = new ShotBook('targetThrow')
    expect(book.take(s(2), [5, 3])).toMatchObject({ rebuild: null, late: false })
  })

  it('cookieFlick: a missing flick hides the board until it is known', () => {
    const book = new ShotBook('cookieFlick')
    book.take(s(0), [])
    expect(book.take(s(2), [1, 2])).toBeNull()
    expect(book.lost).toBe(true)
    // Out of order: the missing one arrives after all, so the next plan knows everything.
    expect(book.take(s(1), [1, 2])).toMatchObject({ shot: s(1), late: true })
    expect(book.lost).toBe(false)
  })

  it('cookieFlick: after a reload of the iPad the rest of the round has no picture', () => {
    const book = new ShotBook('cookieFlick')
    expect(book.take(s(1), [3])).toBeNull()
    expect(book.take(s(2), [3, 3])).toBeNull()
    expect(book.lost).toBe(true)
  })

  it('baublePong: missed throws may be missing, a hit may not', () => {
    expect(new ShotBook('baublePong').take(s(2), [0, 0])).toMatchObject({ rebuild: null })
    const book = new ShotBook('baublePong')
    expect(book.take(s(2), [0, 1])).toBeNull()
    expect(book.lost).toBe(true)
    expect(new ShotBook('baublePong').take(s(2), [0])).toBeNull()
  })

  it('sledGolf: every hole starts afresh, a missing stroke hides only this hole', () => {
    const book = new ShotBook('sledGolf')
    book.take(s(0, 0), [])
    expect(book.take(s(0, 2), [])).toBeNull()
    expect(book.lost).toBe(true)
    expect(book.take(s(1, 0), [2])).toMatchObject({ late: false })
    expect(book.take(s(1, 1), [2])).toMatchObject({ rebuild: null })
  })

  it('rebuilds the course once all shots are there', () => {
    const book = new ShotBook('cookieFlick')
    book.take(s(0), [])
    book.take(s(2), [])
    book.take(s(1), [])
    // Attempt 2 is known but was never played; a fourth flick needs all of them.
    expect(book.take(s(3), [])).toMatchObject({ rebuild: [s(0), s(1), s(2)] })
  })
})

describe('checks', () => {
  const lane = { taskId: 'mg1', game: 'sledGolf' as const, round: 2, seat: 3, attempts: 2 }
  const ok: LiveShot = { v: 1, taskId: 'mg1', game: 'sledGolf', round: 2, seat: 3, attempt: 1, step: 3, input: [1, -2.5] }
  it('takes only complete shots of this lane', () => {
    expect(belongs(ok, lane)).toBe(true)
    for (const bad of [{ v: 2 }, { seat: 1 }, { round: 1 }, { taskId: 'mg2' }, { game: 'baublePong' }, { attempt: 2 }, { attempt: 0.5 }, { step: 4 }, { input: [1] }, { input: [1, Number.NaN] }, { input: null }])
      expect(belongs({ ...ok, ...bad } as LiveShot, lane), JSON.stringify(bad)).toBe(false)
    expect(belongs(null as unknown as LiveShot, lane)).toBe(false)
  })
  it('a message stays small', () => {
    const { seat: _, ...sent } = { ...ok, game: 'targetThrow' as const, input: [-0.012345678901234567, -0.36123456789012345, 150.10000000149012] }
    expect(JSON.stringify(sent).length).toBeLessThan(200)
  })
  it('notices a picture that contradicts the server', () => {
    expect(differs('cookieFlick', [1, 5], [3])).toBe(false) // the server is not there yet
    expect(differs('cookieFlick', [1, 5], [3, 5])).toBe(true)
    expect(differs('targetThrow', [0, 5], [10, 5])).toBe(false) // the first throw was never seen
    expect(differs('targetThrow', [10, 5], [10, 3])).toBe(true)
    expect(differs('sledGolf', [], [])).toBe(false)
  })
  it('cheers only for top results', () => {
    expect(cheerFor('targetThrow', [3, 10])).toBe('top')
    expect(cheerFor('targetThrow', [10, 5])).toBeNull()
    expect(cheerFor('baublePong', [1, 1])).toBeNull()
    expect(cheerFor('baublePong', [0, 1, 1, 1])).toBe('streak')
    expect(cheerFor('sledGolf', [4])).toBe('top')
    expect(cheerFor('cookieFlick', [])).toBeNull()
  })
})
