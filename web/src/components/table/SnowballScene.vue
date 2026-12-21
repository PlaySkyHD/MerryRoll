<template>
  <figure class="scene" :aria-label="`Runde ${round.round}: ${verdict}`">
    <svg :viewBox="`0 0 ${SCENE.width} ${SCENE.height}`" role="img" :aria-label="description">
      <defs>
        <linearGradient id="sb-wood" x1="0" x2="1">
          <stop offset="0" stop-color="#5a3318" />
          <stop offset="0.4" stop-color="#b57a42" />
          <stop offset="1" stop-color="#4a2a14" />
        </linearGradient>
        <radialGradient id="sb-snow" cx="0.38" cy="0.3" r="0.8">
          <stop offset="0" stop-color="#ffffff" />
          <stop offset="0.6" stop-color="#e9effb" />
          <stop offset="1" stop-color="#a9bcdf" />
        </radialGradient>
        <linearGradient id="sb-ground" x2="0" y2="1">
          <stop offset="0" stop-color="#e6edfa" />
          <stop offset="1" stop-color="#8fa5cf" />
        </linearGradient>
      </defs>

      <!-- night village edge and snowy ground (wider than the view box: the panel may be wider) -->
      <g aria-hidden="true">
        <circle v-for="(st, i) in STARS" :key="i" :cx="st[0]" :cy="st[1]" :r="st[2]" fill="#fff6d8" opacity="0.7" />
        <g v-for="(tr, i) in TREES" :key="`t${i}`" :transform="`translate(${tr[0]} 236) scale(${tr[1]})`">
          <path d="M0-150L34-92H20L48-46H30L60 0H-60L-30-46H-48L-20-92H-34Z" fill="#173f45" />
          <path d="M0-150L18-119q-9 8-18 1-9 7-18-1ZM-20-92q10 9 20 2 10 7 20-2l12 20q-14 9-32 2-18 7-32-2Z" fill="#7f9cc6" opacity="0.7" />
        </g>
        <path d="M-800 236H-300Q-60 206 180 232t330-6 690 10H1700v200H-800Z" fill="url(#sb-ground)" />
        <ellipse v-for="side in SIDES" :key="side" :cx="barrelCenter(side).x" :cy="SCENE.barrelY + SCENE.barrelH - 4" rx="104" ry="15" fill="#5b74a8" opacity="0.5" />
      </g>

      <!-- figures first: the barrels cover them while they hide -->
      <g v-for="(f, i) in figures" :key="`f${f.side}`" :transform="`translate(${f.at.x} ${f.at.y})`">
        <g :ref="(el) => (figureEls[i] = el as SVGGElement)" class="figure" :class="{ hit: f.hit }">
          <FigureHead :figure="f.figure" :mood="f.mood" :snowy="impacted && f.hit" x="-55" y="-60" width="110" height="117" />
          <g v-if="f.hit && impacted" class="dizzy" aria-hidden="true">
            <path v-for="(d, k) in DIZZY" :key="k" :transform="`translate(${d[0]} ${d[1]})`" d="M0-8L2.5-2.5 8 0 2.5 2.5 0 8-2.5 2.5-8 0-2.5-2.5Z" fill="#ffd977" />
          </g>
        </g>
      </g>

      <!-- snow mounds at the side spots: the busts sit in the snow -->
      <g aria-hidden="true">
        <template v-for="side in SIDES" :key="`m${side}`">
          <ellipse v-for="s in ['Left', 'Right'] as const" :key="s" :cx="spotPoint(side, s).x" :cy="spotPoint(side, s).y + 66" rx="78" ry="21" fill="#d3def2" />
        </template>
      </g>

      <!-- barrels -->
      <g v-for="side in SIDES" :key="`b${side}`" class="barrel" aria-hidden="true" :transform="`translate(${barrelCenter(side).x} ${SCENE.barrelY})`">
        <path :d="`M${-HW + 6} 0H${HW - 6}q22 ${SCENE.barrelH / 2} 0 ${SCENE.barrelH}H${-HW + 6}q-22 ${-SCENE.barrelH / 2} 0 ${-SCENE.barrelH}Z`" fill="url(#sb-wood)" stroke="#2f1a0b" stroke-width="3" />
        <path :d="`M-30 0q-9 ${SCENE.barrelH / 2} 0 ${SCENE.barrelH}M0 0V${SCENE.barrelH}M30 0q9 ${SCENE.barrelH / 2} 0 ${SCENE.barrelH}`" stroke="#2f1a0b" stroke-width="2.5" opacity="0.45" fill="none" />
        <path d="M-65 26q65 9 130 0M-65 100q65 9 130 0" stroke="#454c60" stroke-width="10" fill="none" />
        <path d="M-63 23q63 9 126 0M-63 97q63 9 126 0" stroke="#8b94ac" stroke-width="2" fill="none" />
        <path d="M-66 4q4-20 66-20t66 20q-7 12-17 6-9 12-20 1-11 9-21 1-10 10-21 0-10 9-20-1-11 9-20-1-7 5-13-6Z" fill="#fff" />
        <path d="M-52-2q14-9 44-9" stroke="#cbd9f0" stroke-width="3" stroke-linecap="round" fill="none" />
      </g>

      <!-- spot labels (seen from the duelist behind that barrel) -->
      <g class="labels" :class="{ gone: impacted }" aria-hidden="true">
        <text v-for="(l, i) in labels" :key="i" :x="l.x" :y="l.y" text-anchor="middle" :class="{ used: l.used }">{{ l.text }}</text>
      </g>

      <!-- snowballs -->
      <g v-for="(t, i) in throws" :key="`s${i}`" :transform="`translate(${t.to.x} ${t.to.y})`">
        <g :ref="(el) => (ballEls[i] = el as SVGGElement)" opacity="0">
          <circle r="15" fill="url(#sb-snow)" stroke="#9fb3d6" stroke-width="1.5" />
          <path d="M-7-4l4 3M4 6l4-3M2-8l3 2" stroke="#b9c9e6" stroke-width="2.5" stroke-linecap="round" />
        </g>
        <g :ref="(el) => (burstEls[i] = el as SVGGElement)" opacity="0">
          <circle v-for="(b, k) in BURST" :key="k" :r="b[2]" fill="#fff" stroke="#b9c9e6" stroke-width="1" />
        </g>
        <g :ref="(el) => (markEls[i] = el as SVGGElement)" class="mark" :class="{ hit: t.hit }">
          <text :x="t.side === 0 ? 10 : -10" :y="markY(t.to.y)" text-anchor="middle">{{ t.hit ? 'Treffer!' : 'Daneben!' }}</text>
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
import { getSoundOutput } from '../../audio'
import type { BoardView, DuelRound } from '../../types/views'
import FigureHead, { type FigureMood } from '../duel/FigureHead.vue'
import { barrelCenter, SCENE, snowballSounds, snowballThrows, snowballVerdict, SNOWBALL_TIMING as T, SPOT_LABEL, SPOTS, spotPoint, roundText } from './duel'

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
/** Snow, dizziness and joy only appear once the balls have landed. */
const impacted = ref(false)
const figures = computed(() =>
  throws.value.map((t) => {
    // hit = this figure was hit by the opponent
    const hit = throws.value.some((o) => o.side !== t.side && o.hit)
    const mood: FigureMood = !impacted.value ? 'ready' : hit ? 'dizzy' : t.hit ? 'happy' : 'neutral'
    return { side: t.side, at: t.from, figure: props.view.players[t.seat]?.figure ?? 'santa', hit, mood }
  }),
)
/** All six spots; a spot where somebody came out keeps no label (the figure stands there). */
const labels = computed(() =>
  SIDES.flatMap((side) =>
    SPOTS.map((s) => {
      const p = spotPoint(side, s)
      const outward = side === 0 ? -1 : 1
      const used = throws.value.some((t) => t.side === side && t.from.x === p.x && t.from.y === p.y)
      return s === 'Top' ? { x: p.x + outward * 92, y: p.y + 4, text: SPOT_LABEL[s], used } : { x: p.x + (p.x > barrelCenter(side).x ? 28 : -28), y: p.y + 92, text: SPOT_LABEL[s], used }
    }),
  ),
)
/** Above the spot, except at the top edge where the text would leave the scene. */
const markY = (y: number) => (y < 150 ? -68 : -70)

