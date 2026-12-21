<template>
  <!-- Practice page (TU-20): try the skill games alone on any device; purely local, no server, no game state. -->
  <main v-if="!game" class="practice" data-testid="practice">
    <h1>Duelle üben</h1>
    <p class="lead">Probier die Geschicklichkeitsspiele allein aus. Nichts davon zählt für den Abend.</p>
    <div class="list">
      <button
        v-for="g in games"
        :key="g.id"
        type="button"
        class="t-btn big"
        :data-testid="`practice-${g.id}`"
        @click="start(g.id)"
      >
        <strong>{{ g.title }}</strong>
        <span class="sub">{{ attemptsText(g.id, PRACTICE_ATTEMPTS[g.id]) }} · {{ g.rules }}</span>
      </button>
    </div>
    <button type="button" class="t-btn sound" data-testid="practice-sound" :aria-pressed="sound.enabled" @click="toggleSound">
      {{ sound.enabled ? '🔊 Ton an' : '🔇 Ton aus' }}
    </button>
    <RouterLink to="/" class="back">Zurück zum Start</RouterLink>
  </main>

  <div v-else class="play" :data-game="game" data-testid="practice-play" @contextmenu.prevent>
    <header class="bar">
      <button type="button" class="close" aria-label="Zurück zur Auswahl" data-testid="practice-close" @click="game = null">✕</button>
      <div class="bar-title">
        <strong>{{ SKILL_GAMES[game].title }}</strong>
      </div>
      <span class="count">{{ SKILL_GAMES[game].attempt[0] }} {{ Math.min(progress.attempts.length + 1, attempts) }}/{{ attempts }}</span>
      <button type="button" class="close" :aria-label="sound.enabled ? 'Ton aus' : 'Ton an'" @click="toggleSound">{{ sound.enabled ? '🔊' : '🔇' }}</button>
      <span class="score" data-testid="practice-score">{{ pointsText(progress.score) }}</span>
    </header>
    <div class="stage">
      <component
        :is="skillGameComponent(game)"
        :key="seed"
        :seed="seed"
        :attempts="attempts"
        :disabled="finished !== null"
        :instant="instant"
        @progress="onProgress"
        @finish="onFinish"
      />
    </div>
    <div v-if="finished !== null" class="done" role="status" data-testid="practice-done">
      <p class="done-big">Fertig! {{ pointsText(finished.score) }}</p>
      <p v-if="finished.attempts.length > 1" class="done-small">Je {{ SKILL_GAMES[game].attempt[0] }}: {{ finished.attempts.join(' · ') }}</p>
      <div class="done-buttons">
        <button type="button" class="t-btn primary" data-testid="practice-again" @click="start(game)">Nochmal</button>
        <button type="button" class="t-btn" @click="game = null">Anderes Spiel</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { SkillGameId, SkillProgress } from '../components/skill/contract'
import { SKILL_GAMES, attemptsText, skillGameComponent } from '../components/skill/registry'
import { useSoundSettings } from '../audio'
import { sfx } from '../components/skill/sfx'
import '../components/table/table.css'

/** Same attempt counts as in the evening (GameRules: TargetThrow 3, CookieFlick 3, BaublePong 6, SledGolf 2). */
const PRACTICE_ATTEMPTS: Record<SkillGameId, number> = { targetThrow: 3, cookieFlick: 3, baublePong: 6, sledGolf: 2 }

const games = Object.values(SKILL_GAMES)
// Same sound settings as the phone controller (on/off and volume are shared).
const { settings: sound, update: updateSound } = useSoundSettings('phone')
function toggleSound() {
  updateSound({ enabled: !sound.value.enabled })
  if (sound.value.enabled) sfx('hit')
}
const instant = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

const game = ref<SkillGameId | null>(null)
const seed = ref(1)
const progress = ref<SkillProgress>({ score: 0, attempts: [] })
const finished = ref<SkillProgress | null>(null)
const attempts = computed(() => (game.value ? PRACTICE_ATTEMPTS[game.value] : 0))

const pointsText = (n: number) => `${n} ${n === 1 ? 'Punkt' : 'Punkte'}`

function start(id: SkillGameId) {
  // A fresh layout/wind every round; the evening's seed comes from the server instead.
  seed.value = Math.floor(Math.random() * 2 ** 31) + 1
  progress.value = { score: 0, attempts: [] }
  finished.value = null
  game.value = id
}

function onProgress(p: SkillProgress) {
  progress.value = { score: p.score, attempts: [...p.attempts] }
}

function onFinish(p: SkillProgress) {
  sfx('finish', 1, 0.5)
  finished.value = { score: p.score, attempts: [...p.attempts] }
  progress.value = finished.value
}
</script>

<style scoped>
.practice {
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
  font-size: clamp(2rem, 6vw, 3rem);
  margin: 0;
}
.lead {
  margin: 0;
  max-width: 30rem;
  font-size: 1.1rem;
  opacity: 0.85;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  width: min(380px, 100%);
}
.big {
  min-height: 68px;
  width: 100%;
  display: grid;
  gap: 0.2rem;
  padding: 0.6rem 0.9rem;
  font-size: 1.25rem;
}
.sub {
  font-size: 0.85rem;
  font-weight: 400;
  line-height: 1.3;
  opacity: 0.8;
}
.sound {
  min-height: 48px;
  padding: 0 1.2rem;
}
.back {
  color: var(--gold-light);
  font-size: 1.05rem;
}
.play {
  position: fixed;
  inset: 0;
  display: grid;
  grid-template-rows: auto 1fr;
  background: #0b1430;
  color: #fff;
  touch-action: none;
  overscroll-behavior: none;
  user-select: none;
  -webkit-user-select: none;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
}
.bar {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.5rem 0.8rem;
  background: rgba(0, 0, 0, 0.35);
  font-size: 0.95rem;
}
.close {
  min-width: 44px;
  min-height: 44px;
  border-radius: 12px;
  font-size: 1.2rem;
}
.bar-title {
  display: grid;
  flex: 1;
  min-width: 0;
}
.bar-title strong {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.count,
.score {
  white-space: nowrap;
  font-weight: 700;
}
.score {
  color: #ffd977;
}
.stage {
  position: relative;
  min-height: 0;
  overflow: hidden;
}
.stage > :deep(*) {
  position: absolute;
  inset: 0;
}
.done {
  position: absolute;
  inset: auto 0 0 0;
  display: grid;
  justify-items: center;
  gap: 0.5rem;
  padding: 1.2rem 1rem calc(1.2rem + env(safe-area-inset-bottom));
  background: linear-gradient(180deg, rgba(11, 20, 48, 0), rgba(11, 20, 48, 0.94) 30%);
  text-align: center;
}
.done p {
  margin: 0;
}
.done-big {
  font-size: 1.8rem;
  font-weight: 800;
  color: #ffd977;
}
.done-small {
  font-size: 1.05rem;
}
.done-buttons {
  display: flex;
  gap: 0.7rem;
}
.done-buttons .t-btn {
  min-height: 52px;
  padding: 0 1.3rem;
  font-size: 1.1rem;
}
</style>
