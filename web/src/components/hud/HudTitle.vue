<template>
  <header class="hud-title">
    <span class="title">Markforts Weihnachtswelt</span>
    <span v-if="subtitle" class="sub">{{ subtitle }}</span>
    <span v-if="badge" class="badge">{{ badge }}</span>
  </header>
</template>

<script setup lang="ts">
defineProps<{ subtitle?: string | null; badge?: string | null }>()
</script>

<style scoped>
.hud-title {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
  padding: 0.35rem 1rem;
  border-radius: 999px;
  background: var(--panel);
  border: 1px solid var(--panel-border);
  pointer-events: none;
  white-space: nowrap;
}
.title {
  font-family: var(--font-display);
  font-size: 1.05rem;
  color: var(--gold-light);
  letter-spacing: 0.02em;
}
.sub {
  font-size: 0.85rem;
  opacity: 0.85;
}
.badge {
  align-self: center;
  padding: 0.1rem 0.55rem;
  border-radius: 999px;
  background: var(--gold);
  color: #1b1405;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.03em;
}
</style>
