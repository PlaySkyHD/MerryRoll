<template>
  <div class="board-page" :data-phase="view?.phase ?? 'loading'" :data-version="view?.version ?? -1" :data-busy="disabled || rolling" :data-finale="celebrating || undefined">
    <template v-if="view">
      <Board3DHost
        v-if="renderer === '3d'"
        ref="host"
        :view="shown!"
        :reduced-motion="reducedMotion"
        :insets="INSETS"
        :focus-inset="focusInset"
        @context-lost="contextLost = true"
        @animating="onAnimating"
      />
      <Board2D v-else :view="shown!" :reduced-motion="reducedMotion" :insets="INSETS" />
      <div class="vignette" aria-hidden="true"></div>

      <header class="hud top">
        <HudTitle :subtitle="subtitle" :badge="view.sessionKind === 'Trial' ? 'Proberunde' : null" />
        <div class="top-right">
          <SoundControl />
          <button
            v-if="view.phase !== 'Lobby'"
            type="button"
            class="t-btn small menu"
            aria-label="Handys verbinden"
            @click="joinOpen = true"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="7" y="2.5" width="10" height="19" rx="2" />
              <circle cx="12" cy="18" r="1" class="hole" />
            </svg>
            <span class="menu-label">Handys</span>
          </button>
          <PauseButton
            v-if="canPause"
            :paused="false"
            :disabled="disabled"
            @toggle="act({ type: 'Pause' })"
          />
        </div>
      </header>

      <p v-if="state.status !== 'online'" class="offline" role="alert">
        Keine Verbindung zum Spielserver – einen Moment, es verbindet sich neu. Knöpfe sind solange gesperrt.
      </p>
      <p v-if="toast" class="toast" role="status" @click="toast = null">{{ toast }}</p>

      <div ref="dock" class="dock" :class="{ 'no-strip': !showStrip }">
        <template v-if="view.phase !== 'Paused'">
          <section v-if="rolling" class="t-panel compact rolling" aria-live="polite">
            <p class="t-text">
              <strong>{{ nameOf(view, view.lastRoll?.seat) }}</strong> würfelt …
            </p>
            <button type="button" class="t-btn" @click="skipAnimation">Überspringen</button>
          </section>
          <TurnBar
            v-else-if="view.phase === 'AwaitRoll'"
            :name="nameOf(view, view.activeSeat)"
            :can-roll="!!view.turnId"
            :busy="disabled"
            @roll="view.turnId && act({ type: 'Roll', turnId: view.turnId })"
          />
          <LobbyPanel v-else-if="view.phase === 'Lobby'" :view="view" :disabled="disabled" :act="act" @join="joinOpen = true" />
          <FieldPanel v-else-if="view.phase === 'ResolveField'" :key="view.turnId ?? ''" :view="view" :disabled="disabled" :act="act" />
          <MinigameIntroPanel v-else-if="view.phase === 'MinigameIntro'" :view="view" :disabled="disabled" :act="act" />
          <GroupInputPanel
            v-else-if="view.phase === 'GroupInput' || heldDuel"
            :key="view.minigame?.taskId"
            :view="heldDuel ?? view"
            :disabled="disabled || heldDuel !== null"
            :act="act"
            :submit="submitDirect"
            @secret="openSecret($event, 'pantomime')"
          />
          <RevealPanel v-else-if="view.phase === 'GroupReveal'" :view="view" :disabled="disabled" :act="act" />
          <GiftPanel v-else-if="view.phase === 'GiftOpening'" :view="view" :disabled="disabled" :act="act" />
          <FinalePanel
            v-else-if="view.phase === 'MissionReveal' || view.phase === 'FinalQuiz'"
            :view="view"
            :disabled="disabled"
            :act="act"
            @secret="openSecret($event, 'mission')"
          />
          <ResultsPanel
            v-else-if="view.phase === 'Finished' && !celebrating"
            :view="view"
            :can-replay="canShowFinale(finaleSetting)"
            @home="goHome"
            @replay="celebrate(true)"
          />
        </template>
      </div>

      <FinaleOverlay v-if="celebrating && view.phase === 'Finished'" :view="view" :again="finaleAgain" @skip="finale.finish()" />

      <footer v-if="showStrip" class="hud bottom">
        <PlayerStrip :players="view.players" :active-seat="highlightSeat" />
      </footer>

      <PauseOverlay v-if="view.phase === 'Paused'" :disabled="disabled" @resume="act({ type: 'Resume' })" />

      <HandoverDialog
        v-if="handover"
        :key="`${handover.seat}-${handover.kind}`"
        :name="nameOf(view, handover.seat)"
        :kind="handover.kind"
        :load="loadSecret"
        @close="handover = null"
      />
      <JoinPanel v-if="joinOpen" :view="view" :creds="creds" @close="joinOpen = false" @error="showToast" />

      <DebugPanel
        v-if="showDebug"
        :lights-lit="shown!.lightsLit"
        :reduced-motion="reducedMotion"
        :fallback="forceFallback"
        @roll="debugRoll"
        @light="preview = mockAddLight(shown!)"
        @shuffle="preview = mockShuffle(shown!)"
        @gather="preview = mockGather(shown!, shown!.players[0]?.position ?? 0)"
        @skip="host?.skipAnimations()"
        @instant="host?.jumpTo(shown!)"
        @reduced-motion="reducedMotion = $event"
        @fallback="forceFallback = $event"
      />
    </template>

    <main v-else class="waiting">
      <template v-if="state.status === 'unauthorized'">
        <h1>Dieses Gerät darf das Spiel nicht steuern</h1>
        <p>Nur das iPad, auf dem das Spiel gestartet wurde, kann es fortsetzen.</p>
        <button type="button" class="t-btn primary" @click="goHome">Zur Startseite</button>
      </template>
      <template v-else>
        <h1>Markforts Weihnachtswelt</h1>
        <p role="status">{{ state.status === 'offline' ? 'Spielserver nicht erreichbar – neuer Versuch läuft …' : 'Verbinde mit dem Spiel …' }}</p>
        <button type="button" class="t-btn" @click="goHome">Zur Startseite</button>
      </template>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, provide, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import type { GameCommand } from '../../net/commands'
