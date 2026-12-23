<template>
  <div class="stage" :data-finale="celebrating || undefined">
    <Board3DHost ref="host" :view="view" :insets="{ top: 64, bottom: 172 }" :focus-inset="inset" @ready="onReady" />
    <FinaleOverlay v-if="celebrating" :view="view" :again="again" @skip="finale.finish()" />
    <div ref="dock" class="dock"><ResultsPanel v-if="opened && !celebrating" :view="view" can-replay @replay="replay" /></div>
  </div>
</template>

<script setup lang="ts">
/** The ceremony of TU-32 with mock data: the real board, title and results panel without a server. */
import { nextTick, ref } from 'vue'
import type { BoardView } from '../src/types/views'
import Board3DHost from '../src/components/Board3DHost.vue'
import FinaleOverlay from '../src/components/table/FinaleOverlay.vue'
import ResultsPanel from '../src/components/table/ResultsPanel.vue'
import { createFinaleShow } from '../src/components/table/finaleShow'
import { panelCover } from '../src/components/table/logic'
import '../src/styles.css'
import '../src/components/table/table.css'

const props = defineProps<{ view: BoardView }>()
const host = ref<InstanceType<typeof Board3DHost> | null>(null)
const dock = ref<HTMLElement | null>(null)
const inset = ref(0)
const celebrating = ref(false)
const opened = ref(false)
const again = ref(false)
const finale = createFinaleShow({
  async play() {
    await nextTick()
    await host.value!.playFinale(props.view.results!.standings)
  },
  skip: () => host.value?.skipFinale(),
  onChange(playing) {
    celebrating.value = playing
    opened.value = true
    void nextTick(() => {
      const el = dock.value!
      inset.value = panelCover(innerHeight, [...el.children].map((c) => el.offsetTop + (c as HTMLElement).offsetTop), 172)
    })
  },
})
function replay() {
  again.value = true
  finale.start()
}
function onReady() {
  if (new URLSearchParams(location.search).get('finale') !== 'wait') finale.start()
}
Object.assign(window, { __finale: { start: () => finale.start(), finish: () => finale.finish() } })
</script>

<style scoped>
.stage {
  position: fixed;
  inset: 0;
}
.dock {
  position: absolute;
  z-index: 12;
  inset: 64px 12px 12px;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  pointer-events: none;
  padding-bottom: 8px;
}
</style>
