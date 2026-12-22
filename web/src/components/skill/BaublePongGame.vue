<script setup lang="ts">
/** Kugel-Pong: input, timing and sounds. Rules in baublePong.ts, pictures in BaublePongBackdrop.vue and baublePongScene.ts. */
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import type { SkillGameEmits, SkillGameProps, SkillReplay, SkillShot } from './contract'
import BaublePongBackdrop from './BaublePongBackdrop.vue'
import { flick, HZ, range, startGame, streak, toss, type Miss, type Sample, type Shot } from './baublePong'
import { flightTime, PongScene, type Flight } from './baublePongScene'
import { pongView } from './baublePongView'
import { sfx, stageSfx } from './sfx'
import { pixelRatio, StageLoop } from './stageLoop'

const props = defineProps<SkillGameProps>()
const emit = defineEmits<SkillGameEmits>()
const root = ref<HTMLElement>()
const camera = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
const game = shallowRef(startGame(props.seed))
const done = computed(() => !game.value.mugs.length || game.value.attempts.length >= props.attempts)
const view = shallowRef(pongView(375, 607))
/** A throw is on its way and may still score. */
const playing = ref(false)
const message = ref('Wisch nach oben und triff die Tassen!')
/** Result of the last throw for screen readers. */
const spoken = ref('')

const MISS: Record<Miss, string> = { near: 'Knapp!', short: 'Zu kurz!', long: 'Zu weit!', side: 'Daneben!' }

let scene: PongScene | undefined
let observer: ResizeObserver | undefined
let motion: MediaQueryList | undefined
let clock = 0
let pointer: number | undefined
let samples: Sample[] = []
/** Throws on screen: the one that counts, and possibly the last miss still rolling away. */
let live: (Flight & { heard: number; settled: boolean; landed: boolean })[] = []

/** Replay without its flight: silent. */
let skipping = false
const still = () => props.instant || skipping || motion?.matches === true
const play: typeof sfx = (...cue) => (skipping ? undefined : props.spectator ? stageSfx(...cue) : sfx(...cue))
const loop = new StageLoop({ watch: !!props.spectator, draw: tick, still, busy: () => live.length > 0, fail: () => emit('fail') })
/** Gesture speed on a phone scale: larger devices invite larger gestures. */
const reach = () => Math.min(1.35, (root.value?.clientHeight || 667) / 667)

onMounted(() => {
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change', wake)
  scene = new PongScene(canvas.value!)
  scene.hint = !props.spectator
  scene.start(game.value)
  observer = new ResizeObserver(([entry]) => {
    if (!entry) return
    const { width: w, height: h } = entry.contentRect
    if (!w || !h) return
    view.value = pongView(w, h)
    scene!.resize(view.value, w, h, pixelRatio(props.spectator))
    wake()
  })
  observer.observe(root.value!)
})
onUnmounted(() => {
  observer?.disconnect()
  motion?.removeEventListener('change', wake)
  loop.stop()
})

/** Draws now; keeps drawing while anything may move. */
function wake() {
  loop.kick()
}
function tick(time: number) {
  // Frame times can lie just before the moment an input was handled; time never runs backwards here.
  const now = (clock = Math.max(clock, time))
  advance(now)
  if (!scene) return
  scene.disabled = !!props.disabled
  scene.draw(now, still())
  if (camera.value) camera.value.style.transform = still() ? '' : `scale(${scene.kick(now).toFixed(4)})`
}

function reset() {
  pointer = undefined
  samples = []
  if (scene) scene.hand = { x: 0, y: 0, held: false, aim: 0, power: 0 }
}
watch(
  () => props.disabled,
  () => {
    reset()
    wake()
  },
)
watch(
  () => [props.seed, props.attempts] as const,
  ([seed]) => {
    reset()
    live = []
    game.value = startGame(seed)
    playing.value = false
    scene?.start(game.value)
    wake()
  },
)

function begin(e: PointerEvent) {
  if (props.disabled || playing.value || done.value || pointer !== undefined || e.button !== 0) return
  try {
    root.value!.setPointerCapture(e.pointerId)
  } catch {
    /* already lifted: the gesture simply ends */
  }
  pointer = e.pointerId
  samples = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }]
  follow()
}
function move(e: PointerEvent) {
  if (e.pointerId !== pointer) return
  samples.push({ x: e.clientX, y: e.clientY, t: e.timeStamp })
  // The first sample stays: it anchors the ball to the finger.
  if (samples.length > 60) samples.splice(1, 20)
  follow()
}
/** The ball gives way to the finger; the arrow shows the direction and strength of the movement so far. */
function follow() {
  if (!scene) return
  const first = samples[0]!
  const last = samples.at(-1)!
  const u = view.value.unit
  const soft = (v: number, max: number) => max * Math.tanh((v * 0.45) / u / max)
  const v = flick(samples)
  const dx = last.x - first.x
  const up = first.y - last.y
  scene.hand = {
    x: soft(dx, 46),
    y: soft(-up, 52),
    held: true,
    aim: up > 8 ? (Math.atan2(v ? v.right : dx, v ? v.up : up) * 180) / Math.PI : 0,
    power: v ? range(Math.hypot(v.right, v.up) / reach()) / 8 : 0,
  }
  if (still()) wake()
}
function cancel(e: PointerEvent) {
  if (e.pointerId !== pointer) return
  reset()
  if (still()) wake()
}
function release(e: PointerEvent) {
  if (e.pointerId !== pointer) return
  move(e)
  const v = flick(samples)
  const pulled = Math.hypot(samples.at(-1)!.x - samples[0]!.x, samples.at(-1)!.y - samples[0]!.y)
  const from = scene ? { x: scene.hand.x, y: scene.hand.y } : { x: 0, y: 0 }
  reset()
  if (!v) {
    if (pulled > 12) message.value = 'Mit Schwung nach oben wischen!'
    if (still()) wake()
    return
  }
  const input = [v.right / reach(), v.up / reach()] as const
  emit('shot', { attempt: game.value.attempts.length, step: 0, input: [...input] })
  throwBall(toss(game.value, ...input), from)
}

