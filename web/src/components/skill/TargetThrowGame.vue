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
      <span class="tt-wind-arrow" :style="{ '--len': `${24 + Math.abs(wind) * 56}px` }"></span>
      <span>{{ windLabel(wind) }}</span>
    </div>

    <ol class="tt-pips" aria-label="Würfe">
      <li v-for="i in attempts" :key="i" :class="{ now: i === points.length + 1 && phase !== 'done' }">
        {{ points[i - 1] ?? '·' }}
      </li>
    </ol>

    <p v-if="popup" :key="popup.key" class="tt-popup" :class="{ miss: popup.points === 0 }" data-testid="target-throw-popup" role="status">
      <span v-if="popup.points > 0" class="tt-plus">+{{ popup.points }}</span>
      {{ popup.text }}
    </p>
    <p v-if="phase === 'aim' && points.length === 0 && !dragging" class="tt-hint">Wische den Schneeball nach oben!</p>
    <p v-if="phase === 'aim' && softHint" class="tt-hint soft">Etwas kräftiger nach oben wischen!</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { mulberry32, type SkillGameEmits, type SkillGameProps } from './contract'
import { sfx } from './sfx'
import { isThrow, landing, progressOf, RINGS, swipeFromSamples, throwVerdict, windLabel, winds, type Landing } from './targetThrow'

const props = defineProps<SkillGameProps>()
const emit = defineEmits<SkillGameEmits>()

const root = ref<HTMLDivElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)

const windList = computed(() => winds(props.seed, props.attempts))
const points = ref<number[]>([])
const phase = ref<'aim' | 'flying' | 'splat' | 'done'>('aim')
const wind = computed(() => windList.value[Math.min(points.value.length, props.attempts - 1)] ?? 0)
const popup = ref<{ key: number; points: number; text: string } | null>(null)
const dragging = ref(false)
const softHint = ref(false)

// ---------- Layout (CSS px) ----------
let W = 0
let H = 0
let dpr = 1
const layout = () => {
  const R = Math.max(40, Math.min(W * 0.3, H * 0.17))
  const groundY = H * 0.6
  return {
    R,
    cx: W / 2,
    cy: Math.max(R + 70, H * 0.34),
    groundY,
    ballX: W / 2,
    ballY: H - Math.max(70, H * 0.13),
    ballR: Math.max(18, Math.min(W, H) * 0.065),
  }
}

// ---------- Throw state ----------
interface Splat {
  x: number
  y: number
  r: number
  born: number
  blobs: { dx: number; dy: number; r: number }[]
}
const splats: Splat[] = []
let flight: { from: { x: number; y: number }; to: { x: number; y: number }; start: number; dur: number; land: Landing } | null = null
let drag: { id: number; samples: { t: number; x: number; y: number }[]; offX: number; offY: number } | null = null
const timers: ReturnType<typeof setTimeout>[] = []
const later = (fn: () => void, ms: number) => {
  if (props.instant || ms <= 0) fn()
  else timers.push(setTimeout(fn, ms))
}

function localPoint(e: PointerEvent) {
  const r = root.value!.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}

function onDown(e: PointerEvent) {
  if (props.disabled || phase.value !== 'aim' || drag) return
  const p = localPoint(e)
  if (p.y < H * 0.45) return // start the swipe in the lower part (at the snowball)
  try {
    root.value?.setPointerCapture?.(e.pointerId)
  } catch {
    // Synthetic or already released pointers cannot be captured; moves still bubble to the field.
  }
  drag = { id: e.pointerId, samples: [{ t: e.timeStamp, ...p }], offX: 0, offY: 0 }
  dragging.value = true
  softHint.value = false
}

function onMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const p = localPoint(e)
  drag.samples.push({ t: e.timeStamp, ...p })
  if (drag.samples.length > 40) drag.samples.shift()
  const first = drag.samples[0]!
  // The ball follows the finger a little (visual only).
  drag.offX = Math.max(-40, Math.min(40, (p.x - first.x) * 0.35))
  drag.offY = Math.max(-60, Math.min(20, (p.y - first.y) * 0.35))
}

function onCancel() {
  drag = null
  dragging.value = false
}

function onUp(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  drag.samples.push({ t: e.timeStamp, ...localPoint(e) })
  const swipe = swipeFromSamples(drag.samples, H)
  drag = null
  dragging.value = false
  if (!swipe || !isThrow(swipe)) {
    softHint.value = !!swipe && swipe.dy < -0.02
    return
  }
  throwBall(landing(swipe, wind.value))
}

