<template>
  <!-- Full screen while waiting, at GO and right after the tap: one big touch area. -->
  <Teleport to="body">
    <div
      v-if="screen.kind === 'wait' || screen.kind === 'go' || screen.kind === 'sent'"
      class="pad"
      :class="screen.kind === 'sent' ? (screen.falseStart ? 'early' : 'sent') : screen.kind"
      :data-state="screen.kind"
      data-testid="reaction-pad"
      role="button"
      :aria-label="screen.kind === 'go' ? 'Jetzt tippen' : 'Reaktionsfeld'"
      @pointerdown="onPointerDown"
      @touchstart.prevent
      @touchend.prevent
      @contextmenu.prevent
      @dblclick.prevent
    >
      <span class="shine" aria-hidden="true"></span>
      <span class="ground" aria-hidden="true"></span>
      <DuelLantern class="lantern" :lit="screen.kind === 'go'" />
      <template v-if="screen.kind === 'wait'">
        <p class="big" data-testid="reaction-wait">Warte …</p>
        <p class="small">Tippe erst bei „JETZT!“</p>
      </template>
      <template v-else-if="screen.kind === 'go'">
        <p class="big go-text" data-testid="reaction-go">JETZT!</p>
      </template>
      <template v-else-if="screen.kind === 'sent'">
        <p v-if="screen.falseStart" class="big" data-testid="reaction-early">Zu früh!</p>
        <p v-else class="big" data-testid="reaction-time">{{ screen.reactionMs }} ms</p>
        <p class="small" data-testid="reaction-waiting">Gesendet – warte auf {{ opponentName }} …</p>
      </template>
      <p v-if="!online" class="offline">Keine Verbindung – verbinde neu …</p>
      <FigureHead class="head" :figure="figure" :mood="screen.kind === 'sent' ? (screen.falseStart ? 'sad' : 'happy') : 'ready'" />
    </div>
  </Teleport>

  <p v-if="screen.kind === 'stale'" class="stale" data-testid="reaction-stale">
    Diese Runde läuft schon – warte auf die nächste. Die Spielleitung kann sie am iPad neu starten.
  </p>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import type { Figure, PlayerDuelView } from '../../types/views'
import DuelLantern from '../duel/DuelLantern.vue'
import FigureHead from '../duel/FigureHead.vue'
import { ReactionClock, type ReactionInput, type ReactionScreen } from './reactionClock'

const props = defineProps<{
  duel: PlayerDuelView
  /** Own figure. */
  figure: Figure
  opponentName: string
  online: boolean
  send: (input: ReactionInput) => Promise<void>
}>()

const clock = new ReactionClock()
const screen = shallowRef<ReactionScreen>(clock.screen)
const now = () => performance.now()
let timer: ReturnType<typeof setTimeout> | null = null
let frame = 0
const visible = () => document.visibilityState === 'visible'

function clearTimers() {
  if (timer !== null) clearTimeout(timer)
  timer = null
  if (frame) cancelAnimationFrame(frame)
  frame = 0
}

/** Re-reads the clock and (re)arms the GO timer. */
function sync() {
  screen.value = clock.screen
  clearTimers()
  const wait = clock.msUntilGo(now())
  if (wait !== null) timer = setTimeout(fire, wait)
  else if (clock.screen.kind === 'go') markGo()
}

function fire() {
  timer = null
  if (clock.tick(now())) {
    screen.value = clock.screen
    markGo()
    navigator.vibrate?.(40)
  } else sync()
}

/** Measurement starts at the frame that shows „JETZT!“. */
function markGo() {
  if (frame) return
  frame = requestAnimationFrame((t) => {
    frame = 0
    clock.goShown(Math.min(t, now()))
    screen.value = clock.screen
  })
}

function onPointerDown(e: PointerEvent) {
  e.preventDefault()
  // Event timestamps share the performance.now() time base; fall back if a browser differs.
  const t = e.timeStamp > 0 && Math.abs(now() - e.timeStamp) < 1000 ? e.timeStamp : now()
  const input = clock.tap(t)
  sync()
  if (input) void props.send(input)
}

