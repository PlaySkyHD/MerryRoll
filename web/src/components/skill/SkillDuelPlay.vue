<template>
  <!-- Full screen game for one duelist: phone (own seat) or iPad hand-over (host sends for the seat). -->
  <Teleport to="body">
    <div class="sk-play play" :data-game="game" data-testid="skill-play" @contextmenu.prevent>
      <DuelBar :game="game" :attempts="attempts" :progress="progress" :moment="moment" test-id="skill-play">
        <template v-if="playerName" #start>
          <span class="who">
            <FigureHead v-if="figure" class="who-head" :figure="figure" mood="ready" />
            <span data-testid="skill-play-who">Es spielt: {{ playerName }}</span>
          </span>
        </template>
      </DuelBar>

      <div class="sk-stage">
        <component
          :is="gameComponent"
          :key="`${seed}`"
          :seed="seed"
          :attempts="attempts"
          :disabled="disabled || finished !== null"
          :instant="instant"
          @shot="onShot"
          @progress="onProgress"
          @finish="onFinish"
        />
      </div>

      <DuelDone v-if="finished !== null" :result="finished" :attempt="info.attempt[0]" :figure="figure ?? 'santa'" data-testid="skill-play-done">
        <p v-if="sendState === 'sending'">Wird gesendet …</p>
        <p v-else-if="sendState === 'failed'">Senden klappt gerade nicht – neuer Versuch …</p>
        <p v-else-if="handover">Bitte gib das iPad zurück.</p>
        <p v-else>Warte auf {{ opponentName }} …</p>
        <button v-if="handover && sendState === 'sent'" type="button" class="done-btn" data-testid="skill-play-close" @click="emit('close')">
          Zurück zur Übersicht
        </button>
      </DuelDone>

      <button v-if="handover && finished === null" type="button" class="abort" data-testid="skill-play-abort" @click="emit('close')">
        Übergabe abbrechen
      </button>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { coverBoard } from '../../board/covered'
import type { CommandResult, GameCommand } from '../../net/commands'
import type { Figure } from '../../types/views'
import DuelBar from '../duel/DuelBar.vue'
import DuelDone from '../duel/DuelDone.vue'
import FigureHead from '../duel/FigureHead.vue'
import '../duel/play.css'
import type { SkillGameId, SkillProgress, SkillShot } from './contract'
import { lastAttemptText, SKILL_GAMES, skillGameComponent } from './registry'
import { SHOT_VERSION, type ShotMessage } from './replay'
import { sfx } from './sfx'

const props = defineProps<{
  game: SkillGameId
  seed: number
  attempts: number
  taskId: string
  round: number
  seat: number
  opponentName: string
  /** iPad hand-over: shows who plays and a way back. */
  handover?: boolean
  playerName?: string
  /** Figure of the player, for the header and the end card. */
  figure?: Figure
  disabled?: boolean
  send: (cmd: GameCommand) => Promise<CommandResult | boolean>
  /** Phone only: shows the shot on the iPad (TU-33). Fire and forget. */
  share?: (shot: ShotMessage) => void
}>()
const emit = defineEmits<{ close: []; finished: [score: number] }>()
coverBoard()

const info = computed(() => SKILL_GAMES[props.game])
const gameComponent = computed(() => skillGameComponent(props.game))
const instant = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

const progress = ref<SkillProgress>({ score: 0, attempts: [] })
const finished = ref<SkillProgress | null>(null)
const sendState = ref<'sending' | 'sent' | 'failed'>('sending')
let alive = true
onBeforeUnmount(() => {
  alive = false
  clearTimeout(momentTimer)
})

/** „Letzter Wurf!“ in the header for a moment. */
const moment = ref<string | null>(null)
let momentTimer: ReturnType<typeof setTimeout> | undefined

function onShot({ attempt, step, input }: SkillShot) {
  try {
    props.share?.({ v: SHOT_VERSION, taskId: props.taskId, game: props.game, round: props.round, attempt, step, input })
  } catch {
    /* cosmetic only */
  }
}

const accepted = (r: CommandResult | boolean) => (typeof r === 'boolean' ? r : r.accepted)

function onProgress(p: SkillProgress) {
  progress.value = { score: p.score, attempts: [...p.attempts] }
  if (p.attempts.length === props.attempts - 1) {
    moment.value = lastAttemptText(props.game)
    momentTimer = setTimeout(() => (moment.value = null), 2600)
  }
  if (p.attempts.length >= props.attempts) return // the final result follows right away
  // Live score for the iPad; display only, errors are ignored.
  void props.send({ type: 'SubmitSkillProgress', taskId: props.taskId, round: props.round, seat: props.seat, score: p.score, attemptPoints: [...p.attempts] })
}

async function onFinish(p: SkillProgress) {
  if (finished.value) return
  sfx('finish', 1, 0.5)
  finished.value = { score: p.score, attempts: [...p.attempts] }
  progress.value = finished.value
  const cmd: GameCommand = { type: 'SubmitSkillResult', taskId: props.taskId, round: props.round, seat: props.seat, score: p.score, attemptPoints: [...p.attempts] }
  // Until it arrived: with nobody left to send it the duel would wait forever.
  while (alive) {
    sendState.value = 'sending'
    const r = await props.send(cmd)
    if (accepted(r)) {
      sendState.value = 'sent'
      emit('finished', p.score)
      return
    }
    // A round that is gone or a result that already stands will not change by retrying.
    if (typeof r !== 'boolean' && r.error && ['WrongRound', 'AlreadySubmitted', 'WrongPhase', 'WrongTask', 'Forbidden', 'InvalidAnswer'].includes(r.error)) return
    sendState.value = 'failed'
    await new Promise((res) => setTimeout(res, 1500))
  }
}
</script>

<style scoped>
.play {
  z-index: 60;
}
.who {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.15rem 0.9rem 0.15rem 0.4rem;
  border-radius: 999px;
  background: rgba(246, 210, 122, 0.14);
  color: var(--gold-light);
  font-weight: 700;
}
.who-head {
  height: 48px;
}
.done-btn,
.abort {
  min-height: 52px;
  padding: 0 1.4rem;
  border-radius: 999px;
  font-size: 1.1rem;
  font-weight: 700;
  cursor: pointer;
}
.done-btn {
  border: none;
  color: #fff;
  background: linear-gradient(180deg, #dc3340, var(--red) 55%, var(--red-dark));
  box-shadow: 0 4px 0 #5e0f16;
}
.abort {
  position: absolute;
  z-index: 2;
  right: calc(0.8rem + env(safe-area-inset-right));
  bottom: calc(0.8rem + env(safe-area-inset-bottom));
  border: 1px solid rgba(255, 255, 255, 0.35);
  background: rgba(12, 22, 48, 0.75);
  color: var(--snow);
}
</style>
