<template>
  <!--
    Drawn bust of a player's figure (same characters as on the 3D board). Decorative: the name always stands
    next to it. Also usable inside another SVG (x/y/width/height attributes fall through).
  -->
  <svg class="fig" :class="mood" :data-mood="mood" viewBox="0 0 120 128" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient :id="`${uid}-skin`" cx="0.4" cy="0.3" r="0.85">
        <stop offset="0" :stop-color="c.light" />
        <stop offset="0.62" :stop-color="c.base" />
        <stop offset="1" :stop-color="c.dark" />
      </radialGradient>
      <linearGradient :id="`${uid}-cloth`" x1="0" y1="0" x2="0.7" y2="1">
        <stop offset="0" :stop-color="c.cloth[0]" />
        <stop offset="1" :stop-color="c.cloth[1]" />
      </linearGradient>
      <radialGradient :id="`${uid}-white`" cx="0.4" cy="0.25" r="0.9">
        <stop offset="0" stop-color="#ffffff" />
        <stop offset="0.6" stop-color="#eef2fb" />
        <stop offset="1" stop-color="#bccae4" />
      </radialGradient>
      <radialGradient :id="`${uid}-red`" cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stop-color="#ff7a6e" />
        <stop offset="0.45" stop-color="#dc2b36" />
        <stop offset="1" stop-color="#8f1420" />
      </radialGradient>
      <radialGradient :id="`${uid}-gold`" cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stop-color="#ffe9a3" />
        <stop offset="0.5" stop-color="#eeb02f" />
        <stop offset="1" stop-color="#a86c10" />
      </radialGradient>
    </defs>

    <!-- behind the face -->
    <template v-if="figure === 'santa'">
      <path d="M10 128C12 106 34 96 60 96s48 10 50 32Z" :fill="cloth" />
      <circle cx="60" cy="58" r="33" :fill="skin" />
      <path d="M27 46c-8 16-9 38 0 55 7 13 20 21 33 24 13-3 26-11 33-24 9-17 8-39 0-55-1 16-6 23-14 25-7 2-12-2-19-2s-12 4-19 2c-8-2-13-9-14-25Z" :fill="white" />
      <path d="M44 92c1 10 4 18 8 24M60 94v25M76 92c-1 10-4 18-8 24M33 84c1 8 4 14 8 19M87 84c-1 8-4 14-8 19" class="fold" />
    </template>
    <template v-else-if="figure === 'elf'">
      <path d="M14 128c2-18 22-28 46-28s44 10 46 28Z" :fill="cloth" />
      <path d="M34 101l5 17 9-9 12 15 12-15 9 9 5-17c-8-5-17-6-26-6s-18 1-26 6Z" :fill="red" />
      <circle cx="60" cy="119" r="5" :fill="gold" />
      <path d="M34 56C22 52 9 45 1 33c0 22 11 40 34 42Z" :fill="skin" />
      <path d="M32 61c-9-3-17-8-23-15 3 12 11 20 23 23Z" fill="#e08a7a" opacity="0.75" />
      <path d="M86 56c12-4 25-11 33-23 0 22-11 40-34 42Z" :fill="skin" />
      <path d="M88 61c9-3 17-8 23-15-3 12-11 20-23 23Z" fill="#e08a7a" opacity="0.75" />
      <ellipse cx="60" cy="66" rx="31" ry="32" :fill="skin" />
      <path d="M30 60c-1-10 2-18 7-22h46c5 4 8 12 7 22-4-3-6-7-7-11-3 5-7 6-11 6 1-2 1-4 0-6-4 6-12 9-21 8 2-2 3-4 3-7-6 7-12 9-16 9-1-3-1-5-1-7-3 3-5 5-7 8Z" fill="#8a451c" />
    </template>
    <template v-else-if="figure === 'reindeer'">
      <path d="M22 128c1-14 16-24 38-24s37 10 38 24Z" fill="#8a4f24" />
      <g class="antler">
        <path d="M45 36C40 26 30 22 24 8M36 23c-6 0-12-2-17-8M42 29c-2-8 0-14 3-20" />
        <path d="M75 36c5-10 15-14 21-28M84 23c6 0 12-2 17-8M78 29c2-8 0-14-3-20" />
      </g>
      <path d="M36 50C24 40 12 40 4 46c4 14 18 20 32 16Z" fill="#8a4f24" />
      <path d="M33 53c-8-6-15-7-22-5 5 8 13 11 22 9Z" fill="#e8a594" />
      <path d="M84 50c12-10 24-10 32-4-4 14-18 20-32 16Z" fill="#8a4f24" />
      <path d="M87 53c8-6 15-7 22-5-5 8-13 11-22 9Z" fill="#e8a594" />
      <path d="M60 30c20 0 32 15 32 34 0 22-13 38-32 38S28 86 28 64c0-19 12-34 32-34Z" :fill="skin" />
      <path d="M50 33c2-7 6-10 9-11 0 3 0 5 2 7 2-4 5-6 8-6-1 4 0 7 2 10Z" fill="#5f3315" />
      <ellipse cx="60" cy="84" rx="23" ry="17" fill="#f4dcc0" />
      <path d="M32 104c8 7 18 10 28 10s20-3 28-10l3 8c-9 7-20 10-31 10s-22-3-31-10Z" :fill="red" />
      <circle cx="60" cy="119" r="8" :fill="gold" />
      <path d="M53 120h14M60 120v5" stroke="#7a4b08" stroke-width="2" stroke-linecap="round" />
    </template>
    <template v-else-if="figure === 'snowman'">
      <path d="M12 128c2-16 20-26 48-26s46 10 48 26Z" :fill="white" />
      <circle cx="60" cy="66" r="34" :fill="white" />
      <path d="M30 94c8 8 18 12 30 12s22-4 30-12l5 10c-9 9-21 14-35 14s-26-5-35-14Z" :fill="red" />
      <path d="M42 102l-4 13M78 102l4 13" stroke="#f7e8cf" stroke-width="6" />
      <path d="M76 108l17-4 6 24H80Z" fill="#c02430" />
      <path d="M79 118l18-4" stroke="#f7e8cf" stroke-width="6" />
    </template>
    <template v-else>
      <path d="M16 128c1-16 18-26 44-26s43 10 44 26Z" :fill="skin" />
      <path d="M24 127c4-10 17-17 36-17s32 7 36 17" class="icing" />
      <circle cx="60" cy="59" r="42" fill="#7d4215" />
      <circle cx="60" cy="57" r="41" :fill="skin" />
      <circle cx="60" cy="57" r="34.5" class="icing" />
      <path d="M60 103c-8-9-19-9-22-6v16c3 3 14 3 22-6 8 9 19 9 22 6V97c-3-3-14-3-22 6Z" :fill="red" />
      <rect x="54.5" y="98" width="11" height="13" rx="5" fill="#a81824" />
    </template>

    <!-- face -->
    <ellipse :cx="60 - c.cheek" :cy="c.eyeY + 14" rx="7.5" ry="5" fill="#f2655f" opacity="0.5" />
    <ellipse :cx="60 + c.cheek" :cy="c.eyeY + 14" rx="7.5" ry="5" fill="#f2655f" opacity="0.5" />

    <g v-if="mood === 'happy'" class="line" :stroke="c.ink">
      <path :d="`M${60 - c.eye - 7} ${c.eyeY + 3}q7-11 14 0`" />
      <path :d="`M${60 + c.eye - 7} ${c.eyeY + 3}q7-11 14 0`" />
    </g>
    <g v-else-if="mood === 'dizzy'" class="line spiral" :stroke="c.ink">
      <path v-for="s in [-1, 1]" :key="s" :d="`M${60 + s * c.eye} ${c.eyeY}c0-3 4-3 4 0s-7 5-8 0 5-9 10-5 1 12-6 12`" />
    </g>
    <g v-else>
      <g v-for="s in [-1, 1]" :key="s" class="eye">
        <ellipse :cx="60 + s * c.eye" :cy="c.eyeY" rx="6.3" :ry="mood === 'sad' ? 7 : 8.500" fill="#1c1210" />
        <ellipse :cx="60 + s * c.eye" :cy="c.eyeY + 3.5" rx="3.8" ry="3.4" fill="#6b3a1d" opacity="0.7" />
        <circle :cx="58 + s * c.eye" :cy="c.eyeY - 3" r="2.6" fill="#fff" />
        <circle :cx="62.5 + s * c.eye" :cy="c.eyeY + 2.5" r="1.2" fill="#fff" />
      </g>
    </g>
    <g class="line brow" :stroke="c.brow">
      <path v-for="s in [-1, 1]" :key="s" :d="browPath(s)" />
    </g>

    <g v-if="mood === 'happy'">
      <path :d="`M${60 - c.mouth} ${c.mouthY - 2}h${c.mouth * 2}c-1 ${c.mouth * 1.35}-${c.mouth * 2 - 1} ${c.mouth * 1.35}-${c.mouth * 2} 0Z`" fill="#6e1218" stroke="#4a0a0f" stroke-width="1.5" stroke-linejoin="round" />
      <ellipse :cx="60" :cy="c.mouthY + c.mouth * 0.55" :rx="c.mouth * 0.5" :ry="c.mouth * 0.28" fill="#f0736d" />
    </g>
    <path v-else :d="mouthPath" class="line mouth" :class="figure" :stroke="c.mouthInk" />

    <!-- in front of the face -->
    <template v-if="figure === 'santa'">
      <path d="M60 71c-8-7-23-5-28 6 9 9 23 7 28 0 5 7 19 9 28 0-5-11-20-13-28-6Z" :fill="white" stroke="#c4d0e6" stroke-width="1" />
      <circle cx="60" cy="67" r="6.5" fill="#e58a70" />
      <path d="M27 34C28 11 52 1 76 7c20 5 32 20 31 41-4-7-9-9-14-8Z" :fill="cloth" />
      <path d="M88 13c7 7 10 15 10 24" stroke="#7a0d18" stroke-width="2.5" stroke-linecap="round" fill="none" opacity="0.55" />
      <rect x="21" y="28" width="78" height="14" rx="7" :fill="white" />
      <circle cx="106" cy="50" r="9" :fill="white" />
    </template>
    <template v-else-if="figure === 'elf'">
      <circle cx="60" cy="71" r="4" fill="#dd8a68" />
      <path d="M31 40C33 17 53 2 79 3c14 1 21 11 20 21-5-6-11-7-16-4 5 6 6 13 6 20Z" fill="#23823c" />
      <path d="M79 3c14 1 21 11 20 21-5-6-11-7-16-4Z" fill="#17602b" />
      <rect x="27" y="34" width="66" height="12" rx="6" :fill="red" />
      <circle cx="99" cy="28" r="6.5" :fill="gold" />
    </template>
    <template v-else-if="figure === 'reindeer'">
      <ellipse cx="60" cy="76" rx="10" ry="8.5" :fill="red" />
      <ellipse cx="56.5" cy="72.5" rx="3" ry="2" fill="#fff" opacity="0.85" />
    </template>
    <template v-else-if="figure === 'snowman'">
      <path d="M57 65c9-2 24 2 33 9-9 4-25 4-33 0-3-3-3-7 0-9Z" fill="#ef8524" />
      <path d="M68 65l-1 5M77 68l-2 5" stroke="#b9560d" stroke-width="1.8" stroke-linecap="round" />
      <path d="M36 32L33 6c16-6 38-6 54 0l-3 26Z" fill="#23262f" />
      <path d="M37 6c14-4 32-4 46 0" stroke="#4b5160" stroke-width="2.5" fill="none" />
      <path d="M35 24h50l-1 10H36Z" :fill="red" />
      <path d="M20 36c10-7 70-7 80 0 1 7-81 7-80 0Z" fill="#1b1e27" />
      <path d="M70 26c6-6 12-5 15-2-3 5-9 7-15 2Z" fill="#2f8a3c" />
      <circle cx="69" cy="27" r="3.5" fill="#ff5a5a" />
      <circle cx="75" cy="30" r="3.5" fill="#e22f3c" />
    </template>

    <path v-if="mood === 'sad'" :d="`M${62 + c.eye + 4} ${c.eyeY + 8}c5 7 3 11 0 11s-5-4 0-11Z`" fill="#9fd4ff" stroke="#5a9fd6" stroke-width="1" />

    <!-- hit by a snowball -->
    <g v-if="snowy" class="snowy">
      <path d="M24 34c4-16 22-26 40-23 18 2 32 12 33 25-5 6-9-1-14 3-4 4-7 11-12 9-4-2-3-8-8-8-6 0-5 10-11 11-5 0-5-9-10-10-6-1-14 3-18-7Z" fill="#fff" />
      <path d="M30 33c6-11 18-17 32-16" stroke="#cbd9f0" stroke-width="3" stroke-linecap="round" fill="none" />
      <circle cx="33" cy="78" r="6" fill="#fff" />
      <circle cx="39" cy="83" r="4" fill="#e6edf9" />
      <circle cx="84" cy="88" r="7" fill="#fff" />
      <circle cx="78" cy="93" r="4" fill="#e6edf9" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import type { Figure } from '../../types/views'

