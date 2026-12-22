<template>
  <section v-if="mg" class="t-panel enter input" :class="{ wide: !!mg.duel }" aria-labelledby="input-title">
    <div class="head">
      <p class="t-kicker">{{ kicker }}</p>
      <p v-if="mg.doubled" class="t-badge gold">Doppelte Sterne</p>
    </div>

    <!-- Pantomime -->
    <template v-if="mg.format === 'Pantomime'">
      <PantomimeInput :view="view" :disabled="disabled" :act="act" @secret="emit('secret', $event)" />
    </template>

    <!-- Duels: tips, rounds, iPad fallbacks (TU-11 … TU-15) -->
    <DuelPanel v-else-if="duelMg" :view="view" :mg="duelMg" :disabled="disabled" :act="act" :submit="submit ?? act" />

    <template v-else>
      <div class="t-panel-body">
        <h2 id="input-title" class="t-title">{{ FORMAT_INFO[mg.format].title }}</h2>
        <p v-if="mg.question" class="t-text question">{{ mg.question }}</p>
        <ol v-if="mg.options" class="options">
          <li v-for="(o, i) in mg.options" :key="i"><span class="letter">{{ LETTERS[i] }}</span> {{ o }}</li>
        </ol>

        <!-- Paper votes for would-rather -->
        <template v-if="paperMode">
          <p class="t-muted">
            {{ mg.paperVotes ? 'Stimmen auf Papier sind eingetragen. Jetzt die Gewinner antippen (alle, die mit der Mehrheit gestimmt haben).' : 'Stimmen je Person eintragen, dann speichern.' }}
          </p>
          <ul class="t-list">
            <li v-for="p in view.players" :key="p.seat" class="t-row">
              <FigureToken :figure="p.figure" :name="p.name" />
              <span class="t-grow">{{ p.name }}</span>
              <template v-if="!mg.paperVotes">
                <button type="button" class="t-btn small step" :aria-label="`Eine Stimme weniger für ${p.name}`" :disabled="(totals[p.seat] ?? 0) <= 0" @click="bump(p.seat, -1)">−</button>
                <span class="votes" aria-live="polite">{{ totals[p.seat] ?? 0 }} <small>Stimmen</small></span>
                <button type="button" class="t-btn small step" :aria-label="`Eine Stimme mehr für ${p.name}`" @click="bump(p.seat, 1)">+</button>
              </template>
              <template v-else>
                <span v-if="paperLocal" class="votes">{{ totals[p.seat] ?? 0 }} <small>Stimmen</small></span>
                <button
                  type="button"
                  class="t-btn small"
                  :aria-pressed="winners.includes(p.seat)"
                  :aria-label="`${p.name} gewinnt`"
                  @click="toggleWinner(p.seat)"
                >
                  {{ winners.includes(p.seat) ? 'Gewinnt ★' : 'Gewinner?' }}
                </button>
              </template>
            </li>
          </ul>
        </template>

        <!-- Submission status per person -->
        <ul v-else class="t-list" aria-label="Abgaben">
          <li v-for="p in view.players" :key="p.seat" class="t-row">
            <FigureToken :figure="p.figure" :name="p.name" />
            <span class="t-grow">{{ p.name }}</span>
            <span v-if="mg.submitted[p.seat]" class="t-badge ok">abgegeben ✓</span>
            <span v-else class="t-badge">wartet</span>
            <button type="button" class="t-btn small" :disabled="disabled" @click="openEntry(p.seat)">
              Für {{ p.name }} eintragen
            </button>
          </li>
        </ul>
      </div>

      <div class="t-actions">
        <template v-if="mg.format === 'WouldRather' && !paperMode">
          <button type="button" class="t-btn ghost" :disabled="disabled" @click="startPaper">Stimmen auf Papier</button>
        </template>
        <template v-if="paperMode && !mg.paperVotes">
          <button type="button" class="t-btn ghost" @click="paperLocal = false">Zurück</button>
          <span class="t-spacer"></span>
          <button type="button" class="t-btn primary" :disabled="disabled" @click="saveTotals">Stimmen speichern</button>
        </template>
        <template v-else>
          <span class="t-spacer"></span>
          <!-- Paper votes replace the per-person submissions, so their count would only confuse. -->
          <span v-if="!paperMode" class="count" aria-live="polite">{{ submittedCount }} von {{ view.players.length }} abgegeben</span>
          <span v-else class="count" aria-live="polite">{{ winnersChosenText(winners.length) }}</span>
          <button type="button" class="t-btn primary" :disabled="disabled" @click="closeInput">Auflösen</button>
        </template>
      </div>
    </template>

    <!-- Paper entry for one person -->
    <Teleport to="body">
    <div v-if="entrySeat !== null" class="t-modal-backdrop" @keydown.esc="entrySeat = null">
      <section class="t-panel compact enter entry" role="dialog" aria-modal="true" aria-labelledby="entry-title">
        <h2 id="entry-title" class="t-title">Für {{ nameOf(view, entrySeat) }} eintragen</h2>
        <p v-if="mg.question" class="t-muted">{{ mg.question }}</p>

        <template v-if="mg.format === 'Estimate'">
          <output class="display" aria-live="polite" :aria-label="`Eingabe ${entryValue || 'leer'}`">{{
            entryValue ? groupDigits(entryValue) : '–'
          }}</output>
          <div class="keypad" role="group" aria-label="Zahlenfeld">
            <button v-for="k in KEYS" :key="k.key" type="button" class="t-btn key" :aria-label="k.label" @click="press(k.key)">
              {{ k.text }}
            </button>
          </div>
        </template>

        <div v-else class="t-chooser" role="group" :aria-label="mg.format === 'WouldRather' ? 'Person wählen' : 'Antwort wählen'">
          <template v-if="mg.format === 'WouldRather'">
            <button
              v-for="p in view.players"
              :key="p.seat"
              type="button"
              class="t-btn"
              :aria-pressed="entryValue === String(p.seat)"
              @click="entryValue = String(p.seat)"
            >
              <FigureToken :figure="p.figure" :name="p.name" />{{ p.name }}
            </button>
          </template>
          <template v-else>
            <button
              v-for="(o, i) in mg.options ?? []"
              :key="i"
              type="button"
              class="t-btn"
              :aria-pressed="entryValue === String(i)"
              @click="entryValue = String(i)"
            >
              <span class="letter">{{ LETTERS[i] }}</span>{{ o }}
            </button>
          </template>
        </div>

        <div class="t-actions">
          <button type="button" class="t-btn" @click="entrySeat = null">Abbrechen</button>
          <button
            type="button"
            class="t-btn primary"
            :disabled="disabled || entryValue === '' || entryValue === '-'"
            @click="submitEntry"
          >
            Speichern
          </button>
        </div>
      </section>
    </div>
    </Teleport>

    <ConfirmDialog
      v-if="confirmClose && question"
      :title="question.title"
      :text="question.text"
      confirm-label="Trotzdem auflösen"
      :disabled="disabled"
      @confirm="doClose"
      @cancel="confirmClose = false"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { GameCommand } from '../../net/commands'
