<template>
  <ol class="players" aria-label="Spieler">
    <li
      v-for="p in players"
      :key="p.seat"
      class="chip"
      :class="{ active: p.seat === activeSeat }"
      :aria-current="p.seat === activeSeat ? 'step' : undefined"
    >
      <span class="token" :style="{ background: FIGURE_META[p.figure].color }" :title="FIGURE_META[p.figure].label">
        {{ p.name.trim().slice(0, 1).toUpperCase() }}
        <span v-if="p.connected" class="phone" role="img" aria-label="Handy verbunden" title="Handy verbunden"></span>
      </span>
      <span class="info">
        <span class="name">{{ p.name }}</span>
        <span class="stats">
          <span class="stat" :aria-label="`${p.stars} Sterne`">
            <svg viewBox="0 0 24 24" aria-hidden="true" class="star"><path :d="STAR" /></svg>{{ p.stars }}
          </span>
          <span class="stat gifts" :aria-label="`${p.giftsOpened} von ${p.giftsTotal} Geschenken geöffnet`">
            <svg viewBox="0 0 24 24" aria-hidden="true" class="gift">
              <rect x="3" y="9" width="18" height="12" rx="1.5" />
              <rect x="2" y="6" width="20" height="4" rx="1" />
              <rect x="11" y="6" width="2" height="15" class="ribbon" />
            </svg>
            {{ p.giftsOpened }}/{{ p.giftsTotal }}
          </span>
        </span>
      </span>
    </li>
  </ol>
</template>

<script setup lang="ts">
import type { PlayerSummary } from '../../types/views'
import { FIGURE_META } from '../../board/figures'

defineProps<{ players: PlayerSummary[]; activeSeat: number | null }>()

const STAR = 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z'
</script>

<style scoped>
.players {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  gap: 0.35rem;
  flex-wrap: nowrap;
  min-width: 0;
}
.chip {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 48px;
  min-width: 0;
  padding: 0.25rem 0.6rem 0.25rem 0.3rem;
  border-radius: 999px;
  background: var(--panel);
  border: 1px solid rgba(255, 255, 255, 0.12);
  font-size: 0.85rem;
  line-height: 1.15;
}
.info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.stats {
  display: flex;
  gap: 0.35rem;
  white-space: nowrap;
}
.chip.active {
  border-color: var(--gold);
  box-shadow: 0 0 0 2px rgba(224, 165, 38, 0.45);
}
.phone {
  position: absolute;
  right: -3px;
  bottom: -3px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #3ddc84;
  border: 2px solid var(--night);
}
.token {
  position: relative;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 700;
  font-size: 0.85rem;
  color: #fff;
  border: 2px solid rgba(255, 255, 255, 0.85);
  flex: none;
}
.name {
  max-width: 8.5ch;
  font-size: 0.95rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}
.stat {
  display: inline-flex;
  align-items: center;
  gap: 0.15rem;
  font-variant-numeric: tabular-nums;
}
.gifts {
  opacity: 0.85;
}
svg {
  width: 14px;
  height: 14px;
}
.star {
  fill: var(--gold);
}
.gift rect {
  fill: #d9485a;
}
.gift .ribbon {
  fill: var(--gold-light);
}
</style>
