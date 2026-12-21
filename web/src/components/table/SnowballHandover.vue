<template>
  <Teleport to="body">
    <div class="t-modal-backdrop handover">
      <section class="t-panel compact enter" role="dialog" aria-modal="true" aria-labelledby="sb-handover-title">
        <template v-if="step === 'guard'">
          <p class="t-kicker">Schneeballduell · geheime Wahl</p>
          <FigureHead class="guard-head" :figure="figure" mood="ready" />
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
            <BarrelPick v-model="peek" class="picture" mode="peek" label="Wo kommst du raus?" spot-prefix="Rauskommen" :figure="figure" />
          </fieldset>
          <fieldset class="choice">
            <legend>Wohin wirfst du?</legend>
            <p class="t-muted">Rate, wo {{ opponent }} rauskommt – genau dorthin fliegt dein Schneeball.</p>
            <BarrelPick v-model="aim" class="picture" mode="throw" label="Wohin wirfst du?" spot-prefix="Werfen auf" :figure="opponentFigure" />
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
import type { Figure, SnowballSpot } from '../../types/views'
import BarrelPick from '../duel/BarrelPick.vue'
import FigureHead from '../duel/FigureHead.vue'

const props = defineProps<{
  name: string
  opponent: string
  figure: Figure
  opponentFigure: Figure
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
.picture {
  --pick-h: clamp(180px, 25vh, 240px);
}
.guard-head {
  align-self: center;
  height: 170px;
}
</style>
