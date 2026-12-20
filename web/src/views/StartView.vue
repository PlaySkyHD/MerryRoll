<template>
  <main class="start">
    <h1>Markforts Weihnachtswelt</h1>
    <p>Platzhalter – die Startseite (neues Spiel, Proberunde) folgt.</p>
    <nav>
      <RouterLink class="link" to="/board">Spielbrett (iPad)</RouterLink>
      <RouterLink class="link" to="/play">Controller (iPhone)</RouterLink>
    </nav>
  </main>
</template>

<style scoped>
.start {
  min-height: 100dvh;
  display: grid;
  place-content: center;
  gap: 1rem;
  text-align: center;
  padding: calc(1rem + var(--safe-top)) calc(1rem + var(--safe-right)) calc(1rem + var(--safe-bottom))
    calc(1rem + var(--safe-left));
  background: radial-gradient(ellipse at 50% 30%, #23366a, var(--night));
}
h1 {
  font-family: var(--font-display);
  color: var(--gold-light);
  margin: 0;
}
nav {
  display: flex;
  gap: 1rem;
  justify-content: center;
  flex-wrap: wrap;
}
.link {
  min-height: var(--touch);
  display: inline-flex;
  align-items: center;
  padding: 0 1.25rem;
  border-radius: 999px;
  background: var(--panel);
  border: 1px solid var(--panel-border);
  color: var(--snow);
  text-decoration: none;
}
</style>
