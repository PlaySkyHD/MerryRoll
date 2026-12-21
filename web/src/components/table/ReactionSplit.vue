<template>
  <Teleport to="body">
    <div class="split" role="region" aria-label="Reaktionsduell am iPad" :data-round="duel.round" :data-stage="duel.stage">
      <div
        v-for="(seat, i) in duel.seats"
        :key="seat"
        class="half"
        :class="[i === 0 ? 'left' : 'right', halfClass(i)]"
        role="button"
        tabindex="-1"
        :aria-label="`${nameOf(view, seat)}: hier tippen`"
        :data-testid="`reaction-half-${i}`"
        @pointerdown="tap(i, $event)"
        @contextmenu.prevent
      >
        <p class="who">
          <span class="token" :style="{ background: color(seat) }" aria-hidden="true">{{ initial(seat) }}</span>
          {{ nameOf(view, seat) }}
          <span class="wins" :aria-label="`${duel.roundWins[i] ?? 0} Rundensiege`">{{ '★'.repeat(duel.roundWins[i] ?? 0) }}</span>
        </p>
        <p class="big" role="status" aria-live="assertive">{{ bigText(i) }}</p>
        <p class="small">{{ smallText(i) }}</p>
      </div>

      <div class="bar">
        <p class="info">Runde {{ duel.round }} · Stand {{ scoreText(duel) }}</p>
        <template v-if="duel.stage === 'RoundOpen'">
          <button type="button" class="t-btn small" :disabled="disabled" @click="act({ type: 'ReplayDuelRound', taskId })">Runde neu starten</button>
        </template>
        <template v-else>
          <button type="button" class="t-btn small ghost" @click="emit('close')">Übersicht</button>
          <button type="button" class="t-btn primary" :disabled="disabled" @click="act({ type: 'StartDuelRound', taskId })">Nächste Runde</button>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { FIGURE_META } from '../../board/figures'
import { getSoundOutput } from '../../audio'
import type { GameCommand } from '../../net/commands'
import type { BoardView, DuelBlock } from '../../types/views'
import { lastPlayedRound, measureReaction, reactionText, scoreText } from './duel'
import { nameOf } from './logic'

const props = defineProps<{
  view: BoardView
  duel: DuelBlock
  taskId: string
  disabled: boolean
  act: (cmd: GameCommand) => Promise<boolean>
  /** Sends without the busy gate: both halves may tap at the same moment. */
  submit: (cmd: GameCommand) => Promise<boolean>
}>()
const emit = defineEmits<{ close: [] }>()

type Side = { state: 'wait' | 'tapped' | 'early' | 'error'; result: { falseStart: boolean; reactionMs: number | null } | null }

const go = ref(false)
let goAt: number | null = null
let goTimer: ReturnType<typeof setTimeout> | null = null
const sides = ref<Side[]>([fresh(), fresh()])
let roundSeen = 0

function fresh(): Side {
  return { state: 'wait', result: null }
}

/** A new open round: start the local wait from the moment the iPad received it (design D4). */
watch(
  () => [props.duel.round, props.duel.stage, props.duel.goDelayMs] as const,
  ([round, stage, delay]) => {
    if (stage !== 'RoundOpen' || round === roundSeen) return
    roundSeen = round
    if (goTimer) clearTimeout(goTimer)
    go.value = false
    goAt = null
    sides.value = [fresh(), fresh()]
    goTimer = setTimeout(showGo, delay ?? 3000)
  },
  { immediate: true },
)

function showGo() {
  goTimer = null
  go.value = true
  getSoundOutput().play('fieldAction')
  // Measure from the frame that paints „JETZT!“.
  void nextTick(() => requestAnimationFrame((t) => (goAt = t)))
}

onBeforeUnmount(() => {
  if (goTimer) clearTimeout(goTimer)
})

const last = computed(() => (props.duel.stage === 'BetweenRounds' ? lastPlayedRound(props.duel) : null))

function eventTime(e: PointerEvent): number {
  const now = performance.now()
  return e.timeStamp > 0 && Math.abs(now - e.timeStamp) < 1000 ? e.timeStamp : now
}

