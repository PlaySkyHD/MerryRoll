<template>
  <section class="duel" :data-role="duel.role" :data-format="duel.format" data-testid="duel">
    <!-- Reveal -->
    <template v-if="duel.stage === 'Decided'">
      <p class="kicker">{{ header.kicker }}</p>
      <div class="reveal" data-testid="duel-reveal">
        <FigureHead v-if="revealFigure" class="reveal-head" :figure="revealFigure.figure" :mood="revealFigure.mood" />
        <h2 data-testid="duel-reveal-title">{{ reveal.title }}</h2>
        <p v-if="reveal.award" class="award" data-testid="duel-award">{{ reveal.award }}</p>
        <p v-if="reveal.tip" class="tip-result" data-testid="duel-tip-result">{{ reveal.tip }}</p>
        <p v-if="score" class="score">{{ score }}</p>
        <ul v-if="skill" class="lanes" data-testid="skill-lanes">
          <li v-for="(line, i) in laneLines" :key="i">{{ line }}</li>
        </ul>
      </div>
      <p class="hint">Die Sterne werden gebucht, sobald die Spielleitung am iPad bestätigt.</p>
    </template>

    <template v-else>
      <!-- Reaction duelist: full-screen pad while the round runs -->
      <ReactionPad
        v-if="duel.role === 'Duelist' && duel.format === 'ReactionDuel'"
        :duel="duel"
        :figure="figureOf(seat)"
        :opponent-name="opponentName"
        :online="online"
        :send="sendReaction"
      />

      <header class="head">
        <p class="kicker">{{ header.kicker }}</p>
        <h2 data-testid="duel-title">{{ header.title }}</h2>
        <p v-if="showDetail" class="hint" data-testid="duel-detail">{{ header.detail }}</p>
      </header>

      <!-- Spectator: tip -->
      <div v-if="duel.role === 'Spectator' && duel.canTip" class="tips" role="radiogroup" aria-label="Tipp abgeben">
        <button
          v-for="(seat, i) in duel.seats"
          :key="seat"
          type="button"
          role="radio"
          class="tip"
          :class="{ selected: duel.myTip === seat }"
          :aria-checked="duel.myTip === seat"
          :disabled="disabled"
          :data-testid="`duel-tip-${seat}`"
          @click="tip(seat)"
        >
          <FigureHead v-if="duel.figures[i]" class="tip-head" :figure="duel.figures[i]!" :mood="duel.myTip === seat ? 'happy' : 'neutral'" />
          <span class="tip-name">{{ names[seat] }}</span>
        </button>
        <p class="tip-state" data-testid="duel-my-tip">
          {{ duel.myTip === null ? 'Noch kein Tipp' : `Dein Tipp: ${names[duel.myTip]} ✓` }}
        </p>
      </div>

      <!-- Table duel card (everyone) -->
      <div v-if="duel.card" class="card" data-testid="table-card">
        <p class="card-title">{{ duel.card.title }}</p>
        <p class="card-text">{{ duel.card.text }}</p>
        <p v-if="duel.card.material" class="card-material">Material: {{ duel.card.material }}</p>
      </div>

      <!-- Snowball duelist -->
      <template v-if="duel.role === 'Duelist' && duel.format === 'SnowballDuel'">
        <SnowballPick
          v-if="duel.canSubmit"
          :key="`${duel.taskId}-${duel.round}`"
          :opponent-name="opponentName"
          :figure="figureOf(seat)"
          :opponent-figure="figureOf(duel.opponentSeat)"
          :opponent-submitted="duel.opponentSubmitted"
          :disabled="disabled"
          :send="sendSnowball"
        />
        <div v-else-if="duel.mySubmission" class="mine" data-testid="snowball-mine">
          <FigureHead class="mine-head" :figure="figureOf(seat)" mood="happy" />
          <p>
            Deine Wahl: raus <strong>{{ spotLabel(duel.mySubmission.peek) }}</strong>, Wurf
            <strong>{{ spotLabel(duel.mySubmission.throw) }}</strong>
          </p>
          <p class="wait-opp" data-testid="snowball-waiting">Warte auf {{ opponentName }} …</p>
        </div>
      </template>

      <!-- Skill duel: the game itself (full screen), own result, live score of both -->
      <template v-if="skill">
        <p v-if="showDetail" class="rules" data-testid="skill-rules">{{ skillInfo!.rules }} {{ attemptsText(skill.game, skill.attempts) }}.</p>
        <SkillDuelPlay
          v-if="duel.role === 'Duelist' && duel.canSubmit && skill.seed !== null"
          :key="`${duel.taskId}-${duel.round}`"
          :game="skill.game"
          :seed="skill.seed"
          :attempts="skill.attempts"
          :task-id="duel.taskId"
          :round="duel.round"
          :seat="seat"
          :opponent-name="opponentName"
          :figure="figureOf(seat)"
          :disabled="!online"
          :send="send"
          :share="relay?.shareShot.bind(relay)"
        />
        <div v-if="duel.role === 'Duelist' && duel.roundOpen && myScore !== null" class="mine" data-testid="skill-mine">
          <FigureHead class="mine-head" :figure="figureOf(seat)" mood="happy" />
          <p class="wait-opp" data-testid="skill-waiting">
            {{ myScore }} {{ myScore === 1 ? 'Punkt' : 'Punkte' }}{{ duel.opponentSubmitted ? '' : ` – warte auf ${opponentName} …` }}
          </p>
        </div>
        <ul v-if="duel.round > 0" class="lanes" data-testid="skill-lanes">
          <li v-for="(line, i) in laneLines" :key="i">{{ line }}</li>
        </ul>
      </template>

      <!-- Last resolved round -->
      <div v-if="lastRound && showRoundResult" class="round" data-testid="duel-round-result">
        <p class="round-title">{{ lastRound.title }}</p>
        <p class="round-detail">{{ lastRound.detail }}</p>
      </div>
      <p v-if="score" class="score" data-testid="duel-score">{{ score }}</p>
      <p v-if="nextHint" class="hint" data-testid="duel-next">{{ nextHint }}</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { CommandResult, GameCommand } from '../../net/commands'