const HW = SCENE.barrelW / 2
const STARS = [[60, 40, 2], [150, 86, 1.5], [330, 34, 2], [420, 92, 1.5], [520, 40, 2], [600, 84, 1.5], [780, 30, 2], [850, 90, 2]] as const
const TREES = [[-250, 0.8], [-160, 1.05], [-60, 1], [40, 0.7], [390, 0.8], [455, 1.05], [520, 0.75], [850, 0.85], [950, 1], [1060, 0.8], [1150, 1.05]] as const
const DIZZY = [[-44, -52], [0, -70], [44, -52]] as const
/** Snow burst: direction (x, y) and size of each lump. */
const BURST = [[-52, -30, 7], [-34, -56, 9], [-10, -66, 6], [16, -62, 10], [40, -44, 7], [56, -18, 6], [-60, -4, 5], [30, -18, 8], [-22, -22, 9], [2, -34, 7]] as const

const figureEls: SVGGElement[] = []
const ballEls: SVGGElement[] = []
const burstEls: SVGGElement[] = []
const markEls: SVGGElement[] = []
const verdictEl = ref<HTMLElement | null>(null)
const playing = ref(false)
let tl: gsap.core.Timeline | null = null

function reducedMotion(): boolean {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('instant')) return true
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

function finish() {
  impacted.value = true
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
  buildTimeline()
  drawPoses() // hides the figures before the first paint
})

