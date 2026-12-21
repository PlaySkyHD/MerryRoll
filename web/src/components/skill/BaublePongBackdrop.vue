<script setup lang="ts">
/** Everything in Kugel-Pong that never moves. Its own SVG layer, so the moving canvas above never repaints it. */
import { computed, useId } from 'vue'
import { CANDLES, CHAIN, hutAt, type PongView } from './baublePongView'

const props = defineProps<{ view: PongView; wind: number }>()
const id = useId()
const paint = (name: string) => `url(#${id}-${name})`
const v = computed(() => props.view)
const width = computed(() => v.value.width)
const height = computed(() => v.value.height)
const center = computed(() => v.value.center)
const far = computed(() => v.value.ground(6.6))
const hut = computed(() => hutAt(v.value))
const windWord = computed(() => {
  const w = Math.abs(props.wind)
  return w < 0.12 ? 'kaum' : w < 0.5 ? 'leicht' : w < 0.85 ? 'mittel' : 'stark'
})
/** Something lying on the table: centred at (x, z), drawn for a 89 px table unit. */
const on = (x: number, z: number, turn = 0) => {
  const p = v.value.project(x, 0, z)
  return `translate(${p.x} ${p.y}) scale(${p.s / 89} ${(p.s / 89) * 0.62}) rotate(${turn})`
}
/** Strip of the table between two shares of its half width. */
const strip = (a: number, b: number) => {
  const h = height.value
  const f = v.value.tableHalf(far.value)
  const n = v.value.tableHalf(h)
  return `M${a * f} ${far.value} H${b * f} L${b * n} ${h} H${a * n}Z`
}
const runnerStars = computed(() =>
  [0.55, 1.7, 2.75, 3.95, 5.1].map((z) => ({ y: v.value.ground(z), s: v.value.scale(z) / 89 })),
)
/** Free snow beside the table for a few larger things (iPad). */
const yard = computed(() => center.value - v.value.tableHalf(height.value * 0.72))
</script>

