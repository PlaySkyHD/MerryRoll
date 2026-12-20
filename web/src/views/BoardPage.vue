<template>
  <div class="board-page">
    <Board3DHost
      v-if="renderer === '3d'"
      ref="host"
      :view="view"
      :reduced-motion="reducedMotion"
      :insets="INSETS"
      @context-lost="contextLost = true"
      @animating="animating = $event"
    />
    <Board2D v-else :view="view" :reduced-motion="reducedMotion" :insets="INSETS" />
    <div class="vignette" aria-hidden="true"></div>

    <div class="hud top">
      <HudTitle :subtitle="subtitle" />
      <PauseButton class="pause" :paused="paused" @toggle="paused = !paused" />
    </div>
    <div class="hud bottom">
      <PlayerStrip :players="view.players" :active-seat="view.activeSeat" />
      <TurnBar :name="activeName" :can-roll="view.phase === 'AwaitRoll' && !paused" :busy="animating" @roll="roll()" />
    </div>

    <PauseOverlay v-if="paused" @resume="paused = false" />

    <DebugPanel
      v-if="showDebug"
      :lights-lit="view.lightsLit"
      :reduced-motion="reducedMotion"
      :fallback="forceFallback"
      @roll="roll"
      @light="view = mockAddLight(view)"
      @shuffle="view = mockShuffle(view)"
      @gather="view = mockGather(view, view.players[0]?.position ?? 0)"
      @skip="host?.skipAnimations()"
      @instant="host?.jumpTo(view)"
      @reduced-motion="reducedMotion = $event"
      @fallback="forceFallback = $event"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import type { BoardView } from '../types/views'
import Board3DHost from '../components/Board3DHost.vue'
import Board2D from '../board2d/Board2D.vue'
import HudTitle from '../components/hud/HudTitle.vue'
import PauseButton from '../components/hud/PauseButton.vue'
import PauseOverlay from '../components/hud/PauseOverlay.vue'
import PlayerStrip from '../components/hud/PlayerStrip.vue'
import TurnBar from '../components/hud/TurnBar.vue'
import DebugPanel from '../dev/DebugPanel.vue'
import { chooseRenderer, detectWebGL, isFallbackForced } from '../board/fallback'
import { createMockBoardView, mockAddLight, mockGather, mockRoll, mockShuffle } from '../dev/mockBoard'

/**
 * /board – iPad board. Until the server connection exists this page runs on
 * mock data with a debug panel (shown in dev builds or with `?debug`).
 */

/** Screen space covered by the HUD (CSS px), excluded from camera framing. */
const INSETS = { top: 64, bottom: 104 }

const host = ref<InstanceType<typeof Board3DHost> | null>(null)
const view = shallowRef<BoardView>(createMockBoardView())
const paused = ref(false)
const animating = ref(false)
const contextLost = ref(false)
const search = typeof location !== 'undefined' ? location.search : ''
const forceFallback = ref(isFallbackForced(search))
const webgl = detectWebGL()
const showDebug = import.meta.env.DEV || new URLSearchParams(search).has('debug')

const media = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : null
const reducedMotion = ref(media?.matches ?? false)
const onMedia = (e: MediaQueryListEvent) => (reducedMotion.value = e.matches)
media?.addEventListener('change', onMedia)
onBeforeUnmount(() => media?.removeEventListener('change', onMedia))

const renderer = computed(() =>
  chooseRenderer({ webglAvailable: webgl, contextLost: contextLost.value, forced: forceFallback.value }),
)

const activeName = computed(() => {
  const seat = view.value.activeSeat
  return seat === null ? null : (view.value.players[seat]?.name ?? null)
})

const subtitle = computed(() =>
  view.value.stage > 0 ? `Etappe ${view.value.stage} · Runde ${view.value.round}` : null,
)

function roll(value?: number) {
  if (animating.value) return
  const v = value ?? 1 + Math.floor(Math.random() * 6)
  view.value = mockRoll(view.value, v)
}
</script>

<style scoped>
.board-page {
  position: relative;
  width: 100%;
  height: 100dvh;
  overflow: hidden;
  background: var(--night);
  user-select: none;
  -webkit-user-select: none;
}
.vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse 75% 70% at 50% 48%, transparent 55%, rgba(10, 18, 42, 0.55) 100%);
}
.hud {
  position: absolute;
  left: 0;
  right: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  pointer-events: none;
  padding-left: calc(12px + var(--safe-left));
  padding-right: calc(12px + var(--safe-right));
}
.hud > * {
  pointer-events: auto;
}
.hud.top {
  top: 0;
  padding-top: calc(8px + var(--safe-top));
  justify-content: center;
}
.hud.top .pause {
  position: absolute;
  right: calc(12px + var(--safe-right));
  top: calc(8px + var(--safe-top));
}
.hud.bottom {
  bottom: 0;
  padding-bottom: calc(12px + var(--safe-bottom));
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
}
</style>
