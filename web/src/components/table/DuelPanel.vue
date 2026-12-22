<template>
  <div class="t-panel-body duel" :data-format="mg.format" :data-stage="duel.stage" :data-round="duel.round">
    <div v-if="!stages" class="title-row">
      <h2 id="input-title" class="t-title">{{ FORMAT_INFO[mg.format].title }}</h2>
      <span v-if="duel.round > 0 && mg.format !== 'TableDuel' && !skill" class="t-badge">Runde {{ duel.round }}</span>
      <span v-if="skill" class="t-badge">{{ attemptsText(skill.game, skill.attempts) }}</span>
      <span v-if="leftText" class="t-badge">{{ leftText }}</span>
    </div>

    <!-- The live score of a skill duel shows both figures itself. -->
    <DuelVersus v-if="!skill || duel.stage === 'Tipping'" :view="view" :seats="duel.seats" :score="mg.format === 'ReactionDuel' ? scoreText(duel) : null" :status="versusStatus" />
    <p v-if="!stages" class="t-text status" role="status">{{ duelStatusText(view, mg.format, duel) }}</p>

    <!-- Tischduell: the card, big -->
    <article v-if="mg.format === 'TableDuel' && duel.card" class="card" aria-label="Tischduell-Karte">
      <h3 class="card-title">{{ duel.card.title }}</h3>
      <p class="card-text">{{ duel.card.text }}</p>
      <p v-if="duel.card.material" class="card-material"><strong>Material:</strong> {{ duel.card.material }}</p>
    </article>
    <div v-if="mg.format === 'TableDuel' && duel.stage === 'RoundOpen'" class="decide" role="group" aria-label="Wer hat gewonnen?">
      <button
        v-for="s in duel.seats"
        :key="s"
        type="button"
        class="t-btn good"
        :disabled="disabled"
        @click="act({ type: 'DecideTableDuel', taskId: mg.taskId, winnerSeat: s })"
      >
        <FigureHead class="row-head" :figure="player(s).figure" mood="happy" />{{ player(s).name }} gewinnt
      </button>
      <button type="button" class="t-btn" :disabled="disabled" @click="act({ type: 'DecideTableDuel', taskId: mg.taskId, winnerSeat: null })">
        Unentschieden
      </button>
    </div>

    <!-- Schneeballduell: last round as animation, then the secret choices of the next round -->
    <SnowballScene
      v-if="mg.format === 'SnowballDuel' && duel.stage === 'BetweenRounds' && last"
      :key="sceneKey"
      :view="view"
      :seats="duel.seats"
      :round="last"
      :play-key="sceneKey"
      @done="sceneDone = sceneKey"
    />
    <ul v-if="mg.format === 'SnowballDuel' && duel.stage === 'RoundOpen'" class="t-list" aria-label="Wahlen">
      <li v-for="(s, i) in duel.seats" :key="s" class="t-row">
        <FigureHead class="row-head" :figure="player(s).figure" :mood="duel.submitted[i] ? 'happy' : 'neutral'" />
        <span class="t-grow">{{ player(s).name }}</span>
        <span v-if="duel.submitted[i]" class="t-badge ok">hat gewählt ✓</span>
        <template v-else>
          <span class="t-badge">{{ player(s).connected ? 'wählt am Handy …' : 'wählt …' }}</span>
          <button type="button" class="t-btn small" :class="{ good: !player(s).connected }" :disabled="disabled" @click="entrySeat = s">
            Für {{ player(s).name }} wählen
          </button>
        </template>
      </li>
    </ul>

    <!-- Geschicklichkeitsduell (TU-18): rules, live score, hand-over and manual points -->
    <template v-if="skill">
      <p v-if="duel.stage === 'Tipping'" class="t-muted">
        {{ SKILL_GAMES[skill.game].rules }} Beide spielen gleichzeitig am eigenen Handy. Ohne Handy: nacheinander am iPad.
      </p>
      <SkillLive
        v-if="duel.stage !== 'Tipping'"
        :view="view"
        :skill="skill"
        :controls="duel.stage === 'RoundOpen'"
        :disabled="disabled"
        :task-id="mg.taskId"
        :round="duel.round"
        :tips="duel.tips"
        :hidden="handoverSeat !== null"
        @play="handoverAsk = $event"
        @enter="scoreSeat = $event"
      >
        <template v-if="stages" #title>
          <div class="title-row stage-title">
            <h2 id="input-title" class="t-title">{{ FORMAT_INFO[mg.format].title }}</h2>
            <span class="t-badge">{{ attemptsText(skill.game, skill.attempts) }}</span>
          </div>
        </template>
      </SkillLive>
    </template>

    <!-- Reaktionsduell -->
    <template v-if="mg.format === 'ReactionDuel'">
      <p v-if="duel.stage === 'BetweenRounds' && last" class="t-text last" role="status">{{ roundText(view, mg.format, duel.seats, last) }}</p>
      <p v-if="splitMode" class="t-muted">
        {{ needsIpad ? `${joinNames(phoneless.map((s) => player(s).name))} ${phoneless.length > 1 ? 'haben' : 'hat'} kein Handy – ` : '' }}beide spielen am iPad:
        linke Hälfte {{ player(duel.seats[0]!).name }}, rechte Hälfte {{ player(duel.seats[1]!).name }}.
      </p>
      <p v-else class="t-muted">Beide spielen am eigenen Handy: Warten auf „JETZT!“, dann tippen.</p>
    </template>

    <DuelTips v-if="!stages" :view="view" :duel="duel" :task-id="mg.taskId" :disabled="disabled" :act="act" />

    <section v-if="history.length && !skill" class="history">
      <h3 class="history-title">Bisherige Runden</h3>
      <ol class="t-list" aria-label="Runden">
        <li v-for="r in history" :key="r.round" class="t-row" :class="{ win: r.outcome === 'Win' }">{{ roundText(view, mg.format, duel.seats, r) }}</li>
      </ol>
    </section>
  </div>

  <div class="t-actions">
    <button type="button" class="t-btn ghost small" :disabled="disabled" @click="confirmCancel = true">Ohne Wertung beenden</button>
    <button
      v-if="canSwap"
      type="button"
      class="t-btn ghost small"
      :disabled="disabled"
      data-testid="swap-duel"
      @click="swapOpen = true"
    >
      Anderes Duell
    </button>
    <button v-if="mg.format === 'ReactionDuel' && !needsIpad" type="button" class="t-btn small" @click="forceIpad = !forceIpad">
      {{ forceIpad ? 'Mit Handys spielen' : 'Am iPad spielen' }}
    </button>
    <span class="t-spacer"></span>
    <button
      v-if="duel.stage === 'RoundOpen' && mg.format !== 'TableDuel'"
      type="button"
      class="t-btn"
      :disabled="disabled"
      @click="act({ type: 'ReplayDuelRound', taskId: mg.taskId })"
    >
      Runde neu starten
    </button>
    <button v-if="duel.stage === 'Tipping'" type="button" class="t-btn primary" :disabled="disabled" @click="start">Duell starten</button>
    <button
      v-if="duel.stage === 'BetweenRounds' && (mg.format !== 'SnowballDuel' || sceneDone === sceneKey || !last)"
      type="button"
      class="t-btn primary"
      :disabled="disabled"
      @click="start"
    >
      Nächste Runde
    </button>
    <button v-if="mg.format === 'ReactionDuel' && splitMode && duel.stage === 'BetweenRounds'" type="button" class="t-btn" @click="splitHiddenFor = -1">
      iPad-Hälften zeigen
    </button>
  </div>

  <ReactionSplit
    v-if="showSplit"
    :view="view"
    :duel="duel"
    :task-id="mg.taskId"
    :disabled="disabled"
    :act="act"
    :submit="submit"
    @close="splitHiddenFor = duel.round"
  />

  <SnowballHandover
    v-if="entrySeat !== null"
    :key="`${duel.round}-${entrySeat}`"
    :name="player(entrySeat).name"
    :opponent="player(duel.seats.find((s) => s !== entrySeat)!).name"
    :figure="player(entrySeat).figure"
    :opponent-figure="player(duel.seats.find((s) => s !== entrySeat)!).figure"
    :disabled="disabled"
    :submit="submitSnowball"
    @close="entrySeat = null"
  />

  <ConfirmDialog
    v-if="handoverAsk !== null"
    :title="`iPad an ${player(handoverAsk).name} geben`"
    :text="`${player(handoverAsk).name} spielt jetzt am iPad. Danach kommt das iPad zurück zur Übersicht.`"
    :confirm-label="`${player(handoverAsk).name} spielt jetzt`"
    :disabled="disabled"
    @confirm="startHandover"
    @cancel="handoverAsk = null"
  />

  <SkillDuelPlay
    v-if="skill && handoverSeat !== null && skill.seed !== null && duel.stage === 'RoundOpen'"
    :key="`${duel.round}-${handoverSeat}`"
    :game="skill.game"
    :seed="skill.seed"
    :attempts="skill.attempts"
    :task-id="mg.taskId"
    :round="duel.round"
    :seat="handoverSeat"
    :opponent-name="player(duel.seats.find((s) => s !== handoverSeat)!).name"
    :player-name="player(handoverSeat).name"
    :figure="player(handoverSeat).figure"
    handover
    :send="submit"
    @close="handoverSeat = null"
  />

  <SkillScoreDialog
    v-if="skill && scoreSeat !== null"
    :name="player(scoreSeat).name"
    :max="skill.attempts * SKILL_MAX_POINTS_PER_ATTEMPT"
    :initial="skill.lanes.find((l) => l.seat === scoreSeat && l.finished)?.score"
    :disabled="disabled"
    @confirm="enterScore"
    @cancel="scoreSeat = null"
  />

  <SwapDuelDialog v-if="swapOpen" :current="mg.format" :disabled="disabled" @choose="swap" @cancel="swapOpen = false" />

  <ConfirmDialog
    v-if="confirmCancel"
    title="Duell ohne Wertung beenden?"
    text="Niemand bekommt Sterne für dieses Duell, auch nicht für Tipps. Mit „Korrigieren“ geht es danach noch zurück."
    confirm-label="Ja, ohne Wertung beenden"
    :disabled="disabled"
    @confirm="cancelDuel"
    @cancel="confirmCancel = false"
  />
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { GameCommand } from '../../net/commands'
import type { BoardView, DuelBlock, DuelFormat, MinigameBlock, PlayerSummary, SnowballSpot } from '../../types/views'
import ConfirmDialog from './ConfirmDialog.vue'
import SkillLive from './SkillLive.vue'
import SkillScoreDialog from './SkillScoreDialog.vue'
import SwapDuelDialog from './SwapDuelDialog.vue'
import SkillDuelPlay from '../skill/SkillDuelPlay.vue'
import { attemptsText, SKILL_GAMES, SKILL_MAX_POINTS_PER_ATTEMPT } from '../skill/registry'
import DuelTips from './DuelTips.vue'
import DuelVersus from './DuelVersus.vue'
import FigureHead from '../duel/FigureHead.vue'
import ReactionSplit from './ReactionSplit.vue'
import SnowballHandover from './SnowballHandover.vue'
import SnowballScene from './SnowballScene.vue'
import { duelStatusText, lastPlayedRound, phonelessDuelists, roundsLeftText, roundText, scoreText } from './duel'
import { FORMAT_INFO, joinNames } from './logic'

