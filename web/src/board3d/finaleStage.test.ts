import { describe, expect, it } from 'vitest'
import { loopPoints } from '../board/layout'
import { arrangeFinale, cheerPose, FIGURE_RADIUS, finaleShot, GATHER_LEAP, gatherRoute, gatherTimes, PODIUM_RISE, podiumRise, STEP } from './finaleStage'
import { FINALE } from './finaleTimeline'
import { layoutGifts } from './giftPile'
import { createPose } from './motion'
import { RESIDENTS, sledgeAt } from './residentLife'

const SEATS = [0, 1, 2, 3, 4]
/** Every possible ranking of five people: 1 + number of people with more stars. */
const RANKINGS = [
  ...new Set(
    Array.from({ length: 5 ** 5 }, (_, n) => SEATS.map((s) => Math.floor(n / 5 ** s) % 5)).map((stars) => stars.map((x) => 1 + stars.filter((y) => y > x).length).join()),
  ),
].map((r) => r.split(',').map(Number))
const arrange = (ranks: readonly number[], side?: (s: number) => number) => arrangeFinale(SEATS, (s) => ranks[s], side)
const TREE = { x: 0, z: 0.4 }

describe('podium in the finale (TU-35)', () => {
  it('knows all rankings with ties', () => {
    expect(RANKINGS).toHaveLength(541)
  })

  it('shows 2 - 1 - 3 on steps and the others in the snow', () => {
    // Mama 25, Papa 22, Nic 20, sister 18, brother 15
    const spots = arrange([2, 1, 3, 4, 5])
    const [papa, mama, nic, sister, brother] = SEATS.map((s) => spots.get(s)!)
    expect(mama!.x).toBe(0)
    expect(papa!.x).toBeLessThan(0)
    expect(nic!.x).toBeGreaterThan(0)
    expect(mama!.y).toBeGreaterThan(papa!.y)
    expect(papa!.y).toBeGreaterThan(nic!.y)
    expect([mama, papa, nic, sister, brother].map((s) => s!.step)).toEqual([1, 2, 3, null, null])
    for (const s of [sister, brother]) expect(s!.y).toBe(0)
    expect(sister!.x).toBeLessThan(papa!.x)
    expect(brother!.x).toBeGreaterThan(nic!.x)
  })

  it('gives equal ranks equal steps', () => {
    expect(SEATS.map((s) => arrange([1, 3, 1, 4, 5]).get(s)!.step)).toEqual([1, 3, 1, null, null])
    expect(SEATS.map((s) => arrange([3, 1, 3, 2, 5]).get(s)!.step)).toEqual([3, 1, 3, 2, null])
    for (const ranks of RANKINGS) {
      const spots = arrange(ranks)
      for (const a of SEATS) {
        const s = spots.get(a)!
        expect(s.winner).toBe(ranks[a] === 1)
        expect(s.step).toBe(ranks[a]! <= 3 ? ranks[a] : null)
        for (const b of SEATS) if (ranks[a] === ranks[b]) expect(spots.get(b)!.y).toBe(s.y)
      }
    }
  })

  it('gives everybody room with every ranking', () => {
    const gifts = layoutGifts([15, 15, 15, 15, 15])
    const fields = loopPoints(24)
    for (const ranks of RANKINGS) {
      const spots = [...arrange(ranks)]
      expect(spots).toHaveLength(5)
      spots.forEach(([seat, a], i) => {
        const r = FIGURE_RADIUS * a.scale
        for (const [other, b] of spots.slice(i + 1)) {
          const reach = r + FIGURE_RADIUS * b.scale
          expect(Math.hypot(a.x - b.x, a.z - b.z), `${ranks}: ${seat}/${other}`).toBeGreaterThan(reach)
          // Whoever stands in the snow does not stick in a step.
          if ((a.step === null) !== (b.step === null)) expect(Math.abs(a.x - b.x) - STEP.width / 2).toBeGreaterThan(FIGURE_RADIUS * 0.76)
        }
        const box = a.step === null ? { w: r, d: r } : { w: STEP.width / 2, d: STEP.depth / 2 }
        expect(Math.hypot(a.x - TREE.x, a.z - TREE.z) - Math.max(r, box.d), 'tree').toBeGreaterThan(1.45)
        for (const g of gifts) {
          const dx = Math.max(0, Math.abs(a.x - g.x) - box.w)
          const dz = Math.max(0, Math.abs(a.z - TREE.z - g.z) - box.d)
          expect(Math.hypot(dx, dz), 'presents').toBeGreaterThan(g.w / 2)
        }
        for (const f of fields) {
          // Tiles are 1.38 × 1.16 plus the snow rim; feet take less room than arms.
          const [w, d] = a.step === null ? [0.3 * a.scale, 0.3 * a.scale] : [box.w, box.d]
          expect(Math.abs(a.x - f.x) < 0.75 + w && Math.abs(a.z - f.z) < 0.64 + d, 'field').toBe(false)
        }
      })
    }
  })

  it('keeps clear of the villagers and the sledge on all their ways', () => {
    const all = [[1, 2, 3, 4, 5], [1, 1, 1, 1, 1], [1, 2, 3, 3, 3], [1, 2, 3, 3, 5]].flatMap((r) => [...arrange(r).values()])
    const near = new Set<string>()
    for (let t = 0; t < 180; t += 0.1) {
      for (const who of [...RESIDENTS.map((r) => ({ id: r.id, ...r.pose(t, 0) })), { id: 'sledge', ...sledgeAt(t) }]) {
        for (const s of all) {
          const [w, d] = s.step === null ? [0, 0] : [STEP.width / 2, STEP.depth / 2]
          const gap = Math.hypot(Math.max(0, Math.abs(who.x - s.x) - w), Math.max(0, Math.abs(who.z - s.z) - d))
          if (gap < 0.2 || Math.hypot(who.x - s.x, who.z - s.z) < FIGURE_RADIUS * s.scale + 0.2) near.add(who.id)
        }
      }
    }
    expect([...near]).toEqual([])
  })

  it('lets the others stay on the side they come from and survives missing ranks', () => {
    const x = [6, -6, 3, -3, 0]
    const spots = arrange([4, 5, 1, 2, 3], (s) => x[s]!)
    expect(spots.get(0)!.x).toBeGreaterThan(0)
    expect(spots.get(1)!.x).toBeLessThan(0)
    const none = [...arrangeFinale(SEATS, () => undefined).values()]
    expect(none.map((s) => s.y)).toEqual([0, 0, 0, 0, 0])
    expect(new Set(none.map((s) => s.x)).size).toBe(5)
    expect(arrangeFinale([0, 1], (s) => s + 1).size).toBe(2)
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

  it('lands the last place first and the winners last and together', () => {
    for (const ranks of [[3, 2, 1, 5, 4], [1, 3, 1, 4, 5], [1, 1, 1, 1, 1], [2, 2, 1, 2, 5]]) {
      for (let field = 0; field < 24; field++) {
        const hops = SEATS.map((seat) => ({ seat, hops: gatherRoute(field + seat * 5, 0, 24).length, rank: ranks[seat]! }))
        const times = gatherTimes(hops, FINALE.climax)
        for (const a of SEATS) {
          const { start, land } = times.get(a)!
          expect(start).toBeGreaterThan(0)
          expect(land - GATHER_LEAP).toBeGreaterThan(PODIUM_RISE.to - 0.25)
          if (ranks[a] === 1) expect(land).toBe(FINALE.climax)
          for (const b of SEATS) if (ranks[a]! > ranks[b]!) expect(land).toBeLessThan(times.get(b)!.land)
        }
      }
    }
  })

  it('raises the podium once and keeps it up', () => {
    expect(podiumRise(0)).toBeCloseTo(0)
    expect(podiumRise(PODIUM_RISE.to)).toBe(1)
    expect(podiumRise(99)).toBe(1)
    for (let t = 0; t < 2; t += 0.02) expect(podiumRise(t)).toBeLessThan(1.12)
  })
})

describe('cheering', () => {
  const heights = (winner: boolean) => Array.from({ length: 400 }, (_, i) => cheerPose(createPose(), i * 0.02, 1, winner, 1).y)
  it('winners leap higher than the others and nobody sinks into the snow', () => {
    expect(Math.max(...heights(true))).toBeGreaterThan(0.5)
    expect(Math.max(...heights(false))).toBeLessThan(0.3)
    expect(Math.min(...heights(true), ...heights(false))).toBeGreaterThanOrEqual(0)
  })
  it('winners stand on their step again and again instead of hovering above it', () => {
    let longest = 0
    let run = 0
    for (let t = 0.01; t < 2.7; t += 0.01) {
      run = cheerPose(createPose(), t, 0, true, 1).y === 0 ? run + 0.01 : 0
      longest = Math.max(longest, run)
    }
    expect(longest).toBeGreaterThan(0.6)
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
