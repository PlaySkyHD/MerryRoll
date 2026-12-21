<template>
  <form class="pick" data-testid="snowball-pick" @submit.prevent="submit">
    <p v-if="opponentSubmitted" class="opp" data-testid="snowball-opp-ready">{{ opponentName }} hat gewählt</p>

    <fieldset class="step">
      <legend>1. Wo kommst du raus?</legend>
      <BarrelPick v-model="peek" mode="peek" radio label="Wo kommst du raus?" :figure="figure" :disabled="disabled" test-id="snowball-peek" />
    </fieldset>

    <fieldset class="step">
      <legend>2. Wohin wirfst du?</legend>
      <p class="sub">Rate, wo {{ opponentName }} rauskommt!</p>
      <BarrelPick v-model="thr" mode="throw" radio label="Wohin wirfst du?" :figure="opponentFigure" :disabled="disabled" test-id="snowball-throw" />
    </fieldset>

    <button class="primary" type="submit" :disabled="disabled || !peek || !thr || sending" data-testid="snowball-submit">
      Werfen!
    </button>
  </form>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Figure, SnowballSpot } from '../../types/views'
import BarrelPick from '../duel/BarrelPick.vue'

const props = defineProps<{
  opponentName: string
  figure: Figure
  opponentFigure: Figure
  opponentSubmitted: boolean
  disabled: boolean
  /** Sends the pick; resolves true if accepted. */
  send: (peek: SnowballSpot, thr: SnowballSpot) => Promise<boolean>
}>()

const peek = ref<SnowballSpot | null>(null)
const thr = ref<SnowballSpot | null>(null)
const sending = ref(false)

async function submit() {
  if (!peek.value || !thr.value || props.disabled || sending.value) return
  sending.value = true
  try {
    await props.send(peek.value, thr.value)
  } finally {
    sending.value = false
  }
}
</script>

<style scoped>
.pick {
  display: grid;
  gap: 0.6rem;
}
.opp {
  margin: 0;
  padding: 0.45rem 0.8rem;
  border-radius: 0.8rem;
  background: rgba(31, 90, 58, 0.75);
  border: 1px solid #3f8f63;
  font-weight: 600;
  text-align: center;
}
.step {
  margin: 0;
  padding: 0.3rem 0.5rem 0.5rem;
  border-radius: 1rem;
  border: 1px solid var(--panel-border);
  background: var(--panel);
  min-width: 0;
  --pick-h: clamp(132px, 22vh, 190px);
}
legend {
  padding: 0 0.3rem;
  font-weight: 700;
  font-size: 1.1rem;
  color: var(--gold-light);
}
.sub {
  margin: 0 0 0.4rem;
  font-size: 0.9rem;
  opacity: 0.85;
}
.primary {
  min-height: 58px;
  border: none;
  border-radius: 0.9rem;
  background: linear-gradient(180deg, #dc3340, var(--red) 55%, var(--red-dark));
  box-shadow: 0 4px 0 #5e0f16;
  color: #fff;
  font-size: 1.3rem;
  font-weight: 700;
}
.primary:disabled {
  opacity: 0.5;
}
</style>
