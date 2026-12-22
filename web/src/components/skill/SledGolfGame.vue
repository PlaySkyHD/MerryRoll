<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { SkillGameEmits, SkillGameProps, SkillReplay, SkillShot } from './contract'
import { course, maxPull, points, shoot, strokeCap, type Point, type SledEvent } from './sledGolf'
import { SledScene } from './sledGolfScene'
import { toCourse } from './sledGolfView'
import { sfx, stageSfx } from './sfx'
import { pixelRatio, StageLoop } from './stageLoop'

const props = defineProps<SkillGameProps>()
const emit = defineEmits<SkillGameEmits>()
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
/** Replay without its flight: silent. */
let skipping = false
const still = () => props.instant || skipping || reduced.matches
const play: typeof sfx = (...cue) => (skipping ? undefined : props.spectator ? stageSfx(...cue) : sfx(...cue))
const root = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
const scores = ref<number[]>([])
const finished = computed(() => scores.value.length >= props.attempts)
/** Hole on the screen: stays during the cheering although its points already count. */
const index = ref(0)
const hole = computed(() => course(props.seed, index.value))
const strokes = ref(0)
const phase = ref<'aim' | 'moving' | 'result'>('aim')
const result = ref<number | null>(null)
/** The last shot rushed over the cup (too fast to drop in). */
const overshot = ref(false)
const intro = ref(true)
const pulling = ref(false)

const hint = computed(() => {
  if (phase.value === 'moving') return 'Auf die Kufen!'
  if (result.value !== null && (phase.value === 'result' || still())) {
    if (!result.value) return 'Leider kein Punkt – Kopf hoch!'
    const text = `${result.value} ${result.value === 1 ? 'Punkt' : 'Punkte'}!`
    return phase.value === 'result' && strokes.value === 1 ? `Mit einem Stoß – ${text}` : `Eingelocht – ${text}`
  }
  if (finished.value) return 'Geschafft!'
  if (overshot.value) return 'Zu schnell – drübergerauscht!'
  return pulling.value ? 'Loslassen zum Rodeln!' : 'Zieh zurück und lass los!'
})

let scene: SledScene | undefined
let observer: ResizeObserver | undefined
let pointer: (Point & { id: number }) | undefined
let pull: Point | null = null
let position = hole.value.start
let drawn = 0
let introTimer = 0
const loop = new StageLoop({ watch: !!props.spectator, draw, busy: () => !!scene?.playing, fail: () => emit('fail') })

function draw(now: number) {
  if (!scene || (still() && !scene.playing)) return
  // Nothing but twinkling: half the frames are plenty.
  if (!scene.busy && now - drawn < 30) return
  drawn = now
  scene.frame(now)
}

function openHole(i: number) {
  index.value = i
  strokes.value = 0
  overshot.value = false
  phase.value = 'aim'
  position = hole.value.start
  intro.value = true
  clearTimeout(introTimer)
  introTimer = window.setTimeout(() => (intro.value = false), 1900)
  scene?.setHole(hole.value)
  refresh()
}
/** Decides about the finger demo; without motion it also redraws the picture. */
function refresh() {
  if (!scene) return
  scene.demo = index.value === 0 && strokes.value === 0 && !props.disabled && !props.spectator
  if (still()) scene.draw(true)
}

onMounted(() => {
  scene = new SledScene(canvas.value!)
  observer = new ResizeObserver(([entry]) => {
    const { width, height } = entry!.contentRect
    if (!width || !height) return
    cancel()
    scene!.resize(width, height, pixelRatio(props.spectator))
    refresh()
    loop.wake()
  })
  observer.observe(root.value!)
  openHole(0)
  loop.wake()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  loop.stop()
  clearTimeout(introTimer)
  if (props.spectator) scene?.release()
  scene = undefined
})

function cancel() {
  pointer = undefined
  pull = null
  pulling.value = false
  scene?.setPull(null)
  refresh()
}
watch(() => props.disabled, cancel)
watch([() => props.seed, () => props.attempts], () => {
  cancel()
  scores.value = []
  result.value = null
  openHole(0)
})

