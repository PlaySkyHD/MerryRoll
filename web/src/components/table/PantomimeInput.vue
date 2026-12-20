<template>
  <div v-if="mg" class="t-panel-body pantomime">
    <div class="performer">
      <h2 id="input-title" class="t-title">Pantomime: {{ performer }} stellt dar</h2>
      <button type="button" class="t-btn" :disabled="disabled || mg.performerSeat === null" @click="emit('secret', mg.performerSeat!)">
        Begriff geheim zeigen
      </button>
    </div>

    <div class="guess">
      <p class="now">Jetzt raten!</p>
      <p class="clock" :class="{ over: seconds === 0 }" role="timer" :aria-label="`Noch ${seconds} Sekunden`">
        {{ seconds === 0 ? 'Zeit um!' : formatClock(seconds) }}
      </p>
      <div class="timer-buttons">
        <button v-if="!running" type="button" class="t-btn good" :disabled="disabled" @click="timer('Start')">
          {{ seconds < (mg.timer?.durationSeconds ?? 45) && seconds > 0 ? 'Timer fortsetzen' : 'Timer starten' }}
        </button>
        <button v-else type="button" class="t-btn" :disabled="disabled" @click="timer('Pause')">Timer anhalten</button>
        <button type="button" class="t-btn ghost" :disabled="disabled" @click="timer('Reset')">Zurücksetzen</button>
      </div>
    </div>

    <p class="t-muted">Wer hat es zuerst erraten?</p>
    <div class="t-chooser" role="group" aria-label="Wer hat es erraten?">
      <button
        v-for="p in guessers"
        :key="p.seat"
        type="button"
        class="t-btn"
        :aria-pressed="choice === p.seat"
        @click="choice = p.seat"
      >
        <FigureToken :figure="p.figure" :name="p.name" />{{ p.name }}
      </button>
      <button type="button" class="t-btn" :aria-pressed="choice === 'none'" @click="choice = 'none'">Nicht erraten</button>
    </div>
  </div>
  <div class="t-actions">
    <span class="t-spacer"></span>
    <button type="button" class="t-btn primary" :disabled="disabled || choice === null" @click="close">Auflösen</button>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { GameCommand, TimerAction } from '../../net/commands'
import type { BoardView } from '../../types/views'
import FigureToken from './FigureToken.vue'
import { formatClock, nameOf, timerSeconds } from './logic'
import { countdownCue, getSoundOutput } from '../../audio'

const props = defineProps<{
  view: BoardView
  disabled: boolean
  act: (cmd: GameCommand) => Promise<boolean>
}>()
const emit = defineEmits<{ secret: [seat: number] }>()

const mg = computed(() => props.view.minigame)
const performer = computed(() => nameOf(props.view, mg.value?.performerSeat))
const guessers = computed(() => props.view.players.filter((p) => p.seat !== mg.value?.performerSeat))
const running = computed(() => mg.value?.timer?.running ?? false)

// Local countdown from the server snapshot.
const now = ref(Date.now())
const receivedAt = ref(Date.now())
watch(
  () => [mg.value?.timer?.remainingSeconds, mg.value?.timer?.running, props.view.version],
  () => {
    receivedAt.value = Date.now()
    now.value = receivedAt.value
  },
)
const tick = setInterval(() => (now.value = Date.now()), 250)
onBeforeUnmount(() => clearInterval(tick))
const seconds = computed(() =>
  timerSeconds(mg.value?.timer?.remainingSeconds ?? 45, running.value, receivedAt.value, now.value),
)

// Soft tick in the last ten seconds, a bell when the time is up (TU-06).
watch(seconds, (s, old) => {
  const cue = countdownCue(old, s, running.value)
  if (cue) getSoundOutput().play(cue)
})

const choice = ref<number | 'none' | null>(null)
watch(
  () => mg.value?.taskId,
  () => (choice.value = null),
)

function timer(action: TimerAction) {
  const m = mg.value
  if (m) void props.act({ type: 'PantomimeTimer', taskId: m.taskId, action })
}

function close() {
  const m = mg.value
  if (!m || choice.value === null) return
  void props.act({ type: 'CloseInput', taskId: m.taskId, pantomimeGuesser: choice.value === 'none' ? null : choice.value })
}
</script>

<style scoped>
.performer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}
.guess {
  display: flex;
  align-items: center;
  gap: 1.2rem;
  flex-wrap: wrap;
  padding: 0.5rem 1rem;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.06);
}
.now {
  margin: 0;
  font-family: var(--font-display);
  font-size: 2rem;
  color: var(--gold-light);
}
.clock {
  margin: 0;
  min-width: 5ch;
  font-size: 2.6rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.clock.over {
  color: #ff9b9b;
  font-size: 2rem;
}
.timer-buttons {
  display: flex;
  gap: 0.5rem;
  margin-left: auto;
}
</style>
