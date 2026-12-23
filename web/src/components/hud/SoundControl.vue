<template>
  <div class="sound">
    <button
      type="button"
      class="t-btn small sound-btn"
      :data-sound="settings.enabled ? 'on' : 'off'"
      :aria-expanded="open"
      aria-haspopup="dialog"
      @click="open = !open"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path class="body" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
        <template v-if="settings.enabled">
          <path d="M15.5 9a4 4 0 0 1 0 6" />
          <path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
        </template>
        <path v-else d="M16 9.5l5 5m0-5l-5 5" />
      </svg>
      <span class="sound-label">{{ settings.enabled ? 'Ton an' : 'Ton aus' }}</span>
    </button>

    <div v-if="open" class="pop t-panel" role="dialog" aria-label="Ton">
      <div class="seg" role="group" aria-label="Ton">
        <button type="button" class="t-btn small" :aria-pressed="settings.enabled" @click="setEnabled(true)">Ton an</button>
        <button type="button" class="t-btn small" :aria-pressed="!settings.enabled" @click="setEnabled(false)">Ton aus</button>
      </div>
      <label class="row">
        <span>Lautstärke</span>
        <input
          type="range"
          min="0"
          max="100"
          step="5"
          :value="Math.round(settings.volume * 100)"
          :disabled="!settings.enabled"
          aria-label="Lautstärke"
          @input="onVolume"
          @change="preview"
        />
      </label>
      <label class="row">
        <span>Uhr (Ticken)</span>
        <input
          type="range"
          min="0"
          max="100"
          step="5"
          :value="Math.round(settings.clockVolume * 100)"
          :disabled="!settings.enabled"
          aria-label="Lautstärke der Uhr"
          @input="onClockVolume"
          @change="previewClock"
        />
      </label>
      <label class="row check">
        <input type="checkbox" :checked="settings.music" :disabled="!settings.enabled" @change="onMusic" />
        <span>Weihnachtsmusik</span>
      </label>
      <label class="row">
        <span>Musik&shy;lautstärke</span>
        <input
          type="range"
          min="0"
          max="100"
          step="5"
          :value="Math.round(settings.musicVolume * 100)"
          :disabled="!settings.enabled || !settings.music"
          aria-label="Musiklautstärke"
          @input="onMusicVolume"
        />
      </label>
      <label class="row check">
        <input type="checkbox" :checked="settings.ambient" :disabled="!settings.enabled" @change="onAmbient" />
        <span>Kaminknistern (leise im Hintergrund)</span>
      </label>
      <div class="t-actions">
        <button type="button" class="t-btn small" @click="open = false">Fertig</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { getSoundOutput, useSoundSettings } from '../../audio'

/** Speaker button in the iPad HUD (TU-07): on/off, volume, clock (TU-38), carols (TU-25), optional crackle; persisted. */
const { settings, update } = useSoundSettings('board')
const open = ref(false)

function setEnabled(enabled: boolean) {
  update({ enabled })
  if (enabled) preview()
}
function onVolume(e: Event) {
  update({ volume: Number((e.target as HTMLInputElement).value) / 100 })
}
function onClockVolume(e: Event) {
  update({ clockVolume: Number((e.target as HTMLInputElement).value) / 100 })
}
function onMusic(e: Event) {
  update({ music: (e.target as HTMLInputElement).checked })
}
function onMusicVolume(e: Event) {
  update({ musicVolume: Number((e.target as HTMLInputElement).value) / 100 })
}
function onAmbient(e: Event) {
  update({ ambient: (e.target as HTMLInputElement).checked })
}
/** Short sample so the level can be judged. */
function preview() {
  getSoundOutput().play('turn', 0.05)
}
function previewClock() {
  getSoundOutput().play('tick', 0.05)
}
</script>

<style scoped>
.sound {
  position: relative;
}
.sound-btn {
  background: var(--panel);
  border-color: var(--panel-border);
}
.sound-btn svg {
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.sound-btn svg .body {
  fill: currentColor;
}
.sound-btn[data-sound='off'] {
  opacity: 0.85;
}
.pop {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 340px;
  /* .t-panel limits itself to its container, here only the button. */
  max-height: calc(100dvh - 140px);
  overflow-y: auto;
  z-index: 40;
}
.seg {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}
.row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 48px;
  font-size: 1.05rem;
}
.row input[type='range'] {
  flex: 1;
  height: 32px;
  accent-color: var(--gold);
}
.row.check input {
  width: 28px;
  height: 28px;
  accent-color: var(--gold);
}
@media (max-width: 1100px) {
  /* Keep the label for screen readers and tests, hide it visually. */
  .sound-label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}
</style>
