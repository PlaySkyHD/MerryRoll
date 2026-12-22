<template>
  <div
    ref="root"
    class="tt"
    data-testid="target-throw"
    :data-throw="points.length"
    :data-phase="phase"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onCancel"
  >
    <canvas ref="canvas" class="tt-canvas" aria-hidden="true"></canvas>

    <div class="tt-wind" :class="{ left: wind < 0 }" data-testid="target-throw-wind" :aria-label="windLabel(wind)">
      <span class="tt-wind-arrow" :style="{ '--len': `${20 + Math.abs(wind) * 50}px` }"></span>
      <span>{{ windLabel(wind) }}</span>
    </div>

    <ol v-if="!spectator" class="tt-pips" aria-label="Würfe">
      <li v-for="i in attempts" :key="i" :class="{ now: i === points.length + 1 && phase !== 'done', thrown: i <= points.length }">
        {{ points[i - 1] ?? '' }}
      </li>
    </ol>

    <!-- Strength of the last swipe against the ideal: the way to learn from the previous throw. -->
    <div v-if="!spectator" class="tt-power" :class="{ on: lastSpeed !== null }" aria-hidden="true">
      <span class="tt-power-text">Schwung</span>
      <span class="tt-power-bar"><i v-if="lastSpeed !== null" :style="{ bottom: `${powerAt(lastSpeed)}%` }"></i></span>
    </div>

    <p
      v-if="popup"
      :key="popup.key"
      class="tt-popup"
      :class="{ miss: popup.points === 0, top: popup.points === 10, gone: phase === 'aim' && !instant }"
      :style="{ left: `${popup.x}px`, top: `${popup.y}px` }"
      data-testid="target-throw-popup"
      role="status"
    >
      <span class="tt-plus">{{ popup.points > 0 ? `+${popup.points}` : '0' }}</span>
      <span>{{ popup.text }}</span>
    </p>
    <template v-if="!spectator">
      <p v-if="popup" class="tt-hint" data-testid="target-throw-reason">
        <span v-for="r in popup.reason.split(' · ')" :key="r">{{ r }}</span>
      </p>
      <p v-else-if="phase === 'aim' && softHint" class="tt-hint soft">Etwas kräftiger nach oben wischen!</p>
      <p v-else-if="phase === 'aim' && points.length === 0 && !dragging" class="tt-hint">
        Wische den Schneeball nach oben!
        <small>Ziel ein wenig gegen den Wind.</small>
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { SkillGameEmits, SkillGameProps, SkillReplay, SkillShot } from './contract'
import { sfx, stageSfx } from './sfx'
import { pixelRatio, releaseCanvas, StageLoop } from './stageLoop'
import {
  isThrow,
  landing,
  PHYSICS,
  progressOf,
  swipeFromSamples,
  swipeSpeed,
  throwReason,
  throwVerdict,
  windLabel,
  winds,
  type Landing,
  type Swipe,
} from './targetThrow'
import * as scene from './targetThrowScene'

const props = defineProps<SkillGameProps>()
const emit = defineEmits<SkillGameEmits>()

/** Replay without its flight: no timers, no sound. */
let skipping = false
const quick = () => props.instant || skipping
const play: typeof sfx = (...cue) => (skipping ? undefined : props.spectator ? stageSfx(...cue) : sfx(...cue))

const FLIGHT_MS = 620
const PAUSE_MS = 1000

const root = ref<HTMLDivElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)

const windList = computed(() => winds(props.seed, props.attempts))
const points = ref<number[]>([])
const phase = ref<'aim' | 'flying' | 'splat' | 'done'>('aim')
/** Index of the wind shown: moves on only when the next throw can start, so the result matches its wind. */
const turn = ref(0)
const wind = computed(() => windList.value[Math.min(turn.value, props.attempts - 1)] ?? 0)
const popup = ref<{ key: number; points: number; text: string; reason: string; x: number; y: number } | null>(null)
const dragging = ref(false)
const softHint = ref(false)
const lastSpeed = ref<number | null>(null)
/** Swipe strength on the bar in %: the ideal in the middle. */
const powerAt = (v: number) => scene.clamp(50 + ((v - PHYSICS.idealSpeed) / PHYSICS.idealSpeed) * 50, 3, 97)