function down(e: PointerEvent) {
  if (props.disabled || finished.value || phase.value !== 'aim' || pointer || e.button !== 0) return
  try {
    root.value!.setPointerCapture(e.pointerId)
  } catch {
    // Without capture the pull still works as long as the finger stays on the game.
  }
  pointer = { x: e.clientX, y: e.clientY, id: e.pointerId }
  intro.value = false
  result.value = null
}

function aim(e: PointerEvent) {
  if (pointer?.id !== e.pointerId || !scene) return
  const p = toCourse(scene.layout, e.clientX - pointer.x, e.clientY - pointer.y)
  pull = Math.hypot(p.x, p.y) >= 5 ? p : null
  pulling.value = !!pull
  scene.setPull(pull)
  if (still()) scene.draw(true)
}

function lost(e: PointerEvent) {
  if (pointer?.id === e.pointerId) cancel()
}

function knock(e: SledEvent) {
  if (e.kind === 'bell') play('clink', 0.5 + e.gain / 2)
  else if (e.kind === 'rim') play('clink', 0.35)
  else if (e.kind === 'snowman') play('bump', e.gain)
  else play('thud', e.gain)
  if (e.kind === 'fir') play('splat', 0.45 * e.gain, 0.12)
}

function release(e: PointerEvent) {
  if (pointer?.id !== e.pointerId || !scene) return
  aim(e)
  const shotPull = pull
  cancel()
  if (!shotPull || props.disabled) return
  emit('shot', { attempt: index.value, step: strokes.value, input: [shotPull.x, shotPull.y] })
  push(shotPull)
}

function replay(shot: SkillShot, instantly: boolean) {
  skipping = instantly
  try {
    loop.wake()
    if (index.value !== shot.attempt || strokes.value !== shot.step) openHole(shot.attempt)
    // Holes nobody saw here; their points are the server's business.
    scores.value = Array.from({ length: shot.attempt }, (_, i) => scores.value[i] ?? 0)
    push({ x: shot.input[0]!, y: shot.input[1]! })
  } finally {
    skipping = false
  }
}
defineExpose<SkillReplay>({ replay })

function push(shotPull: Point) {
  if (!scene) return
  intro.value = false
  result.value = null
  const shot = shoot(hole.value, position, shotPull)
  const earned = points(++strokes.value, shot.holed)
  overshot.value = false
  phase.value = 'moving'
  scene.demo = false
  play('sled', 0.4 + 0.6 * Math.min(1, Math.hypot(shotPull.x, shotPull.y) / maxPull))

  /** The points count as soon as the sled has dropped in or stopped for good. */
  const land = () => {
    position = shot.end
    overshot.value = shot.overshot
    if (shot.holed) play('holeIn')
    if (shot.holed && strokes.value === 1) play('bullseye', 0.8, still() ? 0 : 0.35)
    if (earned === 0) play('miss')
    if (earned === null) {
      phase.value = 'aim'
      emit('ready')
      return
    }
    phase.value = 'result'
    result.value = earned
    scores.value = [...scores.value, earned]
    if (!still()) scene?.label(earned ? `+${earned}` : '0 Punkte', shot.end, earned ? '#ffe08a' : '#eaf4fb', earned ? 40 : 24)
    emit('progress', { score: total(), attempts: [...scores.value] })
  }
  const done = () => {
    if (earned === null) return
    if (finished.value) emit('finish', { score: total(), attempts: [...scores.value] })
    else if (still()) openHole(index.value + 1)
    else return scene?.sweep(() => {
      openHole(index.value + 1)
      emit('ready')
    }, loop.now())
    emit('ready')
  }

  if (still()) {
    scene.settle(shot)
    land()
    done()
    refresh()
  } else scene.launch(shot, shotPull, earned !== null, { hit: knock, land, done }, loop.now())
}
const total = () => scores.value.reduce((sum, n) => sum + n, 0)
</script>

