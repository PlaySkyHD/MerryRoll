<template>
  <section v-if="card" class="t-panel enter field" :class="`k-${card.kind}`" aria-labelledby="field-title">
    <p class="t-kicker">
      <span class="kind" :style="{ background: FIELD_META[card.kind].color }">{{ FIELD_META[card.kind].label }}</span>
      <span v-if="roll">{{ active }} hat eine {{ roll.value }} gewürfelt</span>
      <span v-if="roll?.isBonus" class="t-badge gold">Sechs! +1 Bonusstern</span>
    </p>

    <div class="t-panel-body">
      <!-- Stern -->
      <template v-if="card.kind === 'Star'">
        <h2 id="field-title" class="t-title">Ein Stern für {{ active }}!</h2>
      </template>

      <!-- Schnee -->
      <template v-else-if="card.kind === 'Snow'">
        <h2 id="field-title" class="t-title">Schneeüberraschung</h2>
        <p v-if="card.text" class="t-text">{{ card.text }}</p>
        <p v-if="card.snowEffect === 'Blizzard'" class="t-badge gold">Schneesturm: Das nächste Minispiel zählt doppelt!</p>
        <p v-if="snowball" class="t-badge gold" role="status">❄️ {{ snowball }}</p>
      </template>

      <!-- Frage -->
      <template v-else-if="card.kind === 'Question'">
        <h2 id="field-title" class="t-title">{{ card.answer ? `Frage an ${active}` : `${active} erzählt` }}</h2>
        <p class="t-text">{{ card.text }}</p>
        <p v-if="!card.answer" class="t-muted">Nichts zu raten: {{ active }} erzählt einfach. Wer erzählt hat, bekommt +1 Stern.</p>
        <p v-if="showAnswer && card.answer" class="answer" role="status">
          <span class="label">Lösung:</span> {{ card.answer }}
        </p>
      </template>

      <!-- Aktion -->
      <template v-else-if="card.kind === 'Action'">
        <h2 id="field-title" class="t-title">Aktion für {{ active }}</h2>
        <p class="t-text">{{ card.text }}</p>
        <p v-if="card.alternative" class="t-muted"><strong>Leichter:</strong> {{ card.alternative }}</p>
      </template>

      <!-- Wichtel -->
      <template v-else-if="card.kind === 'Elf'">
        <h2 id="field-title" class="t-title">Wichtelzeit!</h2>
        <p class="t-text">{{ active }} verschenkt einen Stern. An wen?</p>
        <div class="t-chooser" role="group" aria-label="Person wählen">
          <button
            v-for="p in others"
            :key="p.seat"
            type="button"
            class="t-btn"
            :aria-pressed="target === p.seat"
            :disabled="disabled"
            @click="target = p.seat"
          >
            <FigureToken :figure="p.figure" :name="p.name" />{{ p.name }}
          </button>
        </div>
      </template>

      <div v-if="goal || seconds" class="tools">
        <CardCounter v-if="goal" v-model="count" :goal="goal" />
        <CardTimer v-if="seconds" :key="card.turnId" :seconds="seconds" :hold="goal !== null && count >= goal" />
      </div>

      <ul v-if="awards.length" class="awards" aria-label="Sterne">
        <li v-for="a in awards" :key="a.seat" class="t-badge" :class="a.amount > 0 ? 'gold' : 'lost'">{{ a.name }} {{ a.amount > 0 ? '+' : '−' }}{{ Math.abs(a.amount) }} ★</li>
      </ul>
    </div>

    <div class="t-actions">
      <template v-if="card.kind === 'Star' || card.kind === 'Snow'">
        <button type="button" class="t-btn primary" :disabled="disabled" @click="resolve('Done')">Weiter</button>
      </template>
      <template v-else-if="card.kind === 'Question'">
        <button type="button" class="t-btn ghost" :disabled="disabled" @click="resolve('Skip')">Überspringen</button>
        <span class="t-spacer"></span>
        <button v-if="!showAnswer && card.answer" type="button" class="t-btn primary" @click="showAnswer = true">
          Lösung zeigen
        </button>
        <template v-if="card.answer">
          <button type="button" class="t-btn" :disabled="disabled" @click="resolve('Wrong')">Daneben</button>
          <button type="button" class="t-btn" :class="showAnswer ? 'primary' : 'good'" :disabled="disabled" @click="resolve('Correct')">
            Richtig
          </button>
        </template>
        <button v-else type="button" class="t-btn primary" :disabled="disabled" @click="resolve('Correct')">Erzählt</button>
      </template>
      <template v-else-if="card.kind === 'Action'">
        <button type="button" class="t-btn ghost" :disabled="disabled" @click="resolve('Skip')">Überspringen</button>
        <span class="t-spacer"></span>
        <button type="button" class="t-btn primary" :disabled="disabled" @click="resolve('Done')">Geschafft</button>
      </template>
      <template v-else-if="card.kind === 'Elf'">
        <button type="button" class="t-btn ghost" :disabled="disabled" @click="resolve('Skip')">Überspringen</button>
        <span class="t-spacer"></span>
        <button type="button" class="t-btn primary" :disabled="disabled || target === null" @click="resolve('Done', target)">
          {{ target === null ? 'Person antippen' : `Stern an ${nameOf(view, target)}` }}
        </button>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { FieldOutcome, GameCommand } from '../../net/commands'
