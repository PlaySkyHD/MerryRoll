<template>
  <section class="tips" aria-labelledby="tips-title">
    <h3 id="tips-title" class="tips-title">
      {{ readonly ? 'Tipps' : duel.tipsLocked ? 'Tipps (gesperrt)' : 'Wer gewinnt? Tipps der Zuschauenden' }}
      <span v-if="!locked" class="hint">+1 ★ für jeden richtigen Tipp</span>
    </h3>
    <ul class="t-list" aria-label="Tipps">
      <li v-for="tip in duel.tips" :key="tip.seat" class="t-row" :data-seat="tip.seat" :data-name="player(tip.seat).name">
        <FigureToken :figure="player(tip.seat).figure" :name="player(tip.seat).name" />
        <span class="t-grow" role="status">{{ tipText(view, tip) }}</span>
        <template v-if="!locked">
          <button
            v-for="d in duel.seats"
            :key="d"
            type="button"
            class="t-btn small pick"
            :aria-pressed="tip.tipSeat === d"
            :aria-label="`${player(tip.seat).name} tippt auf ${player(d).name}`"
            :disabled="disabled"
            @click="act({ type: 'SubmitDuelTip', taskId, seat: tip.seat, tipSeat: tip.tipSeat === d ? null : d })"
          >
            <FigureToken :figure="player(d).figure" :name="player(d).name" />{{ player(d).name }}
          </button>
        </template>
        <span v-else-if="correct" class="t-badge" :class="correct.includes(tip.seat) ? 'gold' : ''">
          {{ correct.includes(tip.seat) ? `richtig · +${stars(tip.seat)} ★` : tip.tipSeat === null ? 'kein Tipp' : 'daneben' }}
        </span>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { GameCommand } from '../../net/commands'
import type { BoardView, DuelBlock, PlayerSummary } from '../../types/views'
import FigureToken from './FigureToken.vue'
import { tipText } from './duel'

const props = defineProps<{
  view: BoardView
  duel: DuelBlock
  taskId: string
  disabled: boolean
  act: (cmd: GameCommand) => Promise<boolean>
  /** Reveal: spectators with a right tip (else the column is hidden). */
  correct?: number[] | null
  points?: { seat: number; amount: number }[]
  /** Reveal: show only, never offer tip buttons. */
  readonly?: boolean
}>()

const locked = computed(() => props.readonly || props.duel.tipsLocked)

const player = (seat: number): PlayerSummary =>
  props.view.players[seat] ?? { seat, name: `Platz ${seat + 1}`, figure: 'santa', position: 0, stars: 0, giftsOpened: 0, giftsTotal: 0, connected: false }
const stars = (seat: number) => props.points?.find((p) => p.seat === seat)?.amount ?? 1
</script>

<style scoped>
.tips {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.tips-title {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 700;
  display: flex;
  gap: 0.6rem;
  align-items: baseline;
  flex-wrap: wrap;
}
.hint {
  font-weight: 400;
  font-size: 0.95rem;
  opacity: 0.8;
}
.pick {
  flex: none;
  padding-left: 0.4rem;
  max-width: 14rem;
}
.pick :deep(.token) {
  width: 30px;
  height: 30px;
  font-size: 0.85rem;
}
</style>
