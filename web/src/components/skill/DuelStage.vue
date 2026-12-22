<template>
  <!-- TU-33: one duelist's game on the iPad. Replays every shot of the phone; points come from the server. -->
  <div ref="root" class="stage" :class="mode" :data-testid="`skill-stage-${lane.seat}`" :data-mode="mode" :data-replayed="seen.join(',')" :data-flying="flying">
    <component
      :is="skillGameComponent(game)"
      v-if="!broken"
      :key="generation"
      :ref="setGame"
      class="picture"
      :seed="seed"
      :attempts="attempts"
      :instant="instant"
      spectator
      aria-hidden="true"
      @progress="onLanded"
      @ready="onReady"
      @fail="fail"
    />
    <Transition name="over">
      <div v-if="mode === 'plain'" class="plain">
        <FigureHead class="big" :figure="player.figure" :mood="lane.finished ? 'happy' : 'ready'" />
        <p class="points"><b>{{ lane.score }}</b>{{ lane.score === 1 ? 'Punkt' : 'Punkte' }}</p>
      </div>
      <div v-else-if="mode === 'waiting'" class="note waiting-note">
        <FigureHead class="peek" :figure="player.figure" mood="ready" />
        <p>
          <strong>{{ player.connected ? `${player.name} macht sich bereit …` : `${player.name} hat kein Handy` }}</strong>
          <span v-if="!player.connected">„Am iPad spielen“ geht auch</span>
        </p>
      </div>
      <div v-else-if="mode === 'done'" class="note done-note">
        <FigureHead class="peek" :figure="player.figure" mood="happy" />
        <p>
          <strong>Geschafft!</strong>
          <span>{{ lane.score }} {{ lane.score === 1 ? 'Punkt' : 'Punkte' }}</span>
        </p>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onErrorCaptured, ref, watch } from 'vue'
import { coverBoard } from '../../board/covered'
import { useShotRelay } from '../../net/useGameConnection'
import type { PlayerSummary, SkillLane } from '../../types/views'
import FigureHead from '../duel/FigureHead.vue'
import type { SkillGameId, SkillProgress, SkillReplay, SkillShot } from './contract'
import { skillGameComponent } from './registry'
import { belongs, cheerFor, differs, ShotBook, type LaneCheer, type Plan } from './replay'
import { releaseCanvas } from './stageLoop'

const props = defineProps<{
  game: SkillGameId
  seed: number
  attempts: number
  taskId: string
  round: number
  /** The server's lane, never delayed. */
  lane: SkillLane
  player: PlayerSummary
  /** Something covers the stage (hand-over): follow silently, without flights. */
  hidden: boolean
}>()
const emit = defineEmits<{
  /** A shot is in the air: its points must not be given away yet. */
  flying: [on: boolean]
  cheer: [kind: Exclude<LaneCheer, null>]
}>()
coverBoard()

/** Longer than any shot; only a picture that got stuck reaches it. */
const STUCK_MS = 20_000
const instant = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true


const book = new ShotBook(props.game)
const queue: (Plan & { before?: SkillShot[] })[] = []
let picture: SkillReplay | null = null
let stuck: ReturnType<typeof setTimeout> | undefined
/** Catching up on shots that were played before. */
let applying = false

const generation = ref(0)
const broken = ref(false)
const lost = ref(false)
const flying = ref(false)
/** Attempts this stage has shown or is showing. */
const played = ref(0)
/** Points as replayed here. */
const seen = ref<number[]>([])
/** The phone began again, the server still has the points of before. */
const stale = ref(false)

const scored = computed(() => props.lane.attemptPoints)
const mode = computed(() => {
  if (broken.value || lost.value) return 'plain'
  if (!stale.value && scored.value.length > played.value) return 'plain'
  if (props.lane.finished) return scored.value.length ? (flying.value ? 'live' : 'done') : 'plain'
  return played.value ? 'live' : 'waiting'
})

const stop = useShotRelay()?.onShot((s) => {
  if (broken.value || props.lane.finished || !belongs(s, { ...props, seat: props.lane.seat })) return
  const plan = book.take({ attempt: s.attempt, step: s.step, input: [...s.input] }, scored.value)
  lost.value = book.lost
  if (!plan) return
  queue.push(plan)
  pump()
})

function setGame(el: unknown) {
  if (!el) return
  const candidate = el as Partial<SkillReplay>
  if (picture === candidate) return
  if (typeof candidate.replay !== 'function') return fail()
  picture = candidate as SkillReplay
  pump()
}

