<template>
  <!-- TU-36: optional countdown of a card. Judges nothing; the buttons of the card stay usable. -->
  <button
    type="button"
    class="t-btn card-timer"
    :class="state"
    :aria-label="ariaLabel"
    data-testid="card-timer"
    @click="toggle"
  >
    <svg class="ring" viewBox="0 0 36 36" aria-hidden="true">
      <circle class="track" cx="18" cy="18" r="15" />
      <circle class="left" cx="18" cy="18" r="15" pathLength="1" :stroke-dashoffset="1 - share" />
      <path v-if="state === 'idle'" class="hand" d="M18 10v8l5 3" />
    </svg>
    <span class="value">{{ label }}</span>
  </button>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { countdownCue, getSoundOutput } from '../../audio'

const props = defineProps<{
  seconds: number
  /** The number of things is reached (TU-37): the clock waits with the time that is left. */
  hold?: boolean
}>()

/** End of the countdown (ms), or null before the start. */
const endsAt = ref<number | null>(null)
const now = ref(0)
let tick: ReturnType<typeof setInterval> | undefined

const leftMs = computed(() => (endsAt.value === null ? props.seconds * 1000 : Math.max(0, endsAt.value - now.value)))
const left = computed(() => Math.ceil(leftMs.value / 1000))
const share = computed(() => leftMs.value / (props.seconds * 1000))
const state = computed(() => (endsAt.value === null ? 'idle' : left.value === 0 ? 'over' : left.value <= 5 && !props.hold ? 'running soon' : 'running'))
const label = computed(() => (state.value === 'idle' ? `Timer ${props.seconds} s` : state.value === 'over' ? 'Zeit um!' : String(left.value)))
const ariaLabel = computed(() => {
  if (state.value === 'idle') return `Timer starten, ${props.seconds} Sekunden`
  return state.value === 'over' ? 'Zeit um! Timer zurücksetzen' : 'Timer läuft. Zurücksetzen'
})

function run(ms: number) {
  clearInterval(tick)
  now.value = Date.now()
  endsAt.value = now.value + ms
  if (props.hold) return
  tick = setInterval(() => {
    now.value = Date.now()
    if (leftMs.value === 0) clearInterval(tick)
  }, 100)
}

function toggle() {
  if (endsAt.value === null) return run(props.seconds * 1000)
  clearInterval(tick)
  endsAt.value = null
}

watch(
  () => props.hold,
  (hold) => {
    if (endsAt.value === null || leftMs.value === 0) return
    if (hold) clearInterval(tick)
    else run(leftMs.value)
  },
)
onBeforeUnmount(() => clearInterval(tick))

// Same sounds as the pantomime clock (TU-06): tick in the last ten seconds, a bell at the end.
watch(left, (s, old) => {
  if (endsAt.value === null) return
  const cue = countdownCue(old, s, true)
  if (cue) getSoundOutput().play(cue)
})
</script>

<style scoped>
.card-timer {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  min-width: 10.5rem;
  font-variant-numeric: tabular-nums;
}
.ring {
  width: 2.1rem;
  height: 2.1rem;
  flex: none;
  fill: none;
  stroke-width: 4;
}
.track {
  stroke: rgba(255, 255, 255, 0.2);
}
.left {
  stroke: var(--gold-light);
  stroke-dasharray: 1;
  transform: rotate(-90deg);
  transform-origin: center;
}
.hand {
  stroke: currentColor;
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.running .value {
  min-width: 2ch;
  font-size: 1.9rem;
  font-weight: 800;
  line-height: 1;
}
.soon .left {
  stroke: #ff8a7a;
}
.soon .value,
.over .value {
  color: #ffb3a8;
}
.over .value {
  font-size: 1.3rem;
  font-weight: 800;
}
</style>
