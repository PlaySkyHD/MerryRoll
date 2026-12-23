import * as THREE from 'three'
import type { Figure } from '../types/views'
import { createFireworks, type Fireworks } from './finaleFireworks'
import { arrangeFinale, cheerPose, easeInOut, finaleShot, GATHER_HOP, GATHER_LEAP, gatherRoute, gatherTimes, mixShot, restShot, type Shot, type StageSpot } from './finaleStage'
import { CALM_PERIOD, CALM_ROCKETS, CEREMONY_ROCKETS, FINALE, flashAt } from './finaleTimeline'
import { hopHeight, hopTravel, type FigureMotion } from './motion'
import type { Particles } from './particles'
import { createPodium, type Podium } from './podium'
import type { Residents } from './residents'
import type { BoardTiles } from './tiles'
import type { ChristmasTree } from './tree'

/**
 * Plays the finale (TU-32): a podium grows out of the snow, everybody hops
 * to the front of the tree, last place first (TU-35), the winners cheer, the star flares up, fireworks colour the snow. After
 * `FINALE.end` or `finish()` the scene stays festive but calm behind the
 * results. `stop()` puts everything back; the board places the figures itself.
 */

export interface Performer {
  seat: number
  figure: Figure
  root: THREE.Group
  motion: FigureMotion
}

export interface FinaleStage {
  scene: THREE.Scene
  tree: Pick<ChristmasTree, 'setFlare'>
  residents: Pick<Residents, 'celebrate' | 'calm'>
  particles: Pick<Particles, 'puff'>
  sky: THREE.HemisphereLight
  die: THREE.Object3D
  /** Pixels per world unit at distance 1 (shared halo uniform). */
  scale: THREE.IUniform<number>
}

interface Cast {
  who: Performer
  spot: StageSpot
  start: number
  land: number
  /** Points touched on the way, the last one is the spot. */
  stops: THREE.Vector3[]
  fields: number[]
  from: THREE.Vector3
  fromScale: number
  touched: number
}

const HOP_HEIGHT = 0.85
const LEAP_HEIGHT = 1.5
/** The die makes room for the group. */
const DIE_LEAVES = 0.5
/** The camera takes its time from the ceremony to the view behind the results. */
const SETTLE = 1.6
const FLASH = 1.5

export interface Finale {
  readonly active: boolean
  readonly playing: boolean
  start(cast: readonly Performer[], ranks: ReadonlyMap<number, number>, fieldOf: (seat: number) => number, tiles: BoardTiles, fields: number, done: () => void): void
  update(dt: number): void
  /** Straight to the calm end of the ceremony. */
  finish(): void
  stop(): void
  isWinner(seat: number): boolean
  /** Height of the ground below a figure. */
  floor(seat: number, onTile: number): number
  /** Camera of this moment; `base` is the regular view of the board, `share` how far it is left behind. */
  camera(base: Shot, aspect: number): { shot: Shot; share: number; settled: number }
  dispose(): void
}

