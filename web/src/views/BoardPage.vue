<template>
  <TableGame v-if="creds" :key="creds.sessionId" :creds="creds" />
  <main v-else class="missing">
    <h1>Kein Spiel auf diesem iPad</h1>
    <p>
      {{ kind === 'Trial' ? 'Hier ist keine Proberunde gespeichert.' : 'Auf diesem Gerät wurde noch kein Spiel gestartet.' }}
      Auf der Startseite ein neues Spiel oder eine Proberunde beginnen.
    </p>
    <RouterLink class="t-btn primary" to="/">Zur Startseite</RouterLink>
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { credentials } from '../net/storage'
import type { SessionKind } from '../types/views'
import TableGame from '../components/table/TableGame.vue'
import '../components/table/table.css'

/**
 * /board?kind=Main|Trial – the iPad board and game master. The host token for the session
 * was stored by the start page; without it this device cannot control the game.
 */
const route = useRoute()
const kind = computed<SessionKind>(() => (route.query.kind === 'Trial' ? 'Trial' : 'Main'))
const creds = computed(() => credentials.getHost(kind.value))
</script>

<style scoped>
.missing {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  padding: 2rem;
  text-align: center;
  background: radial-gradient(ellipse at 50% 30%, #23366a, var(--night));
}
h1 {
  margin: 0;
  font-family: var(--font-display);
  color: var(--gold-light);
}
p {
  max-width: 36rem;
  font-size: 1.15rem;
  line-height: 1.4;
}
.t-btn {
  text-decoration: none;
}
</style>
