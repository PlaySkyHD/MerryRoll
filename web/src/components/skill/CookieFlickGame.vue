<script setup lang="ts">
import { computed, onUnmounted, ref, shallowRef, useId, watch } from 'vue'
import { mulberry32, type SkillGameEmits, type SkillGameProps } from './contract'
import {
  cookieEvents, flick, fps, radius, score, simulate, sugarSpill, width, zones,
  type Cookie, type Sample,
} from './cookieFlick'
import { sfx } from './sfx'

const props = defineProps<SkillGameProps>()
const emit = defineEmits<SkillGameEmits>()
const id = useId()
const board = ref<SVGSVGElement>()
const cookies = shallowRef<Cookie[]>([])
const result = shallowRef(score([]))
const remaining = computed(() => props.attempts - result.value.attempts.length)
const spill = computed(() => sugarSpill(props.seed))
const moving = ref(false)
const pointer = ref<number>()
const samples = shallowRef<Sample[]>([])
let frame = 0

// A very short flick can block the centre of the baseline.
const launch = computed(() => {
  const x = [200, 125, 275, 50, 350].find(x =>
    cookies.value.every(c => Math.hypot(c.x - x, c.y - 478) >= 2 * radius),
  )
  return { x: x ?? width / 2, y: 478 }
})

function cancel() {
  pointer.value = undefined
  samples.value = []
}

function reset() {
  cancelAnimationFrame(frame)
  cancel()
  moving.value = false
  cookies.value = []
  result.value = score([])
}

watch(() => [props.seed, props.attempts], reset)
watch(() => props.disabled, cancel)
onUnmounted(() => cancelAnimationFrame(frame))

function sample(event: PointerEvent): Sample {
  const point = new DOMPoint(event.clientX, event.clientY)
    .matrixTransform(board.value!.getScreenCTM()!.inverse())
  return { x: point.x, y: point.y, t: event.timeStamp }
}

function start(event: PointerEvent) {
  if (props.disabled || moving.value || remaining.value <= 0 ||
      pointer.value !== undefined || event.button !== 0) return
  const p = sample(event)
  if (Math.hypot(p.x - launch.value.x, p.y - launch.value.y) > 58) return
  board.value!.setPointerCapture(event.pointerId)
  pointer.value = event.pointerId
  samples.value = [p]
}

function drag(event: PointerEvent) {
  if (event.pointerId !== pointer.value) return
  const p = sample(event)
  const recent = samples.value
  while (recent.length > 1 && recent[1]!.t <= p.t - 80) recent.shift()
  samples.value = [...recent, p]
}

function release(event: PointerEvent) {
  if (pointer.value !== event.pointerId) return
  const velocity = flick([...samples.value, sample(event)])
  cancel()
  if (!velocity || props.disabled) return

  const frames = simulate([...cookies.value, { ...launch.value, ...velocity }], props.seed)
  moving.value = true
  sfx('slide')
  const events = cookieEvents(frames)
  let heard = 0
  const started = performance.now()
  const instant = props.instant || matchMedia('(prefers-reduced-motion: reduce)').matches
  function play(now: number) {
    const index = Math.max(0, Math.floor((now - started) * fps / 1000))
    if (!instant) {
      for (const ev of events) if (ev.frame >= heard && ev.frame <= index) sfx(ev.kind, ev.gain)
      heard = index + 1
    }
    if (!instant && index < frames.length - 1) {
      cookies.value = frames[index]!
      frame = requestAnimationFrame(play)
      return
    }
    cookies.value = frames.at(-1)!
    moving.value = false
    const progress = score(cookies.value)
    if (progress.score > result.value.score) sfx('hit', 0.7)
    result.value = progress
    emit('progress', progress)
    if (!remaining.value) emit('finish', progress)
  }
  play(started)
}