const props = defineProps<{
  view: BoardView
  mg: MinigameBlock & { duel: DuelBlock }
  disabled: boolean
  act: (cmd: GameCommand) => Promise<boolean>
  /** Direct send without the busy gate (simultaneous reaction taps). */
  submit: (cmd: GameCommand) => Promise<boolean>
}>()

const duel = computed(() => props.mg.duel)
const player = (seat: number): PlayerSummary =>
  props.view.players[seat] ?? { seat, name: `Platz ${seat + 1}`, figure: 'santa', position: 0, stars: 0, giftsOpened: 0, giftsTotal: 0, connected: false }

const last = computed(() => lastPlayedRound(duel.value))
const history = computed(() => duel.value.rounds)
const leftText = computed(() => (props.mg.format === 'SnowballDuel' && duel.value.round > 0 ? roundsLeftText(duel.value) : null))

const versusStatus = computed(() => {
  const d = duel.value
  if (d.stage !== 'RoundOpen' || props.mg.format === 'TableDuel' || skill.value) return undefined
  const doneText = props.mg.format === 'ReactionDuel' ? 'hat getippt ✓' : 'hat gewählt ✓'
  return d.seats.map((_, i) => (d.submitted[i] ? { text: doneText, ok: true } : { text: 'wartet', ok: false }))
})

