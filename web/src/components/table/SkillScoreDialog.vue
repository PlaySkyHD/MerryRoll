<template>
  <!-- Host enters (or corrects) a skill duel total for one duelist, e.g. played without a phone on paper. -->
  <Teleport to="body">
    <div class="t-modal-backdrop" @keydown.esc="emit('cancel')">
      <form class="t-panel compact enter" role="dialog" aria-modal="true" aria-labelledby="skill-score-title" data-testid="skill-score-dialog" @submit.prevent="confirm">
        <h2 id="skill-score-title" class="t-title">Punkte für {{ name }}</h2>
        <p class="t-text">Gesamtpunkte eintragen (0 bis {{ max }}). Ein schon gemeldetes Ergebnis wird ersetzt.</p>
        <input
          ref="input"
          v-model.number="value"
          class="score-input"
          type="number"
          inputmode="numeric"
          min="0"
          :max="max"
          aria-label="Punkte"
          data-testid="skill-score-input"
        />
        <div class="t-actions">
          <button type="button" class="t-btn" @click="emit('cancel')">Abbrechen</button>
          <button type="submit" class="t-btn primary" :disabled="disabled || !valid" data-testid="skill-score-save">Punkte speichern</button>
        </div>
      </form>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

const props = defineProps<{ name: string; max: number; initial?: number; disabled?: boolean }>()
const emit = defineEmits<{ confirm: [score: number]; cancel: [] }>()

const value = ref<number | ''>(props.initial ?? '')
const valid = computed(() => typeof value.value === 'number' && Number.isInteger(value.value) && value.value >= 0 && value.value <= props.max)
const input = ref<HTMLInputElement | null>(null)
onMounted(() => input.value?.focus())

function confirm() {
  if (valid.value) emit('confirm', value.value as number)
}
</script>

<style scoped>
.score-input {
  font-size: 2rem;
  width: 10rem;
  padding: 0.4rem 0.6rem;
  border-radius: 12px;
  text-align: center;
  justify-self: center;
}
</style>