export function createFinale(stage: FinaleStage): Finale {
  let fireworks: Fireworks | null = null
  let podium: Podium | null = null
  let cast: Cast[] = []
  let tiles: BoardTiles | null = null
  let active = false
  let playing = false
  let t = 0
  /** Clock of the fireworks; runs on when the ceremony is cut short. */
  let sparks = 0
  let skipped = false
  let glow = 0
  /** Seconds since the results opened. */
  let calm = -1
  let cheering = false
  let leaving: { shot: Shot; share: number } | null = null
  let lastView: { shot: Shot; share: number } | null = null
  let done: (() => void) | null = null
  const skyColor = stage.sky.color.clone()
  const skyLevel = stage.sky.intensity
  const flash: [number, number, number] = [0, 0, 0]
  const calmFlash: [number, number, number] = [0, 0, 0]

  function complete() {
    const d = done
    done = null
    d?.()
  }

  function settle() {
    for (const c of cast) {
      c.who.root.position.set(c.spot.x, c.spot.y, c.spot.z)
      c.who.root.scale.setScalar(c.spot.scale)
      c.who.motion.hop(1, 0, 0)
      c.touched = c.stops.length
    }
    stage.die.scale.setScalar(0.001)
    podium?.update(FINALE.end)
  }

  function calmDown() {
    if (!playing) return
    playing = false
    calm = 0
    leaving = lastView
    complete()
  }

  function travel(c: Cast) {
    const { who } = c
    const legs = c.stops.length
    const elapsed = t - c.start
    if (elapsed <= 0 || c.touched >= legs) return
    const at = Math.min(legs - 1, Math.floor(elapsed / GATHER_HOP))
    const last = at === legs - 1
    const u = Math.min(1, (elapsed - at * GATHER_HOP) / (last ? GATHER_LEAP : GATHER_HOP))
    const reached = u >= 1 ? legs : at
    while (c.touched < reached) {
      const stop = c.stops[c.touched]!
      const final = c.touched === legs - 1
      const power = final ? (c.spot.winner ? 1 : 0.7) : 0.4
      who.motion.land(power)
      if (!final) tiles?.land(c.fields[c.touched]!, power)
      stage.particles.puff(stop.x, stop.y, stop.z, power)
      c.touched++
    }
    const size = Math.min(1, elapsed / 0.3)
    who.root.scale.setScalar(c.fromScale + (c.spot.scale - c.fromScale) * size)
    if (c.touched >= legs) {
      who.root.position.copy(c.stops[legs - 1]!)
      who.motion.hop(1, 0, 0)
      return
    }
    const a = at === 0 ? c.from : c.stops[at - 1]!
    const b = c.stops[at]!
    const run = hopTravel(u)
    const dx = b.x - a.x
    const dz = b.z - a.z
    const length = Math.hypot(dx, dz) || 1
    who.root.position.set(a.x + dx * run, a.y + (b.y - a.y) * run + (last ? LEAP_HEIGHT : HOP_HEIGHT) * hopHeight(u), a.z + dz * run)
    who.motion.hop(u, dx / length, dz / length)
  }

  /** Sudden light, held for the ceremony, then a warm rest. */
  function flare(): number {
    if (calm >= 0) return 0.45
    const age = t - FINALE.climax + 0.35
    if (age <= 0) return 0
    return Math.min(1, age / 0.35) * (1 + 0.45 * Math.exp(-age * 1.8))
  }

  return {
    get active() {
      return active
    },
    get playing() {
      return playing
    },
    start(performers, ranks, fieldOf, boardTiles, fields, onDone) {
      if (active) this.stop()
      if (!fireworks) {
        fireworks = createFireworks(stage.scale)
        stage.scene.add(fireworks.points)
      }
      if (!podium) {
        podium = createPodium()
        stage.scene.add(podium.group)
      }
      tiles = boardTiles
      const seats = performers.map((p) => p.seat)
      const spots = arrangeFinale(seats, (seat) => ranks.get(seat), (seat) => {
        const p = performers.find((x) => x.seat === seat)!
        // Seen in profile and looking right: on the left the reindeer faces the podium.
        return p.figure === 'reindeer' ? -100 : p.root.position.x
      })
      const routes = new Map(performers.map((p) => [p.seat, gatherRoute(fieldOf(p.seat), spots.get(p.seat)!.x, fields)]))
      const times = gatherTimes(performers.map((p) => ({ seat: p.seat, hops: routes.get(p.seat)!.length, rank: ranks.get(p.seat) ?? 99 })), FINALE.climax)
      podium.build(spots.values())
      cast = performers.map((who) => {
        const spot = spots.get(who.seat)!
        const route = routes.get(who.seat)!
        return {
          who,
          spot,
          ...times.get(who.seat)!,
          fields: route,
          stops: [...route.map((f) => boardTiles.fieldCenter(f)), new THREE.Vector3(spot.x, spot.y, spot.z)],
          from: who.root.position.clone(),
          fromScale: who.root.scale.x,
          touched: 0,
        }
      })
      active = playing = true
      cheering = false
      t = sparks = glow = 0
      skipped = false
      calm = -1
      leaving = lastView = null
      done = onDone
    },
    update(dt) {
      if (!active) return
      t += dt
      sparks += dt
      if (playing) {
        const leave = Math.min(1, Math.max(0, (t - DIE_LEAVES) / 0.35))
        stage.die.scale.setScalar(Math.max(0.001, 1 - leave * leave))
        if (t >= FINALE.end) calmDown()
      } else calm += dt
      if (playing) podium?.update(t)
      for (const c of cast) {
        travel(c)
        const joy = Math.min(1, (t - c.land) / 0.4)
        // Behind the results only the winners keep hopping now and then (idle motion of the active figure).
        const weight = calm < 0 ? joy : joy * Math.max(0, 1 - calm / 1.2)
        cheerPose(c.who.motion.pose, t - c.land, c.who.seat, c.spot.winner, weight)
      }
      if (!cheering && t >= FINALE.climax - 0.1 && calm < 0) {
        cheering = true
        stage.residents.celebrate(FINALE.end - FINALE.climax + 0.8)
      }
      glow = calm < 0 ? flare() : Math.abs(glow - 0.45) < 0.002 ? 0.45 : glow + (flare() - glow) * Math.min(1, dt * 2)
      stage.tree.setFlare(glow)
      const fade = skipped ? Math.max(0, 1 - calm / 0.5) : 1
      fireworks!.update(sparks, calm, fade)
      flashAt(CEREMONY_ROCKETS, sparks, flash)
      if (calm >= 0) flashAt(CALM_ROCKETS, calm % CALM_PERIOD, calmFlash)
      else calmFlash.fill(0)
      for (let i = 0; i < 3; i++) flash[i] = (flash[i]! * fade + calmFlash[i]!) * FLASH
      const level = skyLevel + Math.max(flash[0], flash[1], flash[2])
      // Colour and strength of the sky light together: base plus the bursts.
      stage.sky.color.setRGB((skyColor.r * skyLevel + flash[0]) / level, (skyColor.g * skyLevel + flash[1]) / level, (skyColor.b * skyLevel + flash[2]) / level)
      stage.sky.intensity = level
    },
    finish() {
      if (!active || !playing) return
      settle()
      calmDown()
      skipped = true
      t = FINALE.end
      // The villagers join in even if nobody saw the climax.
      if (!cheering) stage.residents.celebrate(2.6)
      cheering = true
    },
    stop() {
      if (!active) return
      active = playing = false
      calm = -1
      cast = []
      stage.die.scale.setScalar(1)
      stage.tree.setFlare(0)
      stage.residents.calm()
      stage.sky.color.copy(skyColor)
      stage.sky.intensity = skyLevel
      if (fireworks) fireworks.points.visible = false
      podium?.hide()
      complete()
    },
    isWinner: (seat) => cast.some((c) => c.who.seat === seat && c.spot.winner && t >= c.land),
    floor(seat, onTile) {
      const c = cast.find((x) => x.who.seat === seat)
      if (!c) return onTile
      const leap = (t - (c.land - GATHER_LEAP)) / GATHER_LEAP
      const u = Math.min(1, Math.max(0, c.touched >= c.stops.length ? 1 : leap * 1.6))
      return onTile + (c.spot.y - onTile) * u
    },
    camera(base, aspect) {
      if (calm < 0) {
        const share = easeInOut(t / FINALE.arrive)
        lastView = { shot: mixShot(base, finaleShot(t, aspect), share), share }
        return { ...lastView, settled: 0 }
      }
      const settled = easeInOut(calm / SETTLE)
      const from = leaving ?? { shot: base, share: 0 }
      return { shot: mixShot(from.shot, restShot(aspect), settled), share: from.share + (1 - from.share) * settled, settled }
    },
    dispose() {
      fireworks?.points.removeFromParent()
      fireworks?.dispose()
      fireworks = null
      podium?.dispose()
      podium = null
      complete()
    },
  }
}
