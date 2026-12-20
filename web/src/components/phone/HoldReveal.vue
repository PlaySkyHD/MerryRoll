<template>
  <div class="hold" :class="{ open: shown }">
    <div
      class="card"
      role="button"
      tabindex="-1"
      :aria-label="shown ? 'Geheimer Inhalt sichtbar' : hint"
      data-testid="hold-card"
      @pointerdown.prevent="onDown"
      @pointerup="holding = false"
      @pointercancel="holding = false"
      @pointerleave="holding = false"
      @contextmenu.prevent
    >
      <div v-if="shown" class="secret" data-testid="hold-secret"><slot /></div>
      <div v-else class="cover">
        <span class="eye" aria-hidden="true">◉</span>
        <span>{{ hint }}</span>
      </div>
    </div>
    <button type="button" class="toggle" :aria-pressed="pinned" data-testid="hold-toggle" @click="pinned = !pinned">
      {{ pinned ? 'Wieder verdecken' : 'Dauerhaft anzeigen' }}
    </button>
  </div>
</template>

<script setup lang="ts">
// Press-and-hold reveal so neighbours don't see a secret by accident; the toggle is the accessible alternative.
// The secret is only rendered while shown (v-if), not merely hidden by CSS.
import { computed, ref } from 'vue'

withDefaults(defineProps<{ hint?: string }>(), { hint: 'Tippen und halten zum Anzeigen' })

const holding = ref(false)
const pinned = ref(false)
const shown = computed(() => holding.value || pinned.value)

function onDown() {
  holding.value = true
}
</script>

<style scoped>
.hold {
  display: grid;
  gap: 0.6rem;
}
.card {
  min-height: 9rem;
  display: grid;
  place-items: center;
  padding: 1rem;
  border-radius: 1rem;
  border: 2px dashed var(--panel-border);
  background: repeating-linear-gradient(135deg, #18284f 0 14px, #142244 14px 28px);
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  touch-action: none;
  cursor: pointer;
  text-align: center;
}
.open .card {
  border-style: solid;
  border-color: var(--gold);
  background: #fffaf0;
  color: #1b1b1b;
}
.cover {
  display: grid;
  gap: 0.4rem;
  color: var(--gold-light);
  font-weight: 600;
  font-size: 1.05rem;
}
.eye {
  font-size: 1.6rem;
}
.secret {
  font-family: var(--font-display);
  font-size: 1.6rem;
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.toggle {
  justify-self: center;
  min-height: var(--touch);
  padding: 0 1rem;
  border-radius: 999px;
  border: 1px solid var(--panel-border);
  background: transparent;
  color: var(--snow);
  font-size: 0.95rem;
}
</style>
