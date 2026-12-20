import { describe, expect, it } from 'vitest'
import { Euler, Vector3 } from 'three'
import { BOARD_LAYOUT, BOARD_SIZE } from './fields'
import {
  arrangeOnField,
  figureSlots,
  hopPath,
  loopPoints,
  stepsBetween,
  wrapIndex,
} from './layout'
import { DIE_FACE_VALUES, dieRestRotation, dieRollRotation } from './dice'
import { chooseRenderer, detectWebGL, isFallbackForced } from './fallback'

describe('board layout (docs/game-design.md)', () => {
  it('has 24 fields with 8 star, 6 question, 4 action, 4 elf, 2 snow', () => {
    expect(BOARD_SIZE).toBe(24)
    const count = (k: string) => BOARD_LAYOUT.filter((f) => f === k).length
    expect([count('Star'), count('Question'), count('Action'), count('Elf'), count('Snow')]).toEqual([8, 6, 4, 4, 2])
  })

  it('never has two equal kinds next to each other, also across the start', () => {
    for (let i = 0; i < BOARD_SIZE; i++) {
      expect(BOARD_LAYOUT[i]).not.toBe(BOARD_LAYOUT[(i + 1) % BOARD_SIZE])
    }
  })
})

describe('field position math', () => {
  const pts = loopPoints(24)

  it('places field 0 front-center', () => {
    expect(pts[0]!.x).toBeCloseTo(0, 5)
    expect(pts[0]!.z).toBeGreaterThan(0)
  })

  it('spaces fields evenly along the loop, including the wrap 23 -> 0', () => {
    const d = pts.map((p, i) => {
      const n = pts[(i + 1) % pts.length]!
      return Math.hypot(n.x - p.x, n.z - p.z)
    })
    const avg = d.reduce((a, b) => a + b, 0) / d.length
    for (const v of d) expect(Math.abs(v - avg) / avg).toBeLessThan(0.03)
    expect(avg).toBeGreaterThan(1.4) // room for a ~1.35 wide tile
  })

  it('moves to the right after the start field', () => {
    expect(pts[1]!.x).toBeGreaterThan(0)
    expect(pts[23]!.x).toBeLessThan(0)
  })

  it('wraps indices and counts forward steps around the start', () => {
    expect(wrapIndex(24, 24)).toBe(0)
    expect(wrapIndex(-1, 24)).toBe(23)
    expect(stepsBetween(21, 3, 24)).toBe(6)
    expect(stepsBetween(5, 5, 24)).toBe(0)
    expect(hopPath(21, 5, 24)).toEqual([22, 23, 0, 1, 2])
    expect(hopPath(4, 0, 24)).toEqual([])
  })
})

describe('figure arrangement on shared fields', () => {
  it.each([1, 2, 3, 4, 5])('gives %i figures distinct, separated slots inside the field', (n) => {
    const offsets = arrangeOnField(n)
    expect(offsets).toHaveLength(n)
    for (const o of offsets) expect(Math.hypot(o.dx, o.dz)).toBeLessThanOrEqual(0.5)
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = offsets[i]!
        const b = offsets[j]!
        expect(Math.hypot(a.dx - b.dx, a.dz - b.dz)).toBeGreaterThanOrEqual(0.2)
      }
    }
  })

  it('spreads figures sideways so none is directly behind another', () => {
    for (let n = 2; n <= 5; n++) {
      const xs = arrangeOnField(n).map((o) => o.dx)
      const sorted = [...xs].sort((a, b) => a - b)
      for (let i = 1; i < n; i++) expect(sorted[i]! - sorted[i - 1]!).toBeGreaterThanOrEqual(0.19)
    }
  })

  it('groups seats per field ordered by seat', () => {
    const slots = figureSlots([
      { seat: 3, position: 5 },
      { seat: 0, position: 5 },
      { seat: 1, position: 0 },
      { seat: 2, position: 5 },
    ])
    expect(slots.get(0)).toMatchObject({ field: 5, slot: 0, count: 3 })
    expect(slots.get(2)).toMatchObject({ field: 5, slot: 1, count: 3 })
    expect(slots.get(3)).toMatchObject({ field: 5, slot: 2, count: 3 })
    expect(slots.get(1)).toMatchObject({ field: 0, slot: 0, count: 1, offset: { dx: 0, dz: 0 } })
  })
})

describe('die face rotation', () => {
  // Face normals in BoxGeometry material order: +x, -x, +y, -y, +z, -z.
  const normals = [
    new Vector3(1, 0, 0),
    new Vector3(-1, 0, 0),
    new Vector3(0, 1, 0),
    new Vector3(0, -1, 0),
    new Vector3(0, 0, 1),
    new Vector3(0, 0, -1),
  ]

  it('uses a standard die (opposite faces sum to 7)', () => {
    for (let i = 0; i < 6; i += 2) expect(DIE_FACE_VALUES[i]! + DIE_FACE_VALUES[i + 1]!).toBe(7)
  })

  it.each([1, 2, 3, 4, 5, 6])('rest and roll rotation show %i on top', (value) => {
    const face = DIE_FACE_VALUES.indexOf(value as (typeof DIE_FACE_VALUES)[number])
    for (const r of [dieRestRotation(value), dieRollRotation(value, 3)]) {
      const up = normals[face]!.clone().applyEuler(new Euler(r.x, r.y, r.z, 'XYZ'))
      expect(up.y).toBeCloseTo(1, 6)
    }
  })

  it('rejects values outside 1..6', () => {
    expect(() => dieRestRotation(0)).toThrow(RangeError)
    expect(() => dieRestRotation(7)).toThrow(RangeError)
    expect(() => dieRestRotation(2.5)).toThrow(RangeError)
  })
})

describe('fallback detection', () => {
  it('detects WebGL via webgl2 or webgl', () => {
    expect(detectWebGL(() => ({ getContext: (id) => (id === 'webgl' ? {} : null) }))).toBe(true)
    expect(detectWebGL(() => ({ getContext: () => null }))).toBe(false)
    expect(detectWebGL(() => null)).toBe(false)
    expect(
      detectWebGL(() => ({
        getContext: () => {
          throw new Error('blocked')
        },
      })),
    ).toBe(false)
  })

  it('falls back to 2D when WebGL is missing, lost or forced', () => {
    expect(chooseRenderer({ webglAvailable: true, contextLost: false, forced: false })).toBe('3d')
    expect(chooseRenderer({ webglAvailable: false, contextLost: false, forced: false })).toBe('2d')
    expect(chooseRenderer({ webglAvailable: true, contextLost: true, forced: false })).toBe('2d')
    expect(chooseRenderer({ webglAvailable: true, contextLost: false, forced: true })).toBe('2d')
  })

  it('reads the force flag from the query string', () => {
    expect(isFallbackForced('?fallback=1')).toBe(true)
    expect(isFallbackForced('?board=2d')).toBe(true)
    expect(isFallbackForced('?fallback=0')).toBe(false)
    expect(isFallbackForced('')).toBe(false)
  })
})
