<template>
  <!--
    Hanging lantern of the reaction duel: dark while waiting, bright at „JETZT!“. Both states are drawn all the
    time and only swap opacity, so switching costs no layout and no new nodes in the measured frame.
  -->
  <svg class="lantern" :class="{ lit }" viewBox="0 0 200 260" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient :id="`${uid}-glow`">
        <stop offset="0" stop-color="#fff6c9" stop-opacity="0.95" />
        <stop offset="0.4" stop-color="#ffd24a" stop-opacity="0.6" />
        <stop offset="1" stop-color="#ffb52a" stop-opacity="0" />
      </radialGradient>
      <linearGradient :id="`${uid}-metal`" x1="0" x2="1">
        <stop offset="0" stop-color="#1b2440" />
        <stop offset="0.35" stop-color="#5b6890" />
        <stop offset="1" stop-color="#151c34" />
      </linearGradient>
      <linearGradient :id="`${uid}-dark`" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#2c3d6b" />
        <stop offset="1" stop-color="#111a38" />
      </linearGradient>
      <radialGradient :id="`${uid}-light`" cx="0.5" cy="0.6" r="0.7">
        <stop offset="0" stop-color="#ffffff" />
        <stop offset="0.45" stop-color="#ffe680" />
        <stop offset="1" stop-color="#ff9f1f" />
      </radialGradient>
    </defs>
    <circle cx="100" cy="150" r="100" :fill="`url(#${uid}-glow)`" class="on" />
    <g>
      <path d="M100 2V40" stroke="#6b7699" stroke-width="5" />
      <circle cx="100" cy="46" r="11" fill="none" stroke="#6b7699" stroke-width="6" />
      <path d="M62 88Q66 60 100 56q34 4 38 32Z" :fill="`url(#${uid}-metal)`" />
      <path d="M58 82q8-26 42-28 34 2 42 28-7 8-14 3-6 7-15 1-7 7-15 0-8 7-15 0-10 5-14-1-7 2-11-3Z" fill="#f4f7ff" />
      <path d="M64 92h72l10 100H54Z" :fill="`url(#${uid}-dark)`" />
      <path d="M100 138c-7 12-10 18-10 24a10 10 0 0 0 20 0c0-6-3-12-10-24Z" fill="#0c1430" opacity="0.55" />
      <g class="on">
        <path d="M64 92h72l10 100H54Z" :fill="`url(#${uid}-light)`" />
        <path d="M100 116c-15 24-20 34-20 46a20 20 0 0 0 40 0c0-12-5-22-20-46Z" fill="#ff8a1f" />
        <path d="M100 134c-9 15-12 21-12 29a12 12 0 0 0 24 0c0-8-3-14-12-29Z" fill="#fffbe0" />
      </g>
      <rect x="92" y="172" width="16" height="20" rx="3" fill="#f3ead6" />
      <path d="M64 92h72l10 100H54Z" fill="none" stroke="#10182f" stroke-width="7" stroke-linejoin="round" />
      <path d="M86 92l-5 100M114 92l5 100" stroke="#10182f" stroke-width="5" />
      <path d="M72 102l-6 70" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.25" />
      <path d="M46 190h108l-6 18H52Z" :fill="`url(#${uid}-metal)`" />
      <path d="M74 214c-10-10-22-9-26-2 5 9 17 11 26 6 9 5 26 5 30-2 3 7 18 9 28 2-3-10-18-12-28-3-8-7-20-9-30-1Z" fill="#2c7a45" />
      <circle cx="92" cy="212" r="7" fill="#d7303c" />
      <circle cx="104" cy="209" r="7" fill="#ef4a52" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import { useId } from 'vue'

defineProps<{ lit: boolean }>()
const uid = `lan${useId()}`
</script>

<style scoped>
.lantern {
  display: block;
  overflow: visible;
  pointer-events: none;
  /* The whole picture swings as one layer: no repaint per frame. */
  transform-origin: 50% 0;
  will-change: transform;
  animation: swing 4.6s ease-in-out infinite;
}
/* Practically invisible, but WebKit still paints it, so „JETZT!“ only blends finished layers. */
.on {
  opacity: 0.001;
}
.lit .on {
  opacity: 1;
}
@keyframes swing {
  0%,
  100% {
    transform: rotate(-2deg);
  }
  50% {
    transform: rotate(2deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .lantern {
    animation: none;
  }
}
</style>
