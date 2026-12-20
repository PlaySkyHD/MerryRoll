<template>
  <Teleport to="body">
    <div class="t-modal-backdrop handover">
      <section class="t-panel compact enter" role="dialog" aria-modal="true" aria-labelledby="handover-title">
        <template v-if="step === 'guard'">
          <p class="t-kicker">{{ kind === 'pantomime' ? 'Pantomime-Begriff' : 'Geheime Mission' }}</p>
          <h2 id="handover-title" class="t-title big">Nur {{ name }} schaut hin</h2>
          <p class="t-text">iPad zu {{ name }} drehen. Alle anderen schauen bitte weg.</p>
          <div class="t-actions">
            <button ref="cancelBtn" type="button" class="t-btn" @click="emit('close')">Abbrechen</button>
            <button type="button" class="t-btn primary" :disabled="loading" @click="reveal">Ich bin {{ name }} – zeigen</button>
          </div>
        </template>
        <template v-else>
          <p class="t-kicker">Nur für {{ name }}</p>
          <h2 id="handover-title" class="secret" role="status">{{ secret ?? fallbackText }}</h2>
          <p v-if="kind === 'pantomime' && secret" class="t-muted">Merken, dann verdecken und ohne Worte darstellen.</p>
          <div class="t-actions">
            <button type="button" class="t-btn primary" @click="emit('close')">Verdecken</button>
          </div>
        </template>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

const props = defineProps<{
  name: string
  kind: 'pantomime' | 'mission'
  /** Loads the secret only after confirmation (hub RequestSecret). */
  load: () => Promise<string | null>
}>()
const emit = defineEmits<{ close: [] }>()

const step = ref<'guard' | 'show'>('guard')
const secret = ref<string | null>(null)
const loading = ref(false)
const cancelBtn = ref<HTMLButtonElement | null>(null)
onMounted(() => cancelBtn.value?.focus())

const fallbackText = computed(() =>
  props.kind === 'pantomime' ? 'Kein Begriff verfügbar.' : `${props.name} hat keine Mission.`,
)

async function reveal() {
  loading.value = true
  try {
    secret.value = await props.load()
  } catch {
    secret.value = null
  } finally {
    loading.value = false
    step.value = 'show'
  }
}
</script>

<style scoped>
.handover {
  background: rgba(6, 10, 24, 0.97);
}
.big {
  font-size: 2.2rem;
}
.secret {
  margin: 0.5rem 0;
  font-family: var(--font-display);
  font-size: 2.4rem;
  line-height: 1.25;
  color: var(--snow);
  text-align: center;
}
</style>
