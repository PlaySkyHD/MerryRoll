<template>
  <!-- TU-39: the game explained in simple sentences, optionally read aloud by the device. No server, no game state. -->
  <main class="help" data-testid="help">
    <header>
      <h1>So geht’s</h1>
      <p class="lead">Das Spiel einfach erklärt{{ narrator ? '. Lest selbst oder hört zu.' : '.' }}</p>
    </header>

    <section
      v-for="(s, i) in sections"
      :key="s.title"
      class="card"
      :class="{ active: active && index >= s.first && index < s.first + s.lines.length }"
      :aria-labelledby="`help-${i}`"
    >
      <div class="head">
        <span class="nr" aria-hidden="true">{{ i + 1 }}</span>
        <h2 :id="`help-${i}`">{{ s.title }}</h2>
        <button v-if="narrator" type="button" class="listen" :aria-label="`„${s.title}“ vorlesen`" @click="narrator.play(s.first)">
          <LineIcon name="soundOn" />
        </button>
      </div>
      <p v-for="(l, j) in s.lines" :key="j" :ref="(el) => setLine(s.first + j, el)" class="line" :class="{ now: active && index === s.first + j }">
        <span v-if="l.field" class="tag" :style="{ background: FIELD_META[l.field].color }">{{ FIELD_META[l.field].label }}</span>
        <span v-else-if="l.label" class="tag plain">{{ l.label }}</span>
        {{ l.text }}
      </p>
    </section>

    <footer>
      <p v-if="status === 'failed'" class="failed" role="alert">Vorlesen klappt auf diesem Gerät gerade nicht. Lest den Text bitte selbst.</p>
      <div class="bar">
        <RouterLink to="/" class="t-btn">Zurück</RouterLink>
        <template v-if="narrator">
          <button v-if="status === 'paused'" type="button" class="t-btn" @click="narrator.play(0)">Von vorn</button>
          <button type="button" class="t-btn primary" data-testid="help-read" @click="toggle">{{ LABEL[status] }}</button>
        </template>
      </div>
    </footer>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type ComponentPublicInstance } from 'vue'
import { RouterLink } from 'vue-router'
import LineIcon from '../components/duel/LineIcon.vue'
import '../components/table/table.css'
import { FIELD_META } from '../board/fields'
import { HELP } from '../help/content'
import { createNarrator, type Narrator, type NarratorState, type SpeechLike, type UtteranceLike } from '../help/narrator'

/** Sections with the number of their first sentence. */
const sections = HELP.map((s, i) => ({ ...s, first: HELP.slice(0, i).reduce((n, x) => n + x.lines.length, 0) }))
const LABEL: Record<NarratorState['status'], string> = { idle: 'Vorlesen', playing: 'Anhalten', paused: 'Weiterlesen', failed: 'Nochmal versuchen' }

const status = ref<NarratorState['status']>('idle')
const index = ref(0)
const active = computed(() => status.value === 'playing' || status.value === 'paused')

const lines: (HTMLElement | null)[] = []
function setLine(i: number, el: Element | ComponentPublicInstance | null) {
  lines[i] = el as HTMLElement | null
}

const narrator: Narrator | null =
  'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
    ? createNarrator(
        HELP.flatMap((s) => s.lines.map((l) => l.text)),
        window.speechSynthesis as unknown as SpeechLike,
        (text) => new SpeechSynthesisUtterance(text) as unknown as UtteranceLike,
        (s) => {
          status.value = s.status
          index.value = s.index
          if (s.status === 'playing') lines[s.index]?.scrollIntoView({ block: 'center', behavior: 'smooth' })
        },
      )
    : null

function toggle() {
  if (status.value === 'playing') narrator?.pause()
  else if (status.value === 'paused') narrator?.resume()
  else narrator?.play(0)
}

// A locked phone or another tab silences the voice: wait at the same sentence.
function onVisibility() {
  if (document.hidden) narrator?.pause()
}
const stop = () => narrator?.stop()
onMounted(() => {
  // Browsers load their voices on the first request.
  if (narrator) window.speechSynthesis.getVoices()
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pagehide', stop)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('pagehide', stop)
  stop()
})
</script>

<style scoped>
.help {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  padding: calc(1.5rem + var(--safe-top)) calc(1rem + var(--safe-right)) 0 calc(1rem + var(--safe-left));
  background: radial-gradient(ellipse at 50% 20%, #23366a, var(--night)) fixed;
}
header {
  text-align: center;
}
h1 {
  margin: 0;
  font-family: var(--font-display);
  color: var(--gold-light);
  font-size: clamp(2rem, 6vw, 3rem);
}
.lead {
  margin: 0.3rem 0 0;
  font-size: 1.15rem;
  opacity: 0.85;
}
.card {
  width: min(100%, 46rem);
  padding: 1rem 1.2rem 1.1rem;
  border-radius: 22px;
  border: 1.5px solid var(--panel-border);
  background: linear-gradient(170deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.04));
  transition: border-color 0.3s;
}
.card.active {
  border-color: var(--gold-light);
}
.head {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  margin-bottom: 0.4rem;
}
.nr {
  flex: none;
  display: grid;
  place-items: center;
  width: 2.2rem;
  height: 2.2rem;
  border-radius: 50%;
  background: var(--gold);
  color: #2a1a05;
  font-weight: 800;
}
h2 {
  flex: 1;
  margin: 0;
  font-family: var(--font-display);
  color: var(--gold-light);
  font-size: 1.5rem;
}
.listen {
  flex: none;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.1);
  color: var(--snow);
  cursor: pointer;
}
.listen svg {
  width: 24px;
  height: 24px;
}
.line {
  margin: 0 -0.5rem;
  padding: 0.3rem 0.5rem;
  border-radius: 10px;
  font-size: 1.2rem;
  line-height: 1.45;
  transition: background 0.3s;
}
.line.now {
  background: rgba(245, 205, 110, 0.24);
}
.tag {
  display: inline-block;
  margin-right: 0.35rem;
  padding: 0 0.6rem;
  border-radius: 999px;
  color: #fff;
  font-size: 0.9rem;
  font-weight: 700;
}
.tag.plain {
  background: rgba(255, 255, 255, 0.16);
}
footer {
  position: sticky;
  bottom: 0;
  width: 100%;
  margin-top: auto;
  padding: 0.8rem 0 calc(0.8rem + var(--safe-bottom));
  background: linear-gradient(transparent, var(--night) 35%);
}
.bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.7rem;
}
.bar .t-btn {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
}
.failed {
  margin: 0 0 0.6rem;
  text-align: center;
  color: #ffb4b4;
}
@media (prefers-reduced-motion: reduce) {
  .card,
  .line {
    transition: none;
  }
}
</style>