const random = mulberry32(2026)
const crystals = Array.from({ length: 155 }, () => {
  const angle = random() * Math.PI * 2
  const r = Math.sqrt(random()) * 48
  return { x: r * Math.cos(angle), y: r * Math.sin(angle), size: 0.6 + random() * 1.8 }
})
const bands = zones.map((zone, i) => {
  const top = zones[i - 1]?.end ?? 0
  return { ...zone, top, height: zone.end - top, color: ['#b52e35', '#116554', '#a94b22', '#95562d'][i] }
})
const aim = computed(() => {
  const first = samples.value[0]
  const last = samples.value.at(-1)
  if (!first || !last) return 0
  return Math.atan2(last.x - first.x, Math.max(1, first.y - last.y)) * 180 / Math.PI
})
</script>

<template>
  <section class="flick" :aria-disabled="disabled">
    <svg v-for="corner in [0,1]" :key="corner" class="sprig" :class="{ opposite: corner }"
      viewBox="0 0 230 310" aria-hidden="true">
      <path d="M142 0V168" stroke="#d4ab60" stroke-width="2"/>
      <rect x="131" y="156" width="22" height="14" rx="4" fill="#efb95b"/>
      <circle cx="142" cy="210" r="46" fill="#92202a"/>
      <circle cx="138" cy="203" r="41" fill="#c63736"/>
      <ellipse cx="123" cy="182" rx="12" ry="6" transform="rotate(-32 123 182)" fill="#ffb58a" opacity=".65"/>
      <g transform="translate(142 210)" stroke="#ffda89" stroke-width="3" stroke-linecap="round">
        <path v-for="n in 8" :key="n" :transform="`rotate(${45*n})`" d="M0 0V-26M-6 -20L0 -14L6 -20" fill="none"/>
      </g>
      <g v-for="(angle,i) in [10,38,69]" :key="i" :transform="`translate(-8 -4) rotate(${angle})`">
        <path d="M0 0H190" stroke="#75522a" stroke-width="6"/>
        <g v-for="n in 14" :key="n" :transform="`translate(${12*n} 0) scale(${1.4-n*.047})`">
          <path d="M0 0Q15 -30 42 -35Q27 -10 0 0M0 0Q22 6 36 32Q12 25 0 0" :fill="n%2 ? '#237150' : '#328462'"/>
          <path d="M0 0L32 -24M0 0L30 25" stroke="#70a56a" stroke-width="2"/>
        </g>
      </g>
      <path d="M64 221l3 13 10 3-10 3-3 13-3-13-10-3 10-3ZM200 108l3 13 10 3-10 3-3 13-3-13-10-3 10-3Z" fill="#ffd986"/>
    </svg>
    <header aria-live="polite">
      <span><b>{{ remaining }}</b> übrig</span>
      <svg viewBox="0 0 70 28" aria-hidden="true">
        <path d="M1 22Q20 11 34 14Q50 11 69 22" fill="none" stroke="#e9bd73" stroke-width="2"/>
        <g v-for="side in [-1,1]" :key="side" :transform="`translate(35 14) scale(${side} 1)`" fill="#85ba85">
          <path d="M1 0Q15 -16 22 -9Q17 -2 1 0M5 0Q19 0 24 11Q12 11 5 0M17 1Q25 -7 33 -3Q28 3 17 1"/>
        </g>
        <circle v-for="i in 3" :key="i" :cx="25 + 5*i" :cy="i===2 ? 10 : 18" r="5" fill="#e54540" stroke="#801e2a"/>
      </svg>
      <span><b>{{ result.score }}</b> {{ result.score === 1 ? 'Punkt' : 'Punkte' }}</span>
    </header>
    <svg ref="board" class="board" viewBox="-16 -18 432 578"
      aria-label="Plätzchen-Schnippen. Die Mitte zählt. Über die Kante gibt es null Punkte."
      @pointerdown.prevent="start" @pointermove="drag" @pointerup="release"
      @lostpointercapture="pointer === $event.pointerId && cancel()"
      @pointercancel="pointer === $event.pointerId && cancel()">
      <defs>
        <linearGradient :id="id+'wood'" x2="1" y2="0">
          <stop stop-color="#df924c"/><stop offset=".46" stop-color="#f8c37a"/><stop offset="1" stop-color="#e7a056"/>
        </linearGradient>
        <pattern :id="id+'grain'" width="80" height="270" patternUnits="userSpaceOnUse">
          <path d="M1 0V270M14 0C14 54 7 125 15 180S14 230 14 270M61 0Q72 120 62 171T61 270M44 0C44 90 23 84 32 136S44 205 44 270"
            fill="none" stroke="#81390f" stroke-opacity=".13" stroke-width="1.6"/>
          <path d="M3 0V270M50 0Q36 93 47 135T50 270" stroke="#fff1b6" stroke-opacity=".32" stroke-width="2" fill="none"/>
          <ellipse cx="22" cy="111" rx="4" ry="15" fill="none" stroke="#a4441e" opacity=".14" stroke-width="2"/>
        </pattern>
        <pattern :id="id+'candy'" width="22" height="10" patternUnits="userSpaceOnUse">
          <rect width="22" height="10" fill="#fff3cd"/>
          <path d="M0 10L8 0H19L11 10" fill="#ce3036"/>
        </pattern>
        <radialGradient :id="id+'baked'" cx=".4" cy=".36" r=".65">
          <stop stop-color="#e69848"/><stop offset=".72" stop-color="#be5e22"/><stop offset="1" stop-color="#7c3010"/>
        </radialGradient>
        <radialGradient :id="id+'powder'">
          <stop stop-color="white" stop-opacity=".85"/><stop offset="1" stop-color="#fffcef" stop-opacity="0"/>
        </radialGradient>
        <path :id="id+'star'" d="M0 -9L2 -2L8 0L2 2L0 9L-2 2L-8 0L-2 -2Z"/>
        <g :id="id+'cookie'">
          <circle cy="6" r="31" fill="#55240f" opacity=".25"/>
          <circle cy="3" r="30" fill="#773210" stroke="#50200f" stroke-width="1.6"/>
          <circle r="30" :fill="`url(#${id}baked)`" stroke="#f8bd68" stroke-width="1.6"/>
          <circle r="24" fill="none" stroke="#fff3cb" stroke-dasharray="1 6.54" stroke-linecap="round" stroke-width="3.6"/>
          <g v-for="i in 6" :key="i" :transform="`rotate(${i * 60})`">
            <path d="M0 0V-18M-5 -14L0 -9L5 -14" fill="none" stroke="#fff8db" stroke-linecap="round" stroke-width="3.2"/>
            <circle cx="9" cy="-15" r="1.8" fill="#fabc47"/>
          </g>
          <circle r="5" fill="#b51d26" stroke="#fff4cc" stroke-width="1.6"/>
          <circle cx="-1" cy="-2" r="1.5" fill="#ffb5a2"/>
        </g>
      </defs>

      <rect x="-10" y="-8" width="420" height="564" rx="16" fill="#542412"/>
      <rect x="-9" y="-10" width="418" height="558" rx="14" fill="#a14a22" stroke="#ffcd84" stroke-width="3"/>
      <rect width="400" height="540" rx="7" :fill="`url(#${id}wood)`"/>
      <rect width="400" height="540" rx="7" :fill="`url(#${id}grain)`"/>
      <g v-for="band in bands" :key="band.points" :transform="`translate(0 ${band.top})`">
        <rect width="400" :height="band.height" :fill="band.color" :opacity="band.points >= 3 ? .95 : band.points === 2 ? .54 : .2"/>
        <path :d="`M0 ${band.height}H400`" stroke="#fff2c4" stroke-width="2.5" stroke-dasharray="9 6"/>
        <g v-for="x in [34,366]" :key="x" :transform="`translate(${x} ${band.height/2})`">
          <circle r="22" fill="#fff1c9" stroke="#773712" stroke-opacity=".3" stroke-width="2"/>
          <circle r="18.5" fill="none" :stroke="band.color" stroke-width="1.4"/>
          <text y="10" text-anchor="middle" :fill="band.color" font-size="29" font-weight="900">{{ band.points }}</text>
        </g>
      </g>
      <rect y="-9" width="400" height="10" rx="4" :fill="`url(#${id}candy)`"/>
      <g fill="#ffda80">
        <use v-for="(x,i) in [115,157,200,243,285]" :key="x" :href="'#'+id+'star'"
          :transform="`translate(${x} 32) scale(${[.6,1,1.55,1,.6][i]})`"/>
      </g>
      <g :transform="`translate(${spill.x} ${spill.y})`">
        <circle :r="spill.radius" :fill="`url(#${id}powder)`"/>
        <circle v-for="(p,i) in crystals" :key="i" :cx="p.x" :cy="p.y" :r="p.size" fill="#fffdf2" opacity=".8"/>
        <use v-for="i in 3" :key="i" :href="'#'+id+'star'" :transform="`rotate(${i*120}) translate(24 0)`" fill="white"/>
      </g>
      <path d="M14 478H386" stroke="#94461d" opacity=".55" stroke-dasharray="5 6" stroke-width="2"/>
      <g v-for="(c,i) in cookies" :key="i" :opacity="1 - (c.fall ?? 0)"
        :transform="`translate(${c.x} ${c.y - (c.fall ?? 0)*32}) scale(${1 - (c.fall ?? 0)*.85}) rotate(${(c.fall ?? 0)*160 + (478-c.y)*.25})`">
        <use :href="'#'+id+'cookie'"/>
      </g>
      <g v-if="remaining > 0 && !moving" :transform="`translate(${launch.x} ${launch.y})`">
        <circle r="41" fill="#fff2c9" fill-opacity=".4" stroke="#fff6d8" stroke-width="3"/>
        <path :transform="`rotate(${aim})`" d="M-11 -54L0 -64L11 -54M-11 -66L0 -76L11 -66"
          fill="none" stroke="#883817" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>
        <use :href="'#'+id+'cookie'" :transform="pointer !== undefined ? 'scale(1.12)' : ''"/>
      </g>
    </svg>
    <footer>
      {{ !remaining ? 'Alle Plätzchen gespielt!' : moving ? 'Die Mitte zählt!' : 'Schnipp das Plätzchen nach vorn!' }}
      <small v-if="remaining">Auf Zucker geht’s weiter · Über die Kante gibt’s 0</small>
    </footer>
  </section>
