<template>
  <section class="timeline" aria-labelledby="timeline-title">
    <h3 id="timeline-title" class="t-title tl-title">Der ganze Abend</h3>
    <div class="filter" role="group" aria-label="Verlauf filtern">
      <button type="button" class="t-btn small" :aria-pressed="filter === null" @click="filter = null">Alle</button>
      <button
        v-for="p in view.players"
        :key="p.seat"
        type="button"
        class="t-btn small"
        :aria-pressed="filter === p.seat"
        @click="filter = p.seat"
      >
        <FigureToken :figure="p.figure" :name="p.name" />
        <span class="fname">{{ p.name }}</span>
      </button>
    </div>

    <p v-if="groups.length === 0" class="t-muted">Für diesen Abend ist kein Verlauf gespeichert.</p>
    <section v-for="g in groups" :key="g.key" class="group" :aria-label="g.title">
      <h4 class="gtitle">{{ g.title }}</h4>
      <template v-for="sec in g.sections" :key="sec.title">
        <h5 class="stitle">{{ sec.title }}</h5>
        <ol class="items" :aria-label="`${g.title}, ${sec.title}`">
          <li v-for="it in sec.items" :key="it.key" class="item" :class="`k-${it.kind}`">
            <FigureToken v-if="it.seat !== null" :figure="player(it.seat).figure" :name="player(it.seat).name" />
            <span v-else class="sym" aria-hidden="true">{{ SYMBOL[it.kind] }}</span>
            <div class="body">
              <p v-if="it.title" class="ititle">{{ it.title }}</p>
              <p class="itext">{{ it.text }}</p>
              <p v-if="it.detail" class="idetail">{{ it.detail }}</p>
            </div>
            <ul v-if="it.stars.length" class="chips" aria-label="Sterne">
              <li v-for="c in it.stars" :key="c.key" class="chip" :class="{ neg: c.negative }">{{ c.label }}</li>
            </ul>
          </li>
        </ol>
      </template>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { BoardView, PlayerSummary, TimelineEntry, TimelineKind } from '../../types/views'
import FigureToken from './FigureToken.vue'
import { groupTimeline } from './timeline'

const props = defineProps<{ view: BoardView; entries: readonly TimelineEntry[] }>()

const SYMBOL: Record<TimelineKind, string> = { Turn: '•', Minigame: '★', Lights: '✦', Gifts: '✉', Quiz: '?' }

/** null = everybody, else only entries involving this seat. */
const filter = ref<number | null>(null)
const groups = computed(() => groupTimeline(props.view, props.entries, filter.value))
const player = (seat: number): PlayerSummary => props.view.players[seat]!
</script>

<style scoped>
.timeline {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding-top: 0.6rem;
  border-top: 1px solid rgba(255, 255, 255, 0.15);
  scroll-margin-top: 0.4rem;
}
.tl-title {
  font-size: 1.4rem;
}
.filter {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 0.4rem;
}
.filter .t-btn {
  border-radius: 14px;
  padding: 0 0.5rem;
  min-width: 0;
}
.fname {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.group {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.gtitle {
  margin: 0.4rem 0 0;
  font-family: var(--font-display);
  font-size: 1.3rem;
  color: var(--gold-light);
}
.stitle {
  margin: 0.2rem 0 0;
  font-size: 0.85rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  opacity: 0.75;
}
.items {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}
.item {
  display: flex;
  align-items: flex-start;
  gap: 0.7rem;
  padding: 0.45rem 0.6rem;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.05);
}
.item.k-Minigame,
.item.k-Quiz {
  background: rgba(123, 63, 168, 0.22);
}
.item.k-Lights,
.item.k-Gifts {
  background: rgba(224, 165, 38, 0.14);
}
.sym {
  width: 34px;
  height: 34px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
  color: var(--gold-light);
  font-weight: 700;
}
.body {
  flex: 1;
  min-width: 0;
}
.body p {
  margin: 0;
  line-height: 1.35;
}
.ititle {
  font-weight: 700;
  color: var(--gold-light);
}
.itext {
  font-size: 1.02rem;
}
.idetail {
  font-size: 0.9rem;
  opacity: 0.72;
  font-style: italic;
}
.chips {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.25rem;
  max-width: 15rem;
}
.chip {
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  background: rgba(224, 165, 38, 0.22);
  color: var(--gold-light);
  font-weight: 700;
  font-size: 0.9rem;
  white-space: nowrap;
}
.chip.neg {
  background: rgba(176, 40, 58, 0.35);
  color: #ffd2d6;
}
</style>