import type { BoardView, DuelBlock, MinigameBlock } from '../../types/views'
import ConfirmDialog from './ConfirmDialog.vue'
import DuelPanel from './DuelPanel.vue'
import FigureToken from './FigureToken.vue'
import PantomimeInput from './PantomimeInput.vue'
import { FORMAT_INFO, closeQuestion, groupDigits, keypad, nameOf, winnersChosenText } from './logic'
import { loadPaperDraft, paperKey, savePaperDraft } from './paperVotes'

const props = defineProps<{
  view: BoardView
  disabled: boolean
  act: (cmd: GameCommand) => Promise<boolean>
  /** Sends without the busy gate (duel inputs that may arrive at the same moment). */
  submit?: (cmd: GameCommand) => Promise<boolean>
}>()
const emit = defineEmits<{ secret: [seat: number] }>()

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
const KEYS = [
  ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => ({ key: d, text: d, label: d })),
  { key: '-', text: '±', label: 'Vorzeichen' },
  { key: '0', text: '0', label: '0' },
  { key: 'back', text: '⌫', label: 'Löschen' },
]

const mg = computed(() => props.view.minigame)
const duelMg = computed(() => (mg.value?.duel ? (mg.value as MinigameBlock & { duel: DuelBlock }) : null))
const kicker = computed(() =>
  mg.value?.format === 'FinalQuiz'
    ? `Abschlussquiz · Frage ${mg.value.number}`
    : `Minispiel ${mg.value?.number} · ${mg.value?.duel ? 'Duell' : 'Eingabe'}`,
)
const submittedCount = computed(() => mg.value?.submitted.filter(Boolean).length ?? 0)