// --- reaction: phones or split iPad (TU-12) ---
const phoneless = computed(() => phonelessDuelists(props.view, duel.value))
const needsIpad = computed(() => phoneless.value.length > 0)
const forceIpad = ref(false)
const splitMode = computed(() => props.mg.format === 'ReactionDuel' && (needsIpad.value || forceIpad.value))
/** Round whose result the host closed with „Übersicht“ (the halves stay hidden until the next round). */
const splitHiddenFor = ref(-1)
const showSplit = computed(
  () =>
    splitMode.value &&
    (duel.value.stage === 'RoundOpen' || (duel.value.stage === 'BetweenRounds' && splitHiddenFor.value !== duel.value.round)),
)

// --- snowball: animation gate and hand-over ---
const sceneKey = computed(() => `${props.mg.taskId}:${last.value?.round ?? 0}`)
const sceneDone = ref<string | null>(null)
const entrySeat = ref<number | null>(null)
watch(
  () => duel.value.round,
  () => (entrySeat.value = null),
)
async function submitSnowball(peek: SnowballSpot, aim: SnowballSpot): Promise<boolean> {
  const seat = entrySeat.value
  if (seat === null) return false
  return props.act({ type: 'SubmitSnowball', taskId: props.mg.taskId, round: duel.value.round, seat, peek, throw: aim })
}

