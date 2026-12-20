<template>
  <main class="play">
    <PhoneController
      v-if="creds"
      :key="creds.deviceToken"
      :creds="creds"
      @leave="leave"
      @unauthorized="onUnauthorized"
    />
    <PhoneJoin v-else :initial-code="initialCode" :notice="notice" @joined="onJoined" />
  </main>
</template>

<script setup lang="ts">
// iPhone controller (/play?code=ABC123). Must never import three.js or board3d (small bundle).
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import PhoneController from '../components/phone/PhoneController.vue'
import PhoneJoin from '../components/phone/PhoneJoin.vue'
import { normalizeCode } from '../components/phone/phoneText'
import { credentials, type DeviceCredentials } from '../net/storage'

const route = useRoute()
const urlCode = normalizeCode(typeof route.query.code === 'string' ? route.query.code : '')

const stored = credentials.getDevice()
// A QR code of a different game wins over stored credentials of an old one.
const creds = ref<DeviceCredentials | null>(stored && (!urlCode || urlCode === stored.joinCode) ? stored : null)
const initialCode = ref(urlCode || stored?.joinCode || '')
const notice = ref<string | null>(null)

function onJoined(c: DeviceCredentials) {
  notice.value = null
  creds.value = c
}

function leave() {
  initialCode.value = creds.value?.joinCode ?? initialCode.value
  credentials.clearDevice()
  notice.value = null
  creds.value = null
}

function onUnauthorized() {
  initialCode.value = urlCode || creds.value?.joinCode || ''
  credentials.clearDevice()
  notice.value = 'Dein Platz wurde freigegeben oder es läuft ein neues Spiel. Bitte wähle deinen Namen noch einmal.'
  creds.value = null
}
</script>

<style scoped>
.play {
  min-height: 100dvh;
  max-width: 34rem;
  margin: 0 auto;
  padding: calc(0.75rem + var(--safe-top)) calc(1rem + var(--safe-right)) calc(1.25rem + var(--safe-bottom))
    calc(1rem + var(--safe-left));
  background: radial-gradient(ellipse at 50% -10%, #23366a 0%, var(--night) 60%);
}
</style>