/** `dizzy` is the reaction to a snowball hit. */
export type FigureMood = 'neutral' | 'ready' | 'happy' | 'sad' | 'dizzy'

const props = withDefaults(defineProps<{ figure: Figure; mood?: FigureMood; snowy?: boolean }>(), { mood: 'neutral' })

interface Look {
  light: string
  base: string
  dark: string
  cloth: [string, string]
  /** Eye distance from the middle, eye height, cheek distance. */
  eye: number
  eyeY: number
  cheek: number
  /** Half mouth width and height of the mouth. */
  mouth: number
  mouthY: number
  ink: string
  brow: string
  mouthInk: string
}
const LOOKS: Record<Figure, Look> = {
  santa: { light: '#ffdcc0', base: '#f3b58e', dark: '#d58a64', cloth: ['#e23a45', '#8f1420'], eye: 14, eyeY: 60, cheek: 24, mouth: 7, mouthY: 85, ink: '#2a1a14', brow: '#fbfcff', mouthInk: '#7a1a1c' },
  elf: { light: '#ffdfc2', base: '#f2b38b', dark: '#cf835c', cloth: ['#2f9a4a', '#155a28'], eye: 14, eyeY: 63, cheek: 20, mouth: 9, mouthY: 81, ink: '#2a1a14', brow: '#7a3b16', mouthInk: '#7a2a20' },
  reindeer: { light: '#b87440', base: '#8f5426', dark: '#5f3315', cloth: ['#dc2b36', '#8f1420'], eye: 14, eyeY: 58, cheek: 22, mouth: 9, mouthY: 91, ink: '#24130a', brow: '#4a250d', mouthInk: '#4a250d' },
  snowman: { light: '#ffffff', base: '#eef2fb', dark: '#bccae4', cloth: ['#dc2b36', '#8f1420'], eye: 14, eyeY: 57, cheek: 23, mouth: 12, mouthY: 82, ink: '#1c1f28', brow: '#3a4152', mouthInk: '#1c1f28' },
  gingerbread: { light: '#cf8543', base: '#ad6428', dark: '#80451a', cloth: ['#dc2b36', '#8f1420'], eye: 14, eyeY: 53, cheek: 22, mouth: 13, mouthY: 70, ink: '#24130a', brow: '#fff4e2', mouthInk: '#fff8ec' },
}
const c = computed(() => LOOKS[props.figure])