/** Animated state of one side; written as plain SVG transforms around the figure's neck / the ball's centre. */
interface Pose {
  fx: number
  fy: number
  tilt: number
  bx: number
  by: number
  spin: number
  mark: number
  /** Snow burst: 0 = lump, 1 = fully out; fall in SVG units; opacity. */
  out: number
  fall: number
  snow: number
  ball: boolean
}
let poses: Pose[] = []

function drawPoses() {
  poses.forEach((p, i) => {
    figureEls[i]?.setAttribute('transform', `translate(${p.fx} ${p.fy}) rotate(${p.tilt} 0 40)`)
    ballEls[i]?.setAttribute('transform', `translate(${p.bx} ${p.by}) rotate(${p.spin})`)
    ballEls[i]?.setAttribute('opacity', p.ball ? '1' : '0')
    markEls[i]?.setAttribute('transform', `translate(0 -60) scale(${Math.max(0.01, p.mark)}) translate(0 60)`)
    markEls[i]?.setAttribute('opacity', String(Math.min(1, p.mark * 2)))
    const burst = burstEls[i]
    if (!burst) return
    burst.setAttribute('opacity', String(p.snow))
    const size = throws.value[i]!.hit ? 1.1 : 0.65
    BURST.forEach(([x, y], k) => burst.children[k]?.setAttribute('transform', `translate(${x * size * p.out} ${y * size * p.out + p.fall})`))
  })
}

