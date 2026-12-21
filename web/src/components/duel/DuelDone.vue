<template>
  <!-- End card of a skill game: total, points per attempt, the happy figure; status text and buttons in the slot. -->
  <div class="done" role="status">
    <div class="card">
      <div class="hero" aria-hidden="true">
        <svg class="sparks" viewBox="-100 -70 200 140">
          <path v-for="(s, i) in SPARKS" :key="i" :style="{ '--d': `${0.25 + i * 0.05}s`, '--dx': `${s[0]}px`, '--dy': `${s[1]}px` }" :fill="i % 3 === 2 ? '#f4f6fb' : i % 3 ? '#e2404b' : '#f6d27a'" d="M0-9L2.6-2.6 9 0 2.6 2.6 0 9-2.6 2.6-9 0-2.6-2.6Z" />
        </svg>
        <FigureHead class="head" :figure="figure" mood="happy" />
      </div>
      <p class="done-big">Fertig! {{ result.score }} {{ result.score === 1 ? 'Punkt' : 'Punkte' }}</p>
      <ol v-if="result.attempts.length > 1" class="chips" :aria-label="`Punkte je ${attempt}`">
        <li v-for="(p, i) in result.attempts" :key="i" :class="{ best: p > 0 && p === best }">
          <small>{{ attempt }} {{ i + 1 }}</small>
          <b>{{ p }}</b>
        </li>
      </ol>
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Figure } from '../../types/views'
import type { SkillProgress } from '../skill/contract'
import FigureHead from './FigureHead.vue'

const props = defineProps<{
  result: SkillProgress
  /** Name of one attempt („Wurf“). */
  attempt: string
  figure: Figure
}>()
const best = computed(() => Math.max(...props.result.attempts))

const SPARKS = [[-78, -30], [74, -36], [-60, 26], [84, 18], [-40, -58], [44, -58], [-92, 2], [62, 44]] as const
</script>

<style scoped>
.done {
  position: absolute;
  inset: 0;
  z-index: 3;
  display: grid;
  place-items: center;
  padding: calc(76px + env(safe-area-inset-top)) 1rem calc(1rem + env(safe-area-inset-bottom));
  background: radial-gradient(ellipse at 50% 55%, rgba(11, 20, 48, 0.72), rgba(11, 20, 48, 0.4));
  text-align: center;
  animation: fade 0.3s ease-out backwards;
}
.card {
  width: min(100%, 25rem);
  max-height: 100%;
  overflow-y: auto;
  display: grid;
  justify-items: center;
  gap: 0.75rem;
  padding: 1rem 1.1rem 1.25rem;
  border-radius: 26px;
  color: #3a2110;
  background: linear-gradient(180deg, #fffaf0, #f5e6c8);
  border: 3px solid var(--gold);
  box-shadow:
    0 0 0 6px rgba(122, 31, 43, 0.9),
    0 18px 50px rgba(0, 0, 0, 0.55);
  animation: rise 0.45s cubic-bezier(0.25, 1.35, 0.5, 1) backwards;
}
.hero {
  position: relative;
  width: 100%;
  height: 124px;
  display: grid;
  place-items: center;
}
.head {
  position: relative;
  height: 122px;
  filter: drop-shadow(0 6px 6px rgba(58, 33, 16, 0.3));
  transform-origin: 50% 100%;
  animation: hop 0.6s 0.35s ease-out 2;
}
.sparks {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.sparks path {
  transform: translate(var(--dx), var(--dy));
  animation: spark 0.7s var(--d) ease-out backwards;
}
.card :deep(p) {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 600;
}
.card .done-big {
  font-family: var(--font-display);
  font-size: 1.9rem;
  font-weight: 800;
  line-height: 1.1;
  color: #8f1922;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.chips li {
  display: grid;
  min-width: 3.1rem;
  padding: 0.3rem 0.5rem;
  border-radius: 12px;
  background: #fff;
  border: 2px solid #dfc894;
}
.chips li.best {
  border-color: var(--gold);
  background: #ffe9ac;
}
.chips small {
  font-size: 0.72rem;
  opacity: 0.8;
  white-space: nowrap;
}
.chips b {
  font-size: 1.35rem;
  line-height: 1.1;
}
@keyframes fade {
  from {
    opacity: 0;
  }
}
@keyframes rise {
  from {
    transform: translateY(40px) scale(0.85);
  }
}
@keyframes hop {
  30% {
    transform: scale(1.08, 0.9);
  }
  60% {
    transform: translateY(-12px) scale(0.96, 1.06);
  }
}
@keyframes spark {
  from {
    transform: translate(0, 0) scale(0);
  }
  60% {
    transform: translate(var(--dx), var(--dy)) scale(1.5);
  }
}
@media (min-width: 700px) {
  .card {
    width: 32rem;
    padding: 1.5rem 2rem 1.75rem;
    gap: 1rem;
  }
  .hero {
    height: 180px;
  }
  .head {
    height: 178px;
  }
  .card .done-big {
    font-size: 2.6rem;
  }
  .chips b {
    font-size: 1.7rem;
  }
  .chips small {
    font-size: 0.85rem;
  }
}
</style>
