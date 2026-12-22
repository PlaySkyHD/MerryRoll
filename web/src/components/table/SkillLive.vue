<template>
  <!-- TU-18: live score of both duelists, iPad hand-over and manual points per lane. TU-33: in an open round with a stage per duelist. -->
  <div class="live" :class="{ arena }" data-testid="skill-live">
    <div class="top">
      <!-- Race: both bars grow from the middle outwards on the same scale. -->
      <div class="race">
        <slot name="title" />
        <div class="race-side left" aria-hidden="true"><span class="fill" :style="{ width: `${(shares[0] ?? 0) * 100}%` }"></span></div>
        <p :key="turnText ?? ''" class="race-text" :class="{ turn: turnText }" role="status">{{ turnText ?? leadLine }}</p>
        <div class="race-side right" aria-hidden="true"><span class="fill" :style="{ width: `${(shares[1] ?? 0) * 100}%` }"></span></div>
      </div>
    </div>

    <div class="lanes">
      <article
        v-for="(lane, i) in lanes"
        :key="lane.seat"
        class="lane"
        :class="[i === 0 ? 'left' : 'right', { done: lane.finished, win: winnerSeat === lane.seat, lead: leader === lane.seat, cheering: moments[lane.seat]?.cheer }]"
        :data-testid="`skill-lane-${lane.seat}`"
      >
        <header class="lane-head">
          <FigureHead v-if="arena" class="small-head" :figure="player(lane.seat).figure" :mood="mood(lane)" />
          <div class="who">
            <span class="lane-name">{{ player(lane.seat).name }}</span>
            <template v-if="arena">
              <strong v-if="moments[lane.seat]" :key="moments[lane.seat]!.text" class="moment" :data-testid="`skill-moment-${lane.seat}`">{{ moments[lane.seat]!.text }}</strong>
              <span v-else-if="fans(lane.seat).length" class="fans">
                <FigureHead v-for="f in fans(lane.seat)" :key="f.seat" class="fan" :figure="f.figure" :mood="leader === lane.seat ? 'happy' : 'neutral'" />
                <span class="fan-text"><span class="fan-names">{{ joinNames(fans(lane.seat).map((f) => f.name)) }}&nbsp;</span>{{ fans(lane.seat).length > 1 ? 'tippen' : 'tippt' }}<span class="fan-target"> auf {{ player(lane.seat).name }}</span></span>
              </span>
            </template>
          </div>
          <span class="t-badge" :class="{ ok: lane.finished }">{{ laneStatus(lane) }}</span>
          <p v-if="arena" class="lane-score" :data-testid="`skill-score-${lane.seat}`">
            <b :key="lane.score" :class="{ pop: lane.score > 0 }">{{ lane.score }}</b><span class="unit">{{ lane.score === 1 ? 'Punkt' : 'Punkte' }}</span>
          </p>
        </header>
        <DuelStage
          v-if="arena"
          :key="`${taskId}-${round}`"
          :game="skill.game"
          :seed="skill.seed!"
          :attempts="skill.attempts"
          :task-id="taskId!"
          :round="round!"
          :lane="skill.lanes[i]!"
          :player="player(lane.seat)"
          :hidden="hidden ?? false"
          @flying="hold(lane.seat, $event)"
          @cheer="say(lane.seat, CHEERS[skill.game], true)"
        />
        <div v-else class="lane-main">
          <FigureHead class="head" :figure="player(lane.seat).figure" :mood="mood(lane)" />
          <p class="lane-score" :data-testid="`skill-score-${lane.seat}`">
            <b :key="lane.score" :class="{ pop: controls && lane.score > 0 }">{{ lane.score }}</b><span class="unit">{{ lane.score === 1 ? 'Punkt' : 'Punkte' }}</span>
          </p>
        </div>
        <div class="lane-foot">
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
        </div>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, reactive, ref, watch } from 'vue'
import type { BoardView, DuelTip, PlayerSummary, SkillDuel, SkillLane } from '../../types/views'
import FigureHead, { type FigureMood } from '../duel/FigureHead.vue'
import type { SkillGameId } from '../skill/contract'
import DuelStage from '../skill/DuelStage.vue'
import { lastAttemptText, SKILL_GAMES } from '../skill/registry'
import { leadText, raceShares } from './duel'
import { duelHoldKey } from './duelHold'
import { joinNames } from './logic'

