<template>
  <section class="turn" aria-live="polite">
    <p v-if="name" class="who">
      <span class="name">{{ name }}</span> ist dran
    </p>
    <button class="roll" type="button" :disabled="!canRoll || busy" @click="emit('roll')">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="4" />
        <circle cx="8" cy="8" r="1.7" />
        <circle cx="16" cy="16" r="1.7" />
        <circle cx="12" cy="12" r="1.7" />
      </svg>
      Würfeln
    </button>
  </section>
</template>

<script setup lang="ts">
defineProps<{
  /** Name of the active player, or null outside of turns. */
  name: string | null
  canRoll: boolean
  /** True while a roll is being sent / animated. */
  busy?: boolean
}>()
const emit = defineEmits<{ roll: [] }>()
</script>

<style scoped>
.turn {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: none;
  padding: 0.4rem 0.4rem 0.4rem 1.1rem;
  border-radius: 999px;
  background: var(--panel);
  border: 1px solid var(--panel-border);
}
.who {
  margin: 0;
  font-size: 1.2rem;
  white-space: nowrap;
  max-width: 14ch;
  overflow: hidden;
  text-overflow: ellipsis;
}
.name {
  font-weight: 700;
  color: var(--gold-light);
}
.roll {
  min-height: 64px;
  min-width: 160px;
  padding: 0 1.4rem;
  border: none;
  border-radius: 999px;
  background: linear-gradient(180deg, #dc3340, var(--red) 55%, var(--red-dark));
  color: #fff;
  font-size: 1.4rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  box-shadow:
    0 4px 0 #5e0f16,
    0 8px 18px rgba(0, 0, 0, 0.35);
  cursor: pointer;
  transition: transform 0.08s ease;
}
.roll:active:not(:disabled) {
  transform: translateY(3px);
  box-shadow:
    0 1px 0 #5e0f16,
    0 4px 10px rgba(0, 0, 0, 0.35);
}
.roll:disabled {
  filter: grayscale(0.7) brightness(0.75);
  cursor: default;
}
.roll svg {
  width: 28px;
  height: 28px;
}
.roll rect {
  fill: #fff;
}
.roll circle {
  fill: var(--red-dark);
}
</style>
