<template>
  <section v-if="g && progress" class="t-panel enter gifts" aria-labelledby="gift-title">
    <div class="top">
      <p class="t-kicker">Bescherung · Etappe {{ g.stage }}</p>
      <p class="lights" :aria-label="`Lichterketten ${view.lightsLit} von 5`">
        <span v-for="i in 5" :key="i" class="bulb" :class="{ on: i <= view.lightsLit }" aria-hidden="true"></span>
        <span>Lichterketten {{ view.lightsLit }}/5</span>
      </p>
    </div>

    <div class="t-panel-body">
      <div v-if="progress.current" class="current" aria-live="polite">
        <FigureToken :figure="player(progress.current.seat).figure" :name="player(progress.current.seat).name" size="lg" />
        <div>
          <h2 id="gift-title" class="t-title big">{{ player(progress.current.seat).name }} öffnet ein Geschenk</h2>
          <p class="t-muted">
            Geschenk {{ progress.current.number }} von {{ player(progress.current.seat).giftsTotal }} · in Ruhe auspacken,
            dann bestätigen.
          </p>
        </div>
      </div>
      <h2 v-else id="gift-title" class="t-title big">Alle Geschenke dieser Runde sind offen!</h2>

      <p class="count">{{ progress.opened }} von {{ progress.total }} geöffnet</p>
      <ol class="order" aria-label="Reihenfolge">
        <li
          v-for="(o, i) in g.order"
          :key="o.giftId"
          :class="{ done: i < g.openedCount, now: i === g.openedCount }"
          :aria-current="i === g.openedCount ? 'step' : undefined"
        >
          <span class="mark" aria-hidden="true">{{ i < g.openedCount ? '✓' : i + 1 }}</span>
          {{ player(o.seat).name }}
          <span class="sr">{{ i < g.openedCount ? '(geöffnet)' : i === g.openedCount ? '(jetzt)' : '' }}</span>
        </li>
      </ol>
    </div>

    <div class="t-actions">
      <button
        type="button"
        class="t-btn ghost"
        :disabled="disabled || !g.lastConfirmedGiftId"
        @click="g.lastConfirmedGiftId && act({ type: 'UndoGift', giftId: g.lastConfirmedGiftId })"
      >
        Rückgängig
      </button>
      <span class="t-spacer"></span>
      <button
        v-if="progress.current"
        type="button"
        class="t-btn primary"
        :disabled="disabled"
        @click="act({ type: 'ConfirmGift', giftId: progress.current.giftId })"
      >
        Geschenk geöffnet
      </button>
      <button v-else type="button" class="t-btn primary" :disabled="disabled" @click="act({ type: 'FinishGifting' })">
        {{ progress.finishLabel }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { GameCommand } from '../../net/commands'
import type { BoardView, PlayerSummary } from '../../types/views'
import FigureToken from './FigureToken.vue'
import { giftProgress } from './logic'

const props = defineProps<{
  view: BoardView
  disabled: boolean
  act: (cmd: GameCommand) => Promise<boolean>
}>()

const g = computed(() => props.view.gifts)
const progress = computed(() => giftProgress(props.view))
const player = (seat: number): PlayerSummary => props.view.players[seat]!
</script>

<style scoped>
.top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}
.lights {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.95rem;
}
.bulb {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #33403a;
  border: 1px solid rgba(255, 255, 255, 0.25);
}
.bulb.on {
  background: #ffc874;
  box-shadow: 0 0 8px #ffc874;
}
.bulb.on:nth-child(2n) {
  background: #ff7a6e;
  box-shadow: 0 0 8px #ff7a6e;
}
.current {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.big {
  font-size: 2rem;
}
.count {
  margin: 0;
  font-weight: 600;
}
.order {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}
.order li {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.25rem 0.7rem 0.25rem 0.3rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.07);
  font-size: 0.95rem;
}
.order li.done {
  opacity: 0.6;
}
.order li.now {
  background: rgba(224, 165, 38, 0.3);
  outline: 2px solid var(--gold);
  /* Inside the chip: the scrolling panel body would clip an outer outline at its bottom edge. */
  outline-offset: -2px;
  font-weight: 700;
}
.mark {
  width: 1.6rem;
  height: 1.6rem;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: rgba(0, 0, 0, 0.35);
  font-size: 0.8rem;
}
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
</style>
