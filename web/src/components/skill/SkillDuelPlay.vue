<template>
  <!-- Full screen game for one duelist: phone (own seat) or iPad hand-over (host sends for the seat). -->
  <Teleport to="body">
    <div class="play" :data-game="game" data-testid="skill-play" @contextmenu.prevent>
      <header class="bar">
        <div class="bar-title">
          <strong>{{ info.title }}</strong>
          <span v-if="playerName" class="who" data-testid="skill-play-who">Es spielt: {{ playerName }}</span>
        </div>
        <span class="count" data-testid="skill-play-count">{{ info.attempt[0] }} {{ Math.min(done + 1, attempts) }}/{{ attempts }}</span>
        <span class="score" data-testid="skill-play-score">{{ progress.score }} {{ progress.score === 1 ? 'Punkt' : 'Punkte' }}</span>
      </header>

      <div class="stage">
        <component
          :is="gameComponent"
          :key="`${seed}`"
          :seed="seed"
          :attempts="attempts"
          :disabled="disabled || finished !== null"
          :instant="instant"
          @progress="onProgress"
          @finish="onFinish"
        />
      </div>

      <div v-if="finished !== null" class="done" role="status" data-testid="skill-play-done">
        <p class="done-big">Fertig! {{ finished.score }} {{ finished.score === 1 ? 'Punkt' : 'Punkte' }}</p>
        <p v-if="sendState === 'sending'" class="done-small">Wird gesendet …</p>
        <p v-else-if="sendState === 'failed'" class="done-small">Senden klappt gerade nicht – neuer Versuch …</p>
        <p v-else-if="handover" class="done-small">Bitte gib das iPad zurück.</p>
        <p v-else class="done-small">Warte auf {{ opponentName }} …</p>
        <button v-if="handover && sendState === 'sent'" type="button" class="done-btn" data-testid="skill-play-close" @click="emit('close')">
          Zurück zur Übersicht
        </button>
      </div>

      <button v-if="handover && finished === null" type="button" class="abort" data-testid="skill-play-abort" @click="emit('close')">
        Übergabe abbrechen
      </button>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { CommandResult, GameCommand } from '../../net/commands'
import type { SkillGameId, SkillProgress } from './contract'
import { SKILL_GAMES, skillGameComponent } from './registry'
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
  disabled?: boolean
  send: (cmd: GameCommand) => Promise<CommandResult | boolean>
}>()
const emit = defineEmits<{ close: []; finished: [score: number] }>()

const info = computed(() => SKILL_GAMES[props.game])
const gameComponent = computed(() => skillGameComponent(props.game))
const instant = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

const progress = ref<SkillProgress>({ score: 0, attempts: [] })
const done = computed(() => progress.value.attempts.length)
const finished = ref<SkillProgress | null>(null)
const sendState = ref<'sending' | 'sent' | 'failed'>('sending')
let alive = true
onBeforeUnmount(() => (alive = false))

const accepted = (r: CommandResult | boolean) => (typeof r === 'boolean' ? r : r.accepted)

function onProgress(p: SkillProgress) {
  progress.value = { score: p.score, attempts: [...p.attempts] }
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
  for (let i = 0; i < 8 && alive; i++) {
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
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  grid-template-rows: auto 1fr;
  background: #0b1430;
  color: #fff;
  touch-action: none;
  overscroll-behavior: none;
  user-select: none;
  -webkit-user-select: none;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
}
.bar {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.5rem 0.8rem;
  background: rgba(0, 0, 0, 0.35);
  font-size: 0.95rem;
}
.bar-title {
  display: grid;
  flex: 1;
  min-width: 0;
}
.bar-title strong {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.who {
  color: #ffd977;
  font-weight: 700;
}
.count,
.score {
  white-space: nowrap;
  font-weight: 700;
}
.score {
  color: #ffd977;
}
.stage {
  position: relative;
  min-height: 0;
  overflow: hidden;
}
.stage > :deep(*) {
  position: absolute;
  inset: 0;
}
.done {
  position: absolute;
  inset: auto 0 0 0;
  display: grid;
  justify-items: center;
  gap: 0.4rem;
  padding: 1.2rem 1rem calc(1.2rem + env(safe-area-inset-bottom));
  background: linear-gradient(180deg, rgba(11, 20, 48, 0), rgba(11, 20, 48, 0.92) 30%);
  text-align: center;
}
.done p {
  margin: 0;
}
.done-big {
  font-size: 1.8rem;
  font-weight: 800;
  color: #ffd977;
}
.done-small {
  font-size: 1.1rem;
}
.done-btn,
.abort {
  min-height: 52px;
  padding: 0 1.2rem;
  border-radius: 14px;
  font-size: 1.1rem;
  font-weight: 700;
}
.abort {
  position: absolute;
  right: 0.8rem;
  bottom: calc(0.8rem + env(safe-area-inset-bottom));
  opacity: 0.8;
}
</style>
