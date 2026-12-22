<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import type { SkillGameEmits, SkillGameProps, SkillReplay, SkillShot } from './contract'
import {
  cookieEvents, flick, fps, height, launchSpot, score, simulate, strength,
  type Cookie, type Sample,
} from './cookieFlick'
import { drawScene, layout, unproject, type View } from './cookieFlickScene'
import { Stage } from './cookieFlickStage'
import { sfx, stageSfx } from './sfx'
import { pixelRatio, StageLoop } from './stageLoop'

const props = defineProps<SkillGameProps>()
const emit = defineEmits<SkillGameEmits>()

const root = ref<HTMLElement>()
const table = ref<HTMLElement>()
const back = ref<HTMLCanvasElement>()
const front = ref<HTMLCanvasElement>()
const still = props.instant || matchMedia('(prefers-reduced-motion: reduce)').matches

/** Replay without its flight: silent. */
let skipping = false
const play: typeof sfx = (...cue) => skipping ? undefined : props.spectator ? stageSfx(...cue) : sfx(...cue)

const cookies = shallowRef<Cookie[]>([])
const result = shallowRef(score([]))
const remaining = computed(() => props.attempts - result.value.attempts.length)
const moving = ref(false)
const pointer = ref<number>()
const samples = shallowRef<Sample[]>([])
const last = ref<number | null>(null)
const message = ref('')

let view: View | null = null
let stage = new Stage(props.seed, still)
const loop = new StageLoop({
  watch: !!props.spectator,
  still: () => still,
  busy: () => !!flight,
  draw(now) {
    advance(now)
    paint(now)
  },
  fail: () => emit('fail'),
})
let finishing = 0
let flight: { frames: Cookie[][]; events: ReturnType<typeof cookieEvents>; next: number; zone: number; started: number } | null = null

const launch = computed(() => launchSpot(cookies.value))

const hint = computed(() => {
  if (message.value) return message.value
  return moving.value ? 'Die Plätzchen-Mitte zählt!' : 'Schnipp das Plätzchen nach vorn!'
})

function cancel() {
  pointer.value = undefined
  samples.value = []
}

function reset() {
  cancel()
  clearTimeout(finishing)
  flight = null
  moving.value = false
  cookies.value = []
  result.value = score([])
  last.value = null
  message.value = ''
  stage = new Stage(props.seed, still)
  resize()
}

watch(() => [props.seed, props.attempts], reset)
watch(() => props.disabled, cancel)

function sample(event: PointerEvent): Sample {
  const box = root.value!.getBoundingClientRect()
  return { ...unproject(view!, event.clientX - box.left, event.clientY - box.top), t: event.timeStamp }
}

function start(event: PointerEvent) {
  if (props.disabled || moving.value || remaining.value <= 0 || !view ||
      pointer.value !== undefined || event.button !== 0) return
  const p = sample(event)
  // The whole near end of the board works as a handle; the movement counts, not the exact grip.
  if (p.y < height - 175) return
  try {
    root.value!.setPointerCapture(event.pointerId)
  } catch { /* The pointer may be gone already. */ }
  pointer.value = event.pointerId
  samples.value = [p]
  message.value = ''
  redraw()
}

function drag(event: PointerEvent) {
  if (event.pointerId !== pointer.value) return
  const p = sample(event)
  const recent = [...samples.value]
  while (recent.length > 1 && recent[1]!.t <= p.t - 80) recent.shift()
  samples.value = [...recent, p]
  redraw()
}

function release(event: PointerEvent) {
  if (pointer.value !== event.pointerId) return
  const velocity = flick([...samples.value, sample(event)])
  cancel()
  if (!velocity || props.disabled) {
    if (!props.disabled) message.value = 'Schwungvoll nach vorn wischen!'
    redraw()
    return
  }
  emit('shot', { attempt: cookies.value.length, step: 0, input: [velocity.vx, velocity.vy] })
  launchCookie(velocity)
}

function launchCookie(velocity: { vx: number; vy: number }) {
  const shot = cookies.value.length
  const frames = simulate([...cookies.value, { ...launch.value, ...velocity }], props.seed)
  released = { angle: Math.atan2(velocity.vx, -velocity.vy), power: strength(velocity) }
  last.value = released.power
  message.value = ''
  moving.value = true
  play('slide')
  stage.launched(shot, velocity.vx, velocity.vy)
  flight = { frames, events: cookieEvents(frames), next: 0, zone: 0, started: loop.now() }
  if (still || skipping) land()
}

function replay(shot: SkillShot, instantly: boolean) {
  skipping = instantly
  try {
    loop.wake()
    launchCookie({ vx: shot.input[0]!, vy: shot.input[1]! })
  } finally {
    skipping = false
  }
}
defineExpose<SkillReplay>({ replay })

let released: { angle: number; power: number } | null = null
const aim = computed(() => {
  const first = samples.value[0], end = samples.value.at(-1)
  if (!first || !end || first.y - end.y < 4) return null
  const velocity = flick(samples.value)
  return {
    angle: Math.max(-1.2, Math.min(1.2, Math.atan2(end.x - first.x, first.y - end.y))),
    power: velocity ? Math.max(0.04, strength(velocity)) : 0,
  }
})

