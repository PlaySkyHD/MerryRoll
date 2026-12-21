<template>
  <!-- TEMPORARY: stands in for a skill game whose component is not merged yet. Not for the evening. -->
  <div class="ph" data-testid="skill-placeholder">
    <p class="ph-badge">Platzhalter – das echte Spiel folgt</p>
    <p class="ph-text">Versuch {{ Math.min(points.length + 1, attempts) }} von {{ attempts }} · bisher {{ total }} Punkte</p>
    <label class="ph-label">
      Testpunkte für diesen Versuch
      <input v-model.number="value" type="number" min="0" max="100" inputmode="numeric" data-testid="skill-placeholder-points" />
    </label>
    <button type="button" class="ph-btn" :disabled="disabled || done" data-testid="skill-placeholder-next" @click="next">
      Versuch werten
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { SkillGameEmits, SkillGameProps } from './contract'

const props = defineProps<SkillGameProps>()
const emit = defineEmits<SkillGameEmits>()

const points = ref<number[]>([])
const value = ref(0)
const total = computed(() => points.value.reduce((a, b) => a + b, 0))
const done = computed(() => points.value.length >= props.attempts)

function next() {
  if (done.value) return
  const v = Math.max(0, Math.min(100, Math.round(Number(value.value) || 0)))
  points.value = [...points.value, v]
  const p = { score: total.value, attempts: [...points.value] }
  emit('progress', p)
  if (done.value) emit('finish', p)
}
</script>

<style scoped>
.ph {
  height: 100%;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 1rem;
  padding: 1rem;
  text-align: center;
  background: repeating-linear-gradient(45deg, #1b2a52, #1b2a52 18px, #22335f 18px, #22335f 36px);
}
.ph-badge {
  margin: 0;
  padding: 0.4rem 0.8rem;
  border-radius: 999px;
  background: #e0a526;
  color: #1b1200;
  font-weight: 800;
}
.ph-text {
  margin: 0;
  font-size: 1.1rem;
}
.ph-label {
  display: grid;
  gap: 0.4rem;
}
.ph-label input {
  font-size: 1.4rem;
  width: 7rem;
  text-align: center;
  padding: 0.4rem;
  border-radius: 0.6rem;
}
.ph-btn {
  min-height: 56px;
  padding: 0 1.4rem;
  border-radius: 1rem;
  font-size: 1.2rem;
  font-weight: 700;
}
</style>
