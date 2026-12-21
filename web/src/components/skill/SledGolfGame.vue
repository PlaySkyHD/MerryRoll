<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import type { SkillGameEmits, SkillGameProps } from './contract'
import { course, hz, maxPull, points, shoot, sledEvents, strokeCap, type Point } from './sledGolf'
import { sfx } from './sfx'

const props = defineProps<SkillGameProps>()
const emit = defineEmits<SkillGameEmits>()
const id = useId()
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
const board = ref<SVGSVGElement>()
const scores = ref<number[]>([])
const score = computed(() => scores.value.reduce((sum, n) => sum + n, 0))
const finished = computed(() => scores.value.length >= props.attempts)
const index = computed(() => Math.min(scores.value.length, props.attempts - 1))
const hole = computed(() => course(props.seed, index.value))
const strokes = ref(0)
const sled = ref(hole.value.start)
const angle = ref(0)
const moving = ref(false)
const result = ref<number | null>(null)
const drag = ref<Point>()
/** The last shot rushed over the cup (too fast to drop in). */
const overshot = ref(false)
const power = computed(() => Math.min(1, Math.hypot(drag.value?.x ?? 0, drag.value?.y ?? 0) / maxPull))
// Show only the first stretch of the predicted track: direction, not the whole route (keeps it a skill game).
const guide = computed(() => {
  if (!drag.value) return ''
  const { path } = shoot(hole.value, sled.value, drag.value)
  let distance = 0
  let line = ''
  let prev = sled.value
  for (const point of path) {
    distance += Math.hypot(point.x - prev.x, point.y - prev.y)
    if (distance > 60) break
    line += point.x + ',' + point.y + ' '
    prev = point
  }
  return line
})
let pointer: (Point & { id: number }) | undefined
let frame = 0

function resetHole() {
  sled.value = hole.value.start
  strokes.value = 0
  result.value = null
  overshot.value = false
  angle.value = 0
}

function cancel() {
  pointer = undefined
  drag.value = undefined
}

watch(() => props.disabled, cancel)
watch([() => props.seed, () => props.attempts], () => {
  cancelAnimationFrame(frame)
  cancel()
  scores.value = []
  moving.value = false
  resetHole()
})
onBeforeUnmount(() => cancelAnimationFrame(frame))

function down(e: PointerEvent) {
  if (props.disabled || finished.value || moving.value || pointer || e.button !== 0) return
  const svg = board.value!
  svg.setPointerCapture(e.pointerId)
  pointer = { x: e.clientX, y: e.clientY, id: e.pointerId }
}

function aim(e: PointerEvent) {
  if (pointer?.id !== e.pointerId) return
  const scale = board.value!.getScreenCTM()!.a
  const x = (e.clientX - pointer.x) / scale
  const y = (e.clientY - pointer.y) / scale
  drag.value = Math.hypot(x, y) >= 5 ? { x, y } : undefined
  if (drag.value) angle.value = Math.atan2(-x, y) * 180 / Math.PI
}

function settle(earned: number | null) {
  moving.value = false
  if (earned === null) return
  scores.value = [...scores.value, earned]
  const progress = { score: score.value, attempts: [...scores.value] }
  emit('progress', progress)
  if (finished.value) emit('finish', progress)
  else resetHole()
}

function release(e: PointerEvent) {
  if (pointer?.id !== e.pointerId) return
  aim(e)
  const pull = drag.value
  cancel()
  if (!pull || props.disabled) return

  const shot = shoot(hole.value, sled.value, pull)
  overshot.value = false
  const earned = points(++strokes.value, shot.holed)
  moving.value = true
  sfx('sled', 0.4 + 0.6 * Math.min(1, Math.hypot(pull.x, pull.y) / maxPull))
  const thuds = sledEvents(shot.path)
  let heard = 0
  let ended = false
  const start = performance.now()
  const duration = (shot.path.length - 1) * 1000 / hz

  function play(now: number) {
    const skip = props.instant || reduced.matches
    const elapsed = skip ? Infinity : Math.max(0, now - start)
    const i = Math.min(shot.path.length - 1, Math.floor(elapsed * hz / 1000))
    if (!skip) {
      for (const t of thuds) if (t.index >= heard && t.index <= i) sfx('thud', t.gain)
      heard = i + 1
    }
    if (!ended && elapsed >= duration) {
      ended = true
      if (shot.holed) sfx('holeIn')
      else if (earned === 0) sfx('miss')
    }
    const pos = shot.path[i]!
    const prev = shot.path[i - 1]
    if (prev) angle.value = Math.atan2(pos.x - prev.x, prev.y - pos.y) * 180 / Math.PI
    sled.value = pos
    if (elapsed >= duration) {
      result.value = earned
      overshot.value = shot.overshot
      if (earned === null || elapsed >= duration + 800) {
        settle(earned)
        return
      }
    }
    frame = requestAnimationFrame(play)
  }
  play(start)
}
</script>

