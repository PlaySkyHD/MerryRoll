<template>
  <main class="start">
    <h1>Markforts Weihnachtswelt</h1>
    <p class="lead">Das Familienspiel für Heiligabend</p>

    <div v-if="fasterUrl" class="faster" role="note" data-testid="faster-address">
      <p>Hier läuft das Brett langsamer. Bitte das Spiel über die schnelle Adresse starten.</p>
      <a class="t-btn" :href="fasterUrl">Zur schnellen Adresse</a>
    </div>

    <div class="buttons">
      <button v-if="canContinue" type="button" class="t-btn primary big" :disabled="working" @click="resume">
        Fortsetzen
      </button>
      <button type="button" class="t-btn big" :class="{ primary: !canContinue }" :disabled="working" @click="newGame(false)">
        Neues Spiel
      </button>
      <button type="button" class="t-btn big" :disabled="working" @click="trial">Proberunde</button>
      <RouterLink to="/hilfe" class="t-btn big help-link" data-testid="help-link">So geht’s</RouterLink>
      <RouterLink to="/ueben" class="practice-link" data-testid="practice-link">Duelle üben</RouterLink>
    </div>

    <p v-if="loading" class="note" role="status">Spielstand wird geprüft …</p>
    <p v-else-if="foreignGame" class="note" role="note">
      Es läuft ein Spiel, das auf einem anderen Gerät gestartet wurde. Nur das iPad, auf dem es begonnen hat, kann es
      fortsetzen.
    </p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p class="hint">Die Proberunde ist eine kurze Etappe zum Ausprobieren und ändert den echten Spielstand nicht.</p>

    <ConfirmDialog
      v-if="confirmReplace"
      title="Neues Spiel?"
      text="Es läuft schon ein Spiel. Wirklich ein neues Spiel beginnen? Das alte bleibt gespeichert."
      confirm-label="Ja, neues Spiel"
      :disabled="working"
      @confirm="newGame(true)"
      @cancel="confirmReplace = false"
    />
  </main>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { api, ApiError, type CreatedSession } from '../net/api'
import { findFasterAddress } from '../net/secureAddress'
import { credentials } from '../net/storage'
import ConfirmDialog from '../components/table/ConfirmDialog.vue'
import { startOptions } from '../components/table/logic'
import '../components/table/table.css'
import type { SessionKind } from '../types/views'

const router = useRouter()
const route = useRoute()

const loading = ref(true)
const working = ref(false)
const canContinue = ref(false)
const foreignGame = ref(false)
const confirmReplace = ref(false)
const error = ref<string | null>(null)
const fasterUrl = ref<string | null>(null)

async function refresh() {
  loading.value = true
  try {
    const main = await api.getMain()
    const o = startOptions(main, credentials.getHost('Main'))
    canContinue.value = o.canContinue
    foreignGame.value = o.foreignGame
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Der Spielserver antwortet nicht.'
  } finally {
    loading.value = false
  }
}
onMounted(async () => {
  await refresh()
  fasterUrl.value = await findFasterAddress(canContinue.value)
})

/** Pass test/debug switches (?fallback, ?debug, ?instant) through to the board. */
function boardQuery(kind: SessionKind) {
  const q: Record<string, string> = { kind }
  for (const k of ['fallback', 'debug', 'instant']) {
    const v = route.query[k]
    if (typeof v === 'string') q[k] = v
  }
  return q
}

function open(kind: SessionKind) {
  return router.push({ path: '/board', query: boardQuery(kind) })
}

function store(c: CreatedSession) {
  credentials.setHost({ sessionId: c.sessionId, hostToken: c.hostToken, joinCode: c.joinCode, kind: c.kind })
}

async function newGame(replaceExisting: boolean) {
  working.value = true
  error.value = null
  try {
    const created = await api.newGame(replaceExisting)
    store(created)
    confirmReplace.value = false
    await open('Main')
  } catch (e) {
    if (e instanceof ApiError && e.status === 409 && e.code === 'ActiveGameExists') confirmReplace.value = true
    else error.value = e instanceof Error ? e.message : 'Unbekannter Fehler.'
  } finally {
    working.value = false
  }
}

async function trial() {
  working.value = true
  error.value = null
  try {
    store(await api.newTrial())
    await open('Trial')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Unbekannter Fehler.'
  } finally {
    working.value = false
  }
}

function resume() {
  void open('Main')
}
</script>

<style scoped>
.start {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  text-align: center;
  padding: calc(1rem + var(--safe-top)) calc(1rem + var(--safe-right)) calc(1rem + var(--safe-bottom))
    calc(1rem + var(--safe-left));
  background: radial-gradient(ellipse at 50% 30%, #23366a, var(--night));
}
h1 {
  font-family: var(--font-display);
  color: var(--gold-light);
  font-size: clamp(2rem, 5vw, 3.4rem);
  margin: 0;
}
.lead {
  margin: 0 0 1rem;
  font-size: 1.25rem;
  opacity: 0.85;
}
.buttons {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  width: min(380px, 100%);
}
.faster {
  display: flex;
  align-items: center;
  gap: 1rem;
  max-width: 44rem;
  padding: 0.8rem 1rem;
  border: 1px solid var(--gold-light);
  border-radius: 14px;
  background: rgba(0, 0, 0, 0.25);
  text-align: left;
}
.faster p {
  margin: 0;
  font-size: 1.1rem;
  line-height: 1.4;
}
.faster .t-btn {
  flex: none;
  text-decoration: none;
}
.help-link {
  display: flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
}
.practice-link {
  color: var(--gold-light);
  font-size: 1.1rem;
  padding: 0.4rem;
}
.big {
  min-height: 64px;
  font-size: 1.35rem;
  width: 100%;
}
.note,
.hint,
.error {
  max-width: 40rem;
  margin: 0;
  font-size: 1.05rem;
  line-height: 1.4;
}
.hint {
  opacity: 0.7;
  font-size: 0.95rem;
}
.error {
  color: #ffb4b4;
}
</style>
