<template>
  <Teleport to="body">
    <div class="t-modal-backdrop handover">
      <section class="t-panel compact enter" role="dialog" aria-modal="true" aria-labelledby="sb-handover-title">
        <template v-if="step === 'guard'">
          <p class="t-kicker">Schneeballduell · geheime Wahl</p>
          <h2 id="sb-handover-title" class="t-title big">Gib das iPad an {{ name }}</h2>
          <p class="t-text">Nur {{ name }} schaut hin. Alle anderen – vor allem {{ opponent }} – schauen bitte weg.</p>
          <div class="t-actions">
            <button ref="cancelBtn" type="button" class="t-btn" @click="emit('close')">Abbrechen</button>
            <button type="button" class="t-btn primary" @click="step = 'pick'">Ich bin {{ name }} – wählen</button>
          </div>
        </template>
        <template v-else>
          <p class="t-kicker">Nur für {{ name }}</p>
          <h2 id="sb-handover-title" class="t-title">Hinter dem Fass</h2>
          <fieldset class="choice">
            <legend>Wo kommst du raus?</legend>
            <div class="spots" role="group" aria-label="Wo kommst du raus?">
              <button
                v-for="s in SPOTS"
                :key="s"
                type="button"
                class="t-btn spot"
                :aria-pressed="peek === s"
                :aria-label="`Rauskommen ${SPOT_LABEL[s]}`"
                @click="peek = s"
              >
                {{ SPOT_LABEL[s] }}
              </button>
            </div>
          </fieldset>
          <fieldset class="choice">
            <legend>Wohin wirfst du?</legend>
            <p class="t-muted">Rate, wo {{ opponent }} rauskommt – genau dorthin fliegt dein Schneeball.</p>
            <div class="spots" role="group" aria-label="Wohin wirfst du?">
              <button
                v-for="s in SPOTS"
                :key="s"
                type="button"
                class="t-btn spot"
                :aria-pressed="aim === s"
                :aria-label="`Werfen auf ${SPOT_LABEL[s]}`"
                @click="aim = s"
              >
                {{ SPOT_LABEL[s] }}
              </button>
            </div>
          </fieldset>
          <div class="t-actions">
            <button type="button" class="t-btn" @click="emit('close')">Abbrechen</button>
            <button type="button" class="t-btn primary" :disabled="disabled || !peek || !aim || sending" @click="lock">Festlegen</button>
          </div>
        </template>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { SnowballSpot } from '../../types/views'
import { SPOT_LABEL, SPOTS } from './duel'

const props = defineProps<{
  name: string
  opponent: string
  disabled: boolean
  /** Sends the choice; the dialog closes (covers the iPad again) when it was accepted. */
  submit: (peek: SnowballSpot, aim: SnowballSpot) => Promise<boolean>
}>()
const emit = defineEmits<{ close: [] }>()

const step = ref<'guard' | 'pick'>('guard')
const peek = ref<SnowballSpot | null>(null)
const aim = ref<SnowballSpot | null>(null)
const sending = ref(false)
const cancelBtn = ref<HTMLButtonElement | null>(null)
onMounted(() => cancelBtn.value?.focus())

async function lock() {
  if (!peek.value || !aim.value) return
  sending.value = true
  try {
    if (await props.submit(peek.value, aim.value)) {
      // Forget the choice before covering the screen: nothing of it stays on the iPad.
      peek.value = null
      aim.value = null
      emit('close')
    }
  } finally {
    sending.value = false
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
.choice {
  margin: 0;
  padding: 0;
  border: none;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.choice legend {
  padding: 0;
  margin-bottom: 0.4rem;
  font-size: 1.25rem;
  font-weight: 700;
}
.spots {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
}
.spot {
  min-height: 64px;
  border-radius: 14px;
  font-size: 1.3rem;
}
</style>
