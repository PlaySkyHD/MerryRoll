<template>
  <aside class="debug" :class="{ open }">
    <button type="button" class="toggle" :aria-expanded="open" @click="open = !open">Debug</button>
    <div v-if="open" class="body">
      <button type="button" @click="emit('roll')">Würfeln (zufällig)</button>
      <div class="row">
        <button v-for="v in 6" :key="v" type="button" class="small" :aria-label="`Würfeln ${v}`" @click="emit('roll', v)">
          {{ v }}
        </button>
      </div>
      <button type="button" @click="emit('light')">Licht +1 ({{ lightsLit }}/5)</button>
      <button type="button" @click="emit('shuffle')">Figuren bewegen</button>
      <button type="button" @click="emit('gather')">Alle auf ein Feld</button>
      <button type="button" @click="emit('skip')">Animation überspringen</button>
      <button type="button" @click="emit('instant')">Zustand sofort setzen</button>
      <label><input type="checkbox" :checked="reducedMotion" @change="emit('reducedMotion', !reducedMotion)" /> Weniger Bewegung</label>
      <label><input type="checkbox" :checked="fallback" @change="emit('fallback', !fallback)" /> 2D-Ansicht</label>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ lightsLit: number; reducedMotion: boolean; fallback: boolean }>()
const emit = defineEmits<{
  roll: [value?: number]
  light: []
  shuffle: []
  gather: []
  skip: []
  instant: []
  reducedMotion: [value: boolean]
  fallback: [value: boolean]
}>()
const open = ref(false)
</script>

<style scoped>
.debug {
  position: absolute;
  left: calc(12px + var(--safe-left));
  top: calc(68px + var(--safe-top));
  z-index: 15;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  font-size: 0.85rem;
}
.toggle {
  align-self: flex-start;
  min-height: 36px;
  padding: 0 0.8rem;
  border-radius: 8px;
  border: 1px dashed rgba(255, 255, 255, 0.35);
  background: rgba(0, 0, 0, 0.35);
  cursor: pointer;
}
.body {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 0.6rem;
  border-radius: 10px;
  background: rgba(8, 14, 32, 0.88);
  border: 1px dashed rgba(255, 255, 255, 0.3);
  max-width: 220px;
}
.body button {
  min-height: 40px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.08);
  cursor: pointer;
}
.row {
  display: flex;
  gap: 0.25rem;
}
.small {
  flex: 1;
  min-width: 0;
}
label {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 32px;
}
</style>