function replay(shot: SkillShot, instantly: boolean) {
  const seen = game.value.attempts
  // Throws nobody saw here were misses (see ShotBook), so the mugs still stand as they are.
  if (seen.length < shot.attempt) game.value = { ...game.value, attempts: [...seen, ...Array<number>(shot.attempt - seen.length).fill(0)] }
  skipping = instantly
  try {
    throwBall(toss(game.value, shot.input[0]!, shot.input[1]!), { x: 0, y: 0 })
  } finally {
    skipping = false
  }
  if (instantly) {
    scene!.flights = []
    wake()
  }
}
defineExpose<SkillReplay>({ replay })

function throwBall(shot: Shot, from: Flight['from']) {
  playing.value = true
  message.value = ''
  play('whoosh', 0.8)
  const flight = { shot, start: loop.now(), from, gold: streak(game.value.attempts) >= 2, heard: 0, settled: false, landed: false }
  live.push(flight)
  if (scene) {
    scene.flights.push(flight)
    scene.readyAt = null
  }
  wake()
}

/** Plays what is due by now: contacts with their sounds, then the result. */
function advance(now: number) {
  const quiet = still()
  for (const f of [...live]) {
    const { shot } = f
    const index = quiet ? Infinity : ((now - f.start) * HZ) / 1000
    const over = quiet || (now - f.start) / 1000 >= flightTime(f)
    for (let e = shot.events[f.heard]; !quiet && e && e.index <= index; e = shot.events[f.heard]) {
      f.heard++
      if (e.kind === 'snow') play('fall', 0.35)
      else play(e.kind === 'bounce' ? 'bounce' : 'clink', e.kind === 'body' ? 0.5 : 0.75)
      scene?.touch(e, shot, now)
    }
    if (!f.landed && index >= shot.resolved) {
      f.landed = true
      const row = streak(shot.next.attempts)
      if (shot.hit) {
        const late = quiet ? 0 : shot.rattle ? 0.36 : 0
        play('cup', 1, late)
        play(row >= 3 ? 'bullseye' : 'hit', 0.9, quiet ? 0 : late + 0.3)
        spoken.value = 'Treffer!'
      } else {
        play('miss', 0.8)
        spoken.value = MISS[shot.miss ?? 'side']
        if (!quiet) scene?.note(spoken.value, shot.path[shot.resolved]!, now)
      }
      if (quiet) message.value = shot.hit ? 'Treffer! +1' : spoken.value
    }
    // A miss frees the next ball at once while the old one still rolls away; a hit is enjoyed to the end.
    const last = shot.next.attempts.length >= props.attempts
    if (!f.settled && (over || (f.landed && !shot.hit && !last))) {
      f.settled = true
      settle(shot, now, quiet)
    }
    if (over) live = live.filter((o) => o !== f)
  }
}

function settle(shot: Shot, now: number, quiet: boolean) {
  game.value = shot.next
  playing.value = false
  scene?.update(shot.next)
  if (scene) {
    scene.readyAt = done.value ? null : now
    if (!quiet && streak(shot.next.attempts) >= 3) scene.cheer(now, shot.next.score === shot.next.attempts.length && done.value)
  }
  const progress = { score: shot.next.score, attempts: [...shot.next.attempts] }
  emit('progress', progress)
  if (done.value) emit('finish', { ...progress })
  emit('ready')
}
</script>

<template>
  <div
    ref="root"
    class="pong"
    role="application"
    aria-label="Kugel-Pong"
    :aria-disabled="disabled || done"
    data-testid="bauble-pong"
    :data-phase="done ? 'done' : playing ? 'flight' : 'aim'"
    :data-throw="game.attempts.length"
    @pointerdown="begin"
    @pointermove="move"
    @pointerup="release"
    @pointercancel="cancel"
    @lostpointercapture="cancel"
  >
    <div ref="camera" class="camera">
      <BaublePongBackdrop class="layer" :view="view" :wind="game.wind" />
      <canvas ref="canvas" class="layer" />
    </div>
    <p v-if="message && !done && !spectator" class="hint">{{ message }}</p>
    <p class="spoken" aria-live="polite">{{ spoken }}</p>
  </div>
</template>

<style scoped>
.pong {
  width: 100%;
  height: 100%;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  background: #0b2a3c;
}
.camera,
.layer {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}
.camera {
  transform-origin: 50% 40%;
  will-change: transform;
}
.layer {
  pointer-events: none;
}
.hint {
  position: absolute;
  left: 50%;
  bottom: 14px;
  margin: 0;
  padding: 0.6rem 1.1rem;
  transform: translateX(-50%);
  border: 1.5px solid #f9bd74;
  border-radius: 99px;
  background: #102c39;
  color: #fff2cd;
  font-size: clamp(0.95rem, 1.6vmax, 1.3rem);
  font-weight: 700;
  white-space: nowrap;
  pointer-events: none;
}
.spoken {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  overflow: hidden;
  clip-path: inset(50%);
}
</style>
