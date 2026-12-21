<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useId, watch } from 'vue'
import type { SkillGameProps, SkillGameEmits } from './contract'
import { HZ, RIM, RADIUS, startGame, toss } from './baublePong'
import { sfx } from './sfx'

const props = defineProps<SkillGameProps>()
const emit = defineEmits<SkillGameEmits>()
const board = ref<SVGSVGElement>()
const id = useId()
const paint = (name: string) => `url(#${id}-${name})`
const game = shallowRef(startGame(props.seed))
const done = computed(() => !game.value.mugs.length || game.value.attempts.length >= props.attempts)
const wind = computed(() => game.value.wind)
const width = ref(375)
const height = ref(667)
const center = computed(() => width.value / 2)
const stretch = computed(() => Math.min(1.32, width.value / 375))
const scale = (z: number) => (89 * stretch.value) / (1 + z * 0.135)
const ground = (z: number) => height.value * (0.8 - (1.405 * z) / (10 + z)) + RIM * scale(z)
const project = (x: number, z: number, y = RIM) =>
  `translate(${center.value + x * scale(z)} ${ground(z) - (y + Math.max(0, y - RIM) * 0.85) * scale(z)})`
const origin = { x: 0, y: RIM, z: 0 }
const ball = shallowRef(origin)
const playing = ref(false)
/** Hit sequence: seconds since the ball reached the rim of `sinkMug` (0 = no hit running). */
const hitT = ref(0)
const sinkMug = shallowRef<{ x: number; z: number } | null>(null)
/** Sideways offset of the ball from the mug centre when it arrived, in mug units. */
const sinkDx = ref(0)
/** Ball drops in (0–0.34 s), mug hops and sparkles (0.3–0.6 s), then lifts away and fades (0.62–1.1 s). */
const HIT_TIME = 1.1
const MUG_UNITS = 30 / RADIUS
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const sink = computed(() => {
  const k = clamp01(hitT.value / 0.34)
  const wobble = Math.sin(hitT.value * 46) * 5 * (1 - k)
  return { x: sinkDx.value * (1 - k) + wobble, y: -13 + k * k * 52 }
})
const mugMotion = computed(() => {
  const t = hitT.value
  const hop = t > 0.3 && t < 0.56 ? Math.sin((Math.PI * (t - 0.3)) / 0.26) : 0
  const away = clamp01((t - 0.62) / 0.48)
  return { lift: -hop * 9 - away * away * 46, scale: 1 + hop * 0.1, opacity: 1 - away }
})
const sparkle = computed(() => (hitT.value > 0.3 && hitT.value < 0.72 ? (hitT.value - 0.3) / 0.42 : 0))
const aim = ref(0)
const dragging = ref(false)
let frame = 0
let observer: ResizeObserver
let motion: MediaQueryList
let pointer: number | undefined
let samples: PointerEvent[] = []

onMounted(() => {
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  observer = new ResizeObserver(([entry]) => {
    if (!entry) return
    const { width: w, height: h } = entry.contentRect
    if (!w || !h) return
    const unit = Math.min(w / 375, h / 667)
    width.value = w / unit
    height.value = h / unit
  })
  observer.observe(board.value!)
})
onUnmounted(() => {
  observer.disconnect()
  cancelAnimationFrame(frame)
})
function cancel() {
  pointer = undefined
  dragging.value = false
  samples = []
  aim.value = 0
}
watch(() => props.disabled, cancel)
watch(
  () => [props.seed, props.attempts] as const,
  ([seed]) => {
    cancelAnimationFrame(frame)
    cancel()
    game.value = startGame(seed)
    ball.value = origin
    hitT.value = 0
    sinkMug.value = null
    playing.value = false
  },
)