import type { Figure, PlayerDuelView, SnowballSpot } from '../../types/views'
import FigureHead, { type FigureMood } from '../duel/FigureHead.vue'
import ReactionPad from './ReactionPad.vue'
import SnowballPick from './SnowballPick.vue'
import { duelHeader, duelRevealText, duelRoundText, duelScore, skillLaneLines, spotLabel } from './phoneText'
import SkillDuelPlay from '../skill/SkillDuelPlay.vue'
import { attemptsText, SKILL_GAMES } from '../skill/registry'
import type { ReactionInput } from './reactionClock'
import { useShotRelay } from '../../net/useGameConnection'

const props = defineProps<{
  duel: PlayerDuelView
  seat: number
  names: string[]
  online: boolean
  disabled: boolean
  send: (command: GameCommand) => Promise<CommandResult>
}>()

const relay = useShotRelay()
const header = computed(() => duelHeader(props.duel, props.names))
const skill = computed(() => props.duel.skill ?? null)
const skillInfo = computed(() => (skill.value ? SKILL_GAMES[skill.value.game] : null))
const laneLines = computed(() => skillLaneLines(props.duel, props.seat, props.names))
const myScore = computed(() => props.duel.mySubmission?.score ?? null)
const reveal = computed(() => duelRevealText(props.duel, props.seat, props.names))
const score = computed(() => (props.duel.rounds.length > 0 || props.duel.stage === 'Decided' ? duelScore(props.duel, props.names) : null))
const opponentName = computed(() => (props.duel.opponentSeat === null ? '' : (props.names[props.duel.opponentSeat] ?? '')))

const figureOf = (seat: number | null): Figure => props.duel.figures[props.duel.seats.indexOf(seat ?? -1)] ?? 'santa'
/** Reveal: a duelist sees the own figure, a spectator the winner's. */
const revealFigure = computed<{ figure: Figure; mood: FigureMood } | null>(() => {
  const { role, winnerSeat } = props.duel
  if (role === 'Duelist') return { figure: figureOf(props.seat), mood: winnerSeat === props.seat ? 'happy' : winnerSeat === null ? 'neutral' : 'sad' }
  return winnerSeat === null ? null : { figure: figureOf(winnerSeat), mood: 'happy' }
})

const lastRound = computed(() => {
  const r = props.duel.rounds.at(-1)
  return r ? duelRoundText(r, props.duel.format, props.seat, props.names) : null
})

/** Duelists see the last result between rounds; spectators always (it is public). */
const showRoundResult = computed(() => !skill.value && (props.duel.role === 'Spectator' || props.duel.stage === 'BetweenRounds'))
/** The long explanation only before the first round, so the pick fits small screens. */
const showDetail = computed(() => props.duel.role === 'Spectator' || props.duel.round === 0 || props.duel.format === 'TableDuel')

