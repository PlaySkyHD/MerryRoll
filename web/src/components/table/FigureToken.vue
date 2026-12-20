<template>
  <span class="token" :class="size" :style="{ background: FIGURE_META[figure].color }" aria-hidden="true">
    {{ initial }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Figure } from '../../types/views'
import { FIGURE_META } from '../../board/figures'

const props = defineProps<{ figure: Figure; name: string; size?: 'sm' | 'lg' }>()
const initial = computed(() => props.name.trim().slice(0, 1).toUpperCase() || '?')
</script>

<style scoped>
.token {
  width: 34px;
  height: 34px;
  flex: none;
  border-radius: 50%;
  display: inline-grid;
  place-items: center;
  font-weight: 700;
  font-size: 0.95rem;
  color: #fff;
  border: 2px solid rgba(255, 255, 255, 0.85);
}
.token.lg {
  width: 56px;
  height: 56px;
  font-size: 1.5rem;
  border-width: 3px;
}
</style>
