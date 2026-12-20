<template>
  <Teleport to="body">
  <div class="t-modal-backdrop" @keydown.esc="emit('cancel')">
    <section
      class="t-panel compact enter"
      role="alertdialog"
      aria-modal="true"
      :aria-labelledby="`${uid}-title`"
      :aria-describedby="`${uid}-text`"
    >
      <h2 :id="`${uid}-title`" class="t-title">{{ title }}</h2>
      <p :id="`${uid}-text`" class="t-text">{{ text }}</p>
      <div class="t-actions">
        <button ref="cancelBtn" type="button" class="t-btn" @click="emit('cancel')">{{ cancelLabel ?? 'Abbrechen' }}</button>
        <button type="button" class="t-btn primary" :disabled="disabled" @click="emit('confirm')">{{ confirmLabel }}</button>
      </div>
    </section>
  </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onMounted, ref, useId } from 'vue'

defineProps<{ title: string; text: string; confirmLabel: string; cancelLabel?: string; disabled?: boolean }>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()
const uid = useId()
const cancelBtn = ref<HTMLButtonElement | null>(null)
// Focus the safe choice first.
onMounted(() => cancelBtn.value?.focus())
</script>
