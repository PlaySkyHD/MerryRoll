<template>
  <!--
    Drawn barrel with three big tappable spots (snowball duel). `peek`: the own figure looks out where chosen;
    `throw`: the opponent's barrel with a snowball on the chosen spot. The buttons are real buttons on top.
  -->
  <div class="pick" :class="mode" :role="radio ? 'radiogroup' : 'group'" :aria-label="label">
    <svg class="scene" viewBox="0 0 330 150" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient :id="`${uid}-wood`" x1="0" x2="1">
          <stop offset="0" stop-color="#5a3318" />
          <stop offset="0.4" stop-color="#b57a42" />
          <stop offset="1" stop-color="#4f2b14" />
        </linearGradient>
      </defs>
      <path d="M-200 124Q-60 108 60 118t150 0 320 4v60h-730Z" fill="#dbe5f7" />
      <path d="M-200 136Q0 122 165 132t365 0v50h-730Z" fill="#b9c9e6" />
      <g v-for="s in SPOTS" :key="s" :transform="`translate(${AT[s][0]} ${AT[s][1]})`">
        <circle v-if="modelValue !== s" r="25" fill="rgba(255,255,255,0.06)" stroke="#fff3d6" stroke-width="2.5" stroke-dasharray="6 6" opacity="0.6" />
        <FigureHead v-else-if="mode === 'peek'" class="pop" :figure="figure" mood="happy" x="-34" y="-40" width="68" height="72" />
        <g v-else class="pop">
          <circle r="28" fill="none" stroke="#f6d27a" stroke-width="4" />
          <path d="M0-35V-22M0 35V22M-35 0H-22M35 0H22" stroke="#f6d27a" stroke-width="4" stroke-linecap="round" />
          <circle r="16" fill="#fff" />
          <path d="M-12 6a14 14 0 0 0 24 0q-10 8-24 0Z" fill="#b9c9e6" />
        </g>
      </g>
      <path d="M130 66h70q12 34 0 70h-70q-12-36 0-70Z" :fill="`url(#${uid}-wood)`" stroke="#2f1a0b" stroke-width="2.5" />
      <path d="M147 67q-7 34 0 68M165 67v68M183 67q7 34 0 68" stroke="#2f1a0b" stroke-width="2" opacity="0.45" fill="none" />
      <path d="M126 82q39 5 78 0M126 120q39 5 78 0" stroke="#3b4152" stroke-width="7" fill="none" />
      <path d="M126 66q4-13 39-13t39 13q-5 8-12 4-6 7-13 0-8 6-15 0-7 5-13 0-6 6-12 0-7 4-13-4Z" fill="#fff" />
      <FigureHead v-if="mode === 'throw'" class="tag" :figure="figure" x="150" y="84" width="30" height="32" />
    </svg>
    <div class="hits">
      <button
        v-for="s in SPOTS"
        :key="s"
        type="button"
        class="spot"
        :class="[s.toLowerCase(), { selected: modelValue === s }]"
        :role="radio ? 'radio' : undefined"
        :aria-checked="radio ? modelValue === s : undefined"
        :aria-pressed="radio ? undefined : modelValue === s"
        :aria-label="spotPrefix ? `${spotPrefix} ${SPOT_LABEL[s]}` : undefined"
        :disabled="disabled"
        :data-testid="testId ? `${testId}-${s}` : undefined"
        @click="emit('update:modelValue', s)"
      >
        <span class="tagline">{{ SPOT_LABEL[s] }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import type { Figure, SnowballSpot } from '../../types/views'
import { SPOT_LABEL, SPOTS } from '../table/duel'
import FigureHead from './FigureHead.vue'

defineProps<{
  modelValue: SnowballSpot | null
  mode: 'peek' | 'throw'
  /** Who hides behind this barrel. */
  figure: Figure
  /** Accessible name of the group. */
  label: string
  /** Radio semantics (phone) instead of toggle buttons (iPad). */
  radio?: boolean
  /** Prefix of the button names („Rauskommen Links“); the visible label alone without it. */
  spotPrefix?: string
  testId?: string
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [spot: SnowballSpot] }>()

const uid = `barrel${useId()}`
const AT: Record<SnowballSpot, [number, number]> = { Left: [96, 92], Top: [165, 34], Right: [234, 92] }
</script>

<style scoped>
.pick {
  position: relative;
  height: var(--pick-h, 150px);
  border-radius: 14px;
  overflow: hidden;
  background: linear-gradient(180deg, #14224f, #34548f);
}
.scene {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}
.pop {
  animation: pop 0.28s cubic-bezier(0.3, 1.5, 0.5, 1);
}
@keyframes pop {
  from {
    transform: scale(0.4);
  }
}
/* Same box as the drawing, shared by the three buttons: left, top middle, right. */
.hits {
  position: relative;
  height: 100%;
  width: min(100%, calc(var(--pick-h, 150px) * 2.2));
  margin: 0 auto;
}
.spot {
  position: absolute;
  padding: 0;
  border: 2.5px solid transparent;
  border-radius: 14px;
  background: transparent;
  color: #fff;
  cursor: pointer;
}
.spot.left,
.spot.right {
  top: 22%;
  bottom: 0;
  width: 39%;
}
.spot.left {
  left: 0;
}
.spot.right {
  right: 0;
}
.spot.top {
  top: 0;
  left: 37.5%;
  width: 25%;
  height: 46%;
}
.spot.selected {
  border-color: var(--gold-light);
  background: rgba(246, 210, 122, 0.14);
}
.spot:active {
  background: rgba(255, 255, 255, 0.16);
}
.spot:disabled {
  opacity: 0.5;
}
.tagline {
  position: absolute;
  bottom: 6px;
  padding: 0.1rem 0.6rem;
  border-radius: 999px;
  background: #14224f;
  font-size: 1.05rem;
  font-weight: 700;
  line-height: 1.35;
  white-space: nowrap;
}
.left .tagline {
  left: 6px;
}
.right .tagline {
  right: 6px;
}
/* „Oben“ stands beside the head, not on it. */
.top .tagline {
  top: 4px;
  bottom: auto;
  right: calc(100% + 2px);
}
.selected .tagline {
  background: var(--gold);
  color: #1b1405;
}
.selected .tagline::after {
  content: ' ✓';
}
</style>