<template>
  <section
    ref="root"
    class="golf"
    :class="{ spectator }"
    role="application"
    aria-label="Rodelbahn mit roter Zielfahne"
    @pointerdown="down"
    @pointermove="aim"
    @pointerup="release"
    @pointercancel="lost"
    @lostpointercapture="lost"
  >
    <canvas ref="canvas" aria-hidden="true" />
    <div class="state">
      <span class="name">{{ hole.name }}</span>
      <span class="worth" :aria-label="`Stoß ${Math.min(strokes + 1, strokeCap)} von ${strokeCap}`">
        <small>Im Loch gibt’s</small>
        <b
          v-for="n in strokeCap"
          :key="n"
          :class="{ gone: phase === 'aim' ? n <= strokes : n < strokes, now: n === (phase === 'aim' ? strokes + 1 : strokes) }"
        >{{ strokeCap + 1 - n }}</b>
      </span>
    </div>
    <Transition name="sign">
      <div v-if="intro && !finished" :key="index" class="sign">
        <small>Bahn {{ index + 1 }}</small>
        <strong>{{ hole.name }}</strong>
        <span>{{ hole.tip }}</span>
      </div>
    </Transition>
    <footer v-if="!spectator" aria-live="polite">
      <strong :data-testid="overshot && phase === 'aim' && !pulling ? 'sled-golf-overshot' : undefined">{{ hint }}</strong>
      <small v-if="index === 0 && strokes === 0">Sanft ins Loch – zu schnell rauscht drüber</small>
    </footer>
  </section>
</template>

<style scoped>
.golf {
  width: 100%;
  height: 100%;
  overflow: hidden;
  container-type: size;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  cursor: grab;
  background: #123550;
  color: #fff6e0;
  font-family: system-ui, sans-serif;
}
.golf:active { cursor: grabbing; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.state, .sign, footer { position: absolute; pointer-events: none; }
.state {
  inset: clamp(6px, 1.3cqh, 14px) clamp(8px, 2cqw, 28px) auto;
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
}
.name, .worth {
  padding: .3em .8em; border-radius: 99px; border: 1px solid rgb(255 214 130 / .5);
  background: rgb(9 28 52 / .78); font-size: clamp(14px, 2.2cqh, 21px); font-weight: 700; white-space: nowrap;
}
.spectator .name, .spectator .worth { font-size: 17px; }
.name { color: #ffe3a0; font-family: Georgia, serif; }
.worth { display: flex; align-items: center; gap: .3em; padding-right: .4em; }
.worth small { font-size: .8em; margin-right: .2em; color: #cfe8f4; }
.worth b {
  display: grid; place-items: center; width: 1.55em; height: 1.55em; border-radius: 50%;
  background: rgb(255 255 255 / .13); color: #dcecf5; transition: transform .25s, background .25s;
}
.worth .now { background: #ffcc55; color: #4a1020; transform: scale(1.12); }
.worth .gone { opacity: .35; text-decoration: line-through; }
.sign {
  left: 50%; top: 40%; transform: translate(-50%, -50%);
  display: grid; justify-items: center; gap: .15em; padding: .8em 1.6em 1em;
  border-radius: 1.1em; border: 3px solid #e9b75c; outline: 3px solid #5d1226;
  background: linear-gradient(#a3203d, #6f1229); box-shadow: 0 10px 26px rgb(8 24 48 / .5);
  font-size: clamp(14px, 2.4cqh, 24px); text-align: center; white-space: nowrap;
}
.sign small { color: #ffdc8f; font-weight: 700; }
.sign strong { font: bold 1.75em Georgia, serif; }
.sign span { color: #ffeccb; }
.sign-enter-active { transition: transform .32s cubic-bezier(.2, 1.5, .5, 1), opacity .2s; }
.sign-leave-active { transition: transform .22s ease-in, opacity .22s; }
.sign-enter-from { opacity: 0; transform: translate(-50%, -80%) scale(.8); }
.sign-leave-to { opacity: 0; transform: translate(-50%, -70%) scale(.94); }
footer {
  bottom: clamp(5px, 1.2cqh, 14px); left: 50%; transform: translateX(-50%); max-width: 94%;
  display: grid; justify-items: center; padding: .3em 1.1em .4em; border-radius: 1.2em;
  background: rgb(9 28 52 / .8); font-size: clamp(16px, 2.5cqh, 25px); text-align: center; white-space: nowrap;
}
footer strong { color: #ffe3a0; }
footer small { font-size: .78em; color: #d8eef8; }
@media (prefers-reduced-motion: reduce) {
  .sign-enter-active, .sign-leave-active, .worth b { transition: none; }
}
</style>
