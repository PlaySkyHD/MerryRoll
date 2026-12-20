<template>
  <section v-if="results" class="t-panel wide enter results" aria-labelledby="results-title">
    <p class="t-kicker">Siegerehrung</p>
    <div class="t-panel-body">
      <h2 id="results-title" class="t-title headline">
        {{ results.winners.length > 1 ? 'Gemeinsame Sieger: ' : 'Gewonnen hat ' }}{{ winnerNames }}!
      </h2>

      <div class="podium" aria-hidden="true">
        <div v-for="s in podium" :key="s.seat" class="step" :class="`r${s.rank}`">
          <FigureToken :figure="player(s.seat).figure" :name="player(s.seat).name" size="lg" />
          <span class="pname">{{ player(s.seat).name }}</span>
          <span class="block">{{ s.rank }}.</span>
        </div>
      </div>

      <ol class="t-list" aria-label="Rangliste">
        <li v-for="s in results.standings" :key="s.seat" class="t-row" :class="{ win: s.rank === 1 }">
          <span class="rank">{{ s.rank }}.</span>
          <FigureToken :figure="player(s.seat).figure" :name="player(s.seat).name" />
          <span class="name">{{ player(s.seat).name }}</span>
          <span class="stars" :aria-label="`${s.stars} Sterne`">{{ s.stars }} ★</span>
          <span class="stats">
            <span>Sechsen: {{ s.sixes }}</span>
            <span>Minispielsiege: {{ s.minigameWins }}</span>
            <span>Wichtelsterne verschenkt: {{ s.elfStarsGiven }}</span>
            <span>Quiz richtig: {{ s.quizCorrect }}</span>
          </span>
        </li>
      </ol>
    </div>
    <div class="t-actions">
      <button type="button" class="t-btn primary" @click="emit('home')">Zur Startseite</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { BoardView, PlayerSummary } from '../../types/views'
import FigureToken from './FigureToken.vue'
import { joinNames, nameOf } from './logic'

const props = defineProps<{ view: BoardView }>()
const emit = defineEmits<{ home: [] }>()

const results = computed(() => props.view.results)
const winnerNames = computed(() => joinNames((results.value?.winners ?? []).map((s) => nameOf(props.view, s))))
const player = (seat: number): PlayerSummary => props.view.players[seat]!
/** Up to three places, shown 2 – 1 – 3 like a podium. */
const podium = computed(() => {
  const top = (results.value?.standings ?? []).filter((s) => s.rank <= 3).slice(0, 3)
  return top.length === 3 ? [top[1]!, top[0]!, top[2]!] : top
})
</script>

<style scoped>
.results {
  --t-panel-w: 960px;
}
.headline {
  font-size: 2rem;
  text-align: center;
}
.podium {
  display: flex;
  justify-content: center;
  align-items: flex-end;
  gap: 0.8rem;
}
.step {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
  width: 150px;
}
.pname {
  font-weight: 700;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.block {
  width: 100%;
  display: grid;
  place-items: center;
  border-radius: 10px 10px 0 0;
  background: linear-gradient(180deg, var(--gold-light), var(--gold));
  color: #1b1405;
  font-weight: 800;
  font-size: 1.3rem;
}
.r1 .block {
  height: 64px;
}
.r2 .block {
  height: 44px;
  background: linear-gradient(180deg, #e8ecf4, #aab4c8);
}
.r3 .block {
  height: 30px;
  background: linear-gradient(180deg, #e2b48a, #b8733a);
}
.rank {
  width: 2ch;
  font-weight: 800;
  font-size: 1.2rem;
}
.name {
  width: 9rem;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.stars {
  width: 4.5rem;
  font-size: 1.3rem;
  font-weight: 800;
  color: var(--gold-light);
}
.stats {
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  gap: 0.15rem 1rem;
  font-size: 0.9rem;
  opacity: 0.85;
}
</style>