function throwBall(land: Landing) {
  const L = layout()
  // Landing point on the screen (clamped so wild throws still show their splat).
  const to = {
    x: Math.max(12, Math.min(W - 12, L.cx + land.x * L.R)),
    y: Math.max(12, Math.min(H - 12, L.cy - land.y * L.R)),
  }
  phase.value = 'flying'
  sfx('whoosh')
  flight = { from: { x: L.ballX, y: L.ballY }, to, start: performance.now(), dur: props.instant ? 0 : 620, land }
  later(() => land && settle(), props.instant ? 0 : 620)
}

function settle() {
  if (!flight) return
  const { to, land } = flight
  flight = null
  const L = layout()
  const rng = mulberry32(props.seed * 31 + points.value.length + 7)
  const r = L.R * 0.17
  splats.push({
    x: to.x,
    y: to.y,
    r,
    born: performance.now(),
    blobs: Array.from({ length: 9 }, () => {
      const a = rng() * Math.PI * 2
      const d = r * (0.6 + rng() * 0.9)
      return { dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.8, r: r * (0.18 + rng() * 0.28) }
    }),
  })
  phase.value = 'splat'
  sfx('splat')
  sfx(land.points >= 10 ? 'bullseye' : land.points > 0 ? 'hit' : 'miss', 1, 0.08)
  points.value = [...points.value, land.points]
  popup.value = { key: points.value.length, points: land.points, text: throwVerdict(land) }
  const p = progressOf(points.value)
  emit('progress', p)
  if (points.value.length >= props.attempts) {
    phase.value = 'done'
    later(() => emit('finish', progressOf(points.value)), 900)
  } else {
    later(() => {
      phase.value = 'aim'
      popup.value = null
    }, 1000)
  }
}

// ---------- Drawing ----------
const flakeRng = mulberry32((props.seed ^ 0x5bd1e995) >>> 0)
const flakes = Array.from({ length: 70 }, () => ({ x: flakeRng(), y: flakeRng(), s: 0.6 + flakeRng() * 1.8, v: 0.02 + flakeRng() * 0.05 }))
let raf = 0
let lastT = 0