async function tap(i: number, e: PointerEvent) {
  e.preventDefault()
  if (props.duel.stage !== 'RoundOpen') return
  const side = sides.value[i]!
  if (props.duel.submitted[i] && side.state !== 'error') return
  if (side.state === 'tapped' || side.state === 'early') return
  // Once „JETZT!“ is shown, no tap is a false start: an input event may carry a timestamp from just
  // before the measured paint frame (or the frame was not measured yet) – that counts as 0 ms, not early.
  const t = eventTime(e)
  const result = side.result ?? measureReaction(go.value ? Math.min(goAt ?? t, t) : null, t)
  sides.value[i] = { state: result.falseStart ? 'early' : 'tapped', result }
  const ok = await props.submit({
    type: 'SubmitReaction',
    taskId: props.taskId,
    round: props.duel.round,
    seat: props.duel.seats[i]!,
    reactionMs: result.reactionMs,
    falseStart: result.falseStart,
  })
  if (!ok && props.duel.stage === 'RoundOpen' && !props.duel.submitted[i]) sides.value[i] = { state: 'error', result }
}

function halfClass(i: number): string {
  if (props.duel.stage !== 'RoundOpen') {
    const r = last.value
    return r?.outcome === 'Win' && r.winnerSeat === props.duel.seats[i] ? 'won' : 'done'
  }
  const s = sides.value[i]!
  if (s.state === 'early') return 'early'
  if (s.state === 'tapped' || props.duel.submitted[i]) return 'done'
  return go.value ? 'go' : 'wait'
}

function bigText(i: number): string {
  if (props.duel.stage !== 'RoundOpen') {
    const e = last.value?.entries.find((x) => x.seat === props.duel.seats[i])
    return e ? reactionText(e) : '–'
  }
  const s = sides.value[i]!
  if (s.state === 'early') return 'Zu früh!'
  if (s.state === 'error') return 'Nochmal tippen'
  if (s.state === 'tapped') return 'Getippt!'
  if (props.duel.submitted[i]) return 'Getippt!'
  return go.value ? 'JETZT!' : 'Warte …'
}

function smallText(i: number): string {
  const other = nameOf(props.view, props.duel.seats[1 - i])
  if (props.duel.stage !== 'RoundOpen') {
    const r = last.value
    if (!r) return ''
    if (r.outcome === 'Win') return r.winnerSeat === props.duel.seats[i] ? 'Runde gewonnen!' : ''
    return 'Kein Rundensieg'
  }
  const s = sides.value[i]!
  if (s.state === 'error') return 'Senden hat nicht geklappt.'
  if (s.state !== 'wait' || props.duel.submitted[i]) return `Warte auf ${other} …`
  return go.value ? 'Tippen, so schnell du kannst!' : 'Finger bereit – erst bei „JETZT!“ tippen'
}

const color = (seat: number) => FIGURE_META[props.view.players[seat]?.figure ?? 'santa'].color
const initial = (seat: number) => nameOf(props.view, seat).trim().slice(0, 1).toUpperCase() || '?'
</script>

<style scoped>
.split {
  position: fixed;
  inset: 0;
  z-index: 36;
  display: grid;
  grid-template-columns: 1fr 1fr;
  background: var(--night);
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.half {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  padding: calc(96px + var(--safe-top)) 1.5rem calc(24px + var(--safe-bottom));
  /* No double-tap zoom, no scrolling, no click delay. */
  touch-action: none;
  cursor: pointer;
  text-align: center;
  transition: background-color 0.08s linear;
}
.half.left {
  background: #1b2a55;
  border-right: 3px solid rgba(255, 255, 255, 0.25);
  padding-left: calc(1.5rem + var(--safe-left));
}
.half.right {
  background: #1b3a55;
  padding-right: calc(1.5rem + var(--safe-right));
}
.half.go {
  background: #1f8a4c;
}
.half.early {
  background: #8f1922;
}
.half.done {
  background: #26314f;
}
.half.won {
  background: linear-gradient(180deg, #9a6a12, #5e430c);
}
.who {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.7rem;
  font-family: var(--font-display);
  font-size: 2rem;
}
.token {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 1.7rem;
  color: #fff;
  border: 3px solid rgba(255, 255, 255, 0.9);
}
.wins {
  color: var(--gold-light);
  letter-spacing: 0.1em;
}
.big {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(3rem, 9vw, 7rem);
  font-weight: 800;
  line-height: 1;
  color: #fff;
  font-variant-numeric: tabular-nums;
}
.go .big {
  color: #fff6c9;
  text-shadow: 0 0 30px rgba(255, 246, 201, 0.7);
}
.small {
  margin: 0;
  font-size: 1.3rem;
  opacity: 0.9;
  min-height: 1.6em;
}
.bar {
  position: absolute;
  top: calc(12px + var(--safe-top));
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.4rem 0.6rem 0.4rem 1rem;
  border-radius: 999px;
  background: rgba(12, 22, 48, 0.92);
  border: 1px solid var(--panel-border);
  white-space: nowrap;
}
.info {
  margin: 0;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
</style>
