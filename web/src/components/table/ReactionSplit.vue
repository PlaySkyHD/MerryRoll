<template>
  <Teleport to="body">
    <div class="split" role="region" aria-label="Reaktionsduell am iPad" :data-round="duel.round" :data-stage="duel.stage">
      <!-- Taps count anywhere on a half; everything drawn inside ignores pointers. -->
      <div
        v-for="(seat, i) in duel.seats"
        :key="seat"
        class="half"
        :class="[i === 0 ? 'left' : 'right', halfClass(i), { open: duel.stage === 'RoundOpen' }]"
        role="button"
        tabindex="-1"
        :aria-label="`${nameOf(view, seat)}: hier tippen`"
        :data-testid="`reaction-half-${i}`"
        @pointerdown="tap(i, $event)"
        @contextmenu.prevent
      >
        <span class="shine" aria-hidden="true"></span>
        <span class="ground" aria-hidden="true"></span>
        <p class="who">
          {{ nameOf(view, seat) }}
          <span class="wins" :aria-label="`${duel.roundWins[i] ?? 0} Rundensiege`">
            <span v-for="k in duel.winsNeeded ?? 2" :key="k" :class="{ got: k <= (duel.roundWins[i] ?? 0) }">{{ k <= (duel.roundWins[i] ?? 0) ? '★' : '☆' }}</span>
          </span>
        </p>
        <DuelLantern class="lantern" :lit="halfClass(i) === 'go'" />
        <p class="big" role="status" aria-live="assertive">{{ bigText(i) }}</p>
        <p class="small">{{ smallText(i) }}</p>
        <FigureHead class="head" :figure="figure(seat)" :mood="mood(i)" />
      </div>

      <ol v-if="bars.length" class="times" aria-label="Zeiten im Vergleich">
        <li v-for="b in bars" :key="b.seat" :class="{ win: b.win }">
          <FigureHead class="times-head" :figure="figure(b.seat)" :mood="b.win ? 'happy' : 'neutral'" />
          <span class="track">
            <span v-if="b.share !== null" class="fill" :style="{ width: `${b.share * 100}%` }"></span>
            <span v-else class="none"></span>
          </span>
          <span class="time">{{ b.text }}<template v-if="b.win"> ★</template></span>
        </li>
      </ol>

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
import { getSoundOutput } from '../../audio'
import { coverBoard } from '../../board/covered'
import type { GameCommand } from '../../net/commands'
import type { BoardView, DuelBlock } from '../../types/views'
import DuelLantern from '../duel/DuelLantern.vue'
import FigureHead, { type FigureMood } from '../duel/FigureHead.vue'
import { lastPlayedRound, measureReaction, reactionBars, reactionText, scoreText } from './duel'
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
// No 3D rendering behind the split: it would compete with the measured frame.
coverBoard()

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

const figure = (seat: number) => props.view.players[seat]?.figure ?? 'santa'
const bars = computed(() => (last.value ? reactionBars(props.duel.seats, last.value) : []))

function mood(i: number): FigureMood {
  if (props.duel.stage !== 'RoundOpen') {
    const r = last.value
    if (r?.outcome === 'Win') return r.winnerSeat === props.duel.seats[i] ? 'happy' : 'sad'
    return r?.entries.find((x) => x.seat === props.duel.seats[i])?.falseStart ? 'sad' : 'neutral'
  }
  const s = sides.value[i]!
  if (s.state === 'early') return 'sad'
  return s.state === 'tapped' || props.duel.submitted[i] ? 'happy' : 'ready'
}
</script>

