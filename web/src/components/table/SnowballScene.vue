<template>
  <figure class="scene" :aria-label="`Runde ${round.round}: ${verdict}`">
    <svg :viewBox="`0 0 ${SCENE.width} ${SCENE.height}`" role="img" :aria-label="description">
      <defs>
        <linearGradient id="sb-wood" x1="0" x2="1">
          <stop offset="0" stop-color="#5a3318" />
          <stop offset="0.45" stop-color="#9a6334" />
          <stop offset="1" stop-color="#4a2a14" />
        </linearGradient>
        <radialGradient id="sb-snow" cx="0.5" cy="0.3" r="0.8">
          <stop offset="0" stop-color="#ffffff" />
          <stop offset="1" stop-color="#c9d6ee" />
        </radialGradient>
      </defs>

      <!-- snowy ground -->
      <ellipse :cx="SCENE.width / 2" :cy="SCENE.height - 18" :rx="SCENE.width / 2 - 10" ry="34" fill="#dfe8f7" opacity="0.18" />

      <!-- spot labels (seen from the duelist behind that barrel) -->
      <g class="labels" aria-hidden="true">
        <template v-for="side in SIDES" :key="`l${side}`">
          <text
            v-for="s in SPOTS"
            :key="s"
            :x="spotPoint(side, s).x"
            :y="s === 'Top' ? spotPoint(side, s).y - 42 : spotPoint(side, s).y + 58"
            text-anchor="middle"
          >
            {{ SPOT_LABEL[s] }}
          </text>
        </template>
      </g>

      <!-- figures first: the barrels cover them while they hide -->
      <g v-for="(f, i) in figures" :key="`f${f.side}`" :transform="`translate(${f.at.x} ${f.at.y})`">
        <g :ref="(el) => (figureEls[i] = el as SVGGElement)" class="figure" :class="{ hit: f.hit }">
          <circle r="30" :fill="f.color" stroke="#fff" stroke-width="4" />
          <text y="10" text-anchor="middle" class="initial">{{ f.initial }}</text>
        </g>
      </g>

      <!-- barrels -->
      <g v-for="side in SIDES" :key="`b${side}`" class="barrel" aria-hidden="true">
        <rect
          :x="barrelCenter(side).x - SCENE.barrelW / 2"
          :y="SCENE.barrelY"
          :width="SCENE.barrelW"
          :height="SCENE.barrelH"
          rx="22"
          fill="url(#sb-wood)"
          stroke="#2f1a0b"
          stroke-width="3"
        />
        <rect
          v-for="y in [24, SCENE.barrelH - 30]"
          :key="y"
          :x="barrelCenter(side).x - SCENE.barrelW / 2"
          :y="SCENE.barrelY + y"
          :width="SCENE.barrelW"
          height="7"
          fill="#3b3f48"
        />
        <path
          :d="`M ${barrelCenter(side).x - SCENE.barrelW / 2 + 6} ${SCENE.barrelY + 4} q ${SCENE.barrelW / 2 - 6} -16 ${SCENE.barrelW - 12} 0`"
          fill="#f4f6fb"
        />
      </g>

      <!-- snowballs -->
      <g v-for="(t, i) in throws" :key="`s${i}`" :transform="`translate(${t.to.x} ${t.to.y})`">
        <g :ref="(el) => (ballEls[i] = el as SVGGElement)">
          <circle r="12" fill="url(#sb-snow)" stroke="#9fb3d6" stroke-width="1.5" />
        </g>
        <g :ref="(el) => (markEls[i] = el as SVGGElement)" class="mark" :class="{ hit: t.hit }">
          <circle v-if="t.hit" r="40" fill="none" stroke="#ffc874" stroke-width="5" stroke-dasharray="8 7" />
          <text :y="t.to.y < 150 ? 66 : -46" text-anchor="middle">{{ t.hit ? 'Treffer!' : 'Daneben!' }}</text>
        </g>
      </g>
    </svg>
    <figcaption>
      <span ref="verdictEl" class="verdict" role="status">{{ verdict }}</span>
      <button v-if="playing" type="button" class="t-btn small ghost" @click="skip">Überspringen</button>
    </figcaption>
  </figure>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { gsap } from 'gsap'
import { FIGURE_META } from '../../board/figures'
import { getSoundOutput } from '../../audio'
import type { BoardView, DuelRound } from '../../types/views'
import { barrelCenter, SCENE, snowballSounds, snowballThrows, snowballVerdict, SNOWBALL_TIMING as T, SPOT_LABEL, SPOTS, spotPoint, roundText } from './duel'
import { nameOf } from './logic'

const props = defineProps<{
  view: Pick<BoardView, 'players'>
  seats: readonly number[]
  round: DuelRound
  /** Identifies the round (taskId + round); each round animates only once per page load. */
  playKey: string
}>()
const emit = defineEmits<{ done: [] }>()

