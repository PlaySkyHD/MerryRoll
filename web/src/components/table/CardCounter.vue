<template>
  <!-- TU-37: the table counts along. Judges nothing. -->
  <div class="counter" :class="{ full: count >= goal }" role="group" aria-label="Mitzählen" data-testid="card-counter">
    <button type="button" class="t-btn step" aria-label="Eins weniger" :disabled="count === 0" @click="step(-1)">−</button>
    <p class="count" role="status">
      <strong>{{ count }}</strong> von {{ goal }}
    </p>
    <button type="button" class="t-btn step" aria-label="Eins mehr" :disabled="count >= goal" @click="step(1)">+</button>
  </div>
</template>

<script setup lang="ts">
import { getSoundOutput } from '../../audio'

const props = defineProps<{ goal: number }>()
const count = defineModel<number>({ required: true })

function step(by: 1 | -1) {
  count.value = Math.min(props.goal, Math.max(0, count.value + by))
  if (by > 0) getSoundOutput().play(count.value === props.goal ? 'sixBonus' : 'submitted')
}
</script>

<style scoped>
.counter {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}
.step {
  width: 56px;
  min-height: 56px;
  padding: 0;
  font-size: 2rem;
  line-height: 1;
  touch-action: manipulation;
}
.count {
  margin: 0;
  min-width: 6rem;
  text-align: center;
  font-size: 1.2rem;
  font-variant-numeric: tabular-nums;
}
.count strong {
  font-size: 1.9rem;
  line-height: 1;
}
.full .count {
  color: var(--gold-light);
}
</style>
