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
    </div>
  </Teleport>

  <p v-if="screen.kind === 'stale'" class="stale" data-testid="reaction-stale">
    Diese Runde läuft schon – warte auf die nächste. Die Spielleitung kann sie am iPad neu starten.
  </p>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import type { PlayerDuelView } from '../../types/views'
import { ReactionClock, type ReactionInput, type ReactionScreen } from './reactionClock'

const props = defineProps<{
  duel: PlayerDuelView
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
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 1rem;
  padding: calc(1rem + var(--safe-top)) 1rem calc(1rem + var(--safe-bottom));
  text-align: center;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  overscroll-behavior: none;
  cursor: pointer;
}
.pad p {
  margin: 0;
}
.wait {
  background: #0d2a4a;
  color: #cfe0f5;
}
.go {
  background: #ffd21f;
  color: #7a0a12;
}
.sent {
  background: #1f5a3a;
  color: #fff;
}
.early {
  background: #7a1f2b;
  color: #fff;
}
.big {
  font-family: var(--font-display);
  font-size: clamp(3rem, 18vw, 6rem);
  font-weight: 700;
  line-height: 1.05;
}
.go-text {
  font-size: clamp(4rem, 26vw, 9rem);
  letter-spacing: 0.02em;
}
.small {
  font-size: 1.2rem;
  opacity: 0.9;
}
.offline {
  font-weight: 700;
  color: #ffc9a8;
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
</style>
