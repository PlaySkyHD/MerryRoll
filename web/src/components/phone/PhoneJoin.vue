<template>
  <section class="join">
    <header class="brand">
      <p class="star" aria-hidden="true">★</p>
      <h1>Markforts Weihnachtswelt</h1>
      <p class="sub">Dein Handy als geheimer Notizzettel</p>
    </header>

    <p v-if="notice" class="notice" role="status" data-testid="join-notice">{{ notice }}</p>

    <form v-if="!seats" class="panel" @submit.prevent="loadSeats" data-testid="join-code-form">
      <label for="code">Spiel-Code</label>
      <input
        id="code"
        v-model="code"
        class="code"
        maxlength="6"
        autocomplete="off"
        autocapitalize="characters"
        autocorrect="off"
        spellcheck="false"
        inputmode="text"
        placeholder="ABC123"
        data-testid="join-code"
        @input="code = normalizeCode(code)"
      />
      <p class="hint">Der Code steht am iPad unter „Handys verbinden“.</p>
      <button class="primary" type="submit" :disabled="code.length !== 6 || loading" data-testid="join-code-submit">
        {{ loading ? 'Suche Spiel …' : 'Weiter' }}
      </button>
    </form>

    <div v-else class="panel" data-testid="seat-list">
      <h2>Wer bist du?</h2>
      <p v-if="seats.length === 0" class="hint">
        Die Spielleitung hat noch keine Namen eingetragen. Bitte kurz warten und dann neu laden.
      </p>
      <ul class="seats">
        <li v-for="s in seats" :key="s.seat">
          <button
            type="button"
            class="seat"
            :class="{ taken: s.taken }"
            :disabled="loading"
            :data-testid="`seat-${s.seat}`"
            @click="claim(s.seat)"
          >
            <FigureBadge :figure="s.figure" :size="40" />
            <span class="name">{{ s.name }}</span>
            <span v-if="s.taken" class="tag">belegt</span>
          </button>
        </li>
      </ul>
      <div class="row">
        <button type="button" class="secondary" :disabled="loading" @click="loadSeats">Neu laden</button>
        <button type="button" class="secondary" :disabled="loading" @click="seats = null">Anderer Code</button>
      </div>
    </div>

    <p v-if="error" class="error" role="alert" data-testid="join-error">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, ApiError, type JoinSeats } from '../../net/api'
import { credentials, type DeviceCredentials } from '../../net/storage'
import FigureBadge from './FigureBadge.vue'
import { normalizeCode } from './phoneText'

const props = defineProps<{ initialCode: string; notice: string | null }>()
const emit = defineEmits<{ joined: [c: DeviceCredentials] }>()

const SEAT_TAKEN =
  'Dieser Platz ist schon mit einem Handy verbunden. Die Spielleitung kann ihn am iPad unter „Handys verbinden“ freigeben.'

const code = ref(normalizeCode(props.initialCode))
const seats = ref<JoinSeats['seats'] | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

function message(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'SeatTaken') return SEAT_TAKEN
    if (e.status === 404 || e.code === 'NotFound') return 'Diesen Code gibt es nicht. Bitte am iPad nachsehen.'
    return e.message
  }
  return 'Etwas ist schiefgelaufen. Bitte nochmal versuchen.'
}

async function loadSeats() {
  if (code.value.length !== 6) return
  loading.value = true
  error.value = null
  try {
    seats.value = (await api.joinSeats(code.value)).seats
  } catch (e) {
    error.value = message(e)
  } finally {
    loading.value = false
  }
}

async function claim(seat: number) {
  loading.value = true
  error.value = null
  try {
    const r = await api.join(code.value, seat)
    const c: DeviceCredentials = { sessionId: r.sessionId, deviceToken: r.deviceToken, seat: r.seat, joinCode: code.value }
    credentials.setDevice(c)
    emit('joined', c)
  } catch (e) {
    error.value = message(e)
    if (e instanceof ApiError && e.code === 'SeatTaken') void refreshQuietly()
  } finally {
    loading.value = false
  }
}

async function refreshQuietly() {
  try {
    seats.value = (await api.joinSeats(code.value)).seats
  } catch {
    /* keep the old list */
  }
}

onMounted(() => {
  if (code.value.length === 6) void loadSeats()
})
</script>

<style scoped>
.join {
  display: grid;
  gap: 1rem;
  align-content: start;
}
.brand {
  text-align: center;
  padding-top: 0.5rem;
}
.star {
  margin: 0;
  color: var(--gold);
  font-size: 2rem;
  line-height: 1;
}
h1 {
  margin: 0.25rem 0 0;
  font-family: var(--font-display);
  color: var(--gold-light);
  font-size: 1.6rem;
}
.sub {
  margin: 0.25rem 0 0;
  opacity: 0.8;
}
h2 {
  margin: 0 0 0.25rem;
  font-family: var(--font-display);
  font-size: 1.35rem;
}
.panel {
  display: grid;
  gap: 0.75rem;
  padding: 1rem;
  border-radius: 1rem;
  background: var(--panel);
  border: 1px solid var(--panel-border);
}
label {
  font-weight: 600;
}
.code {
  min-height: 64px;
  width: 100%;
  border-radius: 0.75rem;
  border: 2px solid var(--panel-border);
  background: #0a1328;
  color: var(--snow);
  font-size: 2rem;
  letter-spacing: 0.35em;
  text-align: center;
  font-family: ui-monospace, Menlo, monospace;
  text-transform: uppercase;
}
.code:focus {
  border-color: var(--gold);
  outline: none;
}
.hint {
  margin: 0;
  opacity: 0.8;
  font-size: 0.95rem;
}
.seats {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.5rem;
}
.seat {
  width: 100%;
  min-height: 60px;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  border-radius: 0.75rem;
  border: 1px solid var(--panel-border);
  background: #182a55;
  font-size: 1.2rem;
  text-align: left;
}
.seat.taken {
  opacity: 0.65;
}
.name {
  flex: 1;
  font-weight: 600;
}
.tag {
  font-size: 0.85rem;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.15);
}
.row {
  display: flex;
  gap: 0.5rem;
}
.row > * {
  flex: 1;
}
.primary,
.secondary {
  min-height: 56px;
  border-radius: 0.75rem;
  font-weight: 700;
  font-size: 1.1rem;
}
.primary {
  border: none;
  background: var(--red);
  color: #fff;
}
.primary:disabled {
  opacity: 0.5;
}
.secondary {
  min-height: var(--touch);
  font-size: 1rem;
  font-weight: 600;
  border: 1px solid var(--panel-border);
  background: transparent;
}
.notice {
  margin: 0;
  padding: 0.75rem 1rem;
  border-radius: 0.75rem;
  background: rgba(31, 90, 58, 0.6);
  border: 1px solid #3f8f63;
}
.error {
  margin: 0;
  padding: 0.75rem 1rem;
  border-radius: 0.75rem;
  background: rgba(122, 31, 43, 0.85);
  border: 1px solid #c4242f;
  line-height: 1.35;
}
</style>