// --- skill duels: hand-over, manual points, „Anderes Duell“ ---
const skill = computed(() => duel.value.skill ?? null)
/** Open round: the stages of both duelists take the room, tips stand in their lanes (TU-33). */
const stages = computed(() => !!skill.value && skill.value.seed !== null && duel.value.stage === 'RoundOpen')
const handoverAsk = ref<number | null>(null)
const handoverSeat = ref<number | null>(null)
const scoreSeat = ref<number | null>(null)
const swapOpen = ref(false)
/** Before the start, and during a skill game (if it misbehaves). */
const canSwap = computed(() => duel.value.stage === 'Tipping' || (!!skill.value && duel.value.stage !== 'Decided'))
watch(
  () => duel.value.round,
  () => {
    handoverSeat.value = null
    handoverAsk.value = null
    scoreSeat.value = null
  },
)
function startHandover() {
  handoverSeat.value = handoverAsk.value
  handoverAsk.value = null
}
async function enterScore(score: number) {
  const seat = scoreSeat.value
  if (seat === null) return
  const ok = await props.act({ type: 'SubmitSkillResult', taskId: props.mg.taskId, round: duel.value.round, seat, score, attemptPoints: [] })
  if (ok) scoreSeat.value = null
}
async function swap(kind: DuelFormat) {
  const ok = await props.act({ type: 'SwapDuel', taskId: props.mg.taskId, kind })
  if (ok) swapOpen.value = false
}

function start() {
  void props.act({ type: 'StartDuelRound', taskId: props.mg.taskId })
}

const confirmCancel = ref(false)
async function cancelDuel() {
  confirmCancel.value = false
  await props.act({ type: 'CloseInput', taskId: props.mg.taskId })
}
</script>

<style scoped>
.title-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}
.stage-title {
  white-space: nowrap;
}
/* The pips of the lanes show the attempts already. */
.stage-title .t-badge {
  display: none;
}
.title-row .t-badge {
  font-size: 1rem;
}
@media (max-width: 1250px) {
  .stage-title .t-title {
    font-size: 1.45rem;
  }
}
.status {
  text-align: center;
  font-size: 1.25rem;
}
.card {
  padding: 1rem 1.25rem;
  border-radius: 16px;
  background: linear-gradient(180deg, #fdf6e3, #efe2c0);
  color: #2a1a0c;
  border: 3px solid var(--gold);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
}
.card-title {
  margin: 0 0 0.4rem;
  font-family: var(--font-display);
  font-size: 2rem;
  color: #7a1f2b;
}
.card-text {
  margin: 0;
  font-size: 1.45rem;
  line-height: 1.4;
}
.card-material {
  margin: 0.6rem 0 0;
  font-size: 1.15rem;
}
.decide {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 0.6rem;
}
.decide .t-btn {
  min-height: 64px;
  border-radius: 16px;
  font-size: 1.2rem;
  white-space: normal;
}
.row-head {
  height: 48px;
}
.last {
  text-align: center;
  font-weight: 700;
}
.history-title {
  margin: 0 0 0.4rem;
  font-size: 1.05rem;
}
.history .t-row {
  min-height: 44px;
  font-size: 1rem;
}
</style>
