<template>
  <div class="versus" :class="size" role="group" :aria-label="`${nameA} gegen ${nameB}`">
    <div v-for="(p, i) in fighters" :key="p.seat" class="fighter" :class="[i === 0 ? 'left' : 'right', { win: winnerSeat === p.seat }]">
      <span class="stand"><span class="edge"><FigureHead class="head" :figure="p.figure" :mood="mood(p.seat, i)" /></span></span>
      <span class="name">{{ p.name }}</span>
      <span v-if="status?.[i]" class="t-badge" :class="status[i]!.ok ? 'ok' : ''">{{ status[i]!.text }}</span>
    </div>
    <div class="vs" aria-hidden="true">
      <span class="vs-text">VS</span>
      <span v-if="score" class="score">{{ score }}</span>
    </div>
    <p v-if="score" class="sr-only">Stand {{ score }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { BoardView, PlayerSummary } from '../../types/views'
import FigureHead, { type FigureMood } from '../duel/FigureHead.vue'
import { nameOf } from './logic'

const props = defineProps<{
  view: Pick<BoardView, 'players'>
  seats: readonly number[]
  size?: 'big' | 'normal'
  /** „1 : 0“ under the VS, or nothing. */
  score?: string | null
  winnerSeat?: number | null
  /** Optional badge per side (e.g. „hat gewählt ✓“). */
  status?: ({ text: string; ok: boolean } | null)[]
}>()

const fighters = computed<PlayerSummary[]>(() =>
  props.seats.map(
    (s) =>
      props.view.players[s] ?? { seat: s, name: nameOf(props.view, s), figure: 'santa', position: 0, stars: 0, giftsOpened: 0, giftsTotal: 0, connected: false },
  ),
)
const nameA = computed(() => fighters.value[0]?.name ?? '')
const nameB = computed(() => fighters.value[1]?.name ?? '')

function mood(seat: number, i: number): FigureMood {
  if (props.winnerSeat != null) return props.winnerSeat === seat ? 'happy' : 'sad'
  return props.status?.[i]?.ok ? 'happy' : 'ready'
}
</script>

<style scoped>
.versus {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  border-radius: 16px;
  background:
    radial-gradient(ellipse at 25% 50%, rgba(220, 51, 64, 0.22), transparent 60%),
    radial-gradient(ellipse at 75% 50%, rgba(47, 111, 181, 0.25), transparent 60%),
    rgba(255, 255, 255, 0.04);
}
.fighter {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  min-width: 0;
}
.fighter.right {
  flex-direction: row-reverse;
  text-align: right;
  /* grid column 3 */
  grid-column: 3;
  grid-row: 1;
}
.fighter.left {
  grid-column: 1;
  grid-row: 1;
}
.vs {
  grid-column: 2;
  grid-row: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.1rem;
}
/* Snowy plinth in the side's colour, the figure looks over its edge. */
.stand {
  flex: none;
  position: relative;
  width: 84px;
  height: 84px;
  border-radius: 24px;
  background: radial-gradient(circle at 50% 30%, #e2606a, #8f1922);
  border: 3px solid rgba(255, 255, 255, 0.85);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.4);
}
.right .stand {
  background: radial-gradient(circle at 50% 30%, #6fa3dd, #1f4f8a);
}
.edge {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: end center;
  /* Hats and antlers may stick out at the top, the bust ends at the bottom edge. */
  clip-path: inset(-40% -20% 0 -20% round 0 0 20px 20px);
}
.head {
  width: 78px;
  transform-origin: 50% 100%;
}
/* The two lean towards each other. */
.left .head {
  transform: rotate(5deg);
}
.right .head {
  transform: rotate(-5deg);
}
.name {
  font-family: var(--font-display);
  font-size: 1.5rem;
  color: var(--snow);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fighter .t-badge {
  flex: none;
}
.win .stand {
  border-color: var(--gold-light);
  box-shadow:
    0 0 0 4px var(--gold),
    0 0 24px rgba(255, 200, 116, 0.8);
}
.win .name {
  color: var(--gold-light);
}
.vs-text {
  font-family: var(--font-display);
  font-weight: 800;
  font-size: 1.8rem;
  letter-spacing: 0.04em;
  color: var(--gold-light);
  text-shadow:
    0 2px 0 #7a1f2b,
    0 0 18px rgba(224, 165, 38, 0.6);
}
.score {
  font-size: 1.6rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.big {
  padding: 1rem 1.25rem;
}
.big .stand {
  width: 150px;
  height: 150px;
  border-width: 4px;
  border-radius: 36px;
}
.big .edge {
  clip-path: inset(-40% -20% 0 -20% round 0 0 31px 31px);
}
.big .head {
  width: 140px;
}
.big .name {
  font-size: 2rem;
}
.big .vs-text {
  font-size: 3rem;
}
@media (prefers-reduced-motion: no-preference) {
  .big .vs-text {
    animation: vs-pulse 1.6s ease-in-out infinite;
  }
  .big .left .head {
    animation: lean-left 1.6s ease-in-out infinite;
  }
  .big .right .head {
    animation: lean-right 1.6s ease-in-out infinite;
  }
}
@keyframes vs-pulse {
  50% {
    transform: scale(1.12);
  }
}
@keyframes lean-left {
  50% {
    transform: rotate(10deg) translateX(5px);
  }
}
@keyframes lean-right {
  50% {
    transform: rotate(-10deg) translateX(-5px);
  }
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