import type { HostCredentials } from '../../net/storage'
import { useGameConnection } from '../../net/useGameConnection'
import type { BoardView } from '../../types/views'
import Board3DHost from '../Board3DHost.vue'
import Board2D from '../../board2d/Board2D.vue'
import HudTitle from '../hud/HudTitle.vue'
import PauseButton from '../hud/PauseButton.vue'
import PauseOverlay from '../hud/PauseOverlay.vue'
import PlayerStrip from '../hud/PlayerStrip.vue'
import TurnBar from '../hud/TurnBar.vue'
import SoundControl from '../hud/SoundControl.vue'
import { BoardSoundDirector, getSoundOutput, ROLL_TIMING_3D, ROLL_TIMING_SHORT, useSoundSettings } from '../../audio'
import DebugPanel from '../../dev/DebugPanel.vue'
import { chooseRenderer, detectWebGL, isFallbackForced } from '../../board/fallback'
import { mockAddLight, mockGather, mockShuffle } from '../../dev/mockBoard'
import LobbyPanel from './LobbyPanel.vue'
import FieldPanel from './FieldPanel.vue'
import MinigameIntroPanel from './MinigameIntroPanel.vue'
import GroupInputPanel from './GroupInputPanel.vue'
import RevealPanel from './RevealPanel.vue'
import GiftPanel from './GiftPanel.vue'
import FinalePanel from './FinalePanel.vue'
import FinaleOverlay from './FinaleOverlay.vue'
import { canShowFinale, createFinaleShow, shouldPlayFinale, type FinaleSetting } from './finaleShow'
import { createDuelHold, duelHoldKey } from './duelHold'
import ResultsPanel from './ResultsPanel.vue'
import HandoverDialog from './HandoverDialog.vue'
import JoinPanel from './JoinPanel.vue'
import { nameOf, panelCover } from './logic'
import './table.css'