watch(
  () => props.duel,
  (d) => {
    clock.update(
      {
        taskId: d.taskId,
        round: d.round,
        roundOpen: d.roundOpen,
        canSubmit: d.canSubmit,
        goDelayMs: d.goDelayMs,
        submitted: d.mySubmission ? { falseStart: d.mySubmission.falseStart, reactionMs: d.mySubmission.reactionMs } : null,
      },
      now(),
      visible(),
    )
    sync()
  },
  { immediate: true },
)

watch(
  () => props.online,
  (on) => {
    if (!on) clock.reset()
  },
)

function onVisibility() {
  if (!visible()) {
    clock.hidden()
    sync()
  }
}

onMounted(() => document.addEventListener('visibilitychange', onVisibility))
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibility)
  clearTimers()
})
</script>

<style scoped>
.pad {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.8rem;
  padding: var(--safe-top) 1rem 0;
  overflow: hidden;
  text-align: center;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  overscroll-behavior: none;
  cursor: pointer;
  color: #fff;
  background: linear-gradient(180deg, #0b1533, #1e3468 75%);
}
.pad > * {
  pointer-events: none;
}
.pad p {
  position: relative;
  z-index: 2;
  margin: 0;
}
.sent {
  background: linear-gradient(180deg, #0d2c22, #1f6b48 75%);
}
.early {
  background: linear-gradient(180deg, #2c0f1c, #6d1b29 75%);
}
/* Light of „JETZT!“: painted in advance (never quite 0), so only the opacity changes. */
.shine {
  position: absolute;
  inset: 0;
  opacity: 0.001;
  will-change: opacity;
  background:
    repeating-conic-gradient(from 0deg at 50% 26%, rgba(255, 255, 255, 0.36) 0deg 9deg, rgba(255, 255, 255, 0) 9deg 22.5deg),
    radial-gradient(circle at 50% 26%, #fff3b8 0, #ffd21f 40%, #f7a21c 100%);
}
.go .shine {
  opacity: 1;
}
.ground {
  position: absolute;
  left: -15%;
  right: -15%;
  bottom: -8vh;
  /* In front of the figure's shoulders, behind all texts. */
  z-index: 1;
  height: 20vh;
  border-radius: 50% 50% 0 0;
  background: linear-gradient(180deg, #dfe8f8, #9fb3d6);
}
.lantern {
  position: relative;
  height: 36vh;
  flex: none;
}
.big {
  font-family: var(--font-display);
  font-size: clamp(3rem, 16vw, 6rem);
  font-weight: 800;
  line-height: 1.05;
  font-variant-numeric: tabular-nums;
}
.go-text {
  font-size: clamp(4rem, 25vw, 9rem);
  letter-spacing: 0.01em;
  color: #7a0a12;
  animation: burst 0.35s ease-out;
}
.small {
  font-size: 1.2rem;
  font-weight: 600;
}
.offline {
  font-weight: 700;
  color: #ffc9a8;
}
.go .offline {
  color: #7a0a12;
}
.head {
  position: absolute;
  bottom: 7vh;
  height: 25vh;
  transform-origin: 50% 100%;
}
.wait .head,
.go .head {
  animation: breathe 3.4s ease-in-out infinite;
}
.sent .head {
  animation: jump 0.6s ease-out 2;
}
.early .head {
  animation: droop 0.5s ease-out;
}
.stale {
  margin: 0;
  padding: 0.8rem 1rem;
  border-radius: 1rem;
  background: var(--panel);
  border: 1px solid var(--panel-border);
  font-weight: 600;
  line-height: 1.35;
}
@keyframes breathe {
  50% {
    transform: scale(1.02, 0.975);
  }
}
/* Fully visible from its first frame: that frame starts the measurement. */
@keyframes burst {
  from {
    transform: scale(1.15);
  }
}
@keyframes jump {
  45% {
    transform: translateY(-14px) scale(0.97, 1.05);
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
@media (prefers-reduced-motion: reduce) {
  .pad * {
    animation: none !important;
  }
}
</style>
