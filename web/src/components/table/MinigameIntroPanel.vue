<template>
  <section v-if="mg" class="t-panel enter" :class="{ wide: !!mg.duel }" aria-labelledby="intro-title">
    <p class="t-kicker">Minispiel {{ mg.number }}{{ mg.duel ? ' · Duell' : '' }}</p>
    <div class="t-panel-body">
      <h2 id="intro-title" class="t-title">{{ info.title }}</h2>
      <p v-if="mg.doubled" class="t-badge gold double">Schneesturm: Dieses Minispiel zählt doppelt!</p>
      <p class="t-muted">{{ info.explanation }}</p>
      <p v-if="mg.format === 'Pantomime'" class="t-text">
        <strong>{{ nameOf(view, mg.performerSeat) }}</strong> stellt dar.
      </p>
      <template v-else-if="mg.duel">
        <DuelVersus :view="view" :seats="mg.duel.seats" size="big" />
        <p class="t-text duel-line">
          <strong>{{ nameOf(view, mg.duel.seats[0]) }}</strong> gegen <strong>{{ nameOf(view, mg.duel.seats[1]) }}</strong> –
          die anderen drei tippen, wer gewinnt.
        </p>
        <p v-if="mg.duel.card?.material" class="t-muted">
          <strong>Bitte bereitlegen:</strong> {{ mg.duel.card.material }}
        </p>
      </template>
      <p v-else-if="mg.question" class="t-text question">{{ mg.question }}</p>
    </div>
    <div class="t-actions">
      <button v-if="mg.duel" type="button" class="t-btn ghost small" :disabled="disabled" data-testid="swap-duel" @click="swapOpen = true">
        Anderes Duell
      </button>
      <span class="t-spacer"></span>
      <button
        type="button"
        class="t-btn primary"
        :disabled="disabled"
        @click="act({ type: 'OpenMinigameInput', taskId: mg.taskId })"
      >
        {{ mg.duel ? 'Weiter zu den Tipps' : 'Eingabe starten' }}
      </button>
    </div>
  </section>
  <SwapDuelDialog v-if="mg && swapOpen" :current="mg.format" :disabled="disabled" @choose="swap" @cancel="swapOpen = false" />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { GameCommand } from '../../net/commands'
import type { BoardView, DuelFormat } from '../../types/views'
import DuelVersus from './DuelVersus.vue'
import SwapDuelDialog from './SwapDuelDialog.vue'
import { FORMAT_INFO, nameOf } from './logic'

const props = defineProps<{
  view: BoardView
  disabled: boolean
  act: (cmd: GameCommand) => Promise<boolean>
}>()
const mg = computed(() => props.view.minigame)
const info = computed(() => FORMAT_INFO[mg.value?.format ?? 'Estimate'])

// „Anderes Duell“ (TU-19): swap before anything was played.
const swapOpen = ref(false)
async function swap(kind: DuelFormat) {
  if (!mg.value) return
  const ok = await props.act({ type: 'SwapDuel', taskId: mg.value.taskId, kind })
  if (ok) swapOpen.value = false
}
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
.duel-line {
  text-align: center;
}
.double {
  align-self: flex-start;
  font-size: 1rem;
  margin: 0;
}
</style>