const props = defineProps<{ creds: HostCredentials }>()
const router = useRouter()

/** Screen space covered by the HUD (CSS px), excluded from camera framing. */
const INSETS = { top: 64, bottom: 172 }

const { state, send, requestSecret } = useGameConnection({
  kind: 'board',
  sessionId: props.creds.sessionId,
  hostToken: props.creds.hostToken,
})

const view = computed(() => state.board)
/** Debug-only local preview (light/shuffle/gather); dropped on the next server view. */
const preview = shallowRef<BoardView | null>(null)
watch(view, () => (preview.value = null))
const shown = computed(() => preview.value ?? view.value)

const disabled = computed(() => state.status !== 'online' || state.busy)

async function act(cmd: GameCommand): Promise<boolean> {
  if (disabled.value) return false
  const r = await send(cmd)
  if (r.accepted) await waitForVersion(r.version)
  return r.accepted
}

/**
 * Sends without the busy gate: on the split iPad both duelists may tap at the same moment,
 * the second reaction must not be dropped because the first is still in flight.
 */
async function submitDirect(cmd: GameCommand): Promise<boolean> {
  if (state.status !== 'online') return false
  const r = await send(cmd)
  return r.accepted
}

/** Resolve once the board view caught up with `version` (the view is pushed right after the result). */
function waitForVersion(version: number, timeoutMs = 2000): Promise<void> {
  if ((state.board?.version ?? 0) >= version) return Promise.resolve()
  return new Promise((resolve) => {
    const stop = watch(
      () => state.board?.version ?? 0,
      (v) => {
        if (v >= version) done()
      },
    )
    const t = setTimeout(done, timeoutMs)
    function done() {
      clearTimeout(t)
      stop()
      resolve()
    }
  })
}

// --- renderer / fallback ---
const host = ref<InstanceType<typeof Board3DHost> | null>(null)
const contextLost = ref(false)
const search = typeof location !== 'undefined' ? location.search : ''
const params = new URLSearchParams(search)
const forceFallback = ref(isFallbackForced(search))
const webgl = detectWebGL()
const showDebug = params.has('debug')
const renderer = computed(() =>
  chooseRenderer({ webglAvailable: webgl, contextLost: contextLost.value, forced: forceFallback.value }),
)

const media = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : null
const reducedMotion = ref(media?.matches ?? false)
const onMedia = (e: MediaQueryListEvent) => (reducedMotion.value = e.matches)
media?.addEventListener('change', onMedia)

// --- roll animation gate: the field panel waits until the roll animation is done (or skipped) ---
const animating = ref(false)
let gateTimer: ReturnType<typeof setTimeout> | null = null
/** `?instant` (tests): jump straight to the end of every roll animation. */
const instant = params.has('instant')
function onAnimating(v: boolean) {
  if (v && instant) {
    queueMicrotask(() => host.value?.skipAnimations())
    return
  }
  animating.value = v
  if (gateTimer) clearTimeout(gateTimer)
  // Safety net: never block the game on an animation.
  if (v) gateTimer = setTimeout(skipAnimation, 12_000)
}
const rolling = computed(() => animating.value && renderer.value === '3d')
function skipAnimation() {
  host.value?.skipAnimations()
  animating.value = false
  sounds.skip()
}

// --- sound (TU-06): cues follow the server views, timed to the roll animation ---
useSoundSettings('board')
const sounds = new BoardSoundDirector(getSoundOutput(), () =>
  renderer.value === '3d' && !reducedMotion.value ? ROLL_TIMING_3D : ROLL_TIMING_SHORT,
)
// --- last shot of a skill duel (TU-33): its stage stays until the shot has landed, sounds wait with it ---
const heldDuel = shallowRef<BoardView | null>(null)
const duelHold = createDuelHold((held) => {
  heldDuel.value = held
  if (!held && view.value) sounds.onView(view.value)
})
provide(duelHoldKey, duelHold)
onBeforeUnmount(() => duelHold.release())
watch(view, (v, prev) => {
  if (v && !duelHold.onView(prev, v)) sounds.onView(v)
})