<template>
  <section class="golf">
    <svg class="scenery" aria-hidden="true" width="100%" height="100%">
      <defs>
        <pattern :id="id+'stars'" width="170" height="156" patternUnits="userSpaceOnUse">
          <g fill="#e1fcff">
            <circle cx="18" cy="33" r="1.6"/><circle cx="122" cy="124" r="1.2"/>
            <circle cx="60" cy="99" r="2"/><circle cx="89" cy="52" r="1"/>
            <path d="M139 12l1.6 6 5 1-5 1.5-1.6 6-1.5-6-5-1.5 5-1z" fill="#ffdf92"/>
          </g>
        </pattern>
        <path :id="id+'pine'" d="M0 0L-34 80 -21 76 -51 134 -34 129 -69 201H69L34 129 51 134 21 76 34 80Z"/>
        <pattern :id="id+'forest'" width="290" height="310" patternUnits="userSpaceOnUse">
          <g fill="#18455a">
            <use :href="'#'+id+'pine'" transform="translate(88 25) scale(1.5)"/>
            <use :href="'#'+id+'pine'" transform="translate(210 90) scale(1.2)"/>
          </g>
          <g fill="#0b293e">
            <use :href="'#'+id+'pine'" x="59" y="130"/>
            <use :href="'#'+id+'pine'" x="150" y="177"/>
            <use :href="'#'+id+'pine'" x="225" y="110"/>
          </g>
        </pattern>
      </defs>
      <rect width="100%" y="82" height="100%" :fill="'url(#'+id+'stars)'" opacity=".55"/>
      <svg y="100%" overflow="visible">
        <rect y="-310" width="100%" height="310" :fill="'url(#'+id+'forest)'" />
      </svg>
    </svg>
    <div class="game">
      <header>
        <div class="title">
          <strong>Rodel-Golf</strong>
          <span class="score"><b>★</b> {{ score }} Pkt.</span>
        </div>
        <div class="stats" aria-live="polite">
          <span>Loch {{ index + 1 }}/{{ attempts }} · {{ hole.name }}</span>
          <span>Schläge {{ strokes }}/{{ strokeCap }}</span>
        </div>
      </header>
      <svg ref="board" class="board" viewBox="-12 -12 344 464"
        aria-label="Rodelbahn mit roter Zielfahne"
        @pointerdown="down" @pointermove="aim" @pointerup="release"
        @pointercancel="cancel" @lostpointercapture="cancel">
        <defs>
          <radialGradient :id="id+'snow'">
            <stop stop-color="#fcffff"/><stop offset=".84" stop-color="#e4f6ff"/>
            <stop offset="1" stop-color="#c1e1f3"/>
          </radialGradient>
          <pattern :id="id+'flakes'" width="79" height="61" patternUnits="userSpaceOnUse">
            <path stroke="#a2cde1" d="M14 7h8m-6-3 4 6m0-6-4 6"/>
            <circle cx="52" cy="25" r="2" fill="#fff"/><circle cx="24" cy="39" r="1" fill="#83b5d1"/>
            <path stroke="#fff" stroke-width="2" d="M55 51l6-3m-2 6 5-3"/>
          </pattern>
          <pattern :id="id+'stripe'" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="22" height="22" fill="#fff9e6"/><rect width="11" height="22" fill="#e5494c"/>
          </pattern>
          <g :id="id+'fir'">
            <ellipse cy="9" rx="26" ry="19" fill="#85b5cf" opacity=".45"/>
            <rect y="11" x="-4" width="8" height="15" rx="2" fill="#81472e"/>
            <path d="M0-23Q-10-2-26 13Q0 31 26 13Q10-2 0-23" fill="#075464"/>
            <path d="M0-28L-22 1Q0 18 22 1Z" fill="#128275"/>
            <path d="M0-34Q-9-16-16-11Q0 0 16-11Z" fill="#169989"/>
            <path fill="#fff" d="M0-35L-11-17Q-6-13-3-18Q3-12 5-17L11-16Z
              M-13-9L-22 1Q-14 7-10 3Q-3 10 1 4Q11 10 22 1L16-6Q5 3-13-9
              M-20 6L-26 13Q-18 20-12 15Q-3 24 5 17Q18 20 26 13L21 7Q5 19-20 6"/>
            <circle cx="-10" cy="10" r="2.8" fill="#ff4f45"/><circle cx="9" cy="-4" r="2.7" fill="#ffcc47"/>
            <circle cx="12" cy="12" r="2.4" fill="#ffcd53"/>
          </g>
          <g :id="id+'snowman'">
            <ellipse cy="13" rx="23" ry="13" fill="#85b5cf" opacity=".45"/>
            <path d="M-11 7L-26-5m4 3v-8M11 7L26-5m-4 3v-8" stroke="#85482c" stroke-width="3" stroke-linecap="round"/>
            <circle cy="6" r="17" fill="#fff" stroke="#8abbd2" stroke-width="2"/>
            <circle cy="-11" r="13" fill="#fff" stroke="#8abbd2" stroke-width="1.5"/>
            <path d="M-13-5Q-4 2 14-5L15 1 10 2 14 14 7 16 4 3Q-6 4-15 0Z" fill="#db303a"/>
            <g fill="#17344a">
              <circle cx="-5" cy="-12" r="1.6"/><circle cx="4" cy="-12" r="1.6"/>
              <circle cy="8" r="2"/><circle cy="15" r="2"/>
              <path d="M-15-17V-21H-10V-33H10V-21H15V-17Z"/>
            </g>
            <path d="M-10-23H10" stroke="#e63942" stroke-width="4"/>
            <path d="M-2-11L10-8-2-6Z" fill="#ff8b21"/>
          </g>
        </defs>
        <rect x="-10" y="-10" width="340" height="460" rx="29" :fill="'url(#'+id+'stripe)'" stroke="#ffdb8d" stroke-width="2"/>
        <rect width="320" height="440" rx="20" :fill="'url(#'+id+'snow)'" stroke="#56859e" stroke-width="3"/>
        <rect width="320" height="440" rx="20" :fill="'url(#'+id+'flakes)'" opacity=".42"/>
        <g :transform="'translate('+hole.ice.x+' '+hole.ice.y+') scale('+hole.ice.r/50+')'">
          <circle r="50" fill="#82deef" stroke="#55c2de" stroke-width="2"/>
          <path d="M-44 12L9-44Q19-42 26-38L-37 27ZM-32 33L33-33 37-28-27 37ZM1 43L43-2Q42 39 1 43" fill="#bff7ff"/>
          <path d="M-45 0A45 45 0 0 1-4-45M15 42Q37 34 43 14M18-7v18M9 2h18" stroke="white" fill="none" stroke-width="3" stroke-linecap="round"/>
        </g>
        <g :transform="'translate('+hole.drift.x+' '+hole.drift.y+') scale('+hole.drift.r/38+')'">
          <circle r="37" fill="#bed9ee" stroke="#96bedc" stroke-dasharray="3 4" stroke-width="2"/>
          <path d="M-32 7Q-41-14-20-18Q-9-40 11-27Q29-29 30-7Q43 10 24 19Q20 38-1 29Q-26 37-32 7" fill="#fff"/>
          <path d="M-31 6Q-19 0-15 14Q-2 2 9 10Q-3 7-12 23ZM-10-11Q3-25 16-9Q3-18-10-11" fill="#cbe4f3"/>
        </g>
        <g v-for="w in hole.walls" :key="w.x" :transform="'translate('+w.x+' '+w.y+')'">
          <rect y="4" :width="w.width" :height="w.height" rx="6" fill="#84adca" opacity=".55"/>
          <rect :width="w.width" :height="w.height" rx="5" fill="#914729" stroke="#723820" stroke-width="1.5"/>
          <rect y="2" :width="w.width" height="9" rx="4" fill="#d98748"/>
          <rect y="-1" :width="w.width" height="6" rx="3" fill="white"/>
          <path v-for="n in 2" :key="n" :d="'M'+(n===1?10:w.width-10)+' 0v16'" stroke="#405064" stroke-width="5"/>
        </g>
        <use v-for="o in hole.obstacles" :key="o.x" :href="'#'+id+o.kind"
          :transform="'translate('+o.x+' '+o.y+') scale('+o.r/(o.kind==='fir'?25:21)+')'"/>
        <g :transform="'translate('+hole.goal.x+' '+hole.goal.y+')'">
          <circle r="25" fill="#fff2ae" stroke="#f8b334" stroke-dasharray="4 4" stroke-width="2"/>
          <ellipse rx="20" ry="15" fill="#fff"/>
          <ellipse rx="18" ry="12" fill="#18384f" stroke="#eb982f" stroke-width="2"/>
          <path d="M0 1V-45" stroke="#773c24" stroke-width="3" stroke-linecap="round"/>
          <path d="M1-43Q13-47 29-34L1-22Z" fill="#ee3343" stroke="#b91b36" stroke-linejoin="round"/>
          <path d="M11-40l1.4 4 4 .3-3.2 2.5 1 4-3.2-2.4-3.4 2.4 1-4-3-2.5 4-.3Z" fill="#fff6b8"/>
          <circle cy="-46" r="3" fill="#ffbd37"/>
        </g>
        <polyline v-if="drag" :points="guide" stroke="#08697a" stroke-linecap="round"
          stroke-width="4" stroke-dasharray="1 9" fill="none"/>
        <g :transform="'translate('+sled.x+' '+sled.y+')'">
          <circle v-if="!moving && !finished" r="21" fill="none" stroke="#168997" stroke-width="1.8" stroke-dasharray="3 4"/>
          <circle v-if="drag" r="24" stroke="#fff" stroke-width="5" fill="none"/>
          <circle v-if="drag" r="24" fill="none" stroke="#e94b32" stroke-width="4" pathLength="100" :stroke-dasharray="power*100+' 100'" transform="rotate(-90)"/>
          <g :transform="'rotate('+angle+')'">
            <path v-if="drag" d="M-5-27L0-33 5-27" stroke="#08697a" stroke-linecap="round" fill="none" stroke-width="3"/>
            <rect x="-13" y="-10" width="26" height="28" rx="8" fill="#668ba0" opacity=".38"/>
            <path d="M-11 14V-11Q-11-18-6-16M11 14V-11Q11-18 6-16" stroke="#6b3325" stroke-width="4" fill="none" stroke-linecap="round"/>
            <path d="M-12-8H12M-12 9H12" stroke="#ffb02d" stroke-width="4"/>
            <rect x="-8" y="-13" width="16" height="27" rx="4" fill="#e92335" stroke="#9e2335" stroke-width="1.6"/>
            <path d="M-4-10V10M4-10V10" stroke="#ff7951" stroke-width="2" stroke-linecap="round"/>
            <path d="M-7 0H7M0-4V4" stroke="#ffdd70" stroke-width="3"/>
          </g>
        </g>
      </svg>
      <footer aria-live="polite">
        <strong v-if="result !== null">{{ result ? 'Volltreffer! +' + result : 'Knapp vorbei! +0' }}</strong>
        <strong v-else-if="overshot && !moving" data-testid="sled-golf-overshot">Zu schnell – drübergerauscht!</strong>
        <strong v-else>{{ moving ? 'Auf die Kufen!' : 'Zieh zurück und lass los!' }}</strong>
        <small v-if="finished">Geschafft · {{ score }} Punkte</small>
        <small v-else>Sanft ins Loch – zu schnell rauscht drüber · Eis gleitet, Tiefschnee bremst</small>
      </footer>
    </div>
  </section>