function buildTimeline() {
  const line = (tl = gsap.timeline({ onUpdate: drawPoses, onComplete: finish }))
  poses = throws.value.map((t, i) => {
    const c = barrelCenter(t.side)
    const lean = t.side === 0 ? -1 : 1
    const dx = t.from.x - t.to.x
    const dy = t.from.y - t.to.y
    const p: Pose = { fx: c.x - t.from.x, fy: c.y + 24 - t.from.y, tilt: 0, bx: dx, by: dy, spin: 0, mark: 0, out: 0, fall: 0, snow: 0, ball: false }

    // Figure: out of cover, lean back, throw, settle.
    line.to(p, { fx: 0, fy: 0, duration: T.pop - 0.05, ease: 'back.out(1.7)' }, 0.03)
    line.to(p, { tilt: 14 * lean, duration: 0.12, ease: 'sine.out' }, T.throwAt - 0.12)
    line.to(p, { tilt: -16 * lean, duration: 0.1, ease: 'power2.in' }, T.throwAt)
    line.to(p, { tilt: 0, duration: 0.35, ease: 'back.out(2)' }, T.throwAt + 0.12)
    if (figures.value[i]!.hit) {
      // Knocked back, then wobbling.
      line.to(p, { fx: 15 * lean, fy: 5, tilt: 24 * lean, duration: 0.08, ease: 'power3.out' }, T.impactAt)
      line.to(p, { fx: 0, fy: 0, tilt: 0, duration: 0.8, ease: 'elastic.out(1.1, 0.3)' }, T.impactAt + 0.09)
    } else {
      // The ball misses: duck away just before it lands.
      line.to(p, { fx: 7 * lean, fy: 26, tilt: 9 * lean, duration: 0.16, ease: 'power2.out' }, T.impactAt - 0.2)
      line.to(p, { fx: 0, fy: 0, tilt: 0, duration: 0.4, ease: 'back.out(2.4)' }, T.impactAt + 0.12)
    }

    // Ball: one parabola; rise and fall times follow the heights, so it has weight.
    const peak = Math.min(dy, 0) - 90
    const rise = Math.sqrt(dy - peak)
    const riseTime = (T.flight * rise) / (rise + Math.sqrt(-peak))
    line.set(p, { ball: true }, T.throwAt)
    line.to(p, { bx: 0, spin: -420 * lean, duration: T.flight, ease: 'none' }, T.throwAt)
    line.to(p, { by: peak, duration: riseTime, ease: 'power1.out' }, T.throwAt)
    line.to(p, { by: 0, duration: T.flight - riseTime, ease: 'power1.in' }, T.throwAt + riseTime)
    line.set(p, { ball: false, snow: 1 }, T.impactAt)

    line.to(p, { out: 1, duration: 0.35, ease: 'power3.out' }, T.impactAt)
    line.to(p, { fall: 80, duration: 0.55, ease: 'power2.in' }, T.impactAt + 0.1)
    line.to(p, { snow: 0, duration: 0.2 }, T.impactAt + 0.45)
    line.to(p, { mark: 1, duration: 0.3, ease: 'back.out(2.4)' }, T.impactAt + 0.04)
    return p
  })
  line.call(() => (impacted.value = true), undefined, T.impactAt)
  if (verdictEl.value) line.from(verdictEl.value, { opacity: 0, y: 8, duration: 0.3 }, T.verdictAt)
  line.to({}, { duration: T.end - T.verdictAt }, T.verdictAt)
}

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
  flex: none;
  margin: 0;
  display: flex;
  flex-direction: column;
  border-radius: 20px;
  overflow: hidden;
  background: linear-gradient(180deg, #101c44, #2c4a86);
  border: 1px solid rgba(255, 255, 255, 0.12);
}
svg {
  width: 100%;
  height: auto;
  max-height: clamp(190px, 50vh - 190px, 340px);
  display: block;
  overflow: visible;
}
.labels text {
  fill: #2b3f70;
  font-size: 17px;
  font-weight: 700;
}
.labels text:nth-child(3n + 2) {
  fill: #c9d6ee;
}
.labels {
  transition: opacity 0.15s;
}
/* Room for „Treffer!“ / „Daneben!“. */
.labels.gone,
.labels .used {
  opacity: 0;
}
.mark text {
  font-family: var(--font-display);
  font-size: 34px;
  font-weight: 800;
  fill: #dbe5f7;
  paint-order: stroke;
  stroke: #0c1630;
  stroke-width: 7px;
}
.mark.hit text {
  fill: var(--gold-light);
}
.dizzy path {
  transform-box: fill-box;
}
figcaption {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  min-height: 54px;
  padding: 0.2rem 0.6rem;
  background: #0c1630;
}
.verdict {
  font-family: var(--font-display);
  font-size: 1.6rem;
  color: var(--gold-light);
}
</style>