// --- finale (TU-32): the board celebrates before the results open ---
const celebrating = ref(false)
const finaleAgain = ref(false)
const finaleSetting = computed<FinaleSetting>(() => ({ renderer: renderer.value, reducedMotion: reducedMotion.value, instant }))
const finale = createFinaleShow({
  async play() {
    // The board gets the final view first.
    await nextTick()
    await host.value!.playFinale(view.value?.results?.standings ?? [])
  },
  skip() {
    sounds.skip()
    host.value?.skipFinale()
  },
  onChange: (playing) => (celebrating.value = playing),
})
function celebrate(again: boolean) {
  finaleAgain.value = again
  finale.start()
  sounds.finale(again)
}
/** Last view of this connection; null after a reload or reconnect. */
let lastView: BoardView | null = null
watch(view, (v) => {
  const prev = lastView
  lastView = v
  if (!v) return
  if (shouldPlayFinale(prev, v, finaleSetting.value)) celebrate(false)
  else if (v.phase !== 'Finished') finale.finish()
})
watch(finaleSetting, (s) => {
  if (!canShowFinale(s)) finale.finish()
})
watch(
  () => state.status,
  (s) => {
    // After a reconnect the first view only restores the state, it does not replay events.
    if (s !== 'online') {
      duelHold.release()
      sounds.reset()
      lastView = null
    }
  },
)
// --- focus inset: a panel taller than the regular HUD lifts the 3D view so the active figure stays visible ---
const dock = ref<HTMLElement | null>(null)
const focusInset = ref(0)
const dockResize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measureDock) : null
const dockChildren = typeof MutationObserver !== 'undefined' ? new MutationObserver(observeDock) : null
function measureDock() {
  const el = dock.value
  const page = el?.parentElement
  if (!el || !page) {
    focusInset.value = 0
    return
  }
  // offsetTop ignores the panels' entry transform; the dock is their offset parent.
  const tops = [...el.children].map((c) => el.offsetTop + (c as HTMLElement).offsetTop)
  focusInset.value = panelCover(page.clientHeight, tops, INSETS.bottom)
}
function observeDock() {
  dockResize?.disconnect()
  const el = dock.value
  if (el) {
    dockResize?.observe(el)
    for (const c of el.children) dockResize?.observe(c)
  }
  measureDock()
}
watch(dock, (el) => {
  dockChildren?.disconnect()
  if (el) dockChildren?.observe(el, { childList: true })
  observeDock()
})

onBeforeUnmount(() => {
  finale.finish()
  dockResize?.disconnect()
  dockChildren?.disconnect()
  media?.removeEventListener('change', onMedia)
  if (gateTimer) clearTimeout(gateTimer)
  if (toastTimer) clearTimeout(toastTimer)
})

// --- HUD ---
const subtitle = computed(() => {
  const v = view.value
  if (!v || v.stage === 0) return null
  if (v.phase === 'Finished' || v.phase === 'MissionReveal' || v.phase === 'FinalQuiz') return 'Finale'
  if (v.minigame?.format === 'FinalQuiz') return 'Finale'
  return `Etappe ${v.stage}/${v.stageCount} · Runde ${v.round}/2`
})
const canPause = computed(() => !!view.value && !['Lobby', 'Finished', 'Paused'].includes(view.value.phase))
const showStrip = computed(() => !!view.value && view.value.phase !== 'Lobby' && view.value.phase !== 'Finished')
const highlightSeat = computed(() => {
  const v = view.value
  if (!v) return null
  if (v.activeSeat !== null) return v.activeSeat
  if (v.phase === 'GiftOpening' && v.gifts) return v.gifts.order[v.gifts.openedCount]?.seat ?? null
  if (v.minigame?.format === 'Pantomime') return v.minigame.performerSeat
  return null
})

