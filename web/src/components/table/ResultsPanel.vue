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

      <div class="standing head" aria-hidden="true">
        <span class="rank"></span>
        <span class="tok"></span>
        <span class="name"></span>
        <span class="stars">Sterne</span>
        <span v-for="c in STAT_COLUMNS" :key="c.key" class="stat" :title="c.label">{{ c.short }}</span>
      </div>
      <ol class="t-list" aria-label="Rangliste">
        <li v-for="s in results.standings" :key="s.seat" class="t-row standing" :class="{ win: s.rank === 1 }">
          <span class="rank">{{ s.rank }}.</span>
          <FigureToken class="tok" :figure="player(s.seat).figure" :name="player(s.seat).name" />
          <span class="name">{{ player(s.seat).name }}</span>
          <span class="stars" :aria-label="`${s.stars} Sterne`">{{ s.stars }} ★</span>
          <span v-for="c in STAT_COLUMNS" :key="c.key" class="stat" :class="{ zero: s[c.key] === 0 }" :data-stat="c.key">
            <span class="sr">{{ c.label }}: </span>{{ s[c.key] }}
          </span>
        </li>
      </ol>

      <ResultsTimeline v-if="showTimeline" id="results-timeline" ref="timelineRef" :view="view" :entries="results.timeline" />
    </div>
    <div class="t-actions">
      <button
        type="button"
        class="t-btn"
        :aria-expanded="showTimeline"
        aria-controls="results-timeline"
        @click="toggleTimeline"
      >
        {{ showTimeline ? 'Verlauf ausblenden' : 'Ganzen Abend anzeigen' }}
      </button>
      <button v-if="canReplay" type="button" class="t-btn" @click="emit('replay')">Finale nochmal ansehen</button>
      <span class="t-spacer"></span>
      <button type="button" class="t-btn primary" @click="emit('home')">Zur Startseite</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type { BoardView, PlayerSummary, Standing } from '../../types/views'
import FigureToken from './FigureToken.vue'
import ResultsTimeline from './ResultsTimeline.vue'
import { joinNames, nameOf } from './logic'

const props = defineProps<{
  view: BoardView
  /** The 3D board can show the ceremony again (TU-32). */
  canReplay?: boolean
}>()
const emit = defineEmits<{ home: []; replay: [] }>()

type StatKey = 'sixes' | 'minigameWins' | 'duelWins' | 'duelTipsCorrect' | 'elfStarsGiven' | 'quizCorrect'
/** Column header (short) and full label (screen readers, tooltip, e2e text). */
const STAT_COLUMNS: readonly { key: StatKey & keyof Standing; short: string; label: string }[] = [
  { key: 'sixes', short: 'Sechsen', label: 'Sechsen' },
  { key: 'minigameWins', short: 'Minispiele', label: 'Minispielsiege' },
  { key: 'duelWins', short: 'Duelle', label: 'Duellsiege' },
  { key: 'duelTipsCorrect', short: 'Tipps', label: 'Tipps richtig' },
  { key: 'elfStarsGiven', short: 'Wichtel', label: 'Wichtelsterne verschenkt' },
  { key: 'quizCorrect', short: 'Quiz', label: 'Quiz richtig' },
]

const results = computed(() => props.view.results)
const winnerNames = computed(() => joinNames((results.value?.winners ?? []).map((s) => nameOf(props.view, s))))
const player = (seat: number): PlayerSummary => props.view.players[seat]!
/** Up to three places, shown 2 – 1 – 3 like a podium. */
const podium = computed(() => {
  const top = (results.value?.standings ?? []).filter((s) => s.rank <= 3).slice(0, 3)
  return top.length === 3 ? [top[1]!, top[0]!, top[2]!] : top
})

/** Compact by default (TU-16); the whole evening on demand (TU-17). */
const showTimeline = ref(false)
const timelineRef = ref<InstanceType<typeof ResultsTimeline> | null>(null)
async function toggleTimeline() {
  showTimeline.value = !showTimeline.value
  if (!showTimeline.value) return
  await nextTick()
  const el = timelineRef.value?.$el as HTMLElement | undefined
  el?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}
</script>

<style scoped>
.results {
  --t-panel-w: 980px;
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
/* One grid for header and rows, so the statistic columns line up. */
.standing {
  position: relative;
  display: grid;
  grid-template-columns: 2.2ch 34px minmax(0, 8.5rem) 4.6rem repeat(6, minmax(0, 1fr));
  align-items: center;
  column-gap: 0.7rem;
}
.standing.head {
  padding: 0 0.6rem;
  margin-bottom: -0.35rem;
  font-size: 0.85rem;
  font-weight: 700;
  color: var(--gold-light);
  opacity: 0.85;
}
.rank {
  font-weight: 800;
  font-size: 1.2rem;
}
.name {
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.stars {
  font-size: 1.3rem;
  font-weight: 800;
  color: var(--gold-light);
  white-space: nowrap;
}
.head .stars {
  font-size: 0.85rem;
}
.stat {
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
li .stat {
  font-size: 1.15rem;
  font-weight: 700;
}
li .stat.zero {
  opacity: 0.45;
}
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
