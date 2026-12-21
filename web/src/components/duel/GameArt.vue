<template>
  <!-- Small illustration of each skill game for the practice list. -->
  <svg class="art" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient :id="`${uid}-sky`" x2="0" y2="1">
        <stop offset="0" stop-color="#13224f" />
        <stop offset="1" stop-color="#3a5c9c" />
      </linearGradient>
      <linearGradient :id="`${uid}-wood`" x2="0" y2="1">
        <stop offset="0" stop-color="#e2a45e" />
        <stop offset="1" stop-color="#b16f34" />
      </linearGradient>
      <radialGradient :id="`${uid}-ball`" cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" :stop-color="game === 'baublePong' ? '#ff8f85' : '#fff'" />
        <stop offset="0.5" :stop-color="game === 'baublePong' ? '#d9303b' : '#eef3fc'" />
        <stop offset="1" :stop-color="game === 'baublePong' ? '#861320' : '#a9bcdf'" />
      </radialGradient>
    </defs>
    <rect width="120" height="120" :fill="game === 'cookieFlick' ? `url(#${uid}-wood)` : `url(#${uid}-sky)`" />

    <template v-if="game === 'targetThrow'">
      <circle v-for="(p, i) in FLAKES" :key="i" :cx="p[0]" :cy="p[1]" r="1.6" fill="#fff" opacity="0.8" />
      <path d="M0 92q32-14 64-4t56-4v36H0Z" fill="#e8eefb" />
      <rect x="66" y="66" width="8" height="30" fill="#7a4520" />
      <circle cx="70" cy="48" r="34" fill="#8a4f24" />
      <circle cx="70" cy="48" r="30" fill="#cf2b38" />
      <circle cx="70" cy="48" r="22" fill="#fff6e4" />
      <circle cx="70" cy="48" r="14" fill="#2c8543" />
      <circle cx="70" cy="48" r="6.5" fill="#f0b230" />
      <path d="M46 22q24-18 48 0-12 6-24 3t-24-3Z" fill="#fff" />
      <path d="M14 112q8-22 22-40" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 10" opacity="0.8" />
      <circle cx="43" cy="63" r="13" :fill="`url(#${uid}-ball)`" />
    </template>

    <template v-else-if="game === 'cookieFlick'">
      <path d="M0 0h120v26H0Z" fill="#b92d38" />
      <path d="M0 26h120v24H0Z" fill="#237a52" />
      <path d="M0 26h120M0 50h120" stroke="#fff3d6" stroke-width="2.5" stroke-dasharray="7 6" />
      <text x="18" y="20" class="num">5</text>
      <text x="18" y="45" class="num">3</text>
      <path d="M58 118q0-24 8-42" stroke="#fff3d6" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 10" />
      <ellipse cx="72" cy="66" rx="27" ry="25" fill="#5e2f10" opacity="0.35" />
      <circle cx="70" cy="60" r="26" fill="#a3602a" />
      <circle cx="70" cy="58" r="25" fill="#cf8a45" />
      <circle cx="70" cy="58" r="19.5" fill="none" stroke="#fff6e4" stroke-width="3" stroke-dasharray="1 6.1" stroke-linecap="round" />
      <path d="M70 46v24M59.5 52l21 12M80.5 52l-21 12" stroke="#fff6e4" stroke-width="3.5" stroke-linecap="round" />
      <circle cx="70" cy="58" r="4.5" fill="#d7303c" />
    </template>

    <template v-else-if="game === 'baublePong'">
      <path d="M0 84h120v36H0Z" fill="#9c5a2d" />
      <path d="M0 84h120" stroke="#d99a56" stroke-width="3" />
      <g v-for="(cup, i) in CUPS" :key="i" :transform="`translate(${cup[0]} ${cup[1]})`">
        <path d="M17-4q14-2 13 9T15 16" fill="none" :stroke="cup[2]" stroke-width="5" />
        <path d="M-19-10h38l-4 32q-15 6-30 0Z" :fill="cup[2]" />
        <ellipse cy="-10" rx="19" ry="6.5" fill="#fff3d6" />
        <ellipse cy="-9.5" rx="15" ry="4.5" fill="#4a2412" />
        <path d="M0 0v14M-6 4l12 7M6 4L-6 11" stroke="#fff3d6" stroke-width="2" stroke-linecap="round" />
      </g>
      <path d="M14 78Q20 30 48 22" stroke="#ffe39b" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 10" fill="none" />
      <rect x="57" y="9" width="10" height="8" rx="2" fill="#eeb02f" />
      <circle cx="62" cy="31" r="16" :fill="`url(#${uid}-ball)`" />
      <path d="M47 27q15 7 30 0" stroke="#ffe39b" stroke-width="2.5" fill="none" />
    </template>

    <template v-else>
      <path d="M0 40q30-18 62-4t58-8v92H0Z" fill="#e8eefb" />
      <path d="M0 74q30-12 62 0t58-4" stroke="#c3d3ee" stroke-width="3" fill="none" />
      <path d="M16 14l14 26H2ZM16 26l16 26H0Z" fill="#1f6b42" />
      <path d="M16 14l6 11q-6 4-12 0Z" fill="#fff" />
      <ellipse cx="92" cy="58" rx="16" ry="7" fill="#1a2850" />
      <path d="M92 58V20" stroke="#8a4f24" stroke-width="4" stroke-linecap="round" />
      <path d="M94 20l22 9-22 9Z" fill="#d7303c" />
      <path d="M58 82q14-6 20-14" stroke="#7d9cd0" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 9" fill="none" />
      <g transform="translate(38 92) rotate(-22)">
        <path d="M-28 13h50q10 0 9-10M-16 13V2M12 13V2" stroke="#e6a52c" stroke-width="4.5" stroke-linecap="round" fill="none" />
        <rect x="-26" y="-6" width="46" height="9" rx="4" fill="#d7303c" />
        <rect x="-18" y="-22" width="20" height="17" rx="2" fill="#2c8543" />
        <path d="M-8-22v17M-18-14H2" stroke="#ffe39b" stroke-width="3" />
      </g>
    </template>
  </svg>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import type { SkillGameId } from '../skill/contract'

defineProps<{ game: SkillGameId }>()
const uid = `art${useId()}`
const FLAKES = [[14, 20], [26, 44], [10, 62], [108, 16], [112, 70], [34, 12]] as const
const CUPS = [[34, 78, '#23805a'], [84, 78, '#c62f3c']] as const
</script>

<style scoped>
.art {
  display: block;
  flex: none;
  border-radius: 18px;
}
.num {
  fill: #fff3d6;
  font: 800 20px Georgia, serif;
  text-anchor: middle;
}
</style>
