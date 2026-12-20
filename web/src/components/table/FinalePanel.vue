<template>
  <section v-if="view.phase === 'MissionReveal'" class="t-panel enter" aria-labelledby="finale-title">
    <p class="t-kicker">Finale</p>
    <div class="t-panel-body">
      <h2 id="finale-title" class="t-title">Missionen aufdecken</h2>
      <p class="t-muted">Wer mag, liest die eigene Mission vor. Ohne Handy: am iPad geheim anzeigen lassen.</p>
      <ul class="t-list">
        <li v-for="p in view.players" :key="p.seat" class="t-row">
          <FigureToken :figure="p.figure" :name="p.name" />
          <span class="t-grow">{{ p.name }}</span>
          <button type="button" class="t-btn small" :disabled="disabled" @click="emit('secret', p.seat)">
            Mission von {{ p.name }} zeigen
          </button>
        </li>
      </ul>
    </div>
    <div class="t-actions">
      <button type="button" class="t-btn primary" :disabled="disabled" @click="act({ type: 'Continue' })">Weiter zum Quiz</button>
    </div>
  </section>

  <section v-else class="t-panel compact enter" aria-labelledby="finale-title">
    <p class="t-kicker">Finale</p>
    <h2 id="finale-title" class="t-title">Abschlussquiz</h2>
    <p class="t-text">Alle antworten geheim – per Handy oder am iPad. Jede richtige Antwort bringt 1 Stern.</p>
    <div class="t-actions">
      <button type="button" class="t-btn primary" :disabled="disabled" @click="act({ type: 'Continue' })">
        Abschlussquiz starten
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { GameCommand } from '../../net/commands'
import type { BoardView } from '../../types/views'
import FigureToken from './FigureToken.vue'

defineProps<{
  view: BoardView
  disabled: boolean
  act: (cmd: GameCommand) => Promise<boolean>
}>()
const emit = defineEmits<{ secret: [seat: number] }>()
</script>