</template>

<style scoped>
.flick {
  position: relative;
  container-type: size;
  display: grid;
  grid-template-rows: 11% 1fr 10%;
  justify-items: center;
  width: 100%;
  height: 100%;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
  color: #fff2ce;
  font-family: ui-rounded, "Trebuchet MS", system-ui, sans-serif;
  font-weight: 750;
  background-color: #104737;
  background-image: radial-gradient(ellipse, transparent 40%, #001d1d85),
    repeating-linear-gradient(90deg, #001c2136 0 24px, transparent 24px 44px, #f8c25b22 44px 46px, transparent 46px 70px),
    repeating-linear-gradient(#001c2136 0 24px, transparent 24px 44px, #f8c25b22 44px 46px, transparent 46px 70px);
}
.sprig {
  position: absolute;
  top: 0;
  left: 0;
  width: min(25cqh, 50cqw - 38cqh);
  pointer-events: none;
}
.opposite {
  inset: auto 0 0 auto;
  transform: rotate(180deg);
}
@container (aspect-ratio < 1) {
  .sprig { display: none; }
}
footer {
  flex-direction: column;
  gap: .15em;
}
small {
  color: #ffda84;
  font-size: .73em;
  font-weight: 600;
}
header, footer {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: min(4.5cqw, 3cqh);
  text-shadow: 0 2px 3px #00261e;
}
header {
  width: min(92%, 73cqh);
  justify-content: space-between;
}
header svg { width: 18%; }
span {
  display: flex;
  align-items: center;
  gap: .45em;
  justify-content: center;
  width: 38%;
  padding: .18em 0;
  background: #092e29;
  border: 1.5px solid #d5a666;
  border-radius: 2em;
}
b {
  font-size: 1.45em;
  line-height: 1.2;
  color: #ffda84;
}
.board {
  min-height: 0;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: grab;
}
.board:active { cursor: grabbing; }
</style>