const props = defineProps<{
  view: Pick<BoardView, 'players'>
  skill: SkillDuel
  /** Show hand-over and manual entry (round open). */
  controls: boolean
  disabled: boolean
  winnerSeat?: number | null
  /** Open round: with these the shots of both phones are replayed (TU-33). */
  taskId?: string
  round?: number
  tips?: DuelTip[]
  /** The hand-over covers everything. */
  hidden?: boolean
}>()
const emit = defineEmits<{ play: [seat: number]; enter: [seat: number] }>()

const info = computed(() => SKILL_GAMES[props.skill.game])
const player = (seat: number): PlayerSummary =>
  props.view.players[seat] ?? { seat, name: `Platz ${seat + 1}`, figure: 'santa', position: 0, stars: 0, giftsOpened: 0, giftsTotal: 0, connected: false }
const fans = (seat: number) => (props.tips ?? []).filter((t) => t.tipSeat === seat).map((t) => player(t.seat))

const arena = computed(() => props.controls && props.skill.seed !== null && !!props.taskId && props.round !== undefined)

/** While a shot is in the air its lane keeps the score of before, so nothing is given away. */
const held = reactive<Record<number, SkillLane | undefined>>({})
const duelHold = inject(duelHoldKey, null)
function hold(seat: number, on: boolean) {
  duelHold?.flying(seat, on)
  if (!on) delete held[seat]
  else held[seat] = props.skill.lanes.find((l) => l.seat === seat)
}
const lanes = computed(() => props.skill.lanes.map((l) => (arena.value ? held[l.seat] : undefined) ?? l))
const shown = computed<SkillDuel>(() => ({ ...props.skill, lanes: lanes.value }))

const shares = computed(() => raceShares(shown.value))
const leadLine = computed(() => leadText(props.view, shown.value))
const leader = computed(() => {
  const [a, b] = lanes.value
  if (!a || !b || a.score === b.score) return null
  return a.score > b.score ? a.seat : b.seat
})
function mood(lane: SkillLane): FigureMood {
  if (props.winnerSeat != null) return props.winnerSeat === lane.seat ? 'happy' : 'sad'
  return leader.value === lane.seat || lane.finished ? 'happy' : 'ready'
}

// --- small moments: top hit, last attempt, new leader ---
const CHEERS: Record<SkillGameId, string> = { targetThrow: 'Volltreffer!', cookieFlick: 'Perfekt!', baublePong: 'Eine Trefferserie!', sledGolf: 'Mit einem Stoß!' }
const moments = reactive<Record<number, { text: string; cheer: boolean } | undefined>>({})
const waiting: Record<number, { text: string; cheer: boolean }[]> = {}
const timers = new Set<ReturnType<typeof setTimeout>>()
onBeforeUnmount(() => timers.forEach(clearTimeout))
function later(fn: () => void, ms: number) {
  const t = setTimeout(() => {
    timers.delete(t)
    fn()
  }, ms)
  timers.add(t)
}
/** One after the other in the header of the lane, never on the stage. */
function say(seat: number, text: string, cheer = false) {
  const list = (waiting[seat] ??= [])
  list.push({ text, cheer })
  if (!moments[seat]) next(seat)
}
function next(seat: number) {
  moments[seat] = waiting[seat]?.shift()
  if (moments[seat]) later(() => next(seat), 2000)
}
watch(
  () => lanes.value.map((l) => [l.seat, l.finished ? -1 : l.attemptPoints.length] as const),
  (now, before) => {
    if (!arena.value) return
    now.forEach(([seat, n], i) => {
      if (n > 0 && n === props.skill.attempts - 1 && before[i]?.[1] === n - 1) say(seat, lastAttemptText(props.skill.game))
    })
  },
)
const turnText = ref<string | null>(null)
let front: number | null = leader.value
watch(leader, (seat) => {
  if (seat === null) return
  if (arena.value && front !== null && front !== seat) {
    const text = `Führungswechsel! ${player(seat).name} liegt vorn`
    turnText.value = text
    later(() => {
      if (turnText.value === text) turnText.value = null
    }, 2600)
  }
  front = seat
})

/** Host-entered totals have no per-attempt points; then no pips. */
const pipCount = (lane: SkillLane) => (lane.finished && lane.attemptPoints.length === 0 ? 0 : props.skill.attempts)