// ---------- Throw state (drawing only reads it) ----------
interface Sample extends scene.Point {
  t: number
}
let g = scene.geometry(375, 607)
let dpr = 1
const splats: scene.Splat[] = []
let burst: { x: number; y: number; r: number; at: number; seed: number; gold: boolean } | null = null
let flight: { from: scene.Point; start: number; land: Landing; wind: number } | null = null
/** A miss keeps flying: past the target into the snow behind it, or down into the snow in front. */
let past: { from: scene.Point; r: number; to: scene.Point; start: number; dur: number; front: boolean } | null = null
let drag: { id: number; from: scene.Point; samples: Sample[]; at: scene.Point; slope: number } | null = null
let trace: { pts: scene.Point[]; at: number } | null = null
let mood: { kind: scene.Mood; at: number } = { kind: 'watch', at: 0 }
let wobbleAt = -Infinity
let readyAt = -Infinity
const PAST_MS = 300
const DROP_MS = 130

const timers = new Set<ReturnType<typeof setTimeout>>()
function later(fn: () => void, ms: number) {
  if (quick() || ms <= 0) return fn()
  const id = setTimeout(() => {
    timers.delete(id)
    loop.guard(fn)
  }, ms)
  timers.add(id)
}

function localPoint(e: PointerEvent): scene.Point {
  const r = root.value!.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}

function onDown(e: PointerEvent) {
  if (props.disabled || phase.value !== 'aim' || drag) return
  const p = localPoint(e)
  if (p.y < g.H * 0.45) return // start the swipe in the lower part (at the snowball)
  try {
    root.value?.setPointerCapture?.(e.pointerId)
  } catch {
    // Synthetic or already released pointers cannot be captured; moves still bubble to the field.
  }
  drag = { id: e.pointerId, from: p, samples: [{ t: e.timeStamp, ...p }], at: { x: g.ball.x, y: g.ball.y }, slope: 0 }
  trace = null
  dragging.value = true
  softHint.value = false
  popup.value = null
}

function onMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const p = localPoint(e)
  drag.samples.push({ t: e.timeStamp, ...p })
  if (drag.samples.length > 60) drag.samples.shift()
  // The ball follows the finger, held back like something heavy (visual only).
  const dx = p.x - drag.from.x
  const dy = p.y - drag.from.y
  const pull = (d: number, max: number) => max * Math.tanh((d * 0.7) / max)
  drag.at = { x: g.ball.x + pull(dx, g.H * 0.1), y: g.ball.y + pull(dy, dy < 0 ? g.H * 0.13 : g.H * 0.05) }
  drag.slope = dy < -12 ? scene.clamp(dx / -dy, -1.2, 1.2) : 0
}

function endDrag() {
  drag = null
  dragging.value = false
}
function onCancel(e: PointerEvent) {
  if (drag && e.pointerId === drag.id) endDrag()
}
watch(() => props.disabled, endDrag)

function onUp(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  drag.samples.push({ t: e.timeStamp, ...localPoint(e) })
  const { samples, at } = drag
  endDrag()
  const swipe = swipeFromSamples(samples, g.H)
  if (!swipe || !isThrow(swipe)) {
    softHint.value = !!swipe && swipe.dy < -0.02
    return
  }
  trace = { pts: samples.map(({ x, y }) => ({ x, y })), at: performance.now() }
  lastSpeed.value = swipeSpeed(swipe)
  emit('shot', { attempt: points.value.length, step: 0, input: [swipe.dx, swipe.dy, swipe.ms] })
  throwBall(swipe, at)
}

function throwBall(swipe: Swipe, from: scene.Point) {
  phase.value = 'flying'
  play('whoosh')
  flight = { from, start: loop.now(), land: landing(swipe, wind.value), wind: wind.value }
  later(settle, FLIGHT_MS)
}

function replay(shot: SkillShot, instantly: boolean) {
  const [dx, dy, ms] = shot.input as [number, number, number]
  skipping = instantly
  try {
    loop.wake()
    turn.value = shot.attempt
    // Throws nobody saw here leave no mark; their points are the server's business.
    points.value = Array.from({ length: shot.attempt }, (_, i) => points.value[i] ?? 0)
    popup.value = null
    throwBall({ dx, dy, ms }, { x: g.ball.x, y: g.ball.y })
    if (skipping) past = burst = null
  } finally {
    skipping = false
  }
}
defineExpose<SkillReplay>({ replay })