const SIDES = [0, 1] as const

const throws = computed(() => snowballThrows(props.seats, props.round))
const verdict = computed(() => snowballVerdict(props.view, props.round))
const description = computed(() => roundText(props.view, 'SnowballDuel', props.seats, props.round))
const figures = computed(() =>
  throws.value.map((t) => {
    const p = props.view.players[t.seat]
    const name = p?.name ?? nameOf(props.view, t.seat)
    return {
      side: t.side,
      at: t.from,
      color: FIGURE_META[p?.figure ?? 'santa'].color,
      initial: name.trim().slice(0, 1).toUpperCase() || '?',
      // hit = this figure was hit by the opponent
      hit: throws.value.some((o) => o.side !== t.side && o.hit),
    }
  }),
)

const figureEls: SVGGElement[] = []
const ballEls: SVGGElement[] = []
const markEls: SVGGElement[] = []
const verdictEl = ref<HTMLElement | null>(null)
const playing = ref(false)
let tl: gsap.core.Timeline | null = null

function reducedMotion(): boolean {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('instant')) return true
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

function finish() {
  playing.value = false
  emit('done')
}

function skip() {
  getSoundOutput().cancelScheduled()
  if (tl) tl.progress(1)
  else finish()
}

onMounted(() => {
  const animate = !played.has(props.playKey) && !reducedMotion()
  played.add(props.playKey)
  for (const s of snowballSounds(props.round, animate)) getSoundOutput().play(s.sound, s.at)
  if (!animate) {
    finish()
    return
  }
  playing.value = true
  tl = gsap.timeline({ onComplete: finish })
  const hidden = (side: 0 | 1, from: { x: number; y: number }) => ({ x: barrelCenter(side).x - from.x, y: barrelCenter(side).y + 20 - from.y })
  throws.value.forEach((t, i) => {
    const fig = figureEls[i]
    const ball = ballEls[i]
    const mark = markEls[i]
    if (fig) tl!.from(fig, { ...hidden(t.side, t.from), duration: T.pop, ease: 'back.out(1.6)' }, 0.05)
    if (ball) {
      const dx = t.from.x - t.to.x
      const dy = t.from.y - t.to.y
      const peak = Math.min(t.from.y, t.to.y) - t.to.y - 90
      tl!.set(ball, { opacity: 0 }, 0)
      tl!.set(ball, { opacity: 1, x: dx, y: dy }, T.throwAt)
      tl!.to(ball, { keyframes: { x: [dx, dx / 2, 0], y: [dy, peak, 0], easeEach: 'sine.inOut' }, duration: T.flight, ease: 'none' }, T.throwAt)
      if (t.hit) tl!.to(ball, { scale: 2.2, opacity: 0, duration: 0.3 }, T.impactAt)
    }
    if (mark) tl!.from(mark, { opacity: 0, scale: 0.4, transformOrigin: '50% 50%', duration: 0.3, ease: 'back.out(2)' }, T.impactAt)
  })
  figureEls.forEach((el, i) => {
    if (figures.value[i]?.hit) tl!.to(el, { rotation: 18, yoyo: true, repeat: 3, duration: 0.08, transformOrigin: '50% 50%' }, T.impactAt)
  })
  if (verdictEl.value) tl.from(verdictEl.value, { opacity: 0, y: 8, duration: 0.3 }, T.verdictAt)
  tl.to({}, { duration: T.end - T.verdictAt - 0.3 })
})

onBeforeUnmount(() => {
  tl?.kill()
  tl = null
})
</script>

<script lang="ts">
/** Rounds that already animated in this page load (the reveal must not replay what the input panel showed). */
const played = new Set<string>()
</script>

<style scoped>
.scene {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  border-radius: 16px;
  background: linear-gradient(180deg, rgba(22, 36, 74, 0.9), rgba(12, 22, 48, 0.9));
  border: 1px solid rgba(255, 255, 255, 0.12);
  padding: 0.4rem 0.6rem 0.5rem;
}
svg {
  width: 100%;
  height: auto;
  max-height: 200px;
  display: block;
  overflow: visible;
}
.labels text {
  fill: #c9d6ee;
  opacity: 0.55;
  font-size: 18px;
}
.initial {
  fill: #fff;
  font-weight: 800;
  font-size: 28px;
}
.mark text {
  font-family: var(--font-display);
  font-size: 30px;
  font-weight: 800;
  fill: #c9d6ee;
  paint-order: stroke;
  stroke: #0c1630;
  stroke-width: 5px;
}
.mark.hit text {
  fill: var(--gold-light);
}
figcaption {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  min-height: 48px;
}
.verdict {
  font-family: var(--font-display);
  font-size: 1.6rem;
  color: var(--gold-light);
}
</style>