function draw(t: number) {
  raf = requestAnimationFrame(draw)
  const c = canvas.value
  const ctx = c?.getContext('2d')
  if (!c || !ctx || W === 0) return
  const dt = Math.min(0.05, (t - (lastT || t)) / 1000)
  lastT = t
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const L = layout()

  // Sky and snow ground
  const sky = ctx.createLinearGradient(0, 0, 0, L.groundY)
  sky.addColorStop(0, '#081232')
  sky.addColorStop(1, '#22407a')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#fffbe6'
  for (const [sx, sy, sr] of [[0.12, 0.08, 1.6], [0.8, 0.12, 1.2], [0.6, 0.05, 1], [0.3, 0.16, 1.1], [0.92, 0.3, 1.3]] as const) {
    ctx.beginPath()
    ctx.arc(sx * W, sy * H, sr, 0, Math.PI * 2)
    ctx.fill()
  }
  const ground = ctx.createLinearGradient(0, L.groundY - 30, 0, H)
  ground.addColorStop(0, '#e8f1ff')
  ground.addColorStop(1, '#b9cdea')
  ctx.fillStyle = ground
  ctx.beginPath()
  ctx.moveTo(0, L.groundY + 10)
  ctx.quadraticCurveTo(W * 0.3, L.groundY - 26, W * 0.55, L.groundY)
  ctx.quadraticCurveTo(W * 0.8, L.groundY + 22, W, L.groundY - 8)
  ctx.lineTo(W, H)
  ctx.lineTo(0, H)
  ctx.closePath()
  ctx.fill()

  drawTarget(ctx, L)
  drawSnowman(ctx, L)

  // Splats (sticking where they landed)
  for (const s of splats) {
    const k = props.instant ? 1 : Math.min(1, (t - s.born) / 140)
    ctx.fillStyle = 'rgba(255,255,255,0.96)'
    ctx.beginPath()
    ctx.ellipse(s.x, s.y, s.r * k, s.r * 0.85 * k, 0, 0, Math.PI * 2)
    ctx.fill()
    for (const b of s.blobs) {
      ctx.beginPath()
      ctx.arc(s.x + b.dx * k, s.y + b.dy * k, b.r * k, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(160,190,230,0.5)'
    ctx.beginPath()
    ctx.arc(s.x + s.r * 0.25, s.y + s.r * 0.2, s.r * 0.4 * k, 0, Math.PI * 2)
    ctx.fill()
  }

  // Snowball: resting, dragged or flying
  let bx = L.ballX
  let by = L.ballY
  let br = L.ballR
  if (flight) {
    const u = flight.dur === 0 ? 1 : Math.min(1, (performance.now() - flight.start) / flight.dur)
    const e = 1 - (1 - u) * (1 - u)
    bx = flight.from.x + (flight.to.x - flight.from.x) * e
    by = flight.from.y + (flight.to.y - flight.from.y) * e - Math.sin(Math.PI * u) * H * 0.1
    br = L.ballR + (L.R * 0.13 - L.ballR) * e
  } else if (drag) {
    bx += drag.offX
    by += drag.offY
  }
  const showBall = phase.value === 'aim' || phase.value === 'flying'
  if (showBall) {
    if (!flight) {
      ctx.fillStyle = 'rgba(40,60,110,0.25)'
      ctx.beginPath()
      ctx.ellipse(L.ballX, L.ballY + L.ballR * 0.95, L.ballR * 0.9, L.ballR * 0.28, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    const g = ctx.createRadialGradient(bx - br * 0.35, by - br * 0.35, br * 0.1, bx, by, br)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(1, '#c9d8ef')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(bx, by, br, 0, Math.PI * 2)
    ctx.fill()
  }

  // Falling snow drifting with the wind
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  for (const f of flakes) {
    if (!props.instant) {
      f.y += f.v * dt * 3
      f.x += wind.value * dt * 0.12 * f.s
      if (f.y > 1) f.y -= 1
      if (f.x > 1) f.x -= 1
      if (f.x < 0) f.x += 1
    }
    ctx.beginPath()
    ctx.arc(f.x * W, f.y * H, f.s, 0, Math.PI * 2)
    ctx.fill()
  }
}

const RING_COLORS = ['#e0a526', '#2f8a3c', '#f6f1e4', '#c8283a'] as const

function drawTarget(ctx: CanvasRenderingContext2D, L: ReturnType<typeof layout>) {
  const { cx, cy, R } = L
  // Post
  ctx.fillStyle = '#6b4220'
  ctx.fillRect(cx - R * 0.07, cy, R * 0.14, L.groundY - cy + 6)
  // Wooden sign rim
  ctx.fillStyle = '#8a5a2b'
  ctx.beginPath()
  ctx.arc(cx, cy, R * 1.1, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#5a3716'
  ctx.lineWidth = Math.max(2, R * 0.03)
  ctx.stroke()
  for (let i = RINGS.length - 1; i >= 0; i--) {
    ctx.fillStyle = RING_COLORS[i]!
    ctx.beginPath()
    ctx.arc(cx, cy, RINGS[i]!.r * R, 0, Math.PI * 2)
    ctx.fill()
  }
  // Ring numbers
  ctx.fillStyle = 'rgba(30,20,10,0.75)'
  ctx.font = `700 ${Math.max(10, R * 0.12)}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('10', cx, cy)
  for (let i = 1; i < RINGS.length; i++) {
    const r = ((RINGS[i]!.r + RINGS[i - 1]!.r) / 2) * R
    ctx.fillStyle = i === 3 ? 'rgba(255,255,255,0.9)' : 'rgba(30,20,10,0.7)'
    ctx.fillText(String(RINGS[i]!.points), cx, cy - r)
  }
  // Snow cap on the sign
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.ellipse(cx, cy - R * 1.08, R * 0.55, R * 0.1, 0, 0, Math.PI * 2)
  ctx.fill()
}

function drawSnowman(ctx: CanvasRenderingContext2D, L: ReturnType<typeof layout>) {
  const s = L.R * 0.42
  const x = Math.min(W - s * 1.2, L.cx + L.R * 1.55)
  const base = L.groundY + s * 0.2
  const body = (y: number, r: number) => {
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(1, '#cfdcf0')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  body(base - s, s)
  body(base - s * 2.45, s * 0.72)
  body(base - s * 3.45, s * 0.5)
  const hy = base - s * 3.45
  // Arm holding the sign
  ctx.strokeStyle = '#5a3716'
  ctx.lineWidth = Math.max(2, s * 0.09)
  ctx.beginPath()
  ctx.moveTo(x - s * 0.6, base - s * 2.5)
  ctx.lineTo(L.cx + L.R * 1.02, L.cy + L.R * 0.35)
  ctx.stroke()
  // Face: eyes, carrot nose, scarf, hat
  ctx.fillStyle = '#1a1a1a'
  for (const dx of [-0.18, 0.18]) {
    ctx.beginPath()
    ctx.arc(x + dx * s, hy - s * 0.1, s * 0.06, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#e8791e'
  ctx.beginPath()
  ctx.moveTo(x, hy + s * 0.02)
  ctx.lineTo(x - s * 0.42, hy + s * 0.1)
  ctx.lineTo(x, hy + s * 0.14)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#c8283a'
  ctx.fillRect(x - s * 0.55, hy + s * 0.38, s * 1.1, s * 0.16)
  ctx.fillRect(x + s * 0.2, hy + s * 0.45, s * 0.16, s * 0.45)
  ctx.fillStyle = '#1e2a44'
  ctx.fillRect(x - s * 0.45, hy - s * 0.62, s * 0.9, s * 0.12)
  ctx.fillRect(x - s * 0.3, hy - s * 1.05, s * 0.6, s * 0.45)
}

// ---------- Lifecycle ----------
let ro: ResizeObserver | null = null
function resize() {
  const el = root.value
  const c = canvas.value
  if (!el || !c) return
  const r = el.getBoundingClientRect()
  W = r.width
  H = r.height
  dpr = Math.min(2, window.devicePixelRatio || 1)
  c.width = Math.round(W * dpr)
  c.height = Math.round(H * dpr)
}

onMounted(() => {
  resize()
  ro = new ResizeObserver(resize)
  if (root.value) ro.observe(root.value)
  raf = requestAnimationFrame(draw)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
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
  top: 0.6rem;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.3rem 0.8rem;
  border-radius: 999px;
  background: rgba(8, 18, 50, 0.7);
  border: 1px solid rgba(255, 255, 255, 0.25);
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
  background: #9fd0ff;
}
.tt-wind-arrow::after {
  content: '';
  position: absolute;
  right: -6px;
  top: -6px;
  border: 8px solid transparent;
  border-left: 10px solid #9fd0ff;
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
  left: 0.6rem;
  bottom: 0.6rem;
  display: flex;
  gap: 0.35rem;
  margin: 0;
  padding: 0;
  list-style: none;
  pointer-events: none;
}
.tt-pips li {
  min-width: 2.1rem;
  height: 2.1rem;
  display: grid;
  place-items: center;
  border-radius: 999px;
  background: rgba(8, 18, 50, 0.65);
  border: 2px solid rgba(255, 255, 255, 0.3);
  font-weight: 800;
}
.tt-pips li.now {
  border-color: #ffd977;
}
.tt-popup {
  position: absolute;
  left: 50%;
  top: 46%;
  transform: translate(-50%, -50%);
  margin: 0;
  padding: 0.4rem 1rem;
  border-radius: 999px;
  background: rgba(8, 18, 50, 0.8);
  font-size: 1.5rem;
  font-weight: 800;
  white-space: nowrap;
  pointer-events: none;
  animation: pop 0.9s ease-out both;
}
.tt-popup.miss {
  color: #c9d8ef;
}
.tt-plus {
  color: #ffd977;
  margin-right: 0.3rem;
}
@keyframes pop {
  0% {
    transform: translate(-50%, -20%) scale(0.6);
    opacity: 0;
  }
  25% {
    transform: translate(-50%, -50%) scale(1.1);
    opacity: 1;
  }
  100% {
    transform: translate(-50%, -80%) scale(1);
    opacity: 1;
  }
}
.tt-hint {
  position: absolute;
  left: 50%;
  bottom: 22%;
  transform: translateX(-50%);
  margin: 0;
  padding: 0.3rem 0.8rem;
  border-radius: 999px;
  background: rgba(8, 18, 50, 0.6);
  font-weight: 700;
  white-space: nowrap;
  pointer-events: none;
}
.tt-hint.soft {
  bottom: 28%;
  color: #ffd977;
}
@media (prefers-reduced-motion: reduce) {
  .tt-popup {
    animation: none;
  }
}
</style>
