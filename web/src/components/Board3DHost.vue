<template>
  <canvas ref="canvas" class="board3d" aria-label="Spielbrett" role="img"></canvas>
  <output v-if="stats" class="stats">{{ stats }}</output>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { BoardView } from '../types/views'
import type { BoardScene, ViewInsets } from '../board3d'
import { boardCovered } from '../board/covered'
import { rollToAnimate } from '../board/rolls'

/**
 * Vue wrapper around the imperative 3D scene. Loads three.js lazily, animates
 * each new `lastRoll` once and otherwise mirrors the view. Same props contract
 * as the 2D fallback (`Board2D`).
 */
const props = defineProps<{
  view: BoardView
  reducedMotion?: boolean
  insets?: ViewInsets
  /**
   * CSS px covered at the bottom by an open panel taller than the regular HUD
   * (0 = none). The scene shifts the view just enough to keep the active
   * figure visible (instantly under reduced motion).
   */
  focusInset?: number
}>()
const emit = defineEmits<{
  /** WebGL failed or the context was lost: switch to the 2D fallback. */
  contextLost: []
  ready: []
  /** True while a roll animation is running. */
  animating: [value: boolean]
}>()

const canvas = ref<HTMLCanvasElement | null>(null)
const scene = shallowRef<BoardScene | null>(null)
let unmounted = false
/** `?debug`: frame rate on the device itself, where no console is at hand. */
const stats = ref('')
const statsTimer = new URLSearchParams(location.search).has('debug')
  ? window.setInterval(() => {
      const i = (window as unknown as { __boardInfo?: Record<string, number> }).__boardInfo
      if (i) stats.value = `${i.fps} fps · ×${i.pixelRatio} · ${i.calls} Calls · ${Math.round((i.triangles ?? 0) / 1000)}k`
    }, 1000)
  : undefined
let lastView: BoardView | null = null

onMounted(async () => {
  try {
    const mod = await import('../board3d')
    if (unmounted || !canvas.value) return
    scene.value = mod.createBoardScene(canvas.value, {
      reducedMotion: props.reducedMotion ?? false,
      viewInsets: props.insets,
      onContextLost: () => emit('contextLost'),
    })
    scene.value.setState(props.view, { instant: true })
    scene.value.setFocusInset(props.focusInset ?? 0)
    scene.value.setPaused(boardCovered.value)
    lastView = props.view
    emit('ready')
  } catch (err) {
    console.error('3D-Spielbrett konnte nicht starten', err)
    emit('contextLost')
  }
})

watch(
  () => props.view,
  async (view) => {
    const s = scene.value
    if (!s) return
    const roll = rollToAnimate(lastView, view)
    lastView = view
    if (roll) {
      emit('animating', true)
      const done = s.playRoll(roll)
      s.setState(view) // applied once the roll animation has finished
      await done
      emit('animating', false)
    } else {
      s.setState(view)
    }
  },
)

watch(
  () => props.reducedMotion,
  (v) => scene.value?.setReducedMotion(v ?? false),
)

watch(
  () => props.focusInset,
  (px) => scene.value?.setFocusInset(px ?? 0),
)

watch(boardCovered, (covered) => scene.value?.setPaused(covered))

function skipAnimations() {
  scene.value?.skipAnimations()
}

function jumpTo(view: BoardView) {
  lastView = view
  scene.value?.setState(view, { instant: true })
}

/** Ceremony of TU-32; rejects when there is no scene to play it. */
function playFinale(ranks: readonly { seat: number; rank: number }[]): Promise<void> {
  return scene.value ? scene.value.playFinale(ranks) : Promise.reject(new Error('Kein 3D-Brett'))
}

function skipFinale() {
  scene.value?.skipFinale()
}

defineExpose({ skipAnimations, jumpTo, playFinale, skipFinale })

onBeforeUnmount(() => {
  unmounted = true
  window.clearInterval(statsTimer)
  scene.value?.dispose()
  scene.value = null
})
</script>

<style scoped>
.board3d {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
}
.stats {
  position: absolute;
  left: 12px;
  top: 72px;
  padding: 4px 8px;
  border-radius: 6px;
  background: rgb(0 0 0 / 0.6);
  color: #fff;
  font: 14px monospace;
  pointer-events: none;
}
</style>
