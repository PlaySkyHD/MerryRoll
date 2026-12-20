<template>
  <section class="input" data-testid="phone-input">
    <p class="kicker">{{ inputTitle(input.format) }}</p>
    <h2 v-if="input.question" class="question">{{ input.question }}</h2>

    <div v-if="submitted && !editing" class="done" data-testid="submitted">
      <p class="check">Abgegeben ✓ – du kannst bis zur Auflösung noch ändern</p>
      <p class="mine">
        <span class="label">{{ mineLabel }}</span>
        <strong data-testid="my-value">{{ submittedText }}</strong>
      </p>
      <button type="button" class="secondary" :disabled="disabled" data-testid="change" @click="startEdit">Ändern</button>
    </div>

    <form v-else class="form" @submit.prevent="submit">
      <template v-if="input.inputKind === 'Number'">
        <label for="estimate" class="sr">Deine Schätzung</label>
        <input
          id="estimate"
          v-model="draft"
          class="number"
          inputmode="numeric"
          enterkeyhint="done"
          autocomplete="off"
          placeholder="Deine Zahl"
          :disabled="disabled"
          data-testid="estimate"
        />
        <p v-if="draft.trim() && !normalized" class="warn">Bitte eine ganze Zahl eingeben (z. B. 1.440).</p>
      </template>

      <div v-else class="choices" role="radiogroup" :aria-label="input.inputKind === 'Seat' ? 'Person wählen' : 'Antwort wählen'">
        <button
          v-for="(label, i) in choiceLabels"
          :key="i"
          type="button"
          role="radio"
          class="choice"
          :class="{ selected: draft === String(i) }"
          :aria-checked="draft === String(i)"
          :disabled="disabled"
          :data-testid="`choice-${i}`"
          @click="draft = String(i)"
        >
          {{ label }}
        </button>
      </div>

      <button class="primary" type="submit" :disabled="disabled || !normalized" data-testid="submit">Abgeben</button>
      <button v-if="submitted" type="button" class="secondary" :disabled="disabled" @click="editing = false">
        Abbrechen
      </button>
    </form>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PlayerInputRequest, PlayerView } from '../../types/views'
import { describeSubmission, inputTitle, normalizeEstimate } from './phoneText'

const props = defineProps<{
  input: PlayerInputRequest
  mySubmission: PlayerView['mySubmission']
  seatNames: string[]
  disabled: boolean
  /** Sends the answer; resolves true if the server accepted it. */
  send: (value: string) => Promise<boolean>
}>()

const draft = ref('')
const editing = ref(false)

const submitted = computed(() =>
  props.mySubmission && props.mySubmission.taskId === props.input.taskId ? props.mySubmission.value : null,
)
const submittedText = computed(() =>
  submitted.value === null ? '' : describeSubmission(props.input.inputKind, submitted.value, props.seatNames, props.input.options),
)
const mineLabel = computed(() =>
  props.input.inputKind === 'Number' ? 'Dein Tipp:' : props.input.inputKind === 'Seat' ? 'Deine Stimme:' : 'Deine Antwort:',
)
const choiceLabels = computed(() => (props.input.inputKind === 'Seat' ? props.seatNames : (props.input.options ?? [])))

const normalized = computed(() => {
  if (props.input.inputKind === 'Number') return normalizeEstimate(draft.value)
  const i = Number(draft.value)
  return draft.value !== '' && Number.isInteger(i) && i >= 0 && i < choiceLabels.value.length ? draft.value : null
})

function startEdit() {
  draft.value = submitted.value ?? ''
  editing.value = true
}

async function submit() {
  if (!normalized.value || props.disabled) return
  if (await props.send(normalized.value)) editing.value = false
}

// A new task starts with an empty draft.
watch(
  () => props.input.taskId,
  () => {
    draft.value = ''
    editing.value = false
  },
)
</script>

<style scoped>
.input {
  display: grid;
  gap: 0.9rem;
}
.kicker {
  margin: 0;
  color: var(--gold-light);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.85rem;
}
.question {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1.35rem;
  line-height: 1.3;
}
.form,
.done {
  display: grid;
  gap: 0.75rem;
}
.number {
  width: 100%;
  min-height: 72px;
  border-radius: 0.9rem;
  border: 2px solid var(--panel-border);
  background: #0a1328;
  color: var(--snow);
  font-size: 2.2rem;
  font-weight: 700;
  text-align: center;
}
.number:focus {
  outline: none;
  border-color: var(--gold);
}
.warn {
  margin: 0;
  color: #ffc9a8;
}
.choices {
  display: grid;
  gap: 0.5rem;
}
.choice {
  min-height: 56px;
  padding: 0.5rem 1rem;
  border-radius: 0.9rem;
  border: 2px solid var(--panel-border);
  background: #182a55;
  font-size: 1.2rem;
  font-weight: 600;
  text-align: left;
}
.choice.selected {
  border-color: var(--gold);
  background: var(--fir);
  box-shadow: 0 0 0 2px var(--gold) inset;
}
.choice.selected::after {
  content: ' ✓';
  color: var(--gold-light);
}
.primary {
  min-height: 60px;
  border: none;
  border-radius: 0.9rem;
  background: var(--red);
  color: #fff;
  font-size: 1.25rem;
  font-weight: 700;
}
.primary:disabled,
.choice:disabled,
.secondary:disabled {
  opacity: 0.5;
}
.secondary {
  min-height: var(--touch);
  border-radius: 0.9rem;
  border: 1px solid var(--panel-border);
  background: transparent;
  font-size: 1.05rem;
  font-weight: 600;
}
.check {
  margin: 0;
  padding: 0.75rem 1rem;
  border-radius: 0.9rem;
  background: rgba(31, 90, 58, 0.75);
  border: 1px solid #3f8f63;
  font-weight: 600;
  line-height: 1.35;
}
.mine {
  margin: 0;
  display: grid;
  gap: 0.2rem;
  text-align: center;
}
.mine strong {
  font-size: 2rem;
  color: var(--gold-light);
  overflow-wrap: anywhere;
}
.label {
  opacity: 0.8;
}
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
</style>
