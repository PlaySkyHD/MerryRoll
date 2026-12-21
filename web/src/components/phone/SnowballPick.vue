<template>
  <form class="pick" data-testid="snowball-pick" @submit.prevent="submit">
    <p v-if="opponentSubmitted" class="opp" data-testid="snowball-opp-ready">{{ opponentName }} hat gewählt</p>

    <fieldset class="step">
      <legend>1. Wo kommst du raus?</legend>
      <p class="sub">Hinter deinem Fass</p>
      <div class="barrel-grid" role="radiogroup" aria-label="Wo kommst du raus?">
        <button
          v-for="spot in SPOTS"
          :key="spot"
          type="button"
          role="radio"
          class="spot"
          :class="[spot.toLowerCase(), { selected: peek === spot }]"
          :aria-checked="peek === spot"
          :disabled="disabled"
          :data-testid="`snowball-peek-${spot}`"
          @click="peek = spot"
        >
          {{ spotLabel(spot) }}
        </button>
        <span class="barrel" aria-hidden="true"><BarrelIcon /></span>
      </div>
    </fieldset>

    <fieldset class="step">
      <legend>2. Wohin wirfst du?</legend>
      <p class="sub">Rate, wo {{ opponentName }} rauskommt – genau dorthin fliegt dein Schneeball</p>
      <div class="barrel-grid" role="radiogroup" aria-label="Wohin wirfst du?">
        <button
          v-for="spot in SPOTS"
          :key="spot"
          type="button"
          role="radio"
          class="spot"
          :class="[spot.toLowerCase(), { selected: thr === spot }]"
          :aria-checked="thr === spot"
          :disabled="disabled"
          :data-testid="`snowball-throw-${spot}`"
          @click="thr = spot"
        >
          {{ spotLabel(spot) }}
        </button>
        <span class="barrel target" aria-hidden="true"><BarrelIcon /></span>
      </div>
    </fieldset>

    <button class="primary" type="submit" :disabled="disabled || !peek || !thr || sending" data-testid="snowball-submit">
      Werfen!
    </button>
  </form>
</template>

<script setup lang="ts">
import { h, ref } from 'vue'
import type { SnowballSpot } from '../../types/views'
import { SPOTS, spotLabel } from './phoneText'

const props = defineProps<{
  opponentName: string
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

/** Small wooden barrel (inline SVG, no emoji font needed). */
const BarrelIcon = () =>
  h('svg', { viewBox: '0 0 40 48', width: 34, height: 40 }, [
    h('path', { d: 'M8 2h24q6 22 0 44H8Q2 24 8 2z', fill: '#8a5a36', stroke: '#f6d27a', 'stroke-width': 2 }),
    h('path', { d: 'M5 14h30M4 34h32', stroke: '#3b2414', 'stroke-width': 3 }),
  ])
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
  padding: 0.5rem 0.6rem 0.6rem;
  border-radius: 1rem;
  border: 1px solid var(--panel-border);
  background: var(--panel);
  min-width: 0;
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
/* Barrel in the middle: Oben above it, Links and Rechts beside it. */
.barrel-grid {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  grid-template-areas:
    '. top .'
    'left barrel right';
  gap: 0.4rem;
  align-items: center;
}
.spot {
  min-height: 50px;
  min-width: 0;
  padding: 0.3rem 0.5rem;
  border-radius: 0.8rem;
  border: 2px solid var(--panel-border);
  background: #182a55;
  font-size: 1.1rem;
  font-weight: 700;
  position: relative;
}
.spot.left {
  grid-area: left;
}
.spot.top {
  grid-area: top;
  min-width: 72px;
}
.spot.right {
  grid-area: right;
}
.spot.selected {
  border-color: var(--gold);
  background: var(--fir);
  box-shadow: 0 0 0 2px var(--gold) inset;
}
.spot.selected::after {
  content: '✓';
  position: absolute;
  top: 0.1rem;
  right: 0.4rem;
  font-size: 0.9rem;
  color: var(--gold-light);
}
.spot:disabled {
  opacity: 0.5;
}
.barrel {
  grid-area: barrel;
  display: grid;
  place-items: center;
  width: 72px;
}
.primary {
  min-height: 58px;
  border: none;
  border-radius: 0.9rem;
  background: var(--red);
  color: #fff;
  font-size: 1.3rem;
  font-weight: 700;
}
.primary:disabled {
  opacity: 0.5;
}
</style>
