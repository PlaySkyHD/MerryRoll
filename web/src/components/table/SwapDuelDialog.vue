<template>
  <!-- TU-19: „Anderes Duell“ – safety valve if a game misbehaves on the evening -->
  <Teleport to="body">
    <div class="t-modal-backdrop" @keydown.esc="emit('cancel')">
      <section class="t-panel compact enter" role="dialog" aria-modal="true" aria-labelledby="swap-title" data-testid="swap-duel-dialog">
        <h2 id="swap-title" class="t-title">Anderes Duell spielen?</h2>
        <p class="t-text">
          Dieselben zwei treten an, die Tipps bleiben stehen und dürfen noch geändert werden. Was bisher in diesem Duell passiert ist, zählt nicht.
        </p>
        <div class="t-chooser">
          <button
            v-for="k in options"
            :key="k"
            type="button"
            class="t-btn good"
            :disabled="disabled"
            :data-testid="`swap-to-${k}`"
            @click="emit('choose', k)"
          >
            {{ FORMAT_INFO[k].title }}
          </button>
        </div>
        <div class="t-actions">
          <button ref="cancelBtn" type="button" class="t-btn" @click="emit('cancel')">Abbrechen</button>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { DuelFormat, MinigameFormat } from '../../types/views'
import { FORMAT_INFO } from './logic'

const props = defineProps<{ current: MinigameFormat; disabled?: boolean }>()
const emit = defineEmits<{ choose: [kind: DuelFormat]; cancel: [] }>()

/**
 * Substitutes: the reaction duel (works without swiping) first, then the phone duels. The table duel is
 * no longer offered (decided 21.12.: no table materials on the evening); old saves can still play it.
 */
const SUBSTITUTES = ['ReactionDuel', 'TargetThrow', 'CookieFlick', 'BaublePong', 'SledGolf', 'SnowballDuel'] as const
const options = computed(() => SUBSTITUTES.filter((k) => k !== props.current))
const cancelBtn = ref<HTMLButtonElement | null>(null)
onMounted(() => cancelBtn.value?.focus())
</script>
