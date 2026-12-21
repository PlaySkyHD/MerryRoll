<template>
  <div class="versus" :class="size" role="group" :aria-label="`${nameA} gegen ${nameB}`">
    <div v-for="(p, i) in fighters" :key="p.seat" class="fighter" :class="[i === 0 ? 'left' : 'right', { win: winnerSeat === p.seat }]">
      <span class="token" :style="{ background: FIGURE_META[p.figure].color }" aria-hidden="true">{{ initial(p.name) }}</span>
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
import { FIGURE_META } from '../../board/figures'
import type { BoardView, PlayerSummary } from '../../types/views'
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
const initial = (n: string) => n.trim().slice(0, 1).toUpperCase() || '?'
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
.token {
  flex: none;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: #fff;
  font-weight: 800;
  font-size: 1.7rem;
  border: 3px solid rgba(255, 255, 255, 0.9);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.4);
}
/* The two tokens lean towards each other. */
.left .token {
  transform: rotate(8deg);
}
.right .token {
  transform: rotate(-8deg);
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
.win .token {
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
.big .token {
  width: 96px;
  height: 96px;
  font-size: 2.6rem;
  border-width: 4px;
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
  .big .left .token {
    animation: lean-left 1.6s ease-in-out infinite;
  }
  .big .right .token {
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
    transform: rotate(14deg) translateX(6px);
  }
}
@keyframes lean-right {
  50% {
    transform: rotate(-14deg) translateX(-6px);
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