function settle() {
  if (!flight) return
  const { land, wind: blew, from } = flight
  const end = scene.flightPoint(g, from, land, blew, 1)
  flight = null
  const now = loop.now()
  const n = points.value.length + 1
  const on = scene.impactOf(g, land)
  const seed = props.seed * 31 + n
  const r = g.R * 0.155
  /** How long the ball flies on after it missed the target plane. */
  let rest = 0
  if (on === 'board') splats.push(scene.makeSplat(on, end.x - g.cx, end.y - g.cy, r, now, seed))
  else if (on === 'snowman') splats.push(scene.makeSplat(on, end.x - g.man.x, end.y - g.man.y, r, now, seed))
  else {
    // Too short: drops into the snow in front. Otherwise it passes; the higher, the farther away it comes down.
    const front = on === 'snow'
    const depth = scene.clamp((g.base - end.y) / (g.R * 2.5))
    const to = front
      ? { x: end.x, y: Math.max(end.y, g.base + g.R * 0.03) }
      : { x: end.x + (end.x - from.x) * 0.1, y: g.base - (g.base - g.horizon) * (0.25 + 0.55 * depth) }
    rest = front ? DROP_MS : PAST_MS
    past = { from: { x: end.x, y: end.y }, r: g.hitR, to, start: now, dur: rest, front }
    splats.push(scene.makeSplat(on, to.x, to.y, r * (front ? 1.1 : 0.6), now + rest, seed))
  }
  const last = splats[splats.length - 1]!
  const spot = on === 'past' || on === 'snow' ? last : end
  burst = props.instant ? null : { x: spot.x, y: spot.y, r: last.r, at: now + rest, seed, gold: land.points === 10 }
  if (on === 'board') wobbleAt = now
  mood = { kind: on === 'snowman' ? 'hit' : land.points === 10 ? 'cheer' : land.points > 0 ? 'glad' : 'duck', at: now }
  play('splat', on === 'past' ? 0.35 : 1, rest / 1000)
  if (on === 'board') play('thud', 0.6)
  play(land.points >= 10 ? 'bullseye' : land.points > 0 ? 'hit' : 'miss', 1, 0.08)

  phase.value = 'splat'
  points.value = [...points.value, land.points]
  popup.value = {
    key: n,
    points: land.points,
    text: on === 'snowman' ? 'Autsch!' : throwVerdict(land),
    reason: throwReason(land, blew),
    x: scene.clamp(end.x, 88, g.W - 88),
    y: scene.clamp(end.y - g.R * 0.3, g.W < 700 ? 108 : 165, g.base),
  }
  emit('progress', progressOf(points.value))
  if (points.value.length >= props.attempts) {
    phase.value = 'done'
    later(() => {
      emit('finish', progressOf(points.value))
      emit('ready')
    }, PAUSE_MS)
  } else {
    later(() => {
      turn.value = points.value.length
      readyAt = loop.now()
      if (!props.instant) mood = { kind: 'watch', at: readyAt }
      phase.value = 'aim'
      // The points clear the target, the reason stays until the next swipe (or fades by itself).
      fadePopup(n)
      emit('ready')
    }, PAUSE_MS)
  }
}
/** Hides popup `key` a while later; never blocks the next throw. */
function fadePopup(key: number) {
  const id = setTimeout(() => {
    timers.delete(id)
    if (popup.value?.key === key && phase.value === 'aim') popup.value = null
  }, 1600)
  timers.add(id)
}

// ---------- Drawing ----------
let layers: { far: HTMLCanvasElement; near: HTMLCanvasElement; nearY: number; board: HTMLCanvasElement; bulb: HTMLCanvasElement } | null = null
let snow = scene.makeSnow(70)
const loop = new StageLoop({ watch: !!props.spectator, draw, busy: () => !!flight, fail: () => emit('fail') })
let lastNow = 0
/** Wind as the scene shows it: turns smoothly between two throws. */
let blowing = 0

function layer(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void, originX = 0, originY = 0) {
  const c = document.createElement('canvas')
  c.width = Math.ceil(w * dpr)
  c.height = Math.ceil(h * dpr)
  const ctx = c.getContext('2d')
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, originX * dpr, originY * dpr)
    paint(ctx)
  }
  return c
}

