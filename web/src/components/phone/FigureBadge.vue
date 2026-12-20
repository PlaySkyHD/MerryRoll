<template>
  <span class="badge" :style="{ '--fig': meta.color, '--size': `${size}px` }" :title="meta.label" role="img" :aria-label="meta.label">
    {{ meta.initial }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Figure } from '../../types/views'
import { FIGURE_BADGE } from './phoneText'

const props = withDefaults(defineProps<{ figure: Figure; size?: number }>(), { size: 44 })
const meta = computed(() => FIGURE_BADGE[props.figure])
</script>

<style scoped>
.badge {
  flex: none;
  width: var(--size);
  height: var(--size);
  display: inline-grid;
  place-items: center;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--fig) 70%, white), var(--fig) 70%);
  border: 2px solid var(--gold-light);
  color: #fff;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: calc(var(--size) * 0.45);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
}
</style>