// --- toast for errors ---
const toast = ref<string | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null
function showToast(msg: string) {
  toast.value = msg
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = null), 4500)
}
watch(
  () => state.lastError,
  (e) => {
    if (e) showToast(e)
  },
)

// --- protected hand-over ---
const handover = ref<{ seat: number; kind: 'pantomime' | 'mission' } | null>(null)
function openSecret(seat: number, kind: 'pantomime' | 'mission') {
  handover.value = { seat, kind }
}
async function loadSecret(): Promise<string | null> {
  const h = handover.value
  if (!h) return null
  const s = await requestSecret(h.seat)
  return (h.kind === 'pantomime' ? s?.pantomimeTerm : s?.mission) ?? null
}

const joinOpen = ref(false)

function goHome() {
  void router.push('/')
}

function debugRoll() {
  const v = view.value
  if (v?.phase === 'AwaitRoll' && v.turnId) void act({ type: 'Roll', turnId: v.turnId })
}
</script>

<style scoped>
.board-page {
  position: relative;
  width: 100%;
  height: 100dvh;
  overflow: hidden;
  background: var(--night);
  user-select: none;
  -webkit-user-select: none;
}
.board-page :deep(input) {
  user-select: text;
  -webkit-user-select: text;
}
.board-page :deep(.hud-title) {
  transition: opacity 0.8s;
}
.board-page[data-finale] :deep(.hud-title) {
  opacity: 0;
}
.vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse 75% 70% at 50% 48%, transparent 55%, rgba(10, 18, 42, 0.55) 100%);
}
.hud {
  position: absolute;
  left: 0;
  right: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  pointer-events: none;
  padding-left: calc(12px + var(--safe-left));
  padding-right: calc(12px + var(--safe-right));
}
.hud > * {
  pointer-events: auto;
}
.hud.top {
  top: 0;
  height: calc(64px + var(--safe-top));
  padding-top: var(--safe-top);
  justify-content: center;
}
.top-right {
  position: absolute;
  right: calc(12px + var(--safe-right));
  top: calc(8px + var(--safe-top));
  display: flex;
  gap: 0.5rem;
}
.menu svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
}
.menu .hole {
  fill: currentColor;
  stroke: none;
}
.menu {
  background: var(--panel);
  border-color: var(--panel-border);
}
.hud.bottom {
  bottom: 0;
  padding-bottom: calc(10px + var(--safe-bottom));
  justify-content: center;
}
.dock {
  position: absolute;
  z-index: 12;
  top: calc(64px + var(--safe-top));
  bottom: calc(72px + var(--safe-bottom));
  left: calc(12px + var(--safe-left));
  right: calc(12px + var(--safe-right));
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  pointer-events: none;
  padding-bottom: 8px;
}
.dock.no-strip {
  bottom: calc(12px + var(--safe-bottom));
}
.dock > * {
  pointer-events: auto;
}
.rolling {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}
.offline {
  position: absolute;
  z-index: 30;
  top: calc(64px + var(--safe-top));
  left: 50%;
  transform: translateX(-50%);
  width: min(720px, calc(100% - 24px));
  margin: 0;
  padding: 0.6rem 1rem;
  border-radius: 12px;
  background: #8f1922;
  border: 1px solid #ff8a8a;
  text-align: center;
  font-weight: 600;
}
.toast {
  position: absolute;
  z-index: 35;
  top: calc(116px + var(--safe-top));
  left: 50%;
  transform: translateX(-50%);
  width: max-content;
  max-width: calc(100% - 24px);
  margin: 0;
  padding: 0.6rem 1.1rem;
  border-radius: 12px;
  background: rgba(20, 20, 30, 0.95);
  border: 1px solid var(--gold);
  font-size: 1.05rem;
}
.waiting {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  padding: 2rem;
  text-align: center;
  background: radial-gradient(ellipse at 50% 30%, #23366a, var(--night));
}
.waiting h1 {
  margin: 0;
  font-family: var(--font-display);
  color: var(--gold-light);
}
@media (max-width: 1100px) {
  .menu-label {
    display: none;
  }
}
</style>