function draw() {
  const ctx = canvas.value?.getContext('2d')
  if (!ctx || !layers) return
  // One clock for everything (performance.now, not the frame's own timestamp, which can lie before a splat's birth).
  const now = loop.now()
  const dt = Math.min(0.1, (now - (lastNow || now)) / 1000)
  lastNow = now
  const still = !!props.instant
  const t = still ? 1 : now / 1000
  blowing = still ? wind.value : blowing + (wind.value - blowing) * (1 - Math.exp(-dt * 3))
  const at = still ? Infinity : now
  const { W, H, R, cx, cy } = g

  const u = flight ? scene.ageOf(now, flight.start, FLIGHT_MS) : 0
  const sinceHit = now - wobbleAt
  // Camera: leans in while the ball flies, the hills move less than the field (parallax).
  const zoom = still ? 0 : flight ? u * u * (3 - 2 * u) : phase.value === 'aim' ? 1 - scene.ageOf(now, readyAt, 450) : 1
  const lean = points.value.length || flight ? zoom : 0
  const view = (depth: number) => {
    const z = 1 + 0.055 * lean * depth
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * cx * (1 - z), dpr * cy * (1 - z))
  }

  view(0.25)
  ctx.drawImage(layers.far, 0, 0, W, H)
  scene.drawSmoke(ctx, g, blowing, t)
  view(1)
  ctx.drawImage(layers.near, 0, layers.nearY, W, H - layers.nearY)
  for (const s of splats) if (s.on === 'snow' || s.on === 'past') scene.drawSplat(ctx, s, at)
  const drawPast = () => {
    if (!past) return
    const k = scene.ageOf(now, past.start, past.dur)
    if (k < 1 && !still)
      scene.drawBall(ctx, past.from.x + (past.to.x - past.from.x) * k, past.from.y + (past.to.y - past.from.y) * k * k, past.r * (past.front ? 1 : 1 - 0.45 * k), 9 + k * 5)
    else past = null
  }
  if (!past?.front) drawPast()
  scene.drawGarland(ctx, g, blowing, t, layers.bulb, still ? 0 : Math.max(0, 1 - sinceHit / 1200))
  scene.drawStand(ctx, g)

  // Board: knocked back by a hit, then swings out
  const swing = still || sinceHit > 1500 ? 0 : Math.exp(-sinceHit / 260) * Math.sin(sinceHit / 38)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(swing * 0.035)
  ctx.scale(1 - Math.abs(swing) * 0.02, 1 - Math.abs(swing) * 0.02)
  scene.drawFlag(ctx, { ...g, cx: 0, cy: 0 }, blowing, t, cy)
  const half = R * scene.BOARD_HALF
  ctx.drawImage(layers.board, -half, -half, half * 2, half * 2)
  for (const s of splats) if (s.on === 'board') scene.drawSplat(ctx, s, at)
  ctx.restore()

  if (past?.front) drawPast()

  // Ball, its shadow and its trail
  const aiming = phase.value === 'aim'
  const grown = still ? 1 : scene.ageOf(now, readyAt, 220)
  const rest = drag ? drag.at : { x: g.ball.x, y: g.ball.y }
  const spin = (flight?.start ?? 0) > 0 ? (now - flight!.start) / 70 : 0
  const fly = flight ? scene.flightPoint(g, flight.from, flight.land, flight.wind, u) : null
  scene.drawSnowman(ctx, g, mood.kind, still ? Infinity : now - mood.at, t, fly ?? (aiming ? rest : { x: cx, y: cy }), blowing, splats, at)
  if (trace) {
    const age = scene.ageOf(now, trace.at, 700)
    if (age < 1 && !still) scene.drawSwipe(ctx, trace.pts, g.ball.r * 0.9, 1 - age)
    else trace = null
  }
  if (fly) {
    const s = fly.r / g.ball.r
    ctx.fillStyle = `rgba(40,60,125,${0.34 - 0.16 * Math.sin(Math.PI * u)})`
    ctx.beginPath()
    ctx.ellipse(fly.ground.x, fly.ground.y, g.ball.r * 0.95 * s, g.ball.r * 0.26 * s, 0, 0, Math.PI * 2)
    ctx.fill()
    const f = flight!
    scene.drawTrail(ctx, (k) => scene.flightPoint(g, f.from, f.land, f.wind, k), u)
    scene.drawBall(ctx, fly.x, fly.y, fly.r, spin)
  } else if (aiming) {
    // Hollow in the snow where the ball lies
    ctx.fillStyle = 'rgba(45,68,135,0.42)'
    ctx.beginPath()
    ctx.ellipse(g.ball.x, g.ball.y + g.ball.r * 0.92, g.ball.r * 1.15, g.ball.r * 0.32, 0, 0, Math.PI * 2)
    ctx.fill()
    if (drag) scene.drawSwipe(ctx, drag.samples.slice(-24), g.ball.r * 0.9, 1)
    if (!props.spectator) scene.drawAim(ctx, rest, g.ball.r, drag?.slope ?? 0, t, !!drag)
    scene.drawBall(ctx, rest.x, rest.y, g.ball.r * (0.4 + 0.6 * grown), (g.ball.y - rest.y) / g.ball.r)
  }
  if (burst) scene.drawBurst(ctx, burst.x, burst.y, burst.r, now - burst.at, burst.seed, burst.gold)
  if (!still) snow.step(dt, blowing)
  snow.draw(ctx, g, blowing, t)
}

