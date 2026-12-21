<template>
  <section class="controller" :data-status="state.status" data-testid="controller">
    <header class="head">
      <template v-if="view">
        <FigureBadge :figure="view.figure" :size="48" />
        <div class="who">
          <p class="name" data-testid="my-name">{{ view.name }}</p>
          <p class="stats">
            <span class="stars" :aria-label="`${view.stars} Sterne`">★ {{ view.stars }}</span>
            <span :aria-label="`${view.giftsOpened} von ${view.giftsTotal} Geschenken geöffnet`">
              Geschenke {{ view.giftsOpened }}/{{ view.giftsTotal }}
            </span>
          </p>
        </div>
      </template>
      <div v-else class="who"><p class="name">Verbinde …</p></div>
      <span class="dot" :class="state.status" :title="online ? 'Verbunden' : 'Keine Verbindung'" data-testid="conn-dot" />
      <button
        type="button"
        class="menu-btn"
        aria-label="Menü"
        :aria-expanded="menuOpen"
        data-testid="menu"
        @click="menuOpen = !menuOpen"
      >
        ⋮
      </button>
    </header>

    <div v-if="menuOpen" class="menu" data-testid="menu-panel">
      <p>Falsch getippt oder Handy getauscht? Das Handy wird von diesem Platz getrennt.</p>
      <button type="button" class="secondary" data-testid="leave-seat" @click="emit('leave')">Anderen Platz wählen</button>
      <button
        type="button"
        class="secondary"
        data-testid="phone-sound"
        @click="toggleSound"
      >
        {{ soundSettings.enabled ? 'Töne aus' : 'Töne an' }}
      </button>
    </div>

    <p v-if="!online" class="offline-banner" role="status" data-testid="offline-banner">
      {{ state.status === 'connecting' ? 'Verbinde …' : 'Keine Verbindung – verbinde neu …' }}
    </p>

    <main v-if="view" class="body">
      <PhoneDuel
        v-if="view.duel && view.phase !== 'Paused'"
        :duel="view.duel"
        :seat="view.seat"
        :names="view.seatNames"
        :online="online"
        :disabled="!online || state.busy"
        :send="send"
      />

      <PhoneInput
        v-else-if="view.input"
        :input="view.input"
        :my-submission="view.mySubmission"
        :seat-names="view.seatNames"
        :disabled="!online || state.busy"
        :send="submit"
      />

      <section v-else-if="view.pantomimeTerm" class="pantomime" data-testid="pantomime">
        <p class="kicker">Pantomime</p>
        <h2>Du bist dran mit Pantomime!</h2>
        <p class="hint">Nur du siehst den Begriff. Stell ihn ohne Worte dar.</p>
        <HoldReveal>
          <span data-testid="pantomime-term">{{ view.pantomimeTerm }}</span>
        </HoldReveal>
      </section>

      <section v-else class="waiting" data-testid="waiting">
        <p class="snow" aria-hidden="true">❄</p>
        <h2 data-testid="waiting-title">{{ status.title }}</h2>
        <p class="detail">{{ status.detail }}</p>
      </section>

      <p v-if="state.lastError && online" class="error" role="alert">{{ state.lastError }}</p>

      <details v-if="view.mission" class="mission" data-testid="mission">
        <summary>Deine geheime Mission</summary>
        <HoldReveal>{{ view.mission }}</HoldReveal>
      </details>
    </main>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { DeviceCredentials } from '../../net/storage'
import { useGameConnection } from '../../net/useGameConnection'
import FigureBadge from './FigureBadge.vue'
import HoldReveal from './HoldReveal.vue'
import PhoneInput from './PhoneInput.vue'
import PhoneDuel from './PhoneDuel.vue'
import { waitingStatus } from './phoneText'
import { getSoundOutput, PhoneSoundDirector, useSoundSettings } from '../../audio'

const props = defineProps<{ creds: DeviceCredentials }>()
const emit = defineEmits<{ leave: []; unauthorized: [] }>()

const { state, send } = useGameConnection({
  kind: 'controller',
  sessionId: props.creds.sessionId,
  deviceToken: props.creds.deviceToken,
})

const menuOpen = ref(false)
const online = computed(() => state.status === 'online')
const view = computed(() => state.player)
const status = computed(() => (view.value ? waitingStatus(view.value) : { title: '', detail: '' }))

