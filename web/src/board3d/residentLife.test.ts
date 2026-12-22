import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { DIE_SIZE, simulateThrow, THROWS } from '../board/dieThrow'
import { loopPoints } from '../board/layout'
import { TIMING } from './config'
import { buildDieTossPath } from './dieToss'
import { doorSpot, HOUSES, houseYaw } from './houses'
import { cheered, doorOpen, RESIDENTS, sledgeAt, snowballAt } from './residentLife'

const EVENING = 180
const samples = (step: number) => Array.from({ length: Math.round(EVENING / step) }, (_, i) => i * step)

describe('village residents (TU-27)', () => {
  it.each(RESIDENTS)('$id moves smoothly and keeps off fields, tree and the resting die', (r) => {
    const fields = loopPoints(24)
    let last = r.pose(0, 0)
    let jump = 0
    let tree = Infinity
    let die = Infinity
    const onField: number[] = []
    const broken: number[] = []
    for (const t of samples(1 / 30)) {
      const p = r.pose(t, 0)
      if (Object.values(p).some((v) => typeof v === 'number' && !Number.isFinite(v))) broken.push(t)
      jump = Math.max(jump, Math.hypot(p.x - last.x, p.z - last.z))
      if (fields.some((f) => Math.abs(p.x - f.x) < 0.75 && Math.abs(p.z - f.z) < 0.7)) onField.push(t)
      tree = Math.min(tree, Math.hypot(p.x, p.z - 0.4))
      for (const h of THROWS) die = Math.min(die, Math.hypot(p.x - h.x, p.z - h.z))
      last = p
    }
    expect(broken).toEqual([])
    expect(onField).toEqual([])
    expect(jump).toBeLessThan(0.08)
    expect(tree).toBeGreaterThan(1.8)
    expect(die).toBeGreaterThan(0.75)
  })

  it('never lets two of them stand in one another', () => {
    const close = new Set<string>()
    for (const t of samples(0.1)) {
      const poses = RESIDENTS.map((r) => ({ id: r.id, ...r.pose(t, 0) })).filter((p) => p.presence > 0.5)
      poses.forEach((a, i) => poses.slice(i + 1).forEach((b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.26 && close.add(`${a.id} ${b.id}`)))
    }
    expect([...close]).toEqual([])
  })

  it('enters and leaves houses only through an open door', () => {
    const visits = HOUSES.map(() => 0)
    const throughWall = new Set<string>()
    for (const t of samples(1 / 30)) {
      for (const r of RESIDENTS) {
        const p = r.pose(t, 0)
        HOUSES.forEach((h, i) => {
          const yaw = houseYaw(h)
          const [dx, dz] = [(p.x - h.x) / h.scale, (p.z - h.z) / h.scale]
          const [x, z] = [dx * Math.cos(yaw) - dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw)]
          const door = doorSpot(h.type)
          if (Math.abs(x) > 1 || z > door.z + 0.15 || z < -1) return
          if (p.presence === 0) return void visits[i]!++
          if (z < door.z - 0.2) return // out of sight behind the wall
          if (Math.abs(x - door.x) > 0.02 || doorOpen(i, t) < 0.95) throughWall.add(`${r.id} at house ${i}, ${t.toFixed(1)} s`)
        })
      }
    }
    expect([...throughWall]).toEqual([])
    expect(visits.slice(0, 4).every((v) => v > 0)).toBe(true)
  })

  it('shuts the doors again', () => {
    HOUSES.forEach((_, i) => {
      const open = samples(1 / 30).filter((t) => doorOpen(i, t) > 0).length / (EVENING * 30)
      expect(open).toBeLessThan(0.3)
    })
  })

  it('clears the way for every throw', () => {
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion()
    const still = new THREE.Quaternion()
    const hits = new Set<string>()
    for (const [n, plan] of THROWS.entries()) {
      const from = THROWS[(n + THROWS.length - 6) % THROWS.length]!
      const start = { position: new THREE.Vector3(from.x, DIE_SIZE / 2, from.z), orientation: still }
      const path = buildDieTossPath(simulateThrow(plan.seed)!, plan, start, still)
      for (const begin of [0, 1.1, 2.2, 3.3, 4.4, 5.5]) {
        for (let t = 0; t <= path.duration; t += 1 / 30) {
          path.pose(t, p, q)
          for (const r of RESIDENTS) {
            const who = r.pose(begin + t, Math.min(1, t / TIMING.dieWindUp))
            if (p.y - DIE_SIZE * 0.7 > 0.75 * r.scale + who.lift) continue
            const far = Math.hypot(p.x - who.x, p.z - who.z)
            if (far < 0.5) hits.add(`${r.id}, throw ${n}: ${far.toFixed(2)} at ${t.toFixed(1)}`)
          }
        }
      }
    }
    expect([...hits]).toEqual([])
  })

  it('keeps the skater on her way while the die flies', () => {
    const skater = RESIDENTS.find((r) => r.id === 'skater')!
    for (const t of samples(0.05)) {
      const [calm, startled] = [skater.pose(t, 0), skater.pose(t, 0.5)]
      expect([startled.x, startled.z, startled.yaw, startled.lift]).toEqual([calm.x, calm.z, calm.yaw, calm.lift])
    }
    expect(skater.pose(3, 1).armLeft).toBeGreaterThan(skater.pose(3, 0).armLeft)
  })

  it('pulls the sledge smoothly behind the porter', () => {
    let last = sledgeAt(0)
    let jump = 0
    for (const t of samples(1 / 30)) {
      const s = sledgeAt(t)
      jump = Math.max(jump, Math.hypot(s.x - last.x, s.z - last.z))
      last = s
    }
    expect(jump).toBeLessThan(0.08)
  })

  it('throws one snowball at a time', () => {
    const flying = samples(1 / 30).filter((t) => snowballAt(t).visible).length / (EVENING * 30)
    expect(flying).toBeGreaterThan(0.1)
    expect(flying).toBeLessThan(0.4)
  })

  it('cheers and calms down again', () => {
    const p = RESIDENTS[2]!.pose(3, 0)
    expect(cheered(p, 0, 2, 3)).toBe(p)
    expect(cheered(p, 1, 2, 3).armLeft).toBeGreaterThan(2)
  })
})