const nextHint = computed(() => {
  const d = props.duel
  if (d.format === 'TableDuel') return d.role === 'Spectator' && !d.canTip ? 'Schau zum Tisch – das iPad entscheidet.' : null
  if (d.stage === 'BetweenRounds') return 'Die nächste Runde startet gleich am iPad.'
  if (d.role === 'Duelist' && d.stage === 'Tipping') return 'Die anderen tippen gerade. Gleich startet die erste Runde am iPad.'
  if (d.role === 'Duelist' && d.format === 'SnowballDuel' && d.roundOpen && !d.canSubmit && !d.mySubmission) return 'Moment …'
  if (d.role === 'Duelist' && skill.value && d.roundOpen && !d.canSubmit && !d.mySubmission) return 'Moment …'
  return null
})

async function tip(seat: number) {
  if (props.disabled || props.duel.myTip === seat) return
  await props.send({ type: 'SubmitDuelTip', taskId: props.duel.taskId, seat: props.seat, tipSeat: seat })
}

async function sendSnowball(peek: SnowballSpot, thr: SnowballSpot): Promise<boolean> {
  const r = await props.send({
    type: 'SubmitSnowball',
    taskId: props.duel.taskId,
    round: props.duel.round,
    seat: props.seat,
    peek,
    throw: thr,
  })
  return r.accepted
}

async function sendReaction(input: ReactionInput): Promise<void> {
  await props.send({
    type: 'SubmitReaction',
    taskId: props.duel.taskId,
    round: input.round,
    seat: props.seat,
    reactionMs: input.reactionMs,
    falseStart: input.falseStart,
  })
}
</script>

<style scoped>
.duel {
  display: grid;
  gap: 0.8rem;
}
.head {
  display: grid;
  gap: 0.35rem;
}
.kicker {
  margin: 0;
  color: var(--gold-light);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.8rem;
}
h2 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1.45rem;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.hint {
  margin: 0;
  opacity: 0.88;
  line-height: 1.35;
}
.tips {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.6rem;
}
.tip {
  min-height: 112px;
  min-width: 0;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 0.45rem;
  padding: 0.6rem 0.4rem;
  border-radius: 1rem;
  border: 2px solid var(--panel-border);
  background: #182a55;
  font-size: 1.2rem;
  font-weight: 700;
}
.tip.selected {
  border-color: var(--gold);
  background: var(--fir);
  box-shadow: 0 0 0 2px var(--gold) inset;
}
.tip:disabled {
  opacity: 0.5;
}
.tip-head {
  height: 72px;
}
.mine {
  justify-items: center;
  text-align: center;
}
.mine-head,
.reveal-head {
  height: 110px;
}
.reveal-head {
  justify-self: center;
}
.tip-name {
  max-width: 100%;
  overflow-wrap: anywhere;
}
.tip-state {
  grid-column: 1 / -1;
  margin: 0;
  text-align: center;
  font-weight: 600;
  color: var(--gold-light);
}
.card,
.round,
.mine,
.reveal {
  display: grid;
  gap: 0.35rem;
  padding: 0.8rem 1rem;
  border-radius: 1rem;
  background: var(--panel);
  border: 1px solid var(--panel-border);
}
.card p,
.round p,
.mine p,
.reveal p {
  margin: 0;
  line-height: 1.35;
}
.card-title {
  font-family: var(--font-display);
  font-size: 1.3rem;
  font-weight: 700;
  color: var(--gold-light);
}
.card-material {
  opacity: 0.85;
}
.mine strong {
  color: var(--gold-light);
}
.wait-opp {
  font-size: 1.15rem;
  font-weight: 700;
}
.rules {
  margin: 0;
  line-height: 1.35;
  font-weight: 600;
}
.lanes {
  display: grid;
  gap: 0.3rem;
  margin: 0;
  padding: 0.7rem 1rem;
  list-style: none;
  border-radius: 1rem;
  background: var(--panel);
  border: 1px solid var(--panel-border);
  font-size: 1.1rem;
  font-weight: 600;
}
.round-title {
  font-size: 1.2rem;
  font-weight: 700;
}
.round-detail {
  opacity: 0.88;
}
.score {
  margin: 0;
  text-align: center;
  font-size: 1.2rem;
  font-weight: 700;
}
.reveal {
  text-align: center;
  padding: 1.4rem 1rem;
  background: radial-gradient(ellipse at 50% 0%, rgba(224, 165, 38, 0.35), rgba(12, 22, 48, 0.6));
}
.award {
  font-size: 1.6rem;
  font-weight: 700;
  color: var(--gold-light);
}
.tip-result {
  font-size: 1.1rem;
  font-weight: 600;
}
</style>
