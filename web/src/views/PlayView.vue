<template>
  <main class="play">
    <h1>Markforts Weihnachtswelt</h1>
    <p>Controller – Platzhalter. Beitritt per QR-Code folgt.</p>
  </main>
</template>

<script setup lang="ts">
// Placeholder for the iPhone controller. Must never import three.js or board3d.
</script>

<style scoped>
.play {
  min-height: 100dvh;
  display: grid;
  place-content: center;
  text-align: center;
  padding: calc(1rem + var(--safe-top)) calc(1rem + var(--safe-right)) calc(1rem + var(--safe-bottom))
    calc(1rem + var(--safe-left));
}
h1 {
  font-family: var(--font-display);
  color: var(--gold-light);
  font-size: 1.5rem;
}
</style>
