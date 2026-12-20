<template>
  <button class="pause" type="button" :aria-label="paused ? 'Weiter' : 'Pause'" @click="emit('toggle')">
    <svg v-if="!paused" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1.2" />
      <rect x="14" y="5" width="4" height="14" rx="1.2" />
    </svg>
    <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" /></svg>
  </button>
</template>

<script setup lang="ts">
defineProps<{ paused?: boolean }>()
const emit = defineEmits<{ toggle: [] }>()
</script>

<style scoped>
.pause {
  width: var(--touch);
  height: var(--touch);
  border-radius: 50%;
  border: 1px solid var(--panel-border);
  background: var(--panel);
  display: grid;
  place-items: center;
  cursor: pointer;
}
svg {
  width: 22px;
  height: 22px;
  fill: var(--snow);
}
</style>