// ---------- Lifecycle ----------
let ro: ResizeObserver | null = null
function resize() {
  const c = canvas.value
  const box = root.value?.getBoundingClientRect()
  if (!c || !box || box.width < 1 || box.height < 1) return
  const next = scene.geometry(box.width, box.height)
  const scale = pixelRatio(props.spectator)
  if (layers && next.W === g.W && next.H === g.H && scale === dpr) return
  // Marks on the board and the snowman stick to them; the others are rare enough to move roughly along.
  for (const s of splats) {
    const free = s.on === 'snow' || s.on === 'past'
    s.x *= free ? next.W / g.W : next.R / g.R
    s.y *= free ? next.H / g.H : next.R / g.R
    s.r *= next.R / g.R
  }
  g = next
  dpr = scale
  c.width = Math.round(g.W * dpr)
  c.height = Math.round(g.H * dpr)
  const nearY = Math.max(0, Math.floor(g.horizon - g.R * 2.2))
  const half = g.R * scene.BOARD_HALF
  layers = {
    far: layer(g.W, g.H, (ctx) => scene.paintFar(ctx, g)),
    near: layer(g.W, g.H - nearY, (ctx) => scene.paintNear(ctx, g), 0, -nearY),
    nearY,
    board: layer(half * 2, half * 2, (ctx) => scene.paintBoard(ctx, g.R), half, half),
    bulb: layer(48, 48, (ctx) => scene.paintBulbGlow(ctx, 48)),
  }
  snow = scene.makeSnow(g.wide ? 150 : 70)
  if (props.spectator) loop.wake()
}

onMounted(() => {
  blowing = wind.value
  resize()
  ro = new ResizeObserver(resize)
  if (root.value) ro.observe(root.value)
  loop.wake()
})

onBeforeUnmount(() => {
  loop.stop()
  if (props.spectator && layers) releaseCanvas(layers.far, layers.near, layers.board, layers.bulb)
  ro?.disconnect()
  for (const t of timers) clearTimeout(t)
})
</script>

