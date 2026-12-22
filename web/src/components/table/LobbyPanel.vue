<template>
  <section class="t-panel wide enter lobby" aria-labelledby="lobby-title">
    <div class="head">
      <h2 id="lobby-title" class="t-title">Wer spielt mit?</h2>
      <p class="t-muted">Namen, Figur und Geschenkzahl prüfen. Jede Figur gibt es nur einmal. Unter dem Baum liegen dann {{ giftTotal }} Geschenke.</p>
    </div>
    <div class="t-panel-body">
      <ol class="seats">
        <li v-for="(p, i) in draft" :key="i" class="seat">
          <FigureToken :figure="p.figure" :name="p.name" />
          <label class="name">
            <span class="sr">Name Platz {{ i + 1 }}</span>
            <input
              :value="p.name"
              type="text"
              :maxlength="MAX_NAME_LENGTH"
              autocomplete="off"
              autocapitalize="words"
              enterkeyhint="done"
              :aria-label="`Name Platz ${i + 1}`"
              @input="setName(i, ($event.target as HTMLInputElement).value)"
            />
          </label>
          <div class="figures" role="radiogroup" :aria-label="`Figur für ${p.name || `Platz ${i + 1}`}`">
            <button
              v-for="f in FIGURES"
              :key="f"
              type="button"
              class="fig"
              role="radio"
              :aria-checked="p.figure === f"
              :aria-label="FIGURE_META[f].label"
              @click="draft = pickFigure(draft, i, f)"
            >
              <span class="dot" :style="{ background: FIGURE_META[f].color }" aria-hidden="true"></span>
              <span class="fig-label">{{ SHORT[f] }}</span>
            </button>
          </div>
          <div class="gifts" role="group" :aria-label="`Geschenke für ${p.name || `Platz ${i + 1}`}`">
            <button
              type="button"
              class="t-btn small step"
              :disabled="p.giftCount <= MIN_GIFTS"
              :aria-label="`Ein Geschenk weniger für ${p.name}`"
              @click="setGifts(i, p.giftCount - 1)"
            >
              −
            </button>
            <span class="count" aria-live="polite"
              >{{ p.giftCount }}<span class="unit">Geschenke</span></span
            >
            <button
              type="button"
              class="t-btn small step"
              :disabled="p.giftCount >= MAX_GIFTS"
              :aria-label="`Ein Geschenk mehr für ${p.name}`"
              @click="setGifts(i, p.giftCount + 1)"
            >
              +
            </button>
          </div>
        </li>
      </ol>
      <label class="missions">
        <input v-model="missions" type="checkbox" role="switch" />
        <span>
          <strong>Geheime Missionen</strong>
          <small>Jede Person bekommt eine kleine geheime Aufgabe für den Abend (am Ende aufdecken).</small>
        </span>
      </label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </div>
    <div class="t-actions">
      <button type="button" class="t-btn" :disabled="disabled || !!error" @click="connectPhones">Handys verbinden</button>
      <span class="t-spacer"></span>
      <button type="button" class="t-btn primary" :disabled="disabled || !!error" @click="start">Los geht's!</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { GameCommand, PlayerSetup } from '../../net/commands'
import { FIGURES, type BoardView, type Figure } from '../../types/views'
import { FIGURE_META } from '../../board/figures'
import FigureToken from './FigureToken.vue'
import { clampGifts, draftFromPlayers, lobbyError, MAX_GIFTS, MAX_NAME_LENGTH, MIN_GIFTS, pickFigure, sameDraft } from './logic'

const props = defineProps<{
  view: BoardView
  disabled: boolean
  act: (cmd: GameCommand) => Promise<boolean>
}>()
const emit = defineEmits<{ join: [] }>()

const SHORT: Record<Figure, string> = {
  santa: 'Weihnachts­mann',
  elf: 'Elf',
  reindeer: 'Rentier',
  snowman: 'Schnee­mann',
  gingerbread: 'Lebkuchen',
}

const draft = ref<PlayerSetup[]>(draftFromPlayers(props.view.players))
const missions = ref(props.view.missionsEnabled)
const serverDraft = computed(() => draftFromPlayers(props.view.players))
const dirty = computed(() => !sameDraft(draft.value, serverDraft.value) || missions.value !== props.view.missionsEnabled)
const error = computed(() => lobbyError(draft.value))

// Adopt server changes as long as nothing was edited locally.
watch(serverDraft, (next, prev) => {
  if (prev && sameDraft(draft.value, prev)) draft.value = next
})

function setName(i: number, name: string) {
  draft.value = draft.value.map((p, k) => (k === i ? { ...p, name } : p))
}
const giftTotal = computed(() => draft.value.reduce((n, p) => n + p.giftCount, 0))
function setGifts(i: number, n: number) {
  draft.value = draft.value.map((p, k) => (k === i ? { ...p, giftCount: clampGifts(n) } : p))
}

async function save(): Promise<boolean> {
  if (!dirty.value) return true
  return props.act({
    type: 'ConfigurePlayers',
    players: draft.value.map((p) => ({ ...p, name: p.name.trim() })),
    missionsEnabled: missions.value,
  })
}

async function connectPhones() {
  // Phones see the names from the server, so save them first.
  if (await save()) emit('join')
}

async function start() {
  if (await save()) await props.act({ type: 'StartGame' })
}
</script>

<style scoped>
.lobby {
  --t-panel-w: 1000px;
}
.head {
  display: flex;
  align-items: baseline;
  gap: 1rem;
  flex-wrap: wrap;
}
.seats {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.seat {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.3rem 0.5rem;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.05);
}
.name {
  flex: 1 1 150px;
  min-width: 120px;
}
.name input {
  width: 100%;
  min-height: 50px;
  padding: 0 0.8rem;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.3);
  background: rgba(0, 0, 0, 0.3);
  color: var(--snow);
  font: inherit;
  font-size: 1.15rem;
}
.figures {
  display: flex;
  gap: 0.3rem;
  flex: none;
}
.fig {
  width: 82px;
  min-height: 52px;
  padding: 0.2rem;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.06);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.15rem;
  cursor: pointer;
}
.fig[aria-checked='true'] {
  border: 2px solid var(--gold-light);
  background: rgba(224, 165, 38, 0.25);
}
.dot {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.8);
}
.fig-label {
  font-size: 0.72rem;
  line-height: 1.05;
  text-align: center;
  hyphens: manual;
}
.gifts {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  flex: none;
}
.step {
  width: 48px;
  padding: 0;
  font-size: 1.4rem;
}
.count {
  min-width: 4.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1.05;
  text-align: center;
  font-size: 1.3rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.unit {
  font-size: 0.72rem;
  font-weight: 400;
  opacity: 0.8;
}
.missions {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  min-height: 52px;
  cursor: pointer;
}
.missions input {
  width: 28px;
  height: 28px;
  accent-color: var(--gold);
  flex: none;
}
.missions span {
  display: flex;
  flex-direction: column;
}
.missions small {
  opacity: 0.75;
}
.error {
  margin: 0;
  color: #ffb4b4;
}
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
</style>