function laneStatus(lane: SkillLane): string {
  if (lane.finished) return 'fertig ✓'
  if (!props.controls) return lane.attemptPoints.length ? `${lane.attemptPoints.length}/${props.skill.attempts}` : 'wartet'
  if (lane.attemptPoints.length === 0) return player(lane.seat).connected ? 'spielt am Handy …' : 'kein Handy'
  return `${lane.attemptPoints.length} von ${props.skill.attempts} gespielt`
}
</script>

<style>
/* The panel around the two stages uses the whole dock. */
.t-panel.wide:has(.live.arena) {
  --t-panel-w: 1342px;
  height: 100%;
  padding: 0.7rem 0.9rem;
  gap: 0.6rem;
}
.t-panel.wide:has(.live.arena) > .head {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}
.t-panel-body:has(> .live.arena) {
  flex: 1;
  overflow: hidden;
}
</style>

<style scoped>
.live {
  display: grid;
  gap: 0.7rem;
}
.arena {
  flex: 1;
  min-height: 0;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 0.6rem;
}
/* Reveal: the bars stand below the lanes. */
.live:not(.arena) .top {
  order: 2;
}
/* The text stands exactly between the lanes, the title shares the left half with its bar. */
.arena .race {
  grid-template-columns: minmax(0, 1fr) 11.5vw auto 11.5vw minmax(0, 1fr);
}
.arena .lane {
  grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr);
  align-content: stretch;
  gap: 0.5rem;
  padding: 0.45rem 0.6rem 0.55rem;
}
.small-head {
  flex: none;
  height: 58px;
}
.who {
  flex: 1;
  min-width: 0;
  display: grid;
}
.arena .lane-name {
  font-size: 1.55rem;
  line-height: 1.15;
}
.fans {
  display: flex;
  align-items: center;
  gap: 0.2rem;
  min-width: 0;
  height: 1.7rem;
  overflow: hidden;
  white-space: nowrap;
  font-size: 0.95rem;
  font-weight: 600;
  color: #dfe8fb;
}
.fan-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fan {
  flex: none;
  height: 26px;
}
.moment {
  justify-self: start;
  height: 1.7rem;
  padding: 0 0.7rem;
  border-radius: 999px;
  background: var(--gold-light);
  color: #6b1220;
  font-size: 1.1rem;
  line-height: 1.7rem;
  white-space: nowrap;
}
.arena .lane-score {
  min-width: 4.6rem;
}
.arena .lane-score b {
  font-size: 3rem;
  line-height: 0.95;
  font-variant-numeric: lining-nums tabular-nums;
}
.arena .unit {
  font-size: 0.95rem;
}
.lane-foot {
  display: contents;
}
.arena .lane-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.arena .pips {
  flex-wrap: nowrap;
  gap: 0.3rem;
}
.arena .pips li {
  min-width: 2.3rem;
  height: 2.3rem;
  font-size: 1.15rem;
}
.arena .lane-actions {
  flex-wrap: nowrap;
}
.arena .lane-actions .t-btn {
  min-height: 44px;
  white-space: nowrap;
}
@media (max-width: 1100px) {
  .fan-target {
    display: none;
  }
}
@media (max-width: 1250px) {
  .fan-names {
    display: none;
  }
  .arena .race {
    gap: 0.5rem;
    grid-template-columns: minmax(0, 1fr) 9vw auto 9vw minmax(0, 1fr);
  }
  .arena .race-text {
    min-width: 0;
    font-size: 1.15rem;
  }
  .arena .pips {
    gap: 0.2rem;
  }
  .arena .pips li {
    min-width: 1.75rem;
    height: 1.75rem;
    border-width: 2px;
    font-size: 1rem;
  }
  .arena .lane-actions .t-btn {
    padding: 0 0.6rem;
    font-size: 0.92rem;
  }
}
.lanes {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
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
@media (prefers-reduced-motion: no-preference) {
  .moment,
  .race-text.turn {
    animation: pop-in 0.45s cubic-bezier(0.3, 1.6, 0.5, 1);
  }
  .arena .cheering .small-head,
  .arena .cheering .fan {
    animation: cheer 0.4s ease-in-out infinite;
  }
  .arena .cheering {
    animation: glow 0.5s ease-in-out 4 alternate;
  }
}
@keyframes pop-in {
  0% {
    transform: scale(0.6);
    opacity: 0;
  }
}
@keyframes glow {
  to {
    border-color: var(--gold-light);
    box-shadow: 0 0 26px rgba(255, 214, 120, 0.55);
  }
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