/** Show the flight at `now`, evenly between two physics steps on any display. */
function advance(now: number) {
  if (!flight || !view) return
  const { frames, events } = flight
  const at = Math.max(0, now - flight.started) * fps / 1000
  const index = Math.min(frames.length - 1, Math.floor(at))
  const a = frames[index]!, b = frames[Math.min(frames.length - 1, index + 1)]!
  const part = at - index
  cookies.value = index >= frames.length - 1 ? a : a.map((c, i) => ({
    ...c, x: c.x + (b[i]!.x - c.x) * part, y: c.y < 0 ? c.y : c.y + (b[i]!.y - c.y) * part,
  }))
  for (; flight.next < events.length && events[flight.next]!.frame <= index; flight.next++) {
    const event = events[flight.next]!
    play(event.kind, event.gain)
    stage.hit(view, event, a)
  }
  // A soft tick for every border the creeping cookie still reaches
  const shot = a.at(-1)!
  const zone = score([shot]).score
  if (zone > flight.zone && Math.hypot(shot.vx, shot.vy) < 380) play('clink', 0.12 + zone * 0.05)
  flight.zone = zone
  if (index >= frames.length - 1) land()
}

function land() {
  if (!flight || !view) return
  const before = result.value.attempts
  if (still || skipping) for (const event of flight.events) stage.hit(view, event, flight.frames.at(-1)!)
  cookies.value = flight.frames.at(-1)!
  flight = null
  released = null
  moving.value = false
  const progress = score(cookies.value)
  const points = progress.attempts.at(-1)!
  const fallen = (cookies.value.at(-1)!.fall ?? 0) > 0
  if (points === 5) play('bullseye', 0.9)
  else if (points) play('hit', 0.7)
  else if (!fallen) play('miss', 0.6)
  const pushed = before.findIndex((old, i) => old !== progress.attempts[i])
  message.value = points === 5 ? 'Perfekt! Haarscharf vor der Kante!'
    : pushed >= 0 ? `Weggestupst: aus ${before[pushed]} wird ${progress.attempts[pushed]}!`
    : fallen ? 'Mmh! Das hat die Maus erwischt.'
    : points === 0 ? 'Zu kurz – etwas mehr Schwung!'
    : points === 1 ? '1 Punkt – da geht noch mehr!' : `${points} Punkte – schön geschnippt!`
  stage.settled(view, cookies.value, before, progress.attempts)
  result.value = progress
  redraw()
  emit('progress', progress)
  emit('ready')
  if (remaining.value > 0) return
  // Leave a moment for the last reaction before the shell shows its result card.
  if (still) emit('finish', progress)
  else finishing = window.setTimeout(() => emit('finish', progress), 1100)
}

function paint(now: number) {
  const ctx = front.value?.getContext('2d')
  if (!ctx || !view) return
  stage.draw(ctx, view, {
    cookies: cookies.value,
    moving: moving.value,
    launch: moving.value || remaining.value <= 0 ? null : launch.value,
    held: pointer.value !== undefined,
    aim: aim.value ?? released,
    last: props.spectator ? null : last.value,
    demo: !props.spectator,
  }, now)
  table.value!.style.transform = stage.camera()
}


/** Without the animation loop (reduced motion) every change is painted once. */
function redraw() {
  if (still) paint(loop.now())
}

function resize() {
  const box = root.value
  const ctx = back.value?.getContext('2d')
  if (!box || !ctx || !front.value || !box.clientWidth || !box.clientHeight) return
  const dpr = pixelRatio(props.spectator)
  view = layout(box.clientWidth, box.clientHeight)
  for (const canvas of [back.value!, front.value]) {
    canvas.width = Math.round(view.w * dpr)
    canvas.height = Math.round(view.h * dpr)
    canvas.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  drawScene(ctx, view, props.seed)
  stage.resized(view)
  paint(loop.now())
}

let observer: ResizeObserver | undefined
onMounted(() => {
  resize()
  observer = new ResizeObserver(resize)
  observer.observe(root.value!)
  loop.wake()
})
onUnmounted(() => {
  loop.stop()
  clearTimeout(finishing)
  observer?.disconnect()
})
</script>

<template>
  <section ref="root" class="flick" :aria-disabled="disabled" data-testid="cookie-flick"
    :data-phase="remaining <= 0 ? 'done' : moving ? 'slide' : 'aim'"
    @pointerdown.prevent="start" @pointermove="drag" @pointerup="release"
    @lostpointercapture="pointer === $event.pointerId && cancel()"
    @pointercancel="pointer === $event.pointerId && cancel()">
    <div ref="table" class="table">
      <canvas ref="back"/>
      <canvas ref="front" role="img" aria-label="Backbrett mit vier Punktzonen. Die Mitte des Plätzchens zählt, über die Kante gibt es null Punkte."/>
    </div>
    <footer v-if="!spectator" aria-live="polite">
      <span>{{ hint }}</span>
      <small v-if="!result.attempts.length && !moving">Zucker rutscht · über die Kante gibt’s 0</small>
    </footer>
  </section>
</template>

<style scoped>
.flick {
  position: relative;
  container-type: size;
  width: 100%;
  height: 100%;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  background: #0a3330;
  color: #fff2ce;
  font-family: ui-rounded, "Trebuchet MS", system-ui, sans-serif;
  font-weight: 800;
  cursor: grab;
}
.flick:active { cursor: grabbing; }
.table, canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.table { will-change: transform; }
footer {
  position: absolute;
  bottom: max(8px, 1.6cqh);
  left: 50%;
  display: grid;
  gap: .1em;
  width: max-content;
  max-width: calc(100% - 20px);
  padding: .4em 1.1em .5em;
  transform: translateX(-50%);
  background: #081c33e6;
  border: 1.5px solid #d5a666;
  border-radius: 1.4em;
  box-shadow: 0 4px 10px #00101a80;
  font-size: clamp(16px, 2.3cqmin, 24px);
  line-height: 1.25;
  text-align: center;
  pointer-events: none;
}
small {
  color: #ffda84;
  font-size: min(.8em, 4cqw);
  white-space: nowrap;
  font-weight: 600;
}
</style>