</template>

<style scoped>
.golf {
  width: 100%; height: 100%; position: relative; overflow: hidden;
  container-type: size; touch-action: none; user-select: none; -webkit-user-select: none;
  background: radial-gradient(ellipse at 50% 80%, #327b89, #123550 65%, #0b2138);
  color: #fffaf0; font-family: system-ui, sans-serif;
}
.scenery { position: absolute; inset: 0; pointer-events: none; }
.game {
  position: relative; height: 100%; max-width: min(96cqw, 61cqh); margin: auto;
  display: grid; grid-template-rows: auto minmax(0, 1fr) auto;
}
header, footer { padding: min(1.8cqh, 16px) 2%; }
.title, .stats { display: flex; align-items: center; justify-content: space-between; }
.title strong { font: bold italic min(8.5cqw, 5cqh) Georgia, serif; letter-spacing: -.04em; }
.score {
  border-radius: 40px; padding: .18em .7em; color: #ffe6a3; border: 1px solid #e8bb67;
  font-size: min(4.5cqw, 2.7cqh); font-weight: 800; background: #0c253e;
}
.score b { color: #ffc446; }
.stats { margin-top: 1cqh; font-size: min(3.9cqw, 2.3cqh); font-weight: 650; color: #c0ebf2; }
.board { width: 100%; height: 100%; touch-action: none; cursor: grab; }
.board:active { cursor: grabbing; }
footer { text-align: center; }
footer strong { font-size: min(5cqw, 3cqh); color: #ffe4a0; }
small { display: block; margin-top: .5cqh; font-size: min(3.5cqw, 2cqh); color: #cfedf8; }
</style>
