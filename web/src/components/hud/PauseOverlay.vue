<template>
  <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="pause-title">
    <div class="card">
      <h2 id="pause-title">Pause</h2>
      <p>Das Spiel ist angehalten.</p>
      <button type="button" class="resume" :disabled="disabled" @click="emit('resume')">Weiterspielen</button>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ disabled?: boolean }>()
const emit = defineEmits<{ resume: [] }>()
</script>

<style scoped>
.overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(8, 14, 32, 0.6);
  backdrop-filter: blur(4px);
  z-index: 20;
}
.card {
  background: var(--panel);
  border: 1px solid var(--panel-border);
  border-radius: 1.25rem;
  padding: 1.5rem 2.5rem;
  text-align: center;
}
h2 {
  font-family: var(--font-display);
  color: var(--gold-light);
  margin: 0 0 0.5rem;
  font-size: 2rem;
}
.resume {
  min-height: 56px;
  min-width: 180px;
  border-radius: 999px;
  border: none;
  background: var(--fir);
  font-size: 1.2rem;
  font-weight: 700;
  cursor: pointer;
}
.resume:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
