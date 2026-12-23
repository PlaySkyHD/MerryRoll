import * as THREE from 'three'
import { gsap } from 'gsap'
import type { BoardField, BoardView, Figure, LastRoll, PlayerSummary } from '../types/views'
import { defaultFields } from '../board/fields'
import { DEFAULT_LOOP, hopPath, loopPoints, stepsBetween } from '../board/layout'
import { dieRestRotation } from '../board/dice'
import { DIE_SIZE, dieThrowFor, FIRST_PLACE } from '../board/dieThrow'
import { AnimationTracker } from './anim'
import { PUSH_SECONDS, pushDepth, pushLevel, type Extents } from './cameraPush'
import { resolvePixelRatio, TIMING } from './config'
import { createQualityGuard } from './quality'
import { buildDieTossPath, dieRestAfter } from './dieToss'
import { buildDie } from './die'
import { createDieResult } from './dieResult'
import { createNightEnvironment } from './environment'
import { buildFigure, createFigureGeometries } from './figures'
import { createFinale } from './finale'
import type { SeatRank, Shot, Triple } from './finaleStage'
import { arrangeCrowd, FIGURE_CROWD_RANK } from './crowd'
import { createContactShadows, createHaloMaterial, createTreeAura, haloScale } from './glow'
import { createActiveMarker } from './marker'
import { createMaterials } from './materials'
import { FigureMotion, hopHeight, hopTravel } from './motion'
import { createParticles } from './particles'
import { createSnowfall, MAX_SNOWFLAKES } from './snow'
import { buildTiles, TILE_TOP, type BoardTiles } from './tiles'
import { buildTree, GARLAND_COUNT } from './tree'
import { buildVillage } from './village'

export interface ViewInsets {
  /** CSS pixels covered by HUD at the top. */
  top: number
  /** CSS pixels covered by HUD at the bottom. */
  bottom: number
}

export interface BoardSceneOptions {
  /** Renderer pixel ratio; default min(devicePixelRatio, 1.5), capped at 2. */
  pixelRatio?: number
  reducedMotion?: boolean
  /** Screen areas covered by HTML HUD; the board is framed in the remaining band. */
  viewInsets?: ViewInsets
  /** Called once when the WebGL context is lost (switch to the 2D fallback). */
  onContextLost?: () => void
  /** Number of snow particles (default and max 600, 0 disables). */
  snowflakes?: number
}

export interface SetStateOptions {
  /** Jump to the end state without animation. */
  instant?: boolean
}

export interface BoardScene {
  /** Applies a server view. While a roll animation runs, the view is applied after it (unless instant). */
  setState(view: BoardView, opts?: SetStateOptions): void
  /** Animates the die (landing on the rolled value) and the hops of the figure. */
  playRoll(roll: LastRoll): Promise<void>
  /** Jumps all running animations to their end state. */
  skipAnimations(): void
  setReducedMotion(reduced: boolean): void
  /** Stops rendering while a full-screen view hides the board; state changes still apply. */
  setPaused(paused: boolean): void
  /**
   * Optional: CSS px covered at the bottom by an open panel (e.g. up to 45 %
   * of the height). If the active figure would be hidden, the view eases up
   * just enough to keep it visible; 0 (default, or never called) keeps the
   * regular framing from `viewInsets`.
   */
  setFocusInset(bottomPx: number): void
  /**
   * Plays the ceremony with these ranks (TU-32, TU-35); resolves when the results
   * may open. Afterwards the board stays festive until a view leaves
   * `Finished`. Rejects if something goes wrong; resolves at once with reduced motion.
   */
  playFinale(ranks: readonly SeatRank[]): Promise<void>
  /** Jumps to the calm end of a running ceremony. */
  skipFinale(): void
  /** Releases renderer, GPU resources, listeners and tweens. */
  dispose(): void
}

/** DOM event dispatched on the canvas when the WebGL context is lost. */
export const CONTEXT_LOST_EVENT = 'boardscene:contextlost'

const CAMERA_FOV = 30
const CAMERA_ELEVATION = THREE.MathUtils.degToRad(45)
/** Share of spare vertical room placed above the board (shows the village behind it). */
const FRAME_TOP_BIAS = 0.8
const TREE_Z = 0.4
const HOP_HEIGHT = 0.75
const MAX_SEATS = 5
/** Just above the snow rim, so the ring is never cut off by it. */
const MARKER_Y = TILE_TOP + 0.075
const NIGHT_FOG = 0x16244a
/** Bell, elf hat and snowflake: the camera leans in when somebody lands there. */
const PUSH_FIELDS: ReadonlySet<BoardField['kind']> = new Set(['Action', 'Elf', 'Snow'])

interface Slot {
  pos: THREE.Vector3
  scale: number
}

interface FigureEntry {
  seat: number
  figure: Figure
  /** Moved and scaled by slots and hops. */
  root: THREE.Group
  /** Decorative motion relative to the slot; identity at rest. */
  pose: THREE.Group
  motion: FigureMotion
}

function backgroundTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 2
  c.height = 256
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0, '#070e24')
  grad.addColorStop(0.6, '#101d40')
  grad.addColorStop(1, '#16244a')
  g.fillStyle = grad
  g.fillRect(0, 0, 2, 256)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function sameFields(a: readonly BoardField[], b: readonly BoardField[]): boolean {
  return a.length === b.length && a.every((f, i) => f.kind === b[i]!.kind)
}

export function createBoardScene(canvas: HTMLCanvasElement, opts: BoardSceneOptions = {}): BoardScene {
  let reduced = opts.reducedMotion ?? false
  let disposed = false
  const insets: ViewInsets = opts.viewInsets ?? { top: 56, bottom: 120 }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(resolvePixelRatio(window.devicePixelRatio, opts.pixelRatio))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  // Neutral keeps the toy colours saturated (ACES greys and darkens them).
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.0
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  // Refreshed every other frame: the lag is invisible and it saves the iPad a second pass over all models.
  renderer.shadowMap.autoUpdate = false
  let shadowsDue = true

  const scene = new THREE.Scene()
  scene.background = backgroundTexture()
  // Fog fades the village edge and hills into the night; distances follow the camera (see fitCamera).
  scene.fog = new THREE.Fog(NIGHT_FOG, 40, 70)

  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.5, 140)
  const cameraTarget = new THREE.Vector3(0, 0.4, 0.2)

  // Evening lighting: cool sky/snow fill, a cool moon key light (the only shadow caster),
  // a low warm front fill that models figures and symbols but hardly touches the snow,
  // plus the tree's point light and a small reflection environment. Windows, lanterns
  // and fairy lights are emissive/unlit materials with additive halos.
  const environment = createNightEnvironment(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.55
  const sky = new THREE.HemisphereLight(0x8fb0ff, 0x4a4470, 0.55)
  scene.add(sky)
  const key = new THREE.DirectionalLight(0xccdcff, 1.75)
  key.position.set(-8, 13, 6)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.left = -12
  key.shadow.camera.right = 12
  key.shadow.camera.top = 9
  key.shadow.camera.bottom = -9
  key.shadow.camera.near = 2
  key.shadow.camera.far = 40
  key.shadow.bias = -0.0006
  key.shadow.normalBias = 0.02
  key.shadow.radius = 1.8
  scene.add(key, key.target)
  const fill = new THREE.DirectionalLight(0xffcb96, 1.1)
  fill.position.set(4, 3.2, 14)
  scene.add(fill, fill.target)

  const mats = createMaterials()
  const figureGeo = createFigureGeometries()
  const loop = DEFAULT_LOOP

  const haloMaterial = createHaloMaterial()
  const village = buildVillage(mats, loop, { haloMaterial })
  scene.add(village.group)
  const tree = buildTree(mats, haloMaterial)
  tree.group.position.z = TREE_Z
  scene.add(tree.group)

  const dieRoot = new THREE.Group()
  const die = buildDie(DIE_SIZE)
  dieRoot.add(die)
  dieRoot.position.set(FIRST_PLACE.x, DIE_SIZE / 2, FIRST_PLACE.z)
  die.rotation.set(0, 0.45, 0)
  scene.add(dieRoot)
  const dieResult = createDieResult()
  scene.add(dieResult.sprite)

  const marker = createActiveMarker()
  scene.add(marker.mesh)
  const particles = createParticles()
  scene.add(particles.points)
  // One blob per seat plus the die.
  const contacts = createContactShadows(MAX_SEATS + 1)
  scene.add(contacts.mesh)
  const aura = createTreeAura()
  aura.sprite.position.set(0, tree.height * 0.42, TREE_Z)
  scene.add(aura.sprite)
  const groundUniforms = mats.ground.userData.uniforms as { treeGlow: { value: number }; time: { value: number } }
  /** Warmth around the tree 0..1, eased towards the lit garlands. */
  let glowLevel = 0
  let glowTarget = 0

  const snowCount = opts.snowflakes ?? MAX_SNOWFLAKES
  const snow = snowCount > 0 ? createSnowfall(snowCount) : null
  if (snow) scene.add(snow.points)

  let fields: BoardField[] = defaultFields()
  let tiles: BoardTiles = buildTiles(fields, mats, loop)
  scene.add(tiles.group)

  const finale = createFinale({ scene, tree, residents: village.residents, particles, sky, die: dieRoot, scale: haloMaterial.uniforms.scale as THREE.IUniform<number> })

  const figures = new Map<number, FigureEntry>()
  const positions = new Map<number, number>()
  let activeSeat: number | null = null
  const tracker = new AnimationTracker()
  let rolling = false
  let pendingView: BoardView | null = null
  let pendingResolve: (() => void) | null = null

  // ---------- figures & layout ----------

  function slotPosition(slot: Slot): THREE.Vector3 {
    return slot.pos.clone()
  }

  const crowdRank = (seat: number) => {
    const f = figures.get(seat)
    return f ? FIGURE_CROWD_RANK[f.figure] : 0
  }

  /** Where every figure stands: crowded fields arrange on an arc, the active figure in front. */
  function currentSlots(): Map<number, Slot> {
    const byField = new Map<number, number[]>()
    for (const [seat, field] of positions) {
      const list = byField.get(field) ?? []
      list.push(seat)
      byField.set(field, list)
    }
    const result = new Map<number, Slot>()
    for (const [field, seats] of byField) {
      seats.sort((a, b) => a - b)
      const center = tiles.fieldCenter(field)
      for (const [seat, c] of arrangeCrowd(seats, activeSeat, crowdRank)) {
        result.set(seat, { pos: center.clone().add(new THREE.Vector3(c.dx, 0, c.dz)), scale: c.scale })
      }
    }
    return result
  }

  function placeAllInstant() {
    for (const [seat, slot] of currentSlots()) {
      const f = figures.get(seat)
      if (!f) continue
      f.root.position.copy(slotPosition(slot))
      f.root.scale.setScalar(slot.scale)
    }
  }

  /** Adds tweens moving every figure (except `skip`) to its current slot. */
  function addRearrange(tl: gsap.core.Timeline, at: number | string, skip: number | ReadonlySet<number> | null) {
    for (const [seat, slot] of currentSlots()) {
      if (seat === skip || (typeof skip === 'object' && skip?.has(seat))) continue
      const f = figures.get(seat)
      if (!f) continue
      const p = slotPosition(slot)
      const s = slot.scale
      if (f.root.position.distanceToSquared(p) < 1e-6 && Math.abs(f.root.scale.x - s) < 1e-6) continue
      tl.to(f.root.position, { x: p.x, y: p.y, z: p.z, duration: TIMING.rearrange, ease: 'power2.out' }, at)
      tl.to(f.root.scale, { x: s, y: s, z: s, duration: TIMING.rearrange, ease: 'power2.out' }, at)
    }
  }

  /**
   * Adds hops along the loop for `entry` over `path`; the last hop lands at
   * `end`. One linear clock drives all hops; crossing a whole number is a landing.
   */
  function addHops(tl: gsap.core.Timeline, entry: FigureEntry, path: number[], end: THREE.Vector3, at: number) {
    const stops = path.map((field, i) => (i === path.length - 1 ? end : tiles.fieldCenter(field)))
    // Taken at the first update: GSAP calls onUpdate before onStart when a frame hits the start time exactly.
    let start: THREE.Vector3 | null = null
    const clock = { hops: 0 }
    let landed = 0
    const land = () => {
      const last = landed === path.length - 1
      const field = path[landed]!
      const stop = stops[landed]!
      const power = last ? 1 : 0.55
      entry.motion.land(power)
      tiles.land(field, power)
      particles.puff(stop.x, stop.y, stop.z, power)
      if (last && fields[field]?.kind === 'Star') particles.stars(stop.x, stop.y, stop.z)
      landed++
    }
    tl.to(
      clock,
      {
        hops: path.length,
        duration: path.length * TIMING.hop,
        ease: 'none',
        onUpdate: () => {
          start ??= entry.root.position.clone()
          while (landed < path.length && clock.hops >= landed + 1) land()
          if (landed >= path.length) {
            entry.root.position.copy(end)
            entry.motion.hop(1, 0, 0)
            return
          }
          const a = landed === 0 ? start : stops[landed - 1]!
          const b = stops[landed]!
          const u = clock.hops - landed
          const dx = b.x - a.x
          const dz = b.z - a.z
          const run = hopTravel(u)
          const length = Math.hypot(dx, dz) || 1
          entry.root.position.set(a.x + dx * run, a.y + (b.y - a.y) * run + HOP_HEIGHT * hopHeight(u), a.z + dz * run)
          entry.motion.hop(u, dx / length, dz / length)
        },
      },
      at,
    )
  }

  /** Decoration to rest: undistorted figures, level tiles, no particles, final glow. */
  function settleMotion() {
    for (const f of figures.values()) {
      f.motion.settle()
      applyPose(f)
    }
    tiles.settle()
    particles.clear()
    glowLevel = glowTarget
    // The next frame puts the camera back.
    pushAge = Math.max(pushAge, PUSH_SECONDS)
  }

  /** Jumps to the end state; follow-up decoration of the finished animations is dropped too. */
  function skipAll() {
    tracker.skipAll()
    settleMotion()
  }

  function applyPose(f: FigureEntry) {
    const p = f.motion.pose
    const field = positions.get(f.seat)
    const dip = field === undefined || f.motion.hopping || finale.active ? 0 : tiles.dip(field)
    const width = 1 / Math.sqrt(p.stretch)
    f.pose.position.y = p.y + dip
    f.pose.rotation.set(p.pitch, p.yaw, p.roll)
    f.pose.scale.set(width, p.stretch, width)
  }

  function ensureFigures(players: readonly PlayerSummary[]) {
    const seen = new Set<number>()
    for (const p of players) {
      seen.add(p.seat)
      const existing = figures.get(p.seat)
      if (existing && existing.figure === p.figure) continue
      if (existing) {
        scene.remove(existing.root)
        disposeObject(existing.root)
      }
      const root = new THREE.Group()
      const pose = new THREE.Group()
      pose.add(buildFigure(p.figure, figureGeo, mats))
      root.add(pose)
      scene.add(root)
      figures.set(p.seat, { seat: p.seat, figure: p.figure, root, pose, motion: new FigureMotion(p.seat) })
      if (!positions.has(p.seat)) positions.set(p.seat, p.position)
      const slot = currentSlots().get(p.seat)
      if (slot) root.position.copy(slotPosition(slot))
    }
    for (const [seat, f] of figures) {
      if (!seen.has(seat)) {
        scene.remove(f.root)
        disposeObject(f.root)
        figures.delete(seat)
        positions.delete(seat)
      }
    }
  }

  function ensureFields(next: readonly BoardField[]) {
    if (next.length === 0 || sameFields(next, fields)) return
    scene.remove(tiles.group)
    disposeObject(tiles.group)
    fields = next.map((f) => ({ ...f }))
    tiles = buildTiles(fields, mats, loop)
    scene.add(tiles.group)
    fitCamera()
  }

  const restOf = (value: number) => {
    const r = dieRestRotation(value)
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(r.x, r.y, r.z))
  }

  /** Lays the die where the throw of `roll` left it. */
  function layDie(roll: LastRoll) {
    const plan = dieThrowFor(roll)
    gsap.killTweensOf(dieRoot.position)
    die.quaternion.copy(dieRestAfter(plan.thrown, plan.from, restOf(roll.value)))
    dieRoot.position.set(plan.x, DIE_SIZE / 2, plan.z)
    dieRoot.scale.setScalar(1)
    dieResult.hide()
    village.residents.setDieFlying(false)
  }

  // ---------- state ----------

  function applyView(view: BoardView, animate: boolean) {
    ensureFields(view.fields)
    ensureFigures(view.players)
    activeSeat = view.activeSeat
    if (view.lastRoll) layDie(view.lastRoll)

    const moving = view.players.filter((p) => positions.get(p.seat) !== p.position)
    const prev = new Map(positions)
    for (const p of view.players) positions.set(p.seat, p.position)

    if (finale.active) {
      // The figures stand in front of the tree; the finale moves them.
    } else if (!animate || reduced || moving.length === 0) {
      if (animate && (moving.length > 0 || !reduced)) {
        // Reduced motion: short glide instead of hops; otherwise e.g. a new active figure steps forward.
        const tl = gsap.timeline()
        addRearrange(tl, 0, null)
        tracker.add({ anim: tl, finish: placeAllInstant })
      } else {
        placeAllInstant()
      }
    } else {
      const tl = gsap.timeline()
      const slots = currentSlots()
      for (const p of moving) {
        const f = figures.get(p.seat)
        const slot = slots.get(p.seat)
        if (!f || !slot) continue
        const from = prev.get(p.seat) ?? p.position
        const steps = stepsBetween(from, p.position, fields.length)
        const end = slotPosition(slot)
        if (steps >= 1 && steps <= 6) {
          addHops(tl, f, hopPath(from, steps, fields.length), end, 0)
        } else {
          // Long jumps (corrections): shrink away and pop up at the target.
          tl.to(f.root.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.2 }, 0)
          tl.set(f.root.position, { x: end.x, y: end.y, z: end.z }, 0.2)
          const s = slot.scale
          tl.to(f.root.scale, { x: s, y: s, z: s, duration: 0.25, ease: 'back.out(2)' }, 0.2)
        }
      }
      addRearrange(tl, 0, new Set(moving.map((p) => p.seat)))
      tracker.add({ anim: tl, finish: placeAllInstant })
    }

    glowTarget = Math.min(1, Math.max(0, view.lightsLit / GARLAND_COUNT))
    if (!animate || reduced) glowLevel = glowTarget
    tracker.add(tree.setLights(view.lightsLit, animate && !reduced))
    tracker.add(tree.setGifts(view.players, animate && !reduced))
  }

  function setState(view: BoardView, o: SetStateOptions = {}) {
    if (disposed) return
    if (view.phase !== 'Finished') endFinale()
    if (o.instant) {
      pendingView = null
      endFinale()
      skipAll()
      applyView(view, false)
      settleMotion()
      return
    }
    if (rolling) {
      pendingView = view
      return
    }
    applyView(view, true)
  }

  function playRoll(roll: LastRoll): Promise<void> {
    const { value, seat } = roll
    if (disposed) return Promise.resolve()
    let rest: THREE.Quaternion
    try {
      rest = restOf(value)
    } catch (e) {
      return Promise.reject(e)
    }
    endFinale()
    if (rolling) skipAll()

    const entry = figures.get(seat)
    const n = fields.length
    const from = ((roll.from % n) + n) % n
    const to = ((roll.to % n) + n) % n
    if (entry && positions.get(seat) !== from) {
      positions.set(seat, from)
      placeAllInstant()
    }

    rolling = true
    return new Promise<void>((resolve) => {
      pendingResolve = resolve
      let finished = false
      const finish = () => {
        if (finished) return
        finished = true
        layDie(roll)
        if (entry) positions.set(seat, to)
        placeAllInstant()
        rolling = false
        pendingResolve = null
        resolve()
        if (pendingView) {
          const v = pendingView
          pendingView = null
          applyView(v, true)
        }
      }

      const tl = gsap.timeline()
      if (reduced) {
        layDie(roll)
        tl.fromTo(dieRoot.scale, { x: 1.2, y: 1.2, z: 1.2 }, { x: 1, y: 1, z: 1, duration: 0.2 }, 0)
        if (entry) {
          positions.set(seat, to)
          const slot = currentSlots().get(seat)!
          const end = slotPosition(slot)
          tl.to(entry.root.position, { x: end.x, y: end.y, z: end.z, duration: TIMING.reducedMove }, 0.1)
          addRearrange(tl, 0.1, seat)
        }
      } else {
        // Die toss: picked up, thrown, tumbling to rest on `value` (simulated ahead, see board/dieThrow).
        const plan = dieThrowFor(roll)
        const path = buildDieTossPath(plan.thrown, plan, { position: dieRoot.position, orientation: die.quaternion }, rest)
        dieResult.sprite.position.set(plan.x, DIE_SIZE + 0.75, plan.z)
        const clock = { t: 0 }
        let contact = 0
        const pose = () => {
          path.pose(clock.t, dieRoot.position, die.quaternion)
          for (; contact < path.impacts.length && clock.t >= path.impacts[contact]!.at; contact++) {
            const hit = path.impacts[contact]!
            particles.puff(hit.x, 0, hit.z, hit.power * 0.9)
          }
        }
        pose()
        village.residents.setDieFlying(true)
        tl.to(clock, { t: path.duration, duration: path.duration, ease: 'none', onUpdate: pose, onComplete: () => village.residents.setDieFlying(false) }, 0)
        // The number pops up over the resting die and fades while the figure sets off.
        const number = { pop: 0, fade: 1 }
        const showNumber = () => dieResult.show(value, number.pop, number.fade)
        tl.to(number, { pop: 1, duration: 0.28, ease: 'back.out(2.2)', onUpdate: showNumber }, path.duration - 0.05)
        tl.to(number, { fade: 0, duration: 0.3, onUpdate: showNumber }, TIMING.dieToss + TIMING.dieHold + 0.2)
        if (value === 6) {
          tl.call(() => {
            particles.stars(plan.x, DIE_SIZE, plan.z)
            pushIn(dieRoot.position)
            village.residents.celebrate()
          }, undefined, path.duration)
        }

        if (entry) {
          const steps = stepsBetween(from, to, n)
          const hopStart = TIMING.dieToss + TIMING.dieHold
          // Mover leaves: everyone else on the start field closes ranks.
          positions.set(seat, to)
          const slots = currentSlots()
          positions.delete(seat)
          addRearrange(tl, hopStart, seat)
          positions.set(seat, to)
          const end = slotPosition(slots.get(seat)!)
          const endScale = slots.get(seat)!.scale
          if (steps > 0) {
            const windUp = { v: 0 }
            tl.to(windUp, { v: 1, duration: 0.2, ease: 'power2.out', onUpdate: () => entry.motion.windUp(windUp.v) }, hopStart - 0.2)
            tl.to(entry.root.scale, { x: 1, y: 1, z: 1, duration: 0.15 }, hopStart)
            addHops(tl, entry, hopPath(from, steps, n), end, hopStart)
          }
          tl.addLabel('arrive', '>')
          if (steps > 0 && PUSH_FIELDS.has(fields[to]!.kind)) tl.call(() => pushIn(end), undefined, 'arrive')
          tl.to(entry.root.scale, { x: endScale, y: endScale, z: endScale, duration: TIMING.rearrange }, 'arrive')
          addRearrange(tl, 'arrive', seat)
        }
      }
      tracker.add({ anim: tl, finish })
    })
  }

  // ---------- finale ----------

  /** Back to the regular board, figures on their fields. */
  function endFinale() {
    if (!finale.active) return
    finale.stop()
    placeAllInstant()
    settleMotion()
    finaleLift = 0
    fitCamera()
  }

  function playFinale(ranks: readonly SeatRank[]): Promise<void> {
    if (disposed || reduced) return Promise.resolve()
    return new Promise<void>((resolve, reject) => {
      try {
        endFinale()
        skipAll()
        finale.start([...figures.values()], new Map(ranks.map((r) => [r.seat, r.rank])), (seat) => positions.get(seat) ?? 0, tiles, fields.length, resolve)
      } catch (e) {
        endFinale()
        reject(e)
      }
    })
  }

  // ---------- camera ----------

  const fitPoints: THREE.Vector3[] = []
  function buildFitPoints() {
    fitPoints.length = 0
    for (const p of loopPoints(48, loop)) {
      const nx = -Math.cos(p.heading)
      const nz = Math.sin(p.heading)
      fitPoints.push(new THREE.Vector3(p.x + nx * 0.8, 0, p.z + nz * 0.8))
      fitPoints.push(new THREE.Vector3(p.x, TILE_TOP + 1.1, p.z))
    }
    fitPoints.push(new THREE.Vector3(0, tree.height, TREE_Z))
  }
  buildFitPoints()

  const ndc = new THREE.Vector3()
  function extents(): { minX: number; maxX: number; minY: number; maxY: number } {
    camera.updateMatrixWorld()
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (const p of fitPoints) {
      ndc.copy(p).project(camera)
      minX = Math.min(minX, ndc.x)
      maxX = Math.max(maxX, ndc.x)
      minY = Math.min(minY, ndc.y)
      maxY = Math.max(maxY, ndc.y)
    }
    return { minX, maxX, minY, maxY }
  }

  function placeCamera(distance: number) {
    camera.position.set(
      cameraTarget.x,
      cameraTarget.y + Math.sin(CAMERA_ELEVATION) * distance,
      cameraTarget.z + Math.cos(CAMERA_ELEVATION) * distance,
    )
    camera.lookAt(cameraTarget)
  }

  function fitCamera() {
    const w = Math.max(1, canvas.clientWidth)
    const h = Math.max(1, canvas.clientHeight)
    camera.aspect = w / h
    camera.clearViewOffset()
    camera.updateProjectionMatrix()
    const bandTop = 1 - (2 * insets.top) / h
    const bandBottom = -1 + (2 * insets.bottom) / h
    const bandH = Math.max(0.4, bandTop - bandBottom) * 0.97
    const bandW = 2 * 0.96
    let lo = 6
    let hi = 80
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2
      placeCamera(mid)
      const e = extents()
      if (e.maxX - e.minX <= bandW && e.maxY - e.minY <= bandH) hi = mid
      else lo = mid
    }
    placeCamera(hi)
    baseDistance = hi
    const e = extents()
    // Anchor the board low in the free band so the spare room shows the village above it.
    const slack = Math.max(0, bandTop - bandBottom - (e.maxY - e.minY))
    const shift = bandTop - slack * FRAME_TOP_BIAS - e.maxY
    baseOffsetY = (shift * h) / 2
    baseOffsetX = ((0 - (e.maxX + e.minX) / 2) * w) / 2
    boardExtents = { ...e }
    focusShift = focusTarget()
    applyViewOffset()
    // Fog starts behind the board and swallows the village edge and the hills.
    const dist = camera.position.distanceTo(cameraTarget)
    const fog = scene.fog as THREE.Fog
    fog.near = dist + 9
    fog.far = dist + 34
    const pixels = haloScale(renderer.getDrawingBufferSize(drawSize).y, CAMERA_FOV)
    haloMaterial.uniforms.scale!.value = pixels
    particles.setScale(pixels)
    snow?.setScale(pixels)
  }

  // ---------- focus inset (optional, wired by the overlay owner) ----------

  // ---------- push-in and finale view ----------

  let baseDistance = 1
  let boardExtents: Extents = { minX: -1, maxX: 1, minY: -1, maxY: 1 }
  let pushAge = Infinity
  let pushBy = 0
  const pushAnchor = new THREE.Vector3()

  /** Short push-in towards `at`; everything stays in the free band, `at` keeps its place on the screen. */
  function pushIn(at: THREE.Vector3) {
    if (reduced || finale.active) return
    const h = Math.max(1, canvas.clientHeight)
    placeCamera(baseDistance)
    camera.clearViewOffset()
    camera.updateMatrixWorld()
    pushAnchor.copy(at)
    ndc.copy(at).project(camera)
    // Free band in the coordinates of the view without offset.
    const dx = (2 * baseOffsetX) / Math.max(1, canvas.clientWidth)
    const dy = (2 * baseOffsetY) / h
    const free = { minX: -1 - dx, maxX: 1 - dx, minY: -1 + (2 * insets.bottom) / h - dy, maxY: 1 - (2 * insets.top) / h - dy }
    pushBy = pushDepth(ndc, boardExtents, free)
    pushAge = 0
    applyViewOffset()
  }

  /** Regular view plus the running push-in. */
  function updatePush(dt: number) {
    if (pushAge > PUSH_SECONDS + 1) return
    pushAge += dt
    if (pushAge > PUSH_SECONDS) pushAge = Infinity
    placeCamera(baseDistance)
    camera.position.lerp(pushAnchor, pushBy * pushLevel(pushAge))
  }

  const baseShot: Shot = { position: [0, 0, 0], target: [0, 0, 0] }
  const starAt = new THREE.Vector3()
  /** Upward shift (CSS px) that keeps the star above the results panel, eased. */
  let finaleLift = 0
  function updateFinaleView(dt: number) {
    const w = Math.max(1, canvas.clientWidth)
    const h = Math.max(1, canvas.clientHeight)
    placeCamera(baseDistance)
    camera.position.toArray(baseShot.position)
    cameraTarget.toArray(baseShot.target)
    const { shot, share, settled } = finale.camera(baseShot, w / h)
    camera.position.set(...(shot.position as Triple))
    camera.lookAt(...(shot.target as Triple))
    const keep = 1 - share
    camera.setViewOffset(w, h, -baseOffsetX * keep, (baseOffsetY + focusShift) * keep, w, h)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    starAt.set(0, tree.height - 0.5, TREE_Z).project(camera)
    const starPx = ((1 - starAt.y) / 2) * h
    const wanted = settled > 0 ? Math.min(h * 0.35, Math.max(0, starPx - (h - focusBottom - 60))) : 0
    finaleLift += (wanted - finaleLift) * Math.min(1, dt * 3)
    camera.setViewOffset(w, h, -baseOffsetX * keep, (baseOffsetY + focusShift) * keep + finaleLift, w, h)
    camera.updateProjectionMatrix()
  }

  const drawSize = new THREE.Vector2()
  let baseOffsetX = 0
  let baseOffsetY = 0
  /** CSS px covered at the bottom by an open panel (0 = only the regular HUD). */
  let focusBottom = 0
  /** Current upward shift in CSS px (eased towards focusTarget()). */
  let focusShift = 0
  const focusProbe = new THREE.Vector3()

  function applyViewOffset() {
    const w = Math.max(1, canvas.clientWidth)
    const h = Math.max(1, canvas.clientHeight)
    camera.setViewOffset(w, h, -baseOffsetX, baseOffsetY + focusShift, w, h)
    camera.updateProjectionMatrix()
  }

  /**
   * Upward shift (CSS px) so the active figure stays above a panel covering
   * `focusBottom` px. Only as much as needed, never more than the extra cover.
   */
  function focusTarget(): number {
    const h = Math.max(1, canvas.clientHeight)
    const extra = focusBottom - insets.bottom
    if (extra <= 0) return 0
    const active = activeSeat !== null ? figures.get(activeSeat) : undefined
    if (!active) return 0
    // Project the figure's feet with the unshifted view.
    camera.setViewOffset(Math.max(1, canvas.clientWidth), h, -baseOffsetX, baseOffsetY, Math.max(1, canvas.clientWidth), h)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    focusProbe.copy(active.root.position).project(camera)
    const feetPx = ((1 - focusProbe.y) / 2) * h
    const panelTop = h - focusBottom - 24
    const shift = Math.min(extra, Math.max(0, feetPx - panelTop))
    applyViewOffset()
    return shift
  }

  function updateFocus(dt: number) {
    if (focusBottom <= insets.bottom && focusShift === 0) return
    const target = focusTarget()
    const next = reduced ? target : focusShift + (target - focusShift) * Math.min(1, dt * 6)
    if (Math.abs(next - focusShift) < 0.25 && Math.abs(target - next) < 0.25) {
      if (focusShift !== target) {
        focusShift = target
        applyViewOffset()
      }
      return
    }
    focusShift = next
    applyViewOffset()
  }

  function resize() {
    if (disposed) return
    const w = Math.max(1, canvas.clientWidth)
    const h = Math.max(1, canvas.clientHeight)
    renderer.setSize(w, h, false)
    fitCamera()
  }

  const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
  resizeObserver?.observe(canvas)
  window.addEventListener('resize', resize)
  resize()

  // ---------- render loop ----------

  // `?debug`: expose renderer statistics (draw calls, triangles) for the iPad budget.
  const debugInfo = typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug')
  if (debugInfo) {
    // Close-up cameras for scripts/boardshots.mjs.
    Object.assign(window, { __boardDebug: { scene, camera, renderer, gsap, figure: (seat: number) => figures.get(seat)?.root } })
  }
  let lastInfo = 0
  let renderedFrames = 0
  let fpsSince = performance.now()
  function reportInfo() {
    const info = {
      fps: Math.round(renderedFrames / ((performance.now() - fpsSince) / 1000)),
      pixelRatio: renderer.getPixelRatio(),
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      programs: renderer.info.programs?.length ?? 0,
    }
    ;(window as unknown as { __boardInfo?: typeof info }).__boardInfo = info
    console.info(`[board3d] calls=${info.calls} triangles=${info.triangles} geometries=${info.geometries} textures=${info.textures} programs=${info.programs}`)
  }

  /** Everything here is decoration: it reads the game's positions but never changes them. */
  function updateDecoration(dt: number, finaleDt: number) {
    if (snow) {
      snow.points.visible = !reduced
      if (!reduced) snow.update(dt)
    }
    if (reduced) {
      tiles.settle()
      particles.clear()
      glowLevel = glowTarget
    } else {
      tiles.update(dt, time)
      particles.update(dt)
      glowLevel += (glowTarget - glowLevel) * Math.min(1, dt * 0.9)
      groundUniforms.time.value = time
    }
    const glow = reduced ? glowLevel : glowLevel * (1 + 0.04 * Math.sin(time * 1.3))
    groundUniforms.treeGlow.value = glow
    aura.setLevel(glow, finale.active ? 1 : 0)

    for (const f of figures.values()) f.motion.update(dt, time, finale.active ? finale.isWinner(f.seat) : f.seat === activeSeat, reduced)
    if (finale.active) {
      try {
        finale.update(finaleDt)
      } catch (e) {
        console.error('Finale abgebrochen', e)
        endFinale()
      }
    }
    let blob = 0
    let marked = false
    for (const f of figures.values()) {
      const active = f.seat === activeSeat && !finale.active
      applyPose(f)
      const root = f.root.position
      const floor = finale.active ? finale.floor(f.seat, TILE_TOP) : TILE_TOP
      const lift = Math.max(0, root.y - floor + f.pose.position.y)
      const near = Math.max(0, 1 - lift / (HOP_HEIGHT * 1.6))
      if (blob < MAX_SEATS) contacts.set(blob++, root.x + 0.03, Math.max(0.034, floor + 0.008), root.z + 0.02, 1.15 * f.root.scale.x * near)
      if (active) {
        marked = true
        marker.mesh.position.set(root.x, MARKER_Y, root.z)
        marker.mesh.scale.setScalar(0.3 + 0.7 * f.root.scale.x)
        marker.update(reduced ? 0.9 : time, near * near)
      }
    }
    marker.mesh.visible = marked
    while (blob < MAX_SEATS) contacts.set(blob++, 0, 0, 0, 0)
    const dieLift = Math.max(0, dieRoot.position.y - DIE_SIZE / 2)
    contacts.set(MAX_SEATS, dieRoot.position.x, 0.032, dieRoot.position.z, DIE_SIZE * 2.1 * dieRoot.scale.x * Math.max(0.25, 1 - dieLift / 2.4))
    contacts.commit()
  }

  const quality = createQualityGuard(renderer.getPixelRatio())
  let raf = 0
  let paused = false
  let last = performance.now()
  let time = 0
  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    if (paused) {
      last = now
      return
    }
    const interval = (now - last) / 1000
    const dt = Math.min(0.05, interval)
    last = now
    const lowerRatio = quality.frame(interval)
    if (lowerRatio !== null) {
      renderer.setPixelRatio(lowerRatio)
      resize()
    }
    time += dt
    tree.update(time, reduced)
    village.update(time, reduced)
    // The ceremony keeps pace with its sounds even if frames are dropped.
    updateDecoration(dt, Math.min(0.5, interval))
    if (finale.active) updateFinaleView(dt)
    else {
      updatePush(dt)
      updateFocus(dt)
    }
    if (shadowsDue) renderer.shadowMap.needsUpdate = true
    shadowsDue = !shadowsDue
    renderer.render(scene, camera)
    renderedFrames++
    if (debugInfo && now - lastInfo > 2000) {
      lastInfo = now
      reportInfo()
      renderedFrames = 0
      fpsSince = now
    }
  }
  raf = requestAnimationFrame(frame)

  // ---------- context loss ----------

  const onContextLost = (event: Event) => {
    event.preventDefault()
    cancelAnimationFrame(raf)
    endFinale()
    skipAll()
    canvas.dispatchEvent(new CustomEvent(CONTEXT_LOST_EVENT))
    opts.onContextLost?.()
  }
  canvas.addEventListener('webglcontextlost', onContextLost)

  // ---------- dispose ----------

  function disposeObject(root: THREE.Object3D) {
    const geos = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (mesh.geometry) geos.add(mesh.geometry)
      if (o instanceof THREE.InstancedMesh) o.dispose()
      const m = mesh.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(m)) m.forEach((x) => materials.add(x))
      else if (m) materials.add(m)
    })
    // Shared materials/geometries are disposed only with the whole scene.
    if (root !== scene) {
      const shared = new Set<unknown>([...Object.values(mats), ...Object.values(figureGeo)])
      for (const g of geos) if (!shared.has(g)) g.dispose()
      for (const m of materials) if (!shared.has(m)) disposeMaterial(m)
      return
    }
    geos.forEach((g) => g.dispose())
    materials.forEach(disposeMaterial)
  }

  function disposeMaterial(m: THREE.Material) {
    for (const value of Object.values(m)) {
      if (value instanceof THREE.Texture) value.dispose()
    }
    m.dispose()
  }

  return {
    setState,
    playRoll,
    playFinale,
    skipFinale() {
      if (!disposed) finale.finish()
    },
    skipAnimations() {
      if (!disposed) skipAll()
    },
    setFocusInset(bottomPx: number) {
      if (disposed) return
      focusBottom = Number.isFinite(bottomPx) ? Math.max(0, bottomPx) : 0
    },
    setPaused(b: boolean) {
      paused = b
    },
    setReducedMotion(b: boolean) {
      reduced = b
      if (b) {
        endFinale()
        skipAll()
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      cancelAnimationFrame(raf)
      tracker.killAll()
      finale.dispose()
      gsap.killTweensOf([dieRoot.position, dieRoot.scale])
      pendingResolve?.()
      pendingResolve = null
      resizeObserver?.disconnect()
      window.removeEventListener('resize', resize)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      disposeObject(scene)
      Object.values(mats).forEach(disposeMaterial)
      Object.values(figureGeo).forEach((g) => g.dispose())
      ;(scene.background as THREE.Texture | null)?.dispose()
      environment.dispose()
      renderer.renderLists.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      figures.clear()
      positions.clear()
    },
  }
}
