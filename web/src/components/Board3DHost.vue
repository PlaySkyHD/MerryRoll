<template>
  <canvas ref="canvas" class="board3d" aria-label="Spielbrett" role="img"></canvas>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { BoardView } from '../types/views'
import type { BoardScene, ViewInsets } from '../board3d'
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
      const done = s.playRoll(roll.value, roll.from, roll.to, roll.seat)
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

function skipAnimations() {
  scene.value?.skipAnimations()
}

function jumpTo(view: BoardView) {
  lastView = view
  scene.value?.setState(view, { instant: true })
}

defineExpose({ skipAnimations, jumpTo })

onBeforeUnmount(() => {
  unmounted = true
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
</style>
