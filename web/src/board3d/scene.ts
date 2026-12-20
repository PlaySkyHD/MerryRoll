import * as THREE from 'three'
import { gsap } from 'gsap'
import type { BoardField, BoardView, Figure, PlayerSummary } from '../types/views'
import { defaultFields } from '../board/fields'
import {
  crowdScale,
  DEFAULT_LOOP,
  figureSlots,
  hopPath,
  loopPoints,
  stepsBetween,
  type FigureSlot,
} from '../board/layout'
import { dieRestRotation, dieRollRotation } from '../board/dice'
import { AnimationTracker } from './anim'
import { resolvePixelRatio, TIMING } from './config'
import { buildDie } from './die'
import { buildFigure, createFigureGeometries } from './figures'
import { createMaterials } from './materials'
import { createSnowfall } from './snow'
import { buildTiles, TILE_DEPTH, TILE_TOP, TILE_WIDTH, type BoardTiles } from './tiles'
import { buildTree } from './tree'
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
  /** Number of snow particles (max 600, 0 disables). */
  snowflakes?: number
}

export interface SetStateOptions {
  /** Jump to the end state without animation. */
  instant?: boolean
}

export interface BoardScene {
  /** Applies a server view. While a roll animation runs, the view is applied after it (unless instant). */
  setState(view: BoardView, opts?: SetStateOptions): void
  /** Animates die (landing on `value`) and the hop of `seat` from `fromIndex` to `toIndex`. */
  playRoll(value: number, fromIndex: number, toIndex: number, seat: number): Promise<void>
  /** Jumps all running animations to their end state. */
  skipAnimations(): void
  setReducedMotion(reduced: boolean): void
  /** Releases renderer, GPU resources, listeners and tweens. */
  dispose(): void
}

/** DOM event dispatched on the canvas when the WebGL context is lost. */
export const CONTEXT_LOST_EVENT = 'boardscene:contextlost'

const CAMERA_FOV = 30
const CAMERA_ELEVATION = THREE.MathUtils.degToRad(49)
const TREE_Z = 0.4
const DIE_HOME = new THREE.Vector3(0, 0, 2.45)
const DIE_SIZE = 0.62
const HOP_HEIGHT = 0.75

interface FigureEntry {
  seat: number
  figure: Figure
  root: THREE.Group
}

function backgroundTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 2
  c.height = 256
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0, '#0c1630')
  grad.addColorStop(0.55, '#1d2d55')
  grad.addColorStop(1, '#3b4c78')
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
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.0
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const scene = new THREE.Scene()
  scene.background = backgroundTexture()
  scene.fog = new THREE.Fog(0x2a3a66, 30, 58)

  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.5, 120)
  const cameraTarget = new THREE.Vector3(0, 0.4, 0.2)

  // Lighting: hemisphere fill + one warm shadow-casting key light (+ tree glow point light).
  scene.add(new THREE.HemisphereLight(0x9fb4e6, 0x3a3040, 0.95))
  const key = new THREE.DirectionalLight(0xffd7a3, 2.6)
  key.position.set(5, 14, 9)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.left = -14
  key.shadow.camera.right = 14
  key.shadow.camera.top = 11
  key.shadow.camera.bottom = -11
  key.shadow.camera.near = 2
  key.shadow.camera.far = 40
  key.shadow.bias = -0.0006
  key.shadow.normalBias = 0.02
  scene.add(key, key.target)

  const mats = createMaterials()
  const figureGeo = createFigureGeometries()
  const loop = DEFAULT_LOOP

  scene.add(buildVillage(mats, loop))
  const tree = buildTree(mats)
  tree.group.position.z = TREE_Z
  scene.add(tree.group)

  const dieYaw = new THREE.Group()
  dieYaw.rotation.y = 0.45
  const die = buildDie(DIE_SIZE)
  dieYaw.add(die)
  dieYaw.position.copy(DIE_HOME).setY(DIE_SIZE / 2)
  const dieRest = dieRestRotation(1)
  die.rotation.set(dieRest.x, dieRest.y, dieRest.z)
  scene.add(dieYaw)

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 40), mats.ring)
  ring.rotation.x = -Math.PI / 2
  ring.visible = false
  ring.renderOrder = 1
  scene.add(ring)

  const snowCount = opts.snowflakes ?? 450
  const snow = snowCount > 0 ? createSnowfall(snowCount) : null
  if (snow) scene.add(snow.points)

  let fields: BoardField[] = defaultFields()
  let tiles: BoardTiles = buildTiles(fields, mats, loop)
  scene.add(tiles.group)

  const figures = new Map<number, FigureEntry>()
  const positions = new Map<number, number>()
  let activeSeat: number | null = null
  const tracker = new AnimationTracker()
  let rolling = false
  let pendingView: BoardView | null = null
  let pendingResolve: (() => void) | null = null

  // ---------- figures & layout ----------

  function slotPosition(slot: FigureSlot): THREE.Vector3 {
    return tiles
      .fieldCenter(slot.field)
      .add(new THREE.Vector3(slot.offset.dx * TILE_WIDTH, 0, slot.offset.dz * TILE_DEPTH))
  }

  function currentSlots(): Map<number, FigureSlot> {
    return figureSlots([...positions].map(([seat, position]) => ({ seat, position })))
  }

  function placeAllInstant() {
    for (const [seat, slot] of currentSlots()) {
      const f = figures.get(seat)
      if (!f) continue
      f.root.position.copy(slotPosition(slot))
      f.root.scale.setScalar(crowdScale(slot.count))
    }
  }

  /** Adds tweens moving every figure (except `skip`) to its current slot. */
  function addRearrange(tl: gsap.core.Timeline, at: number | string, skip: number | ReadonlySet<number> | null) {
    for (const [seat, slot] of currentSlots()) {
      if (seat === skip || (typeof skip === 'object' && skip?.has(seat))) continue
      const f = figures.get(seat)
      if (!f) continue
      const p = slotPosition(slot)
      const s = crowdScale(slot.count)
      if (f.root.position.distanceToSquared(p) < 1e-6 && Math.abs(f.root.scale.x - s) < 1e-6) continue
      tl.to(f.root.position, { x: p.x, y: p.y, z: p.z, duration: TIMING.rearrange, ease: 'power2.out' }, at)
      tl.to(f.root.scale, { x: s, y: s, z: s, duration: TIMING.rearrange, ease: 'power2.out' }, at)
    }
  }

  /** Adds hops along the loop for `entry` from field `from` over `path`; the last hop lands at `end`. */
  function addHops(tl: gsap.core.Timeline, entry: FigureEntry, path: number[], end: THREE.Vector3, at: number | string) {
    tl.addLabel('hops', at)
    path.forEach((field, i) => {
      const last = i === path.length - 1
      const target = last ? end : tiles.fieldCenter(field)
      const label = `hop${i}`
      tl.addLabel(label, i === 0 ? 'hops' : '>')
      tl.to(entry.root.position, { x: target.x, z: target.z, duration: TIMING.hop, ease: 'power1.inOut' }, label)
      tl.to(entry.root.position, { y: TILE_TOP + HOP_HEIGHT, duration: TIMING.hop / 2, ease: 'power2.out' }, label)
      tl.to(entry.root.position, { y: target.y, duration: TIMING.hop / 2, ease: 'power2.in' }, `${label}+=${TIMING.hop / 2}`)
    })
  }

  function ensureFigures(players: readonly PlayerSummary[]) {
    const seen = new Set<number>()
    for (const p of players) {
      seen.add(p.seat)
      const existing = figures.get(p.seat)
      if (existing && existing.figure === p.figure) continue
      if (existing) {
        scene.remove(existing.root)
      }
      const root = buildFigure(p.figure, figureGeo, mats)
      scene.add(root)
      figures.set(p.seat, { seat: p.seat, figure: p.figure, root })
      if (!positions.has(p.seat)) positions.set(p.seat, p.position)
      const slot = currentSlots().get(p.seat)
      if (slot) root.position.copy(slotPosition(slot))
    }
    for (const [seat, f] of figures) {
      if (!seen.has(seat)) {
        scene.remove(f.root)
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

  function setDieValue(value: number) {
    const r = dieRestRotation(value)
    gsap.killTweensOf(die.rotation)
    gsap.killTweensOf(dieYaw.position)
    die.rotation.set(r.x, r.y, r.z)
    dieYaw.position.copy(DIE_HOME).setY(DIE_SIZE / 2)
    dieYaw.scale.setScalar(1)
  }

  // ---------- state ----------

  function applyView(view: BoardView, animate: boolean) {
    ensureFields(view.fields)
    ensureFigures(view.players)
    activeSeat = view.activeSeat
    if (view.lastRoll) setDieValue(view.lastRoll.value)

    const moving = view.players.filter((p) => positions.get(p.seat) !== p.position)
    const prev = new Map(positions)
    for (const p of view.players) positions.set(p.seat, p.position)

    if (!animate || reduced || moving.length === 0) {
      if (moving.length > 0 && animate) {
        // Reduced motion: short glide instead of hops.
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
          const s = crowdScale(slot.count)
          tl.to(f.root.scale, { x: s, y: s, z: s, duration: 0.25, ease: 'back.out(2)' }, 0.2)
        }
      }
      addRearrange(tl, 0, new Set(moving.map((p) => p.seat)))
      tracker.add({ anim: tl, finish: placeAllInstant })
    }

    tracker.add(tree.setLights(view.lightsLit, animate && !reduced))
  }

  function setState(view: BoardView, o: SetStateOptions = {}) {
    if (disposed) return
    if (o.instant) {
      pendingView = null
      tracker.skipAll()
      applyView(view, false)
      return
    }
    if (rolling) {
      pendingView = view
      return
    }
    applyView(view, true)
  }

  function playRoll(value: number, fromIndex: number, toIndex: number, seat: number): Promise<void> {
    if (disposed) return Promise.resolve()
    let target: ReturnType<typeof dieRollRotation>
    try {
      target = dieRollRotation(value, 2)
    } catch (e) {
      return Promise.reject(e)
    }
    if (rolling) tracker.skipAll()

    const entry = figures.get(seat)
    const n = fields.length
    const from = ((fromIndex % n) + n) % n
    const to = ((toIndex % n) + n) % n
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
        setDieValue(value)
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
      const rest = dieRestRotation(value)
      if (reduced) {
        die.rotation.set(rest.x, rest.y, rest.z)
        dieYaw.position.copy(DIE_HOME).setY(DIE_SIZE / 2)
        tl.fromTo(dieYaw.scale, { x: 1.2, y: 1.2, z: 1.2 }, { x: 1, y: 1, z: 1, duration: 0.2 }, 0)
        if (entry) {
          positions.set(seat, to)
          const slot = currentSlots().get(seat)!
          const end = slotPosition(slot)
          tl.to(entry.root.position, { x: end.x, y: end.y, z: end.z, duration: TIMING.reducedMove }, 0.1)
          addRearrange(tl, 0.1, seat)
        }
      } else {
        // Die toss: start high and spun, land deterministically on `value`.
        die.rotation.set(rest.x + 0.9, rest.y + 0.6, rest.z + 1.3)
        dieYaw.position.set(DIE_HOME.x - 1.6, 3.4, DIE_HOME.z - 1.2)
        tl.to(die.rotation, { x: target.x, y: target.y, z: target.z, duration: TIMING.dieToss, ease: 'power3.out' }, 0)
        tl.to(dieYaw.position, { x: DIE_HOME.x, z: DIE_HOME.z, duration: TIMING.dieToss * 0.8, ease: 'power2.out' }, 0)
        tl.to(dieYaw.position, { y: DIE_SIZE / 2, duration: TIMING.dieToss, ease: 'bounce.out' }, 0)
        tl.to(dieYaw.scale, { x: 1.25, y: 1.25, z: 1.25, duration: 0.15, yoyo: true, repeat: 1 }, TIMING.dieToss)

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
          const endScale = crowdScale(slots.get(seat)!.count)
          if (steps > 0) {
            tl.to(entry.root.scale, { x: 1, y: 1, z: 1, duration: 0.15 }, hopStart)
            addHops(tl, entry, hopPath(from, steps, n), end, hopStart)
          }
          tl.addLabel('arrive', '>')
          tl.to(entry.root.scale, { x: endScale, y: endScale, z: endScale, duration: TIMING.rearrange }, 'arrive')
          addRearrange(tl, 'arrive', seat)
        }
      }
      tracker.add({ anim: tl, finish })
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
    const e = extents()
    const contentCenter = (e.maxY + e.minY) / 2
    const bandCenter = (bandTop + bandBottom) / 2
    const offsetY = ((bandCenter - contentCenter) * h) / 2
    const offsetX = ((0 - (e.maxX + e.minX) / 2) * w) / 2
    camera.setViewOffset(w, h, -offsetX, offsetY, w, h)
    camera.updateProjectionMatrix()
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

  let raf = 0
  let last = performance.now()
  let time = 0
  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    time += dt
    if (snow && !reduced) snow.update(dt)
    const active = activeSeat !== null ? figures.get(activeSeat) : undefined
    if (active) {
      ring.visible = true
      ring.position.set(active.root.position.x, TILE_TOP + 0.015, active.root.position.z)
      const pulse = reduced ? 1 : 1 + 0.07 * Math.sin(time * 3.2)
      ring.scale.setScalar(active.root.scale.x * pulse)
    } else {
      ring.visible = false
    }
    renderer.render(scene, camera)
  }
  raf = requestAnimationFrame(frame)

  // ---------- context loss ----------

  const onContextLost = (event: Event) => {
    event.preventDefault()
    cancelAnimationFrame(raf)
    tracker.skipAll()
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
    skipAnimations() {
      if (!disposed) tracker.skipAll()
    },
    setReducedMotion(b: boolean) {
      reduced = b
      if (b) tracker.skipAll()
    },
    dispose() {
      if (disposed) return
      disposed = true
      cancelAnimationFrame(raf)
      tracker.killAll()
      gsap.killTweensOf([die.rotation, dieYaw.position, dieYaw.scale])
      pendingResolve?.()
      pendingResolve = null
      resizeObserver?.disconnect()
      window.removeEventListener('resize', resize)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      disposeObject(scene)
      Object.values(mats).forEach(disposeMaterial)
      Object.values(figureGeo).forEach((g) => g.dispose())
      ;(scene.background as THREE.Texture | null)?.dispose()
      renderer.renderLists.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      figures.clear()
      positions.clear()
    },
  }
}
