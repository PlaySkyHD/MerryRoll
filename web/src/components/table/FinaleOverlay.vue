<template>
  <section class="finale" :class="{ again }" aria-labelledby="finale-names" @click="onTap">
    <div class="title" role="status">
      <p class="lead">{{ winners.length > 1 ? 'Gemeinsam gewonnen haben' : 'Gewonnen hat' }}</p>
      <h2 id="finale-names" class="names" :class="{ long: names.length > 18, longer: names.length > 34 }">{{ names }}</h2>
      <p v-if="stars !== null" class="stars"><span aria-hidden="true">★</span> mit {{ stars }} {{ stars === 1 ? 'Stern' : 'Sternen' }} <span aria-hidden="true">★</span></p>
    </div>
    <button type="button" class="t-btn skip" @click.stop="emit('skip')">Zur Siegerehrung</button>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { BoardView } from '../../types/views'
import { joinNames, nameOf } from './logic'

/** Names of the winners in the sky while the board celebrates (TU-32). */
const props = defineProps<{
  view: BoardView
  /** Shown again from the results: fades in from the night. */
  again?: boolean
}>()
const emit = defineEmits<{ skip: [] }>()

const winners = computed(() => props.view.results?.winners ?? [])
const names = computed(() => joinNames(winners.value.map((s) => nameOf(props.view, s))))
const stars = computed(() => props.view.results?.standings.find((s) => s.rank === 1)?.stars ?? null)

/** The second half of a double tap on the last button must not end the ceremony. */
const TAP_GRACE_MS = 700
const shownAt = performance.now()
function onTap() {
  if (performance.now() - shownAt > TAP_GRACE_MS) emit('skip')
}
</script>

<style scoped>
.finale {
  position: absolute;
  inset: 0;
  z-index: 9;
  cursor: pointer;
}
.finale.again {
  animation: from-night 0.7s ease-out;
}
.title {
  position: absolute;
  top: calc(5.5% + var(--safe-top));
  left: 50%;
  width: min(86%, 1000px);
  transform: translateX(-50%);
  text-align: center;
  color: var(--gold-light);
  text-shadow:
    0 2px 14px rgba(6, 12, 34, 0.95),
    0 0 40px rgba(6, 12, 34, 0.8);
  /* The names appear when the winners land. */
  animation: title-in 1.1s cubic-bezier(0.2, 0.7, 0.2, 1) 3s backwards;
}
.lead {
  margin: 0;
  font-size: 1.35rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--snow);
  opacity: 0.92;
}
.names {
  margin: 0.1em 0 0.12em;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 5rem;
  line-height: 1.05;
  text-wrap: balance;
  overflow-wrap: anywhere;
  color: #ffe2a0;
}
.names.long {
  font-size: 3.6rem;
}
.names.longer {
  font-size: 2.6rem;
}
.stars {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 600;
}
.skip {
  position: absolute;
  right: calc(20px + var(--safe-right));
  bottom: calc(20px + var(--safe-bottom));
  background: rgba(12, 22, 48, 0.72);
  border-color: rgba(246, 210, 122, 0.5);
}
@keyframes title-in {
  from {
    opacity: 0;
    transform: translateX(-50%) translateY(18px) scale(0.92);
  }
}
@keyframes from-night {
  from {
    background: rgb(7, 14, 36);
  }
}
</style>