<template>
  <svg :viewBox="`0 0 ${width} ${height}`" aria-hidden="true">
    <defs>
      <linearGradient :id="id + '-sky'" x2="0" y2="1">
        <stop stop-color="#071329" />
        <stop offset=".16" stop-color="#143a5c" />
        <stop offset=".3" stop-color="#4b8c99" />
        <stop offset="1" stop-color="#092b35" />
      </linearGradient>
      <linearGradient :id="id + '-snow'" x2="0" y2="1">
        <stop stop-color="#e1f6fc" />
        <stop offset="1" stop-color="#4f8bab" />
      </linearGradient>
      <linearGradient :id="id + '-oak'" x2="0" y2="1">
        <stop stop-color="#9d4933" />
        <stop offset=".38" stop-color="#c96e44" />
        <stop offset=".85" stop-color="#853826" />
        <stop offset="1" stop-color="#461e21" />
      </linearGradient>
      <linearGradient :id="id + '-cloth'" x2="0" y2="1">
        <stop stop-color="#1c3358" />
        <stop offset=".45" stop-color="#24406b" />
        <stop offset="1" stop-color="#101d3a" />
      </linearGradient>
      <radialGradient :id="id + '-warm'">
        <stop stop-color="#ffd27a" stop-opacity=".75" />
        <stop offset="1" stop-color="#ffac46" stop-opacity="0" />
      </radialGradient>
      <radialGradient :id="id + '-moon'">
        <stop offset=".3" stop-color="#d9f1ff" stop-opacity=".5" />
        <stop offset="1" stop-color="#8fc9e6" stop-opacity="0" />
      </radialGradient>
      <radialGradient :id="id + '-dusk'" cy=".45" r=".78">
        <stop offset=".62" stop-color="#050d22" stop-opacity="0" />
        <stop offset="1" stop-color="#050d22" stop-opacity=".62" />
      </radialGradient>
      <linearGradient :id="id + '-wax'">
        <stop stop-color="#cdb48c" />
        <stop offset=".35" stop-color="#fff6dd" />
        <stop offset="1" stop-color="#c3a274" />
      </linearGradient>
      <linearGradient :id="id + '-bark'" x2="0" y2="1">
        <stop stop-color="#d58a4c" />
        <stop offset=".5" stop-color="#9c5528" />
        <stop offset="1" stop-color="#5b2a18" />
      </linearGradient>
      <linearGradient :id="id + '-board'" x2="0" y2="1">
        <stop stop-color="#8c4a2f" />
        <stop offset="1" stop-color="#5c2a20" />
      </linearGradient>
      <g :id="id + '-flake'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none">
        <path v-for="i in 6" :key="i" :transform="`rotate(${i * 60})`" d="M0 0V-12M-3 -8L0 -5L3 -8" />
      </g>
      <g :id="id + '-fir'">
        <path fill="#09303c" d="M0 -104L-18 -62L-11 -64L-29 -34L-19 -37L-40 0H40L19 -37L29 -34L11 -64L18 -62Z" />
        <path
          fill="#bfebed"
          d="M0 -104L-16 -68L-4 -74L4 -70L8 -74L15 -68ZM-12 -63L-24 -42L-10 -49L1 -44L12 -49L23 -42L12 -63L0 -57ZM-21 -31L-34 -8L-11 -19L4 -13L20 -19L34 -8L21 -31L0 -23Z"
        />
      </g>
      <g :id="id + '-anise'">
        <path
          v-for="i in 8"
          :key="i"
          :transform="`rotate(${i * 45})`"
          d="M0 0C-7 -6 -5 -15 0 -21C5 -15 7 -6 0 0Z"
          fill="#7a3a1d"
          stroke="#3f1a14"
          stroke-width="1.5"
        />
        <ellipse v-for="i in 8" :key="-i" :transform="`rotate(${i * 45})`" cy="-11" rx="2" ry="4" fill="#e2a45f" />
      </g>
    </defs>

    <rect width="100%" height="100%" :fill="paint('sky')" />
    <circle
      v-for="i in 70"
      :key="i"
      :cx="(i * 137.53) % width"
      :cy="(i * i * 73.1) % (height * 0.22)"
      :r="0.5 + (i % 4) * 0.35"
      fill="white"
      :opacity="0.25 + (i % 5) * 0.13"
    />
    <g :transform="`translate(${width * 0.16} 104)`">
      <circle r="62" :fill="paint('moon')" />
      <circle r="19" fill="#f3f7e8" />
      <path d="M-19 0A19 19 0 0 0 9 16.7A22 22 0 0 1 -19 0Z" fill="#c2d8dc" />
      <circle cx="5" cy="-6" r="3.4" fill="#d9e4dc" />
      <circle cx="-5" cy="4" r="2.2" fill="#dbe6dd" />
    </g>
    <path :d="`M0 ${height * 0.25} Q${center} ${height * 0.19} ${width} ${height * 0.25} V${height}H0Z`" fill="#709eae" />
    <template v-for="i in Math.ceil(width / 44) + 1" :key="i">
      <use
        v-if="Math.abs(i * 44 - 51 - hut.x) > 48"
        :href="'#' + id + '-fir'"
        :transform="`translate(${i * 44 - 51} ${height * 0.29}) scale(${0.55 + ((i * 17) % 7) * 0.09})`"
      />
    </template>

    <!-- The hut behind the table; its windows flicker on the canvas. -->
    <g :transform="`translate(${hut.x} ${hut.y})`">
      <use :href="'#' + id + '-fir'" transform="translate(-46 2) scale(.72)" />
      <use :href="'#' + id + '-fir'" transform="translate(50 3) scale(.62)" />
      <ellipse cy="4" rx="70" ry="22" :fill="paint('warm')" opacity=".55" />
      <path d="M-34 4V-24H34V4Z" fill="#5a2c28" />
      <path v-for="i in 4" :key="i" :d="`M-34 ${-24 + i * 6}H34`" stroke="#3d1a1f" stroke-width="1.3" />
      <path d="M17 -40H27V-60H17Z" fill="#6d3530" />
      <path d="M14 -58Q22 -65 30 -58V-55H14Z" fill="#eefaff" />
      <path d="M-45 -20L0 -58L45 -20Z" fill="#3d1a22" />
      <path d="M-49 -17Q-46 -25 -36 -30L-6 -58Q0 -64 6 -58L36 -30Q46 -25 49 -17Q42 -14 37 -19Q31 -13 24 -19Q14 -13 6 -19Q-4 -13 -13 -19Q-22 -13 -29 -18Q-39 -13 -49 -17Z" fill="#e8f8ff" />
      <path d="M-49 -17Q-39 -13 -29 -18Q-22 -13 -13 -19Q-4 -13 6 -19Q14 -13 24 -19Q31 -13 37 -19Q42 -14 49 -17Q44 -21 36 -23Q0 -29 -36 -23Q-44 -21 -49 -17Z" fill="#a5cfdf" />
      <path d="M-7 4V-11Q0 -17 7 -11V4Z" fill="#2c1220" />
      <g v-for="x in [-21, 21]" :key="x" :transform="`translate(${x} -6)`">
        <rect x="-7" y="-6" width="14" height="11" rx="1" fill="#ffd97c" stroke="#33151c" stroke-width="1.6" />
        <path d="M0 -6V5M-7 -.5H7" stroke="#33151c" stroke-width="1.2" />
      </g>
    </g>

    <path :d="`M0 ${height * 0.26} Q${center} ${height * 0.23} ${width} ${height * 0.26} V${height} H0Z`" :fill="paint('snow')" opacity=".97" />
    <path
      :d="`M0 ${height * 0.36} Q${center * 0.5} ${height * 0.31} ${center} ${height * 0.35} T${width} ${height * 0.34} V${height * 0.6} H0Z`"
      fill="#8fc4d8"
      opacity=".25"
    />
    <g v-for="side in [-1, 1]" :key="side" :transform="`translate(${center} 0) scale(${side} 1)`">
      <g
        v-for="i in Math.floor((center - 90) / 100)"
        :key="i"
        :transform="`translate(${center - 33 - (i - 1) * 96} ${height * (0.45 - (i % 3) * 0.048)}) scale(${1.5 - (i % 3) * 0.26})`"
      >
        <ellipse rx="39" ry="7" fill="#6ba4bd" opacity=".5" />
        <use :href="'#' + id + '-fir'" />
      </g>
      <path
        v-for="i in 40"
        :key="i"
        :transform="`translate(${(i * 57.3) % center} ${height * (0.3 + ((i * 37) % 69) / 100)}) scale(${0.3 + (i % 5) * 0.19})`"
        d="M0 -7L1 -1L5 0L1 1L0 7L-1 1L-5 0L-1 -1Z"
        fill="#fff"
        opacity=".75"
      />
    </g>

    <!-- Yard: only where there is room beside the table. -->
    <g v-if="yard > 110">
      <g :transform="`translate(${yard * 0.42} ${height * 0.86}) scale(1.25)`">
        <ellipse cy="2" rx="52" ry="10" fill="#3f7796" opacity=".5" />
        <g stroke="#5a2c20" stroke-width="4" stroke-linecap="round" fill="none">
          <path d="M-29 -62L-58 -84M-50 -78L-60 -74M31 -62L56 -78" />
        </g>
        <circle cy="-26" r="32" fill="#eefaff" />
        <path d="M-32 -26A32 32 0 0 0 32 -26A40 34 0 0 1 -32 -26Z" fill="#9cc9dd" />
        <circle cy="-72" r="23" fill="#f6fdff" />
        <path d="M-23 -72A23 23 0 0 0 23 -72A30 25 0 0 1 -23 -72Z" fill="#a9d2e2" />
        <path d="M-22 -58Q0 -44 22 -58L21 -49Q0 -36 -21 -49Z" fill="#c4213a" />
        <path d="M9 -48L20 -46L25 -14L13 -13Z" fill="#a5162e" />
        <path d="M13 -19L25 -20" stroke="#ffd888" stroke-width="2.5" />
        <circle cx="-7" cy="-78" r="2.8" fill="#1c1a2c" /><circle cx="9" cy="-78" r="2.8" fill="#1c1a2c" />
        <path d="M1 -73L21 -68L1 -66Z" fill="#f08a34" />
        <path d="M-10 -62Q0 -57 11 -62" stroke="#1c1a2c" stroke-width="2" fill="none" stroke-linecap="round" />
        <path d="M-17 -91L-14 -122H16L18 -91Z" fill="#232343" />
        <path d="M-16 -101H17L18 -92H-17Z" fill="#c4213a" />
        <path d="M-29 -91Q0 -101 30 -91Q0 -83 -29 -91Z" fill="#2f2f55" />
        <circle v-for="y in [-38, -24]" :key="y" :cy="y" r="3" fill="#1c1a2c" />
      </g>
      <g :transform="`translate(${width - yard * 0.42} ${height * 0.86}) scale(1.2)`">
        <ellipse cy="4" rx="60" ry="10" fill="#3f7796" opacity=".5" />
        <g stroke="#7b3823" stroke-width="5" fill="none" stroke-linecap="round">
          <path d="M-54 0H42Q58 0 58 -17M-34 0V-14M26 0V-14" />
        </g>
        <path d="M-50 -21H48V-13H-50Z" fill="#c06a3b" stroke="#6b2c1f" stroke-width="2" />
        <g>
          <path d="M-43 -58H-5V-21H-43Z" fill="#0f6a5e" /><path d="M-43 -58H-5V-50H-43Z" fill="#14897a" />
          <path d="M-27 -58H-20V-21H-27Z" fill="#ffd888" />
          <path d="M-24 -58Q-40 -76 -38 -62Q-34 -56 -24 -58Q-8 -76 -10 -62Q-14 -56 -24 -58Z" fill="#ffd888" />
        </g>
        <g>
          <path d="M0 -47H41V-21H0Z" fill="#c4213a" /><path d="M0 -47H41V-40H0Z" fill="#e23a4e" />
          <path d="M17 -47H24V-21H17Z" fill="#fff1cd" />
          <path d="M20 -47Q6 -62 7 -50Q11 -45 20 -47Q35 -62 34 -50Q30 -45 20 -47Z" fill="#fff1cd" />
        </g>
        <path d="M-43 -58Q-32 -64 -24 -60Q-14 -65 -5 -58ZM0 -47Q9 -53 20 -49Q32 -54 41 -47Z" fill="#eefaff" opacity=".85" />
      </g>
    </g>

    <!-- Table: receding planks, brass rails, runner -->
    <g :transform="`translate(${center} 0)`">
      <path
        :d="`M${-2.62 * v.scale(6.6)} ${far + 7} h${5.24 * v.scale(6.6)} L${v.scale(0) * 3.25} ${height} H${-v.scale(0) * 3.25}Z`"
        fill="#2c6078"
        opacity=".55"
        stroke="#2c6078"
        stroke-width="16"
        stroke-linejoin="round"
      />
      <path
        :d="`M${-2.5 * v.scale(6.6)} ${far} h${5 * v.scale(6.6)} L${v.scale(0) * 3} ${height} H${-v.scale(0) * 3}Z`"
        :fill="paint('oak')"
        stroke="#572722"
        stroke-width="10"
      />
      <g v-for="side in [-1, 1]" :key="side" :transform="`scale(${side} 1)`">
        <path
          v-for="i in 48"
          :key="i"
          :d="`M${((i - 0.5) * v.scale(6.6)) / 20} ${far} l${((i - 0.5) * (v.scale(0) * 1.2 - v.scale(6.6))) / 20} ${height - far}`"
          :stroke="i % 10 === 1 ? '#52201e' : '#ffb163'"
          :opacity="i % 10 === 1 ? 0.36 : 0.06 + (i % 3) * 0.02"
          :stroke-width="i % 10 === 1 ? 2 : 1 + (i % 4)"
        />
        <path
          :d="`M0 ${far + 3} h${v.scale(6.6) * 2.39} L${v.scale(0) * 2.87} ${height}`"
          fill="none"
          stroke="#ffca78"
          stroke-width="3"
        />
      </g>
      <path :d="strip(-0.6, 0.6)" fill="#2c0d18" opacity=".35" transform="translate(0 4)" />
      <path :d="strip(-0.58, 0.58)" :fill="paint('cloth')" />
      <template v-for="side in [-1, 1]" :key="side">
        <path :d="strip(side * 0.52, side * 0.545)" fill="#e9b765" opacity=".9" />
        <path :d="strip(side * 0.485, side * 0.495)" fill="#e9b765" opacity=".55" />
      </template>
      <g v-for="s in runnerStars" :key="s.y" :transform="`translate(0 ${s.y}) scale(${s.s} ${s.s * 0.62})`" color="#f0c987" opacity=".34">
        <use v-for="x in [-82, 0, 82]" :key="x" :href="'#' + id + '-flake'" :transform="`translate(${x} ${x ? -26 : 0}) scale(${x ? 1.3 : 1.9})`" />
      </g>
    </g>

    <!-- Scattered spices -->
    <g>
      <g v-for="(c, i) in [[-2.02, 2.75, 24], [-1.98, 2.5, -14]]" :key="i" :transform="on(c[0]!, c[1]!, c[2])">
        <rect x="-37" y="-1" width="76" height="17" rx="7" fill="#35101a" opacity=".45" />
        <rect x="-38" y="-10" width="76" height="17" rx="7" :fill="paint('bark')" />
        <path d="M-32 -3H31M-28 2H20" stroke="#6b3319" stroke-width="1.6" />
        <ellipse cx="36" cy="-1.5" rx="4.5" ry="8" fill="#e6a766" />
        <path d="M36 -6A3 4 0 1 0 38 1" fill="none" stroke="#6b3319" stroke-width="1.8" />
      </g>
      <g :transform="on(1.98, 2.25)">
        <circle cy="5" r="35" fill="#35101a" opacity=".42" />
        <circle r="34" fill="#dd741c" /><circle r="29.5" fill="#ffe0a0" /><circle r="26" fill="#f39a2c" />
        <path v-for="i in 9" :key="i" :transform="`rotate(${i * 40})`" d="M0 -2L-7 -22Q0 -27 7 -22Z" fill="#ffc257" stroke="#ffe3aa" stroke-width="1.6" />
      </g>
      <g :transform="on(2.08, 3.2, 20)"><circle cy="4" r="20" fill="#35101a" opacity=".35" /><use :href="'#' + id + '-anise'" /></g>
      <g :transform="on(-1.72, 0.85, 12)"><circle cy="4" r="22" fill="#35101a" opacity=".35" /><use :href="'#' + id + '-anise'" transform="scale(1.1)" /></g>
      <g :transform="on(-2.08, 4.05, -30)">
        <path v-for="i in 9" :key="i" :d="`M${i * 8 - 40} 0l-13 -13M${i * 8 - 40} 0l-13 13`" stroke="#1f6b52" stroke-width="5" stroke-linecap="round" />
        <path d="M-44 0H40" stroke="#6b3319" stroke-width="4" stroke-linecap="round" />
        <circle v-for="(b, i) in [[34, 5], [40, -7], [27, -8]]" :key="-i - 1" :cx="b[0]" :cy="b[1]" r="7.5" fill="#d32339" stroke="#7c0e25" stroke-width="1.5" />
      </g>
      <circle v-for="i in 14" :key="i" :transform="on(((i * 0.77) % 4.4) - 2.2, 0.6 + ((i * 1.37) % 4.6))" r="2.6" :fill="i % 3 ? '#e2a45f' : '#fff1cd'" opacity=".55" />
    </g>

    <!-- Candles; flames and their light live on the canvas -->
    <g v-for="c in CANDLES" :key="c.x" :transform="`translate(${v.project(c.x, 0, c.z).x} ${v.project(c.x, 0, c.z).y}) scale(${v.scale(c.z) / 89})`">
      <ellipse cy="2" rx="36" ry="12" fill="#35101a" opacity=".45" />
      <ellipse rx="31" ry="10" fill="#c98a37" /><ellipse cy="-3" rx="27" ry="8" fill="#ffd888" />
      <path :d="`M-17 -4V${-c.h * 89}H17V-4Q0 4 -17 -4Z`" :fill="paint('wax')" />
      <path :d="`M-17 ${-c.h * 89 + 24}V${-c.h * 89}H17V${-c.h * 89 + 14}Q13 ${-c.h * 89 + 22} 10 ${-c.h * 89 + 13}Q4 ${-c.h * 89 + 8} 0 ${-c.h * 89 + 20}Q-3 ${-c.h * 89 + 34} -8 ${-c.h * 89 + 20}Q-12 ${-c.h * 89 + 14} -17 ${-c.h * 89 + 24}Z`" fill="#fffbee" />
      <ellipse :cy="-c.h * 89" rx="17" ry="5" fill="#ffe7ae" />
      <path :d="`M0 ${-c.h * 89 + 1}V${-c.h * 89 - 8}`" stroke="#3b1d1c" stroke-width="2.5" />
    </g>

    <ellipse :cx="center" :cy="v.ground(0) - 26" :rx="v.scale(0) * 0.66" :ry="v.scale(0) * 0.27" fill="#2b0a1a" fill-opacity=".34" stroke="#ffcc84" stroke-width="2" />
    <rect width="100%" height="100%" :fill="paint('dusk')" />

    <!-- Light chain with the wind sign hanging from its knot -->
    <path
      v-for="side in [-1, 1]"
      :key="side"
      :d="`M${center} ${CHAIN.top} Q${center + (side * center) / 2} ${CHAIN.sag} ${center + side * center} ${CHAIN.top}`"
      fill="none"
      stroke="#061b2b"
      stroke-width="3"
    />
    <g :transform="`translate(${center} ${CHAIN.top})`" text-anchor="middle" :aria-label="`Wind: ${windWord}`" data-testid="baubleWind">
      <path d="M0 -26V0M0 0L-46 20M0 0L46 20" stroke="#c9a06a" stroke-width="2" fill="none" />
      <circle r="3.5" fill="#ffd888" />
      <rect x="-72" y="19" width="144" height="42" rx="9" fill="#24101a" opacity=".5" />
      <rect x="-72" y="16" width="144" height="42" rx="9" :fill="paint('board')" stroke="#ffca78" stroke-width="2" />
      <path d="M-70 24Q-68 15 -56 15H56Q68 15 70 24Q58 18 40 21Q20 18 0 21Q-24 17 -42 21Q-60 18 -70 24Z" fill="#eefaff" />
      <text x="-36" y="44" font-size="16" font-weight="800" fill="#fff2cd">Wind</text>
      <path
        v-if="Math.abs(wind) >= 0.12"
        :transform="`translate(28 34) scale(${wind < 0 ? -1 : 1} 1)`"
        :d="`M${-8 - Math.abs(wind) * 16} 0H${6 + Math.abs(wind) * 14}m-6.5 -6.5l6.5 6.5l-6.5 6.5`"
        fill="none"
        stroke="#ffd36e"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="3.6"
      />
      <text x="28" y="52.5" font-size="11" font-weight="700" fill="#ffd9a0">{{ windWord }}</text>
    </g>
  </svg>
</template>