// --- paper entry for one seat ---
const entrySeat = ref<number | null>(null)
const entryValue = ref('')
function openEntry(seat: number) {
  entrySeat.value = seat
  entryValue.value = ''
}
function press(key: string) {
  entryValue.value = keypad(entryValue.value, key)
}
async function submitEntry() {
  const m = mg.value
  if (!m || entrySeat.value === null) return
  const ok = await props.act({ type: 'SubmitAnswer', taskId: m.taskId, seat: entrySeat.value, value: entryValue.value })
  if (ok) entrySeat.value = null
}

// --- paper votes (would rather) ---
// Kept outside the component: the panel unmounts during the reveal, „Zurück zur Eingabe“ must not lose them.
const draftKey = computed(() => paperKey(props.view.sessionId, mg.value?.taskId ?? ''))
const stored = loadPaperDraft(draftKey.value)
const paperLocal = ref(stored.open)
const paperMode = computed(() => mg.value?.format === 'WouldRather' && (paperLocal.value || mg.value.paperVotes))
const totals = ref<Record<number, number>>(stored.totals)
const winners = ref<number[]>(stored.winners)
watch([paperLocal, totals, winners], () =>
  savePaperDraft(draftKey.value, { open: paperLocal.value, totals: totals.value, winners: winners.value }),
)
function startPaper() {
  paperLocal.value = true
}
function bump(seat: number, d: number) {
  totals.value = { ...totals.value, [seat]: Math.max(0, (totals.value[seat] ?? 0) + d) }
}
function toggleWinner(seat: number) {
  winners.value = winners.value.includes(seat) ? winners.value.filter((s) => s !== seat) : [...winners.value, seat]
}
async function saveTotals() {
  const m = mg.value
  if (!m) return
  const all: Record<number, number> = {}
  for (const p of props.view.players) all[p.seat] = totals.value[p.seat] ?? 0
  await props.act({ type: 'SetVoteTotals', taskId: m.taskId, totals: all })
}

watch(
  () => mg.value?.taskId,
  () => {
    const d = loadPaperDraft(draftKey.value)
    paperLocal.value = d.open
    totals.value = d.totals
    winners.value = d.winners
    entrySeat.value = null
  },
)

// --- close ---
const confirmClose = ref(false)
const question = computed(() =>
  closeQuestion({
    paperVotes: mg.value?.paperVotes ?? false,
    winners: winners.value.length,
    submitted: submittedCount.value,
    players: props.view.players.length,
  }),
)
// Nothing left to ask (the last answer arrived meanwhile): the dialog must not pop up again later.
watch(question, (q) => {
  if (!q) confirmClose.value = false
})
function closeInput() {
  if (question.value) confirmClose.value = true
  else void doClose()
}
async function doClose() {
  const m = mg.value
  if (!m) return
  confirmClose.value = false
  await props.act({
    type: 'CloseInput',
    taskId: m.taskId,
    manualWinners: m.paperVotes ? [...winners.value].sort((a, b) => a - b) : null,
  })
}
</script>

<style scoped>
.head {
  display: flex;
  gap: 0.6rem;
  align-items: center;
}
.head .t-badge {
  margin: 0;
}
.question {
  font-family: var(--font-display);
  font-size: 1.4rem;
}
.options {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.3rem 1rem;
  font-size: 1.15rem;
}
.letter {
  display: inline-grid;
  place-items: center;
  width: 1.8rem;
  height: 1.8rem;
  margin-right: 0.4rem;
  border-radius: 50%;
  background: var(--gold);
  color: #1b1405;
  font-weight: 700;
  flex: none;
}
.t-row .t-btn {
  flex: none;
}
.step {
  width: 48px;
  padding: 0;
  font-size: 1.4rem;
}
.votes {
  min-width: 5.5rem;
  text-align: center;
  font-size: 1.2rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.votes small {
  font-weight: 400;
  font-size: 0.8rem;
  opacity: 0.8;
}
.count {
  opacity: 0.85;
}
.entry {
  --t-panel-w: 600px;
}
.display {
  display: block;
  min-height: 64px;
  padding: 0.6rem 1rem;
  border-radius: 12px;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(255, 255, 255, 0.25);
  font-size: 2.2rem;
  font-weight: 700;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.keypad {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.4rem;
}
.key {
  min-height: 56px;
  border-radius: 14px;
  font-size: 1.5rem;
}
</style>