function begin(e: PointerEvent) {
  if (props.disabled || playing.value || done.value || dragging.value || e.button !== 0) return
  board.value!.setPointerCapture(e.pointerId)
  pointer = e.pointerId
  dragging.value = true
  samples = [e]
}
function move(e: PointerEvent) {
  if (e.pointerId !== pointer) return
  samples.push(e)
  while (samples.length > 2 && e.timeStamp - samples[1]!.timeStamp >= 80) samples.shift()
  const first = samples[0]!
  aim.value = (Math.atan2(e.clientX - first.clientX, Math.max(12, first.clientY - e.clientY)) * 180) / Math.PI
}
function release(e: PointerEvent) {
  if (e.pointerId !== pointer) return
  move(e)
  const first = samples[0]!
  // Interpolate at the window boundary, including a pause before a quick flick.
  const second = samples[1]!
  const elapsed = e.timeStamp - first.timeStamp
  const dt = Math.min(80, elapsed)
  const fraction = (elapsed - dt) / Math.max(1, second.timeStamp - first.timeStamp)
  const dx = e.clientX - first.clientX - fraction * (second.clientX - first.clientX)
  const dy = first.clientY - e.clientY + fraction * (second.clientY - first.clientY)
  cancel()
  if (dy < 10 || dt <= 0) return
  const factor = 1000 / dt / Math.min(1.35, board.value!.clientHeight / 667)
  const shot = toss(game.value, dx * factor, dy * factor)
  playing.value = true
  sfx('whoosh', 0.8)
  const start = performance.now()
  let heard = 0
  let landed = false
  function play(now: number) {
    const index = Math.max(0, Math.floor(((now - start) * HZ) / 1000))
    const live = !props.instant && !motion.matches
    if (live) {
      for (const ev of shot.events) if (ev.index >= heard && ev.index <= index) sfx(ev.kind === 'rim' ? 'clink' : 'bounce', 0.7)
      heard = index + 1
    }
    if (!landed && (index >= shot.path.length || !live)) {
      landed = true
      if (shot.hit) {
        sfx('cup')
        sfx('hit', 0.9, live ? 0.3 : 0)
      } else sfx('miss', 0.8)
    }
    const point = shot.path[index]
    const after = (index - shot.path.length) / HZ
    if (!props.instant && !motion.matches && (point || (shot.hit && after < HIT_TIME))) {
      if (point) ball.value = point
      else {
        if (!sinkMug.value) {
          sinkMug.value = shot.hit!
          sinkDx.value = Math.max(-12, Math.min(12, (ball.value.x - shot.hit!.x) * MUG_UNITS))
        }
        hitT.value = after + 0.001
      }
      frame = requestAnimationFrame(play)
      return
    }
    game.value = shot.next
    ball.value = origin
    playing.value = false
    hitT.value = 0
    sinkMug.value = null
    const progress = { score: shot.next.score, attempts: [...shot.next.attempts] }
    emit('progress', progress)
    if (done.value) emit('finish', progress)
  }
  play(start)
}
</script>