function pump() {
  if (flying.value || broken.value || !picture) return
  const plan = queue.shift()
  if (!plan) return
  if (plan.rebuild) {
    // A new picture; it reports back through setGame.
    if (plan.restart) stale.value = scored.value.length > 0
    picture = null
    seen.value = []
    generation.value++
    queue.unshift({ ...plan, rebuild: null, before: plan.rebuild })
    return
  }
  const quickly = plan.late || props.hidden || queue.length > 0
  played.value = plan.shot.attempt + 1
  flying.value = true
  try {
    applying = true
    for (const s of plan.before ?? []) picture.replay(s, true)
    applying = false
    if (!quickly) {
      emit('flying', true)
      watchdog()
    }
    picture.replay(plan.shot, quickly)
  } catch {
    fail()
  }
}

function watchdog() {
  clearTimeout(stuck)
  // Without frames (page in the background) nothing can land.
  stuck = setTimeout(() => (document.hidden ? watchdog() : fail()), STUCK_MS)
}

function onLanded(p: SkillProgress) {
  seen.value = [...p.attempts]
  if (applying) return
  emit('flying', false)
  const cheer = cheerFor(props.game, p.attempts)
  if (cheer && !props.hidden) emit('cheer', cheer)
}

function onReady() {
  if (applying) return
  clearTimeout(stuck)
  flying.value = false
  emit('flying', false)
  pump()
}

/** From here on this lane shows the plain score. */
function fail() {
  clearTimeout(stuck)
  broken.value = true
  flying.value = false
  queue.length = 0
  picture = null
  emit('flying', false)
}
onErrorCaptured(() => {
  fail()
  return false
})

watch(
  () => scored.value.join(),
  () => (stale.value = false),
)
// The server is right: a picture that says something else has to go.
watch([scored, seen, stale], () => {
  if (!stale.value && !broken.value && differs(props.game, seen.value, scored.value)) fail()
})

const root = ref<HTMLElement>()
onBeforeUnmount(() => {
  stop?.()
  clearTimeout(stuck)
  // Taken away in mid-air (round restarted, pause, cancel): nobody may wait for the landing.
  if (flying.value) emit('flying', false)
  releaseCanvas(...(root.value?.querySelectorAll('canvas') ?? []))
})
</script>

<style scoped>
.stage {
  position: relative;
  min-height: 220px;
  overflow: hidden;
  border-radius: 16px;
  background: #0b1a3a;
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.12);
  isolation: isolate;
}
.picture {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.plain {
  position: absolute;
  inset: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.6rem;
  background: radial-gradient(ellipse at 50% 40%, #2a3f7c, #0f1b40);
}
.big {
  height: min(42%, 190px);
  min-height: 110px;
}
.points {
  margin: 0;
  display: grid;
  justify-items: center;
  font-size: 1.3rem;
  font-weight: 700;
}
.points b {
  font-family: var(--font-display);
  font-size: 6rem;
  line-height: 0.95;
  color: var(--gold-light);
  font-variant-numeric: tabular-nums;
}
.note {
  position: absolute;
  z-index: 3;
  left: 12px;
  bottom: 12px;
  display: flex;
  align-items: flex-end;
  gap: 0.3rem;
}
.note p {
  margin: 0 0 0.35rem;
  display: grid;
  padding: 0.55rem 1.1rem 0.6rem;
  border-radius: 1.1rem 1.1rem 1.1rem 0.3rem;
  background: #fff6de;
  color: #45101c;
  line-height: 1.2;
  box-shadow: 0 6px 18px rgba(4, 10, 30, 0.45);
}
.note strong {
  font-family: var(--font-display);
  font-size: 1.35rem;
}
/* A slim line along the lower edge: ball, cookie and sled stay in view. */
.waiting-note {
  left: 8px;
  bottom: 6px;
}
.waiting-note p {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  margin: 0;
  padding: 0.2rem 0.8rem 0.25rem;
  border-radius: 999px;
  white-space: nowrap;
}
.waiting-note strong {
  font-size: 1.1rem;
}
.waiting-note .peek {
  height: 58px;
}
@media (max-width: 1250px) {
  .waiting-note span {
    display: none;
  }
}
.note span {
  font-size: 1rem;
  font-weight: 600;
}
.peek {
  height: clamp(84px, 13vh, 136px);
  filter: drop-shadow(0 4px 8px rgba(4, 10, 30, 0.5));
}
.over-enter-active,
.over-leave-active {
  transition: opacity 0.18s;
}
.over-enter-from,
.over-leave-to {
  opacity: 0;
}
@media (prefers-reduced-motion: no-preference) {
  .waiting-note .peek {
    animation: ready 1.5s ease-in-out infinite;
    transform-origin: 50% 100%;
  }
}
@media (prefers-reduced-motion: reduce) {
  .over-enter-active,
  .over-leave-active {
    transition: none;
  }
}
@keyframes ready {
  50% {
    transform: translateY(-6px) scale(0.98, 1.03);
  }
}
</style>
