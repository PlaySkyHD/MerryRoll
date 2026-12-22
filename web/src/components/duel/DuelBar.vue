<template>
  <!-- Header of a skill game (duel, hand-over, practice): title, attempt and total stand here and nowhere else. -->
  <header class="bar">
    <slot name="start" />
    <div class="text">
      <strong :key="moment ?? ''" class="title" :class="{ moment }">{{ moment ?? info.title }}</strong>
      <div class="line">
        <span class="count" :data-testid="testId ? `${testId}-count` : undefined">{{ info.attempt[0] }} {{ Math.min(progress.attempts.length + 1, attempts) }}/{{ attempts }}</span>
        <span class="pips" aria-hidden="true">
          <i v-for="k in attempts" :key="k" :class="pipClass(k - 1)"></i>
        </span>
      </div>
    </div>
    <slot />
    <span class="score" :data-testid="testId ? `${testId}-score` : undefined">
      <b :key="progress.score" :class="{ pop: progress.score > 0 }">{{ progress.score }}</b>
      <small>{{ ' ' }}{{ progress.score === 1 ? 'Punkt' : 'Punkte' }}</small>
    </span>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { SkillGameId, SkillProgress } from '../skill/contract'
import { SKILL_GAMES } from '../skill/registry'

const props = defineProps<{
  game: SkillGameId
  attempts: number
  progress: SkillProgress
  /** Prefix of the test ids `<testId>-count` / `<testId>-score`. */
  testId?: string
  /** Short word instead of the title („Letzter Wurf!“). */
  moment?: string | null
}>()

const info = computed(() => SKILL_GAMES[props.game])

function pipClass(i: number): string {
  const pts = props.progress.attempts[i]
  if (pts === undefined) return i === props.progress.attempts.length ? 'now' : ''
  return pts > 0 ? 'hit' : 'miss'
}
</script>

<style scoped>
.bar {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 60px;
  padding: 0.35rem 0.75rem;
  background: linear-gradient(180deg, #101b3f, #0a1230);
  border-bottom: 2px solid rgba(224, 165, 38, 0.55);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
}
.text {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 0.15rem;
}
.title {
  font-family: var(--font-display);
  font-size: clamp(0.92rem, 4.5vw, 1.4rem);
  line-height: 1.15;
  color: var(--snow);
}
.title.moment {
  color: var(--gold-light);
  animation: moment 0.45s cubic-bezier(0.3, 1.6, 0.5, 1);
  transform-origin: 0 60%;
}
@keyframes moment {
  0% {
    transform: scale(0.7);
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .title.moment {
    animation: none;
  }
}
.line {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  white-space: nowrap;
}
.count {
  font-size: 0.9rem;
  font-weight: 700;
  color: #c9d6ee;
  font-variant-numeric: tabular-nums;
}
.pips {
  display: flex;
  gap: 4px;
}
.pips i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 1.5px solid rgba(201, 214, 238, 0.5);
}
.pips .now {
  border-color: var(--gold-light);
  box-shadow: 0 0 0 2px rgba(246, 210, 122, 0.25);
}
.pips .hit {
  border-color: var(--gold-light);
  background: var(--gold);
}
.pips .miss {
  border-color: transparent;
  background: rgba(201, 214, 238, 0.35);
  transform: scaleY(0.4);
}
.score {
  flex: none;
  display: grid;
  justify-items: center;
  min-width: 3.4rem;
  color: var(--gold-light);
  line-height: 1;
}
.score b {
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-variant-numeric: tabular-nums;
}
.score small {
  font-size: 0.75rem;
  font-weight: 700;
}
.score .pop {
  animation: pop 0.5s cubic-bezier(0.3, 1.6, 0.5, 1);
}
@keyframes pop {
  0% {
    transform: scale(0.6);
  }
  35% {
    transform: scale(1.55);
    color: #fff;
  }
}
@media (min-width: 700px) {
  .bar {
    min-height: 70px;
    padding: 0.4rem 1.2rem;
    gap: 1rem;
  }
  .count {
    font-size: 1.05rem;
  }
  .pips i {
    width: 12px;
    height: 12px;
  }
  .score b {
    font-size: 2.2rem;
  }
  .score small {
    font-size: 0.9rem;
  }
}
</style>
