<template>
  <section v-if="mg" class="t-panel enter" aria-labelledby="intro-title">
    <p class="t-kicker">Minispiel {{ mg.number }}</p>
    <div class="t-panel-body">
      <h2 id="intro-title" class="t-title">{{ info.title }}</h2>
      <p v-if="mg.doubled" class="t-badge gold double">Schneesturm: Dieses Minispiel zählt doppelt!</p>
      <p class="t-muted">{{ info.explanation }}</p>
      <p v-if="mg.format === 'Pantomime'" class="t-text">
        <strong>{{ nameOf(view, mg.performerSeat) }}</strong> stellt dar.
      </p>
      <p v-else-if="mg.duel" class="t-text">
        Duell: <strong>{{ nameOf(view, mg.duel.seats[0]) }}</strong> gegen <strong>{{ nameOf(view, mg.duel.seats[1]) }}</strong>
      </p>
      <p v-else-if="mg.question" class="t-text question">{{ mg.question }}</p>
    </div>
    <div class="t-actions">
      <button
        type="button"
        class="t-btn primary"
        :disabled="disabled"
        @click="act({ type: 'OpenMinigameInput', taskId: mg.taskId })"
      >
        Eingabe starten
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { GameCommand } from '../../net/commands'
import type { BoardView } from '../../types/views'
import { FORMAT_INFO, nameOf } from './logic'

const props = defineProps<{
  view: BoardView
  disabled: boolean
  act: (cmd: GameCommand) => Promise<boolean>
}>()
const mg = computed(() => props.view.minigame)
const info = computed(() => FORMAT_INFO[mg.value?.format ?? 'Estimate'])
</script>

<style scoped>
.question {
  font-family: var(--font-display);
  font-size: 1.5rem;
  padding: 0.6rem 1rem;
  border-left: 4px solid var(--gold);
  background: rgba(255, 255, 255, 0.05);
  border-radius: 0 12px 12px 0;
}
.double {
  align-self: flex-start;
  font-size: 1rem;
  margin: 0;
}
</style>