import type { BoardView } from '../../types/views'
import { FIELD_META } from '../../board/fields'
import CardCounter from './CardCounter.vue'
import CardTimer from './CardTimer.vue'
import { cardGoal, cardSeconds } from './cardTools'
import FigureToken from './FigureToken.vue'
import { nameOf } from './logic'

const props = defineProps<{
  view: BoardView
  disabled: boolean
  act: (cmd: GameCommand) => Promise<boolean>
}>()

const card = computed(() => props.view.fieldCard)
const seconds = computed(() => cardSeconds(card.value))
const goal = computed(() => cardGoal(card.value))
const active = computed(() => nameOf(props.view, props.view.activeSeat))
const roll = computed(() => (props.view.lastRoll?.turnId === props.view.turnId ? props.view.lastRoll : null))
const others = computed(() => props.view.players.filter((p) => p.seat !== props.view.activeSeat))
const awards = computed(() =>
  (card.value?.awards ?? []).map((a) => ({ seat: a.seat, amount: a.amount, name: nameOf(props.view, a.seat) })),
)

/** „Papa nimmt Mama 1 Stern ab.“ for a snowball card that hit someone. */
const snowball = computed(() => {
  if (card.value?.snowEffect !== 'StealFromLeader') return null
  const lost = awards.value.find((a) => a.amount < 0)
  if (!lost) return null
  const n = Math.abs(lost.amount)
  return `${active.value} nimmt ${lost.name} ${n} ${n === 1 ? 'Stern' : 'Sterne'} ab.`
})

const showAnswer = ref(false)
const count = ref(0)
const target = ref<number | null>(null)
watch(
  () => props.view.turnId,
  () => {
    showAnswer.value = false
    target.value = null
    count.value = 0
  },
)

function resolve(outcome: FieldOutcome, targetSeat: number | null = null) {
  const turnId = props.view.turnId
  if (!turnId) return
  void props.act({ type: 'ResolveField', turnId, outcome, targetSeat })
}
</script>

<style scoped>
.tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem 1.2rem;
}
.t-kicker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  text-transform: none;
  letter-spacing: 0;
  font-size: 1rem;
}
.kind {
  padding: 0.15rem 0.7rem;
  border-radius: 999px;
  color: #fff;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.85rem;
}
.answer {
  margin: 0;
  padding: 0.7rem 1rem;
  border-radius: 12px;
  background: rgba(31, 107, 66, 0.45);
  border: 1px solid #3a9a63;
  font-size: 1.35rem;
  font-weight: 600;
}
.answer .label {
  opacity: 0.8;
  font-weight: 400;
}
.awards {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.awards .t-badge.lost {
  background: rgba(120, 170, 230, 0.2);
  border-color: rgba(160, 200, 240, 0.6);
}
.awards .t-badge {
  font-size: 1.05rem;
  padding: 0.3rem 0.8rem;
}
</style>