<template>
  <svg
    ref="board"
    :viewBox="`0 0 ${width} ${height}`"
    class="pong"
    role="application"
    aria-label="Kugel-Pong"
    :aria-disabled="disabled || done"
    @pointerdown="begin"
    @pointermove="move"
    @pointerup="release"
    @pointercancel="pointer === $event.pointerId && cancel()"
    @lostpointercapture="pointer === $event.pointerId && cancel()"
  >
    <defs>
      <linearGradient :id="id + '-sky'" x2="0" y2="1">
        <stop stop-color="#08182f" />
        <stop offset=".38" stop-color="#347487" />
        <stop offset="1" stop-color="#092b35" />
      </linearGradient>
      <linearGradient :id="id + '-snow'" x2="0" y2="1">
        <stop stop-color="#e1f6fc" />
        <stop offset="1" stop-color="#5a99b6" />
      </linearGradient>
      <linearGradient :id="id + '-oak'" x2="0" y2="1">
        <stop stop-color="#9d4933" />
        <stop offset=".38" stop-color="#c96e44" />
        <stop offset=".85" stop-color="#853826" />
        <stop offset="1" stop-color="#461e21" />
      </linearGradient>
      <linearGradient :id="id + '-glaze'">
        <stop stop-color="#210a21" stop-opacity=".5" />
        <stop offset=".32" stop-color="#fff" stop-opacity=".24" />
        <stop offset=".6" stop-color="#fff" stop-opacity="0" />
        <stop offset="1" stop-color="#260424" stop-opacity=".5" />
      </linearGradient>
      <radialGradient :id="id + '-red'" cx=".32" cy=".2" r=".82">
        <stop stop-color="#ff9881" />
        <stop offset=".37" stop-color="#fa273b" />
        <stop offset=".78" stop-color="#a00625" />
        <stop offset="1" stop-color="#500e26" />
      </radialGradient>
      <clipPath :id="id + '-mouth'">
        <path d="M-80 -200H80V0H29A29 10 0 0 1 -29 0H-80Z" />
      </clipPath>
      <radialGradient :id="id + '-light'">
        <stop stop-color="#ffee99" stop-opacity=".9" />
        <stop offset="1" stop-color="#ffac46" stop-opacity="0" />
      </radialGradient>
      <g :id="id + '-flake'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none">
        <path v-for="i in 6" :key="i" :transform="`rotate(${i * 60})`" d="M0 0V-12M-3 -8L0 -5L3 -8" />
      </g>
      <g :id="id + '-fir'">
        <path
          fill="#09303c"
          d="M0 -104L-18 -62L-11 -64L-29 -34L-19 -37L-40 0H40L19 -37L29 -34L11 -64L18 -62Z"
        />
        <path
          fill="#bfebed"
          d="M0 -104L-16 -68L-4 -74L4 -70L8 -74L15 -68ZM-12 -63L-24 -42L-10 -49L1 -44L12 -49L23 -42L12 -63L0 -57ZM-21 -31L-34 -8L-11 -19L4 -13L20 -19L34 -8L21 -31L0 -23Z"
        />
      </g>
    </defs>

    <g v-memo="[width, height]">
      <rect width="100%" height="100%" :fill="paint('sky')" />
      <circle
        v-for="i in 105"
        :key="i"
        :cx="(i * 137.53) % width"
        :cy="(i * i * 73.1) % height"
        :r="0.6 + (i % 4) * 0.45"
        fill="white"
        :opacity="0.25 + (i % 5) * 0.13"
      />
      <path
        :d="`M0 ${height * 0.25} Q${center} ${height * 0.19} ${width} ${height * 0.25} V${height}H0Z`"
        fill="#709eae"
      />
      <use
        v-for="i in Math.ceil(width / 44) + 1"
        :key="i"
        :href="'#' + id + '-fir'"
        :transform="`translate(${i * 44 - 51} ${height * 0.29}) scale(${0.55 + ((i * 17) % 7) * 0.09})`"
      />
      <path
        :d="`M0 ${height * 0.26} Q${center} ${height * 0.23} ${width} ${height * 0.26} V${height} H0Z`"
        :fill="paint('snow')"
      />
      <g v-for="side in [-1, 1]" :key="side" :transform="`translate(${center} 0) scale(${side} 1)`">
        <g
          v-for="i in Math.floor((center - 90) / 100)"
          :key="i"
          :transform="`translate(${center - 33 - (i - 1) * 96} ${height * (0.45 - (i % 3) * 0.048)}) scale(${1.5 - (i % 3) * 0.26})`"
        >
          <ellipse rx="39" ry="7" fill="#6ba4bd" opacity=".5" />
          <use :href="'#' + id + '-fir'" />
        </g>
        <path
          v-for="i in 58"
          :key="i"
          :transform="`translate(${(i * 57.3) % center} ${height * (0.28 + ((i * 37) % 71) / 100)}) scale(${0.3 + (i % 5) * 0.19})`"
          d="M0 -7L1 -1L5 0L1 1L0 7L-1 1L-5 0L-1 -1Z"
          fill="#fff"
          opacity=".8"
        />
      </g>
      <g v-for="side in [-1, 1]" :key="side" :transform="`translate(${center} 0) scale(${side} 1)`">
        <path :d="`M0 81 Q${center * 0.55} 137 ${center} 78`" fill="none" stroke="#092433" stroke-width="3" />
        <g
          v-for="i in Math.floor(center / 27)"
          :key="i"
          :transform="`translate(${i * 27} ${86 + (220 * ((i * 27) / center) * (1 - (i * 27) / center)) / 2})`"
        >
          <circle r="16" :fill="paint('light')" />
          <ellipse rx="3.3" ry="5" fill="#fff3ac" />
        </g>
      </g>

      <!-- Receding planks and brass rails -->
      <g :transform="`translate(${center} 0)`">
        <path
          :d="`M${-2.5 * scale(6.6)} ${ground(6.6)} h${5 * scale(6.6)} L${scale(0) * 3} ${height} H${-scale(0) * 3}Z`"
          :fill="paint('oak')"
          stroke="#572722"
          stroke-width="10"
        />
        <g v-for="side in [-1, 1]" :key="side" :transform="`scale(${side} 1)`">
          <path
            v-for="i in 48"
            :key="i"
            :d="`M${((i - 0.5) * scale(6.6)) / 20} ${ground(6.6)} l${((i - 0.5) * (scale(0) * 1.2 - scale(6.6))) / 20} ${height - ground(6.6)}`"
            :stroke="i % 10 === 1 ? '#52201e' : '#ffb163'"
            :opacity="i % 10 === 1 ? 0.36 : 0.06 + (i % 3) * 0.02"
            :stroke-width="i % 10 === 1 ? 2 : 1 + (i % 4)"
          />
          <path
            :d="`M0 ${ground(6.6) + 3} h${scale(6.6) * 2.39} L${scale(0) * 2.87} ${height}`"
            fill="none"
            stroke="#ffca78"
            stroke-width="3"
          />
        </g>
        <ellipse
          :cy="height * 0.8"
          :rx="scale(0) * 0.79"
          :ry="scale(0) * 0.36"
          fill="#4a162a"
          fill-opacity=".29"
          stroke="#ffcc84"
          stroke-width="2"
        />
      </g>
    </g>
    <ellipse
      v-if="playing && !sinkMug && ball.z < 6.6 && Math.abs(ball.x) < 2.5"
      :transform="project(ball.x, ball.z, 0)"
      :rx="scale(ball.z) * 0.25"
      :ry="scale(ball.z) * 0.09"
      fill="#34122a"
      :opacity="0.5 - ball.y * 0.22"
    />
    <g v-memo="[width, height, game, hitT]">
      <g
        v-for="mug in game.mugs"
        :key="mug.x + '-' + mug.z"
        :transform="`${project(mug.x, mug.z)} scale(${(RADIUS * scale(mug.z)) / 30})${mug === sinkMug ? ` translate(0 ${mugMotion.lift}) scale(${mugMotion.scale})` : ''}`"
        :opacity="mug === sinkMug ? mugMotion.opacity : 1"
        :fill="mug.z === 4.55 ? '#008574' : '#da2239'"
        :data-hit="mug === sinkMug ? 'true' : undefined"
      >
        <ellipse cy="41" rx="35" ry="12" fill="#48121e" opacity=".4" />
        <path
          :transform="`scale(${mug.x < 0 ? -1 : 1} 1)`"
          d="M28 9C54 -2 48 32 25 29"
          fill="none"
          :stroke="mug.z === 4.55 ? '#00594e' : '#ac162c'"
          stroke-width="7"
        />
        <path d="M-32 0L-28 33Q-26 48 0 48T28 33L32 0Z" />
        <path d="M-32 0L-28 33Q-26 48 0 48T28 33L32 0Z" :fill="paint('glaze')" />
        <path d="M-28 32Q0 47 28 32" stroke="#ffd888" stroke-width="2" fill="none" />
        <use :href="'#' + id + '-flake'" transform="translate(0 26) scale(.85)" color="#fff4cc" />
        <circle v-for="x in [-19, 19]" :key="x" :cx="x" cy="24" r="2" fill="#ffda91" />
        <ellipse rx="31" ry="12" fill="#351421" stroke="#fff1cd" stroke-width="4" />
        <ellipse cy="3" rx="26" ry="7" fill="#743121" />
        <path d="M-21 1Q-12 -4 0 -3" fill="none" stroke="#d98048" stroke-width="2" />
        <g fill="#fff1cc" transform="rotate(-12)">
          <rect x="6" y="-4" width="8" height="6" rx="2" />
          <rect x="13" y="2" width="7" height="5" rx="2" />
        </g>
        <!-- The ball sinks into the mouth: the front lip hides it (clip = everything above the rim + the inner opening). -->
        <g v-if="mug === sinkMug" :clip-path="paint('mouth')">
          <g :transform="`translate(${sink.x} ${sink.y}) scale(${0.57 * MUG_UNITS / 89})`">
            <circle cy="-42" r="6" fill="none" stroke="#ffda7e" stroke-width="3" />
            <rect x="-10" y="-40" width="20" height="12" rx="3" fill="#fcb944" stroke="#ffe8a6" stroke-width="2" />
            <circle r="34" :fill="paint('red')" stroke="#ff9970" stroke-width="1.5" />
            <ellipse cx="-15" cy="-19" rx="9" ry="4" transform="rotate(-35 -15 -19)" fill="white" opacity=".75" />
          </g>
        </g>
        <text
          v-if="mug === sinkMug && hitT > 0.3"
          :y="-34 - clamp01((hitT - 0.3) / 0.6) * 30"
          text-anchor="middle"
          font-size="30"
          font-weight="800"
          fill="#ffe28a"
          stroke="#4a1020"
          stroke-width="1.5"
          :opacity="1 - clamp01((hitT - 0.75) / 0.3)"
        >+1</text>
      </g>
    </g>
    <g
      v-if="!done && !disabled && !playing"
      :transform="`${project(0, 0)} rotate(${aim})`"
      stroke="#ffe0a4"
      stroke-linecap="round"
      fill="none"
    >
      <path d="M0 -60V-111" stroke-width="4" stroke-dasharray="2 10" />
      <path d="M-9 -105L0 -115L9 -105" stroke-width="4" stroke-linejoin="round" />
    </g>
    <g v-if="sparkle && sinkMug" :transform="project(sinkMug.x, sinkMug.z)" :opacity="1 - sparkle * sparkle">
      <g
        v-for="i in 12"
        :key="i"
        :transform="`rotate(${i * 30}) translate(0 ${-10 - sparkle * (i % 2 ? 80 : 50)}) scale(${1 - sparkle * 0.5})`"
      >
        <path d="M0 -9L2 -2L7 0L2 2L0 9L-2 2L-7 0L-2 -2Z" fill="#fff2a1" />
      </g>
    </g>
    <g
      v-if="!done && !sinkMug"
      :transform="`${project(ball.x, ball.z, ball.y)} scale(${(scale(ball.z) / 89) * (playing ? 0.57 : 1)})`"
      :opacity="disabled ? 0.55 : 1"
    >
      <circle cy="-42" r="6" fill="none" stroke="#ffda7e" stroke-width="3" />
      <rect x="-10" y="-40" width="20" height="12" rx="3" fill="#fcb944" stroke="#ffe8a6" stroke-width="2" />
      <circle r="34" :fill="paint('red')" stroke="#ff9970" stroke-width="1.5" />
      <path d="M-33 -8Q0 10 33 -8M-31 13Q0 29 31 13" fill="none" stroke="#ffca67" stroke-width="2" />
      <use :href="'#' + id + '-flake'" transform="translate(0 10) scale(.7)" color="#fff3c6" />
      <ellipse cx="-15" cy="-19" rx="9" ry="4" transform="rotate(-35 -15 -19)" fill="white" opacity=".75" />
    </g>

    <g text-anchor="middle" fill="#fff2cd" font-weight="700">
      <text :x="center" y="42" font-size="26" font-family="Georgia, serif">Kugel-Pong</text>
      <g
        v-for="side in [-1, 1]"
        :key="side"
        :transform="`translate(${center + side * Math.min(center - 52, 235)} 0)`"
      >
        <text y="28" font-size="12" letter-spacing="1.3" fill="#ffcf82">
          {{ side === 1 ? 'TREFFER' : 'WÜRFE' }}
        </text>
        <text y="58" font-size="27">
          {{ side === 1 ? game.score : done ? 0 : attempts - game.attempts.length }}
        </text>
      </g>
      <g :transform="`translate(${center} 68)`">
        <rect x="-54" y="-15" width="108" height="30" rx="15" fill="#0b283c" stroke="#548590" />
        <text x="-18" y="5" font-size="14">Wind</text>
        <path
          :transform="`translate(22 0) scale(${wind < 0 ? -1 : 1} 1)`"
          :d="`M${-6 - Math.abs(wind) * 19} 0H11M6 -5L11 0L6 5`"
          fill="none"
          stroke="#ffca72"
          stroke-linecap="round"
          stroke-width="2.5"
        />
      </g>
      <g :transform="`translate(${center} ${height - 39})`" aria-live="polite">
        <rect
          x="-165"
          y="-22"
          width="330"
          height="44"
          rx="22"
          fill="#102c39"
          stroke="#f9bd74"
          stroke-width="1.5"
        />
        <text y="5" font-size="14">
          {{ done ? 'Geschafft! Treffer: ' + game.score : 'Wisch nach oben und triff die Tassen!' }}
        </text>
      </g>
    </g>
  </svg>
</template>

<style scoped>
.pong {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  font-family: system-ui, sans-serif;
  overflow: hidden;
}
</style>
