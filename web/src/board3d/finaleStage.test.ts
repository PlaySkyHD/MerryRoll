import { describe, expect, it } from 'vitest'
import { loopPoints } from '../board/layout'
import { arrangeFinale, cheerPose, FIGURE_RADIUS, finaleShot, gatherRoute, gatherTimes } from './finaleStage'
import { FINALE } from './finaleTimeline'
import { layoutGifts } from './giftPile'
import { createPose } from './motion'
import { RESIDENTS, sledgeAt } from './residentLife'

const SEATS = [0, 1, 2, 3, 4]
/** Every possible set of winners. */
const SETS = Array.from({ length: 31 }, (_, i) => SEATS.filter((s) => (i + 1) & (1 << s)))
const TREE = { x: 0, z: 0.4 }

describe('arrangement in the finale (TU-32)', () => {
  it.each(SETS)('gives everybody room with winners %j', (...winners) => {
    const spots = [...arrangeFinale(SEATS, winners)]
    expect(spots.map(([s]) => s).sort()).toEqual(SEATS)
    expect(spots.filter(([, s]) => s.winner).map(([s]) => s).sort()).toEqual(winners)
    const gifts = layoutGifts([15, 15, 15, 15, 15])
    const fields = loopPoints(24)
    spots.forEach(([seat, a], i) => {
      const r = FIGURE_RADIUS * a.scale
      for (const [other, b] of spots.slice(i + 1)) {
        expect(Math.hypot(a.x - b.x, a.z - b.z), `${seat}/${other}`).toBeGreaterThan(r + FIGURE_RADIUS * b.scale)
      }
      expect(Math.hypot(a.x - TREE.x, a.z - TREE.z) - r, 'tree').toBeGreaterThan(1.45)
      for (const g of gifts) expect(Math.hypot(a.x - g.x, a.z - TREE.z - g.z) - r, 'presents').toBeGreaterThan(g.w / 2)
      // Tiles are 1.38 × 1.16 plus the snow rim; feet take less room than arms.
      for (const f of fields) expect(Math.abs(a.x - f.x) < 0.75 + 0.3 * a.scale && Math.abs(a.z - f.z) < 0.64 + 0.3 * a.scale, 'field').toBe(false)
    })
  })

  it('keeps clear of the villagers and the sledge on all their ways', () => {
    const spots = [1, 2, 3, 4, 5].flatMap((n) => [...arrangeFinale(SEATS, SEATS.slice(0, n)).values()])
    const near = new Set<string>()
    for (let t = 0; t < 180; t += 0.1) {
      for (const who of [...RESIDENTS.map((r) => ({ id: r.id, ...r.pose(t, 0) })), { id: 'sledge', ...sledgeAt(t) }]) {
        for (const s of spots) if (Math.hypot(who.x - s.x, who.z - s.z) < FIGURE_RADIUS * s.scale + 0.2) near.add(who.id)
      }
    }
    expect([...near]).toEqual([])
  })

  it('puts the winners in the middle and in front of all others', () => {
    for (const winners of SETS) {
      const spots = [...arrangeFinale(SEATS, winners).values()]
      const won = spots.filter((s) => s.winner)
      expect(Math.abs(won.reduce((sum, s) => sum + s.x, 0))).toBeLessThan(1e-9)
      const others = spots.filter((s) => !s.winner)
      if (others.length) expect(Math.min(...won.map((s) => s.z))).toBeGreaterThan(Math.max(...others.map((s) => s.z)))
    }
  })

  it('lets everybody stay on the side they come from and survives unknown winners', () => {
    const x = [6, -6, 3, -3, 0]
    const spots = arrangeFinale(SEATS, [4], (s) => x[s]!)
    expect([1, 3, 4, 2, 0].map((s) => spots.get(s)!.x)).toEqual([-2.2, -1.28, 0, 1.28, 2.2])
    expect(arrangeFinale(SEATS, []).size).toBe(5)
    expect(arrangeFinale(SEATS, [9]).size).toBe(5)
    expect(arrangeFinale([0, 1], [1]).size).toBe(2)
  })
})

describe('gathering', () => {
  it('leads along the shorter side to the front', () => {
    expect(gatherRoute(0, 0, 24)).toEqual([])
    expect(gatherRoute(1, 1, 24)).toEqual([])
    expect(gatherRoute(6, 0, 24)).toEqual([4, 2, 1])
    expect(gatherRoute(20, -2, 24)).toEqual([22])
    expect(gatherRoute(12, -1, 24)[0]).toBe(14)
    for (let f = 0; f < 24; f++) expect(gatherRoute(f, 0, 24).length).toBeLessThanOrEqual(6)
  })

  it('lands everybody in time, the winners last', () => {
    for (let field = 0; field < 24; field++) {
      const hops = SEATS.map((seat) => ({ seat, hops: gatherRoute(field, 0, 24).length, winner: seat === 2 }))
      const times = gatherTimes(hops, FINALE.climax)
      for (const { start, land } of times.values()) {
        expect(start).toBeGreaterThan(0)
        expect(land).toBeLessThanOrEqual(FINALE.climax)
      }
      expect(times.get(2)!.land).toBe(FINALE.climax)
    }
  })
})

describe('cheering', () => {
  const heights = (winner: boolean) => Array.from({ length: 400 }, (_, i) => cheerPose(createPose(), i * 0.02, 1, winner, 1).y)
  it('winners leap higher than the others and nobody sinks into the snow', () => {
    expect(Math.max(...heights(true))).toBeGreaterThan(0.5)
    expect(Math.max(...heights(false))).toBeLessThan(0.3)
    expect(Math.min(...heights(true), ...heights(false))).toBeGreaterThanOrEqual(0)
  })
  it('leaves the pose alone without weight', () => {
    expect(cheerPose(createPose(), 3, 1, true, 0)).toEqual(createPose())
  })
  it('never tears between two frames', () => {
    let last = cheerPose(createPose(), 0.001, 0, true, 1)
    for (let t = 0.01; t < 8; t += 0.01) {
      const p = cheerPose(createPose(), t, 0, true, 1)
      const turn = Math.abs(p.yaw - last.yaw) % (Math.PI * 2)
      expect(Math.abs(p.y - last.y)).toBeLessThan(0.08)
      expect(Math.min(turn, Math.PI * 2 - turn)).toBeLessThan(0.25)
      last = p
    }
  })
})

describe('camera in the finale', () => {
  it('stays above the front fields and shows the whole group at any shape of the window', () => {
    for (const aspect of [0.75, 1.33, 1.44, 1.78]) {
      for (let t = 0; t <= FINALE.end; t += 0.5) {
        const { position } = finaleShot(t, aspect)
        expect(position[1]).toBeGreaterThan(4)
        const halfWidth = (position[2] - 3) * Math.tan(Math.PI / 12) * aspect
        expect(halfWidth).toBeGreaterThan(2.9)
      }
    }
  })
})
