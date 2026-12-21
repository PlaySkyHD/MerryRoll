<template>
  <!-- TU-18: live score of both duelists, iPad hand-over and manual points per lane -->
  <div class="live" data-testid="skill-live">
    <div class="lanes">
      <article
        v-for="(lane, i) in skill.lanes"
        :key="lane.seat"
        class="lane"
        :class="[i === 0 ? 'left' : 'right', { done: lane.finished, win: winnerSeat === lane.seat, lead: leader === lane.seat }]"
        :data-testid="`skill-lane-${lane.seat}`"
      >
        <header class="lane-head">
          <span class="lane-name">{{ player(lane.seat).name }}</span>
          <span class="t-badge" :class="{ ok: lane.finished }">{{ laneStatus(lane) }}</span>
        </header>
        <div class="lane-main">
          <FigureHead class="head" :figure="player(lane.seat).figure" :mood="mood(lane)" />
          <p class="lane-score" :data-testid="`skill-score-${lane.seat}`">
            <b :key="lane.score" :class="{ pop: controls && lane.score > 0 }">{{ lane.score }}</b><span class="unit">{{ lane.score === 1 ? 'Punkt' : 'Punkte' }}</span>
          </p>
        </div>
        <ol class="pips" :aria-label="`${info.attempt[1]} von ${player(lane.seat).name}`">
          <li v-for="k in pipCount(lane)" :key="k" :class="{ filled: lane.attemptPoints[k - 1] !== undefined, zero: lane.attemptPoints[k - 1] === 0 }">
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

    <!-- Race: both bars grow from the middle outwards on the same scale. -->
    <div class="race">
      <div class="race-side left" aria-hidden="true"><span class="fill" :style="{ width: `${(shares[0] ?? 0) * 100}%` }"></span></div>
      <p class="race-text" role="status">{{ leadLine }}</p>
      <div class="race-side right" aria-hidden="true"><span class="fill" :style="{ width: `${(shares[1] ?? 0) * 100}%` }"></span></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { BoardView, PlayerSummary, SkillDuel, SkillLane } from '../../types/views'
import FigureHead, { type FigureMood } from '../duel/FigureHead.vue'
import { SKILL_GAMES } from '../skill/registry'
import { leadText, raceShares } from './duel'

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

const shares = computed(() => raceShares(props.skill))
const leadLine = computed(() => leadText(props.view, props.skill))
const leader = computed(() => {
  const [a, b] = props.skill.lanes
  if (!a || !b || a.score === b.score) return null
  return a.score > b.score ? a.seat : b.seat
})
function mood(lane: SkillLane): FigureMood {
  if (props.winnerSeat != null) return props.winnerSeat === lane.seat ? 'happy' : 'sad'
  return leader.value === lane.seat || lane.finished ? 'happy' : 'ready'
}

/** Host-entered totals have no per-attempt points; then no pips. */
const pipCount = (lane: SkillLane) => (lane.finished && lane.attemptPoints.length === 0 ? 0 : props.skill.attempts)

function laneStatus(lane: SkillLane): string {
  if (lane.finished) return 'fertig ✓'
  if (!props.controls) return lane.attemptPoints.length ? `${lane.attemptPoints.length}/${props.skill.attempts}` : 'wartet'
  if (lane.attemptPoints.length === 0) return player(lane.seat).connected ? 'spielt am Handy …' : 'kein Handy'
  return `${lane.attemptPoints.length} von ${props.skill.attempts} gespielt`
}
</script>

<style scoped>
.live {
  display: grid;
  gap: 0.7rem;
}
.lanes {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.8rem;
}
.lane {
  position: relative;
  display: grid;
  align-content: start;
  gap: 0.6rem;
  min-width: 0;
  padding: 0.8rem 1rem 1rem;
  border-radius: 22px;
  border: 3px solid rgba(255, 255, 255, 0.14);
}
.lane.left {
  background: linear-gradient(170deg, rgba(220, 51, 64, 0.5), rgba(122, 31, 43, 0.25));
}
.lane.right {
  background: linear-gradient(190deg, rgba(74, 137, 208, 0.5), rgba(31, 79, 138, 0.25));
}
.lane.lead {
  border-color: rgba(246, 210, 122, 0.75);
}
.lane.win {
  border-color: var(--gold);
  box-shadow:
    0 0 0 2px var(--gold) inset,
    0 0 22px rgba(255, 200, 116, 0.35);
}
.lane-head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.lane-name {
  flex: 1;
  min-width: 0;
  font-family: var(--font-display);
  font-size: 1.7rem;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lane-main {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.4rem;
}
.lane.right .lane-main {
  flex-direction: row-reverse;
}
.head {
  height: 132px;
  transform-origin: 50% 100%;
}
.lead .head,
.win .head {
  animation: cheer 1.1s ease-in-out infinite;
}
.lane-score {
  margin: 0;
  min-width: 7rem;
  display: grid;
  justify-items: center;
  color: var(--gold-light);
}
.lane-score b {
  font-family: var(--font-display);
  font-size: 6rem;
  line-height: 0.95;
  font-variant-numeric: tabular-nums;
}
.lane-score .pop {
  animation: pop 0.6s cubic-bezier(0.3, 1.6, 0.5, 1);
}
.unit {
  font-size: 1.2rem;
  font-weight: 700;
  color: #fff;
}
.pips {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.pips li {
  min-width: 2.9rem;
  height: 2.9rem;
  display: grid;
  place-items: center;
  border-radius: 999px;
  border: 2.5px dashed rgba(255, 255, 255, 0.4);
  font-size: 1.4rem;
  font-weight: 800;
}
.pips li.filled {
  border-style: solid;
  border-color: var(--gold-light);
  background: #fff3d6;
  color: #7a1f2b;
}
.pips li.zero {
  border-color: rgba(255, 255, 255, 0.45);
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
}
.lane-actions {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.race {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 0.8rem;
}
.race-side {
  height: 26px;
  border-radius: 999px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.1);
  border: 2px solid rgba(255, 255, 255, 0.18);
}
.fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  transition: width 0.7s cubic-bezier(0.3, 1.3, 0.5, 1);
}
.left .fill {
  margin-left: auto;
  background: linear-gradient(180deg, #ff8a86, #d7303c);
}
.right .fill {
  background: linear-gradient(180deg, #a5cdf7, #3f82cc);
}
.race-text {
  margin: 0;
  min-width: 16rem;
  text-align: center;
  font-size: 1.35rem;
  font-weight: 800;
  color: var(--gold-light);
}
@media (max-height: 850px) {
  .head {
    height: 100px;
  }
  .lane-score b {
    font-size: 4.6rem;
  }
}
@keyframes cheer {
  50% {
    transform: translateY(-7px) scale(0.98, 1.03);
  }
}
@keyframes pop {
  0% {
    transform: scale(0.6);
  }
  35% {
    transform: scale(1.35);
    color: #fff;
  }
}
</style>
