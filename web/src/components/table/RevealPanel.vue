<template>
  <section v-if="mg && reveal" class="t-panel enter reveal" aria-labelledby="reveal-title">
    <p class="t-kicker">{{ mg.format === 'FinalQuiz' ? `Abschlussquiz · Frage ${mg.number}` : `Minispiel ${mg.number} · Auflösung` }}</p>
    <div class="t-panel-body">
      <h2 id="reveal-title" class="t-title">{{ FORMAT_INFO[mg.format].title }}</h2>
      <p v-if="mg.question" class="t-muted question">{{ mg.question }}</p>

      <p v-if="reveal.solution" class="solution">
        <span class="label">{{ mg.format === 'Pantomime' ? 'Begriff' : mg.format === 'FinalQuiz' ? 'Richtige Antwort' : 'Lösung' }}:</span>
        {{ reveal.solution }}
      </p>
      <p v-if="reveal.explanation" class="t-muted">{{ reveal.explanation }}</p>

      <!-- Estimate: all guesses, closest first -->
      <ol v-if="reveal.estimates" class="t-list" aria-label="Tipps">
        <li v-for="e in estimates" :key="e.seat" class="t-row" :class="{ win: isWinner(e.seat) }">
          <FigureToken :figure="player(e.seat).figure" :name="player(e.seat).name" />
          <span class="t-grow">{{ player(e.seat).name }}</span>
          <span class="value">{{ groupDigits(e.value) }}</span>
          <span class="dist">{{ e.distance === 0 ? 'genau!' : `± ${groupDigits(e.distance)}` }}</span>
          <span v-if="points(e.seat)" class="t-badge gold">+{{ points(e.seat) }} ★</span>
        </li>
        <li v-if="estimates.length === 0" class="t-row">Niemand hat geschätzt.</li>
      </ol>

      <!-- Would rather: totals only -->
      <ol v-if="reveal.voteTotals" class="t-list" aria-label="Stimmen">
        <li v-for="v in reveal.voteTotals" :key="v.seat" class="t-row">
          <FigureToken :figure="player(v.seat).figure" :name="player(v.seat).name" />
          <span class="t-grow">{{ player(v.seat).name }}</span>
          <span class="value">{{ v.count }} {{ v.count === 1 ? 'Stimme' : 'Stimmen' }}</span>
        </li>
        <li v-if="reveal.voteTotals.length === 0" class="t-row">Keine Stimmen abgegeben.</li>
      </ol>

      <!-- Pantomime -->
      <p v-if="mg.format === 'Pantomime'" class="t-text">
        <template v-if="reveal.guesserSeat !== null">
          {{ nameOf(view, reveal.guesserSeat) }} hat die Pantomime von {{ nameOf(view, mg.performerSeat) }} erraten.
        </template>
        <template v-else>Diesmal nicht erraten.</template>
      </p>

      <!-- Quiz -->
      <p v-if="reveal.correctSeats" class="t-text">
        {{ reveal.correctSeats.length ? `Richtig: ${joinNames(reveal.correctSeats.map((s) => nameOf(view, s)))}` : 'Niemand lag richtig.' }}
      </p>

      <!-- Duels: minimal line until the duel UI exists -->
      <p v-if="mg.duel" class="winners" role="status">{{ duelResultText(view, mg.duel, reveal) }}</p>

      <p v-else class="winners" role="status">
        <strong>{{ reveal.winners.length ? 'Sterne:' : '' }}</strong> {{ winnersText(view, reveal) }}
        <span v-if="mg.doubled && reveal.winners.length" class="t-badge gold">doppelt durch Schneesturm</span>
      </p>
    </div>
    <div class="t-actions">
      <button type="button" class="t-btn ghost" :disabled="disabled" @click="act({ type: 'ReopenInput', taskId: mg.taskId })">
        Zurück zur Eingabe
      </button>
      <span class="t-spacer"></span>
      <button type="button" class="t-btn primary" :disabled="disabled" @click="act({ type: 'ConfirmMinigame', taskId: mg.taskId })">
        Sterne vergeben
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { GameCommand } from '../../net/commands'
import type { BoardView, PlayerSummary } from '../../types/views'
import FigureToken from './FigureToken.vue'
import { FORMAT_INFO, duelResultText, groupDigits, joinNames, nameOf, sortEstimates, winnersText } from './logic'

const props = defineProps<{
  view: BoardView
  disabled: boolean
  act: (cmd: GameCommand) => Promise<boolean>
}>()

const mg = computed(() => props.view.minigame)
const reveal = computed(() => mg.value?.reveal ?? null)
const estimates = computed(() => sortEstimates(reveal.value?.estimates ?? []))
const player = (seat: number): PlayerSummary =>
  props.view.players[seat] ?? { seat, name: `Platz ${seat + 1}`, figure: 'santa', position: 0, stars: 0, giftsOpened: 0, giftsTotal: 0, connected: false }
const isWinner = (seat: number) => reveal.value?.winners.includes(seat) ?? false
const points = (seat: number) => reveal.value?.points.find((p) => p.seat === seat)?.amount ?? 0
</script>

<style scoped>
.question {
  font-size: 1.1rem;
}
.solution {
  margin: 0;
  padding: 0.6rem 1rem;
  border-radius: 12px;
  background: rgba(31, 107, 66, 0.45);
  border: 1px solid #3a9a63;
  font-size: 1.4rem;
  font-weight: 700;
}
.solution .label {
  font-weight: 400;
  opacity: 0.85;
}
.value {
  font-size: 1.2rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.dist {
  min-width: 6rem;
  text-align: right;
  opacity: 0.8;
  font-variant-numeric: tabular-nums;
}
.winners {
  margin: 0;
  font-size: 1.25rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
}
</style>
