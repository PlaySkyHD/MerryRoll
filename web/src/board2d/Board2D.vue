<template>
  <div class="board2d" :style="padding">
    <svg :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="xMidYMid meet" role="img" :aria-label="ariaLabel">
      <defs>
        <radialGradient id="b2d-ground" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stop-color="#2b3f72" />
          <stop offset="100%" stop-color="#14213d" />
        </radialGradient>
      </defs>
      <rect :width="W" :height="H" rx="28" fill="url(#b2d-ground)" />

      <!-- Tree with five garlands -->
      <g :transform="`translate(${CX} ${CY + 8})`">
        <rect x="-12" y="70" width="24" height="26" fill="#4a2c1a" />
        <rect x="-30" y="88" width="60" height="22" rx="4" fill="#7a1f2b" />
        <polygon points="0,-120 -46,-50 46,-50" fill="#2a7046" />
        <polygon points="0,-90 -64,-5 64,-5" fill="#1f5a3a" />
        <polygon points="0,-50 -84,48 84,48" fill="#2a7046" />
        <polygon points="0,-10 -100,92 100,92" fill="#1f5a3a" />
        <g v-for="(g, i) in GARLANDS" :key="i">
          <circle
            v-for="(b, k) in g"
            :key="k"
            :cx="b.x"
            :cy="b.y"
            r="5"
            :fill="i < view.lightsLit ? BULB_COLORS[(k + i) % BULB_COLORS.length] : '#33403a'"
          />
        </g>
        <polygon
          :points="STAR_POINTS"
          transform="translate(0 -128)"
          :fill="view.lightsLit >= 5 ? '#ffd35a' : '#c08a20'"
          stroke="#7a5200"
          stroke-width="1.5"
        />
      </g>
      <text :x="CX" :y="CY + 150" class="lights" text-anchor="middle">Lichterketten {{ view.lightsLit }}/5</text>

      <!-- Fields -->
      <g v-for="f in fieldsView" :key="f.index" :transform="`translate(${f.x} ${f.y})`">
        <rect
          :x="-FW / 2"
          :y="-FH / 2"
          :width="FW"
          :height="FH"
          rx="12"
          :fill="f.index === 0 ? '#f6ead6' : '#f4f6fb'"
          :stroke="f.index === 0 ? '#7a1f2b' : f.color"
          stroke-width="4"
        />
        <g :fill="f.color" :stroke="f.color">
          <polygon v-if="f.kind === 'Star'" :points="STAR_POINTS" transform="scale(0.85)" stroke="none" />
          <text v-else-if="f.kind === 'Question'" y="13" text-anchor="middle" class="q" stroke="none">?</text>
          <path v-else-if="f.kind === 'Action'" :d="BELL" stroke="none" />
          <path v-else-if="f.kind === 'Elf'" :d="HAT" stroke="none" />
          <g v-else-if="f.kind === 'Snow'" stroke-width="4" stroke-linecap="round">
            <line v-for="a in [0, 60, 120]" :key="a" x1="0" y1="-17" x2="0" y2="17" :transform="`rotate(${a})`" />
          </g>
        </g>
        <text :x="-FW / 2 + 6" :y="-FH / 2 + 13" class="idx">{{ f.index === 0 ? 'Start' : f.index }}</text>
      </g>

      <!-- Figures -->
      <g v-for="t in tokens" :key="t.seat" :transform="`translate(${t.x} ${t.y})`">
        <circle v-if="t.active" r="23" fill="none" stroke="#ffd35a" stroke-width="5" />
        <circle :r="TOKEN_R * t.scale" :fill="t.color" stroke="#fff" stroke-width="3" />
        <text y="6" text-anchor="middle" class="tok" :style="{ fontSize: `${16 * t.scale}px` }">{{ t.initial }}</text>
        <text v-if="t.alone" y="38" text-anchor="middle" class="name">{{ t.name }}</text>
      </g>

      <text v-if="view.lastRoll" :x="CX" :y="CY + 182" class="roll" text-anchor="middle">
        Wurf: {{ view.lastRoll.value }}<tspan v-if="view.lastRoll.isBonus"> – Bonusstern!</tspan>
      </text>
    </svg>

    <ul class="legend" aria-label="Figuren">
      <li v-for="p in view.players" :key="p.seat" :class="{ active: p.seat === view.activeSeat }">
        <span class="dot" :style="{ background: FIGURE_META[p.figure].color }">{{ nameInitial(p.name) }}</span>
        {{ p.name }} <small>({{ FIGURE_META[p.figure].label }}, Feld {{ p.position }})</small>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { BoardView } from '../types/views'