const uid = `fig${useId()}`
const url = (n: string) => `url(#${uid}-${n})`
const [skin, cloth, white, red, gold] = ['skin', 'cloth', 'white', 'red', 'gold'].map(url)

/** Brows carry most of the mood: calm arc, determined „V“, worried roof. */
function browPath(side: number): string {
  const x = 60 + side * c.value.eye
  const y = c.value.eyeY - 13
  const inner = x - side * 6
  const outer = x + side * 6
  if (props.mood === 'ready') return `M${inner} ${y + 4}L${outer} ${y - 1}`
  if (props.mood === 'sad' || props.mood === 'dizzy') return `M${inner} ${y - 2}Q${x} ${y - 1} ${outer} ${y + 4}`
  return `M${inner} ${y}Q${x} ${y - 4} ${outer} ${y + 1}`
}

const mouthPath = computed(() => {
  const { mouth: w, mouthY: y } = c.value
  if (props.mood === 'sad') return `M${60 - w * 0.8} ${y + 4}Q60 ${y - w * 0.6} ${60 + w * 0.8} ${y + 4}`
  if (props.mood === 'dizzy') return `M${60 - w} ${y + 1}q${w / 3}-5 ${(w * 2) / 3} 0t${(w * 2) / 3} 0 ${(w * 2) / 3} 0`
  if (props.mood === 'ready') return `M${60 - w * 0.7} ${y + 1}Q${60 + w * 0.2} ${y + 4} ${60 + w * 0.8} ${y - 1}`
  return `M${60 - w} ${y - 2}Q60 ${y + w * 0.75} ${60 + w} ${y - 2}`
})
</script>

<style scoped>
.fig {
  display: block;
  flex: none;
  overflow: visible;
}
.fold {
  fill: none;
  stroke: #c4d0e6;
  stroke-width: 2;
  stroke-linecap: round;
}
.antler path {
  fill: none;
  stroke: #d9b382;
  stroke-width: 6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.icing {
  fill: none;
  stroke: #fff8ec;
  stroke-width: 3.5;
  stroke-linecap: round;
}
.line {
  fill: none;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.spiral {
  stroke-width: 2.4;
}
.brow {
  stroke-width: 3.6;
}
/* Coal pieces. */
.mouth.snowman {
  stroke-width: 5;
  stroke-dasharray: 0.1 7;
}
.mouth.gingerbread {
  stroke-width: 3.8;
}
</style>