<style scoped>
.tt {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  cursor: grab;
  --cream: #fff3d6;
  --gold: #ffd977;
  --plate: rgba(12, 21, 56, 0.82);
}
.tt-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.tt-wind {
  position: absolute;
  top: 0.4rem;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.25rem 0.9rem;
  border-radius: 999px;
  background: var(--plate);
  border: 1.5px solid rgba(255, 217, 119, 0.55);
  color: var(--cream);
  font-weight: 700;
  font-size: 1rem;
  white-space: nowrap;
  pointer-events: none;
}
.tt-wind-arrow {
  position: relative;
  width: var(--len);
  height: 4px;
  border-radius: 2px;
  background: var(--gold);
}
.tt-wind-arrow::after {
  content: '';
  position: absolute;
  right: -6px;
  top: -6px;
  border: 8px solid transparent;
  border-left: 10px solid var(--gold);
  border-right: 0;
}
.tt-wind.left {
  flex-direction: row-reverse;
}
.tt-wind.left .tt-wind-arrow {
  transform: scaleX(-1);
}
.tt-pips {
  position: absolute;
  left: 0.8rem;
  bottom: 0.8rem;
  display: flex;
  gap: 0.35rem;
  margin: 0;
  padding: 0;
  list-style: none;
  pointer-events: none;
}
/* Throws left are snowballs, finished ones show their points. */
.tt-pips li {
  width: 2rem;
  height: 2rem;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: radial-gradient(circle at 34% 30%, #fff 25%, #dfe9fb 60%, #9db4de);
  box-shadow: 0 2px 4px rgba(20, 32, 84, 0.45);
  font-weight: 800;
}
.tt-pips li.now {
  outline: 2.5px solid var(--gold);
  outline-offset: 1.5px;
}
.tt-pips li.thrown {
  background: var(--plate);
  color: var(--gold);
}
.tt-power {
  position: absolute;
  right: 0.5rem;
  bottom: 0.5rem;
  display: grid;
  justify-items: center;
  gap: 0.35rem;
  padding: 0.3rem 0.5rem 0.5rem;
  border-radius: 0.9rem;
  background: var(--plate);
  color: var(--cream);
  font-size: 0.75rem;
  font-weight: 700;
  opacity: 0;
  transition: opacity 0.2s;
  pointer-events: none;
}
.tt-power.on {
  opacity: 1;
}
.tt-power-bar {
  position: relative;
  width: 1rem;
  height: clamp(58px, 14vh - 34px, 130px);
  border-radius: 999px;
  border: 2px solid var(--cream);
  background: linear-gradient(0deg, #6f9be0 0 32%, #ffd977 40%, #2f9a6b 46% 54%, #ffd977 60%, #c03345 68%);
}
.tt-power-bar i {
  position: absolute;
  left: -0.55rem;
  right: -0.55rem;
  height: 5px;
  margin-bottom: -2.5px;
  border-radius: 3px;
  background: #fff;
  box-shadow: 0 0 0 1.5px #14204f;
}
.tt-popup {
  position: absolute;
  display: grid;
  justify-items: center;
  margin: 0;
  transform: translate(-50%, -100%);
  color: var(--cream);
  font-size: 1.15rem;
  font-weight: 800;
  line-height: 1.1;
  white-space: nowrap;
  pointer-events: none;
  transition: opacity 0.25s;
  /* Readable on every ring without covering it with a box. */
  paint-order: stroke;
  -webkit-text-stroke: 5px #141f4d;
  animation: tt-pop 0.42s cubic-bezier(0.2, 1.5, 0.5, 1) backwards;
}
.tt-popup.gone {
  opacity: 0;
}
.tt-plus {
  color: var(--gold);
  font-size: 2.8rem;
  line-height: 1;
}
.top .tt-plus {
  font-size: 3.6rem;
}
.miss .tt-plus {
  color: #d5e2f8;
  font-size: 2rem;
}
@keyframes tt-pop {
  from {
    transform: translate(-50%, -60%) scale(0.4);
    opacity: 0;
  }
}
.tt-hint {
  position: absolute;
  left: 50%;
  top: 70.5%;
  transform: translateX(-50%);
  width: max-content;
  max-width: calc(100% - 1.5rem);
  box-sizing: border-box;
  margin: 0;
  padding: 0.4rem 0.95rem;
  border-radius: 1.1rem;
  background: var(--plate);
  color: var(--cream);
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
  pointer-events: none;
}
.tt-hint span,
.tt-hint small {
  display: block;
}
.tt-hint small {
  font-size: 0.88em;
  font-weight: 500;
}
.tt-hint.soft {
  color: var(--gold);
}
@media (min-width: 700px) {
  .tt-hint,
  .tt-wind {
    font-size: 1.25rem;
  }
  .tt-popup {
    font-size: 1.8rem;
  }
  .tt-plus {
    font-size: 4.2rem;
  }
  .top .tt-plus {
    font-size: 5.4rem;
  }
  .miss .tt-plus {
    font-size: 3.2rem;
  }
  .tt-pips li {
    width: 2.8rem;
    height: 2.8rem;
    font-size: 1.3rem;
  }
  /* The hand-over's „abbrechen“ button sits in the lower right corner. */
  .tt-power {
    right: auto;
    left: calc(50% + 11rem);
    font-size: 1rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tt-popup {
    animation: none;
  }
}
</style>