import { BOARD_LAYOUT, FIELD_META } from '../board/fields'
import { FIGURE_META } from '../board/figures'
import { crowdScale, figureSlots, loopPoints, type LoopShape } from '../board/layout'

/**
 * 2D SVG fallback for the board (no WebGL / context lost). Same props contract
 * as Board3DHost; no animations – it always shows the current state.
 */
const props = defineProps<{
  view: BoardView
  reducedMotion?: boolean
  insets?: { top: number; bottom: number }
}>()

const W = 1000
const H = 620
const CX = 500
const CY = 300
const FW = 76
const FH = 64
const TOKEN_R = 15
const SHAPE: LoopShape = { radiusX: 420, radiusZ: 240, exponent: 2.6 }
const BULB_COLORS = ['#ffc65a', '#fff1c9', '#ff5a46']
const STAR_POINTS = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 === 0 ? 22 : 9
  const a = -Math.PI / 2 + (i * Math.PI) / 5
  return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`
}).join(' ')
const BELL = 'M-18 10 L18 10 C13 6 11 1 11 -5 C10 -14 5 -16 0 -16 C-5 -16 -10 -14 -11 -5 C-11 1 -13 6 -18 10 Z M0 12 a4 4 0 1 0 0.01 0 Z'
const HAT = 'M-15 6 C-13 -8 -3 -18 17 -18 C7 -11 11 -1 15 6 Z M-18 6 h36 v8 h-36 Z M17 -18 m-5 0 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0'

/** Five garlands, bottom (stage 1) to top (stage 5). */
const GARLANDS = [80, 42, 6, -32, -68].map((y, gi) => {
  const half = [92, 76, 60, 44, 30][gi]!
  const n = [9, 8, 7, 5, 4][gi]!
  return Array.from({ length: n }, (_, k) => {
    const t = n === 1 ? 0.5 : k / (n - 1)
    return { x: -half + 2 * half * t, y: y + Math.sin(t * Math.PI) * 8 }
  })
})

const padding = computed(() => ({
  paddingTop: `${props.insets?.top ?? 56}px`,
  paddingBottom: `${props.insets?.bottom ?? 120}px`,
}))

const fieldsView = computed(() => {
  const fields = props.view.fields.length ? props.view.fields : BOARD_LAYOUT.map((kind, index) => ({ index, kind }))
  const pts = loopPoints(fields.length, SHAPE)
  return fields.map((f, i) => ({
    ...f,
    x: CX + pts[i]!.x,
    y: CY + pts[i]!.z,
    color: FIELD_META[f.kind].color,
  }))
})

function nameInitial(name: string): string {
  return name.trim().slice(0, 1).toUpperCase()
}

const tokens = computed(() => {
  const slots = figureSlots(props.view.players)
  const pts = loopPoints(fieldsView.value.length, SHAPE)
  return props.view.players.map((p) => {
    const slot = slots.get(p.seat)!
    const base = pts[slot.field]!
    return {
      seat: p.seat,
      name: p.name,
      initial: nameInitial(p.name),
      color: FIGURE_META[p.figure].color,
      x: CX + base.x + slot.offset.dx * FW,
      y: CY + base.z + slot.offset.dz * FH,
      scale: crowdScale(slot.count),
      alone: slot.count === 1,
      active: p.seat === props.view.activeSeat,
    }
  })
})

const ariaLabel = computed(
  () =>
    `Spielbrett: ${props.view.players.map((p) => `${p.name} auf Feld ${p.position}`).join(', ')}. ` +
    `${props.view.lightsLit} von 5 Lichterketten leuchten.`,
)
</script>

<style scoped>
.board2d {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: var(--night);
  padding-left: calc(12px + var(--safe-left));
  padding-right: calc(12px + var(--safe-right));
}
svg {
  width: 100%;
  flex: 1;
  min-height: 0;
}
.idx {
  font-size: 11px;
  fill: #6a6f7a;
  font-weight: 600;
}
.q {
  font: 700 36px var(--font-display);
}
.tok {
  fill: #fff;
  font-weight: 700;
}
.name {
  font-size: 15px;
  font-weight: 700;
  fill: #fff;
  paint-order: stroke;
  stroke: #14213d;
  stroke-width: 4px;
}
.lights,
.roll {
  fill: var(--gold-light);
  font-size: 18px;
  font-weight: 600;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  justify-content: center;
  list-style: none;
  margin: 0.25rem 0 0;
  padding: 0;
  font-size: 0.85rem;
}
.legend li.active {
  color: var(--gold-light);
  font-weight: 700;
}
.dot {
  display: inline-grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  color: #fff;
  font-size: 0.7rem;
  font-weight: 700;
  margin-right: 0.2rem;
}
</style>
