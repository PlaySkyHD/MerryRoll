<template>
  <!-- Practice page (TU-20): try the skill games alone on any device; purely local, no server, no game state. -->
  <main v-if="!game" class="practice" data-testid="practice">
    <h1>Duelle üben</h1>
    <p class="lead">Probier die Geschicklichkeitsspiele allein aus. Nichts davon zählt für den Abend.</p>
    <div class="list">
      <button v-for="g in games" :key="g.id" type="button" class="game" :data-testid="`practice-${g.id}`" @click="start(g.id)">
        <GameArt class="art" :game="g.id" />
        <span class="info">
          <strong>{{ g.title }}</strong>
          <span class="tries">{{ attemptsText(g.id, PRACTICE_ATTEMPTS[g.id]) }}</span>
          <span class="rules">{{ g.rules }}</span>
        </span>
      </button>
    </div>
    <button type="button" class="t-btn sound" data-testid="practice-sound" :aria-pressed="sound.enabled" @click="toggleSound">
      <LineIcon class="icon" :name="sound.enabled ? 'soundOn' : 'soundOff'" />{{ sound.enabled ? 'Ton an' : 'Ton aus' }}
    </button>
    <RouterLink to="/" class="back">Zurück zum Start</RouterLink>
  </main>

  <div v-else class="sk-play" :data-game="game" data-testid="practice-play" @contextmenu.prevent>
    <DuelBar :game="game" :attempts="attempts" :progress="progress" test-id="practice">
      <template #start>
        <button type="button" class="sk-round" aria-label="Zurück zur Auswahl" data-testid="practice-close" @click="game = null"><LineIcon name="close" /></button>
      </template>
      <button type="button" class="sk-round" :aria-label="sound.enabled ? 'Ton aus' : 'Ton an'" @click="toggleSound">
        <LineIcon :name="sound.enabled ? 'soundOn' : 'soundOff'" />
      </button>
    </DuelBar>
    <div class="sk-stage">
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
    <DuelDone v-if="finished !== null" :result="finished" :attempt="SKILL_GAMES[game].attempt[0]" :figure="HOST[game]" data-testid="practice-done">
      <div class="done-buttons">
        <button type="button" class="t-btn primary" data-testid="practice-again" @click="start(game)">Nochmal</button>
        <button type="button" class="t-btn other" @click="game = null">Anderes Spiel</button>
      </div>
    </DuelDone>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { SkillGameId, SkillProgress } from '../components/skill/contract'
import { SKILL_GAMES, attemptsText, skillGameComponent } from '../components/skill/registry'
import DuelBar from '../components/duel/DuelBar.vue'
import DuelDone from '../components/duel/DuelDone.vue'
import GameArt from '../components/duel/GameArt.vue'
import LineIcon from '../components/duel/LineIcon.vue'
import type { Figure } from '../types/views'
import { useSoundSettings } from '../audio'
import { sfx } from '../components/skill/sfx'
import '../components/table/table.css'
import '../components/duel/play.css'

/** Same attempt counts as in the evening (GameRules: TargetThrow 3, CookieFlick 3, BaublePong 6, SledGolf 2). */
const PRACTICE_ATTEMPTS: Record<SkillGameId, number> = { targetThrow: 3, cookieFlick: 3, baublePong: 6, sledGolf: 2 }
/** Figure that cheers on the end card (nobody has a figure here). */
const HOST: Record<SkillGameId, Figure> = { targetThrow: 'snowman', cookieFlick: 'gingerbread', baublePong: 'elf', sledGolf: 'reindeer' }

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
  display: grid;
  gap: 0.75rem;
  width: min(100%, 28rem);
}
.game {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  width: 100%;
  padding: 0.55rem;
  text-align: left;
  color: var(--snow);
  border-radius: 24px;
  border: 1.5px solid var(--panel-border);
  background: linear-gradient(170deg, rgba(255, 255, 255, 0.11), rgba(255, 255, 255, 0.04));
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.25);
  cursor: pointer;
  transition: transform 0.12s ease-out;
}
.game:active {
  transform: scale(0.98);
}
.art {
  width: 92px;
  height: 92px;
}
.info {
  display: grid;
  justify-items: start;
  gap: 0.2rem;
  min-width: 0;
}
.info strong {
  font-family: var(--font-display);
  font-size: 1.25rem;
  line-height: 1.15;
  color: var(--gold-light);
}
.tries {
  padding: 0.05rem 0.55rem;
  border-radius: 999px;
  background: rgba(31, 90, 58, 0.95);
  font-size: 0.8rem;
  font-weight: 700;
}
.rules {
  font-size: 0.85rem;
  line-height: 1.3;
  opacity: 0.88;
}
.sound {
  min-height: 48px;
  padding: 0 1.2rem;
}
.icon {
  width: 22px;
  height: 22px;
}
.back {
  color: var(--gold-light);
  font-size: 1.05rem;
}
.done-buttons {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.6rem;
}
.done-buttons .t-btn {
  min-height: 52px;
  padding: 0 1.1rem;
  font-size: 1.05rem;
}
.done-buttons .other {
  color: #4a2a14;
  border: 2px solid #b98a45;
  background: rgba(255, 255, 255, 0.7);
}
@media (min-width: 700px) {
  .list {
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    width: min(100%, 62rem);
  }
  .art {
    width: 150px;
    height: 150px;
  }
  .game {
    padding: 0.8rem;
    gap: 1.1rem;
  }
  .info strong {
    font-size: 1.6rem;
  }
  .tries {
    font-size: 1rem;
  }
  .rules {
    font-size: 1.02rem;
  }
}
</style>