watch(
  () => state.status,
  (s) => {
    if (s === 'unauthorized') emit('unauthorized')
  },
  { immediate: true },
)

// Quiet cues (CO-04): own turn, new input, own submission arrived – audible only after a tap.
const { settings: soundSettings, update: updateSound } = useSoundSettings('phone')
const sounds = new PhoneSoundDirector(getSoundOutput())
watch(view, (v) => {
  if (v) sounds.onView(v)
})
function toggleSound() {
  updateSound({ enabled: !soundSettings.value.enabled })
  if (soundSettings.value.enabled) getSoundOutput().play('phone.sent', 0.05)
}

async function submit(value: string): Promise<boolean> {
  const v = view.value
  if (!v?.input) return false
  const r = await send({ type: 'SubmitAnswer', taskId: v.input.taskId, seat: v.seat, value })
  return r.accepted
}
</script>

<style scoped>
.controller {
  display: grid;
  gap: 0.75rem;
  align-content: start;
}
.head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.25rem 0.75rem;
  border-bottom: 1px solid var(--panel-border);
}
.who {
  flex: 1;
  min-width: 0;
}
.name {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1.35rem;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.stats {
  margin: 0.15rem 0 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.1rem 0.9rem;
  font-size: 0.95rem;
  opacity: 0.9;
}
.stats > span {
  white-space: nowrap;
}
.stars {
  color: var(--gold-light);
  font-weight: 700;
}
.dot {
  flex: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #e0a526;
}
.dot.online {
  background: #43c46e;
  box-shadow: 0 0 6px #43c46e;
}
.dot.offline,
.dot.unauthorized {
  background: #e2434f;
}
.menu-btn {
  flex: none;
  width: var(--touch);
  height: var(--touch);
  border-radius: 50%;
  border: 1px solid var(--panel-border);
  background: transparent;
  font-size: 1.4rem;
  line-height: 1;
}
.menu {
  display: grid;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  border-radius: 0.9rem;
  background: var(--panel);
  border: 1px solid var(--panel-border);
}
.menu p {
  margin: 0;
  font-size: 0.95rem;
  opacity: 0.9;
}
.offline-banner {
  margin: 0;
  padding: 0.75rem 1rem;
  border-radius: 0.9rem;
  background: var(--bordeaux);
  border: 1px solid #c4242f;
  font-weight: 700;
  text-align: center;
}
.body {
  display: grid;
  gap: 1rem;
}
[data-status]:not([data-status='online']) .body {
  opacity: 0.75;
}
.kicker {
  margin: 0;
  color: var(--gold-light);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.85rem;
}
.pantomime {
  display: grid;
  gap: 0.6rem;
}
.pantomime h2,
.waiting h2 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1.6rem;
}
.hint {
  margin: 0;
  opacity: 0.85;
}
.waiting {
  display: grid;
  gap: 0.5rem;
  justify-items: center;
  text-align: center;
  padding: 2.5rem 1rem;
  border-radius: 1rem;
  background: radial-gradient(ellipse at 50% 0%, rgba(31, 90, 58, 0.55), rgba(12, 22, 48, 0.4));
  border: 1px solid var(--panel-border);
}
.snow {
  margin: 0;
  font-size: 2.4rem;
  color: var(--snow);
  opacity: 0.85;
  animation: drift 6s ease-in-out infinite;
}
@keyframes drift {
  50% {
    transform: translateY(6px) rotate(20deg);
  }
}
.detail {
  margin: 0;
  font-size: 1.1rem;
  line-height: 1.4;
  opacity: 0.9;
}
.mission {
  border-radius: 0.9rem;
  background: var(--panel);
  border: 1px solid var(--panel-border);
  padding: 0 1rem;
}
.mission summary {
  min-height: var(--touch);
  display: flex;
  align-items: center;
  font-weight: 700;
  color: var(--gold-light);
  cursor: pointer;
}
.mission[open] {
  padding-bottom: 1rem;
}
.secondary {
  min-height: var(--touch);
  border-radius: 0.9rem;
  border: 1px solid var(--panel-border);
  background: transparent;
  font-size: 1.05rem;
  font-weight: 600;
}
.error {
  margin: 0;
  padding: 0.75rem 1rem;
  border-radius: 0.9rem;
  background: rgba(122, 31, 43, 0.85);
  border: 1px solid #c4242f;
}
</style>