<style scoped>
.split {
  position: fixed;
  inset: 0;
  z-index: 36;
  display: grid;
  grid-template-columns: 1fr 1fr;
  overflow: hidden;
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
  gap: 1.2vh;
  min-width: 0;
  padding: calc(84px + var(--safe-top)) 1.5rem 0;
  overflow: hidden;
  /* No double-tap zoom, no scrolling, no click delay. */
  touch-action: none;
  cursor: pointer;
  text-align: center;
  background: linear-gradient(180deg, #0b1533, #1c2f63 75%);
}
.half > * {
  pointer-events: none;
}
.half.left {
  border-right: 4px solid rgba(246, 210, 122, 0.45);
  padding-left: calc(1.5rem + var(--safe-left));
}
.half.right {
  background: linear-gradient(180deg, #0b1d33, #1b3f5c 75%);
  padding-right: calc(1.5rem + var(--safe-right));
}
.half.early {
  background: linear-gradient(180deg, #2c0f1c, #6d1b29 75%);
}
.half.won {
  background: linear-gradient(180deg, #4b330a, #a8761a 75%);
}
/* „JETZT!“: warm light with rays. Painted in advance (never quite 0), so only the opacity changes. */
.shine {
  position: absolute;
  inset: 0;
  opacity: 0.001;
  will-change: opacity;
  background:
    repeating-conic-gradient(from 0deg at 50% 38%, rgba(255, 255, 255, 0.34) 0deg 9deg, rgba(255, 255, 255, 0) 9deg 22.5deg),
    radial-gradient(circle at 50% 38%, #fff3b8 0, #ffd23d 34%, #f49a1a 100%);
}
.go .shine {
  opacity: 1;
}
.ground {
  position: absolute;
  left: -12%;
  right: -12%;
  bottom: -9vh;
  /* In front of the figure's shoulders, behind all texts. */
  z-index: 1;
  height: 21vh;
  border-radius: 50% 50% 0 0;
  background: linear-gradient(180deg, #dfe8f8, #9fb3d6);
}
.who {
  position: relative;
  z-index: 2;
  margin: 0;
  max-width: 100%;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 0 0.8rem;
  font-family: var(--font-display);
  font-size: clamp(1.7rem, 3vw, 2.5rem);
  font-weight: 700;
  line-height: 1.15;
}
.wins {
  color: rgba(255, 255, 255, 0.55);
  letter-spacing: 0.05em;
}
.wins .got {
  color: var(--gold-light);
}
.lantern {
  position: relative;
  height: 27vh;
}
.half:not(.open) .lantern {
  display: none;
}
.big {
  position: relative;
  z-index: 2;
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(3rem, 9vw, 7.2rem);
  font-weight: 800;
  line-height: 1;
  color: #fff;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  will-change: transform;
}
.wait .big,
.done .big {
  font-size: clamp(2.6rem, 6.5vw, 5.2rem);
}
.early .big {
  font-size: clamp(2.8rem, 7.5vw, 6rem);
}
.small {
  position: relative;
  z-index: 2;
  margin: 0;
  font-size: clamp(1.1rem, 1.7vw, 1.4rem);
  font-weight: 600;
  min-height: 1.5em;
}
.head {
  position: absolute;
  left: 50%;
  bottom: 7vh;
  height: 27vh;
  margin-left: -12.65vh;
  transform-origin: 50% 100%;
}
.go .who,
.go .big,
.go .small {
  color: #6d0b15;
}
.go .wins,
.go .wins .got {
  color: #6d0b15;
}
/* Also at „JETZT!“: ending it there would only cost a repaint in the measured frame. */
.wait .head,
.go .head {
  animation: breathe 3.4s ease-in-out infinite;
}
.half.right.wait .head,
.half.right.go .head {
  animation-delay: -1.7s;
}
.go .big {
  animation: burst 0.35s ease-out;
}
.early .head {
  animation: droop 0.5s ease-out;
}
/* Result: bigger figures, times below. */
.half:not(.open) .head {
  position: relative;
  left: auto;
  bottom: auto;
  margin: 2vh 0 0;
  height: 34vh;
  order: 1;
}
.half:not(.open) .big {
  order: 2;
}
.half:not(.open) .small {
  order: 3;
}
.half.won .head {
  animation: jump 0.7s ease-out 3;
}
.half.won .small {
  padding: 0.25rem 1.3rem;
  border-radius: 999px;
  background: var(--gold-light);
  color: #4b1a08;
  font-size: clamp(1.3rem, 2vw, 1.7rem);
  font-weight: 800;
}
.half:not(.open):not(.won) .head {
  opacity: 0.92;
}
.times {
  position: absolute;
  left: 50%;
  z-index: 2;
  bottom: calc(2.2vh + var(--safe-bottom));
  transform: translateX(-50%);
  width: min(88vw, 1000px);
  display: grid;
  gap: 0.6rem;
  margin: 0;
  padding: 0.9rem 1.2rem;
  list-style: none;
  border-radius: 24px;
  background: rgba(10, 18, 46, 0.94);
  border: 2px solid var(--panel-border);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
}
.times li {
  display: grid;
  grid-template-columns: auto 1fr 11.5rem;
  align-items: center;
  gap: 0.9rem;
}
.times-head {
  height: 52px;
}
.track {
  height: 28px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
}
.fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: #8da2cf;
  transform-origin: 0 50%;
  animation: grow 0.7s ease-out;
}
.win .fill {
  background: linear-gradient(180deg, #ffe39b, var(--gold));
}
/* False start: hatched track instead of a time. */
.none {
  display: block;
  height: 100%;
  background: repeating-linear-gradient(135deg, rgba(226, 64, 75, 0.75) 0 10px, rgba(122, 31, 43, 0.75) 10px 20px);
}
.time {
  font-size: 1.5rem;
  font-weight: 800;
  text-align: right;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.win .time {
  color: var(--gold-light);
}
.bar {
  position: absolute;
  z-index: 3;
  top: calc(12px + var(--safe-top));
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.4rem 0.6rem 0.4rem 1rem;
  border-radius: 999px;
  background: rgba(12, 22, 48, 0.94);
  border: 1px solid var(--panel-border);
  white-space: nowrap;
}
.info {
  margin: 0;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
@keyframes breathe {
  50% {
    transform: scale(1.02, 0.975);
  }
}
/* Fully visible from its first frame: that frame starts the measurement. */
@keyframes burst {
  from {
    transform: scale(1.18);
  }
}
@keyframes droop {
  from {
    transform: rotate(-9deg);
  }
  50% {
    transform: rotate(7deg);
  }
}
@keyframes jump {
  0%,
  100% {
    transform: scale(1.05, 0.93);
  }
  45% {
    transform: translateY(-3vh) scale(0.97, 1.05);
  }
}
@keyframes grow {
  from {
    transform: scaleX(0);
  }
}
@media (prefers-reduced-motion: reduce) {
  .half *,
  .fill {
    animation: none !important;
  }
}
</style>
