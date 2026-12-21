<template>
  <!-- TU-18: live score of both duelists, iPad hand-over and manual points per lane -->
  <div class="lanes" data-testid="skill-live">
    <article
      v-for="(lane, i) in skill.lanes"
      :key="lane.seat"
      class="lane"
      :class="[i === 0 ? 'left' : 'right', { done: lane.finished, win: winnerSeat === lane.seat }]"
      :data-testid="`skill-lane-${lane.seat}`"
    >
      <header class="lane-head">
        <span class="token" :style="{ background: FIGURE_META[player(lane.seat).figure].color }" aria-hidden="true">
          {{ player(lane.seat).name.slice(0, 1).toUpperCase() }}
        </span>
        <span class="lane-name">{{ player(lane.seat).name }}</span>
        <span class="t-badge" :class="{ ok: lane.finished }">{{ laneStatus(lane) }}</span>
      </header>
      <p class="lane-score" :data-testid="`skill-score-${lane.seat}`">
        {{ lane.score }}<span class="unit">{{ lane.score === 1 ? 'Punkt' : 'Punkte' }}</span>
      </p>
      <ol class="pips" :aria-label="`${info.attempt[1]} von ${player(lane.seat).name}`">
        <li v-for="k in pipCount(lane)" :key="k" :class="{ filled: lane.attemptPoints[k - 1] !== undefined }">
          {{ lane.attemptPoints[k - 1] ?? '' }}
        </li>
      </ol>
      <div v-if="controls" class="lane-actions">
        <button
          v-if="!lane.finished"
          type="button"
          class="t-btn small"
          :class="{ good: !player(lane.seat).connected }"
          :disabled="disabled"
          :data-testid="`skill-handover-${lane.seat}`"
          @click="emit('play', lane.seat)"
        >
          Am iPad spielen
        </button>
        <button type="button" class="t-btn small ghost" :disabled="disabled" :data-testid="`skill-enter-${lane.seat}`" @click="emit('enter', lane.seat)">
          {{ lane.finished ? 'Punkte ändern' : 'Punkte eintragen' }}
        </button>
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { FIGURE_META } from '../../board/figures'
import type { BoardView, PlayerSummary, SkillDuel, SkillLane } from '../../types/views'
import { SKILL_GAMES } from '../skill/registry'

const props = defineProps<{
  view: Pick<BoardView, 'players'>
  skill: SkillDuel
  /** Show hand-over and manual entry (round open). */
  controls: boolean
  disabled: boolean
  winnerSeat?: number | null
}>()
const emit = defineEmits<{ play: [seat: number]; enter: [seat: number] }>()

const info = computed(() => SKILL_GAMES[props.skill.game])
const player = (seat: number): PlayerSummary =>
  props.view.players[seat] ?? { seat, name: `Platz ${seat + 1}`, figure: 'santa', position: 0, stars: 0, giftsOpened: 0, giftsTotal: 0, connected: false }

/** Host-entered totals have no per-attempt points; then no pips. */
const pipCount = (lane: SkillLane) => (lane.finished && lane.attemptPoints.length === 0 ? 0 : props.skill.attempts)

function laneStatus(lane: SkillLane): string {
  if (lane.finished) return 'fertig ✓'
  if (!props.controls) return lane.attemptPoints.length ? `${lane.attemptPoints.length}/${props.skill.attempts}` : 'wartet'
  if (lane.attemptPoints.length === 0) return player(lane.seat).connected ? 'spielt am Handy …' : 'kein Handy'
  return `${info.value.attempt[0]} ${lane.attemptPoints.length}/${props.skill.attempts}`
}
</script>

<style scoped>
.lanes {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.8rem;
}
.lane {
  display: grid;
  gap: 0.5rem;
  padding: 0.8rem 1rem;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.05);
  border: 2px solid rgba(255, 255, 255, 0.12);
}
.lane.left {
  background: linear-gradient(160deg, rgba(220, 51, 64, 0.22), rgba(255, 255, 255, 0.04));
}
.lane.right {
  background: linear-gradient(200deg, rgba(47, 111, 181, 0.28), rgba(255, 255, 255, 0.04));
}
.lane.done {
  border-color: rgba(125, 211, 140, 0.6);
}
.lane.win {
  border-color: var(--gold);
  box-shadow: 0 0 0 2px var(--gold) inset;
}
.lane-head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.token {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 800;
  color: #fff;
  border: 2px solid rgba(255, 255, 255, 0.7);
}
.lane-name {
  flex: 1;
  min-width: 0;
  font-size: 1.3rem;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lane-score {
  margin: 0;
  text-align: center;
  font-family: var(--font-display);
  font-size: 3.4rem;
  line-height: 1;
  color: var(--gold-light, #ffd977);
}
.unit {
  margin-left: 0.4rem;
  font-family: inherit;
  font-size: 1.1rem;
  color: #fff;
  opacity: 0.8;
}
.pips {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.pips li {
  min-width: 2.4rem;
  height: 2.4rem;
  display: grid;
  place-items: center;
  border-radius: 999px;
  border: 2px dashed rgba(255, 255, 255, 0.3);
  font-weight: 800;
}
.pips li.filled {
  border-style: solid;
  border-color: var(--gold);
  background: rgba(224, 165, 38, 0.18);
}
.lane-actions {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.4rem;
}
</style>
