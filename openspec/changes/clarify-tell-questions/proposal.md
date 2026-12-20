## Why

„Erzähl mal“-Karten (Fragen ohne Lösung, z. B. „Wohin würdest du gern einmal über Weihnachten reisen?“) zeigten dieselben Knöpfe wie Wissensfragen: „Richtig“ / „Daneben“. Beim Testen war unklar, ob man raten, erzählen oder bewerten muss.

## What Changes

- Fragekarten ohne Lösung heißen am iPad „<Name> erzählt“ und zeigen den Hinweis, dass nichts zu raten ist.
- Statt „Richtig“/„Daneben“ gibt es nur „Erzählt“ (+1) und „Überspringen“ (0).
- Wissensfragen mit Lösung bleiben unverändert.
- Keine Änderung an Domain, Server oder Punkteregeln: „Erzählt“ sendet dasselbe `ResolveField`-Ergebnis `Correct`.

## Impact

- `web/src/components/table/FieldPanel.vue`, `table/logic.ts` (+ Tests), e2e-Hilfen in `table.spec.ts` und `evening.spec.ts`.
- Doku: `docs/game-design.md`, `docs/spielanleitung.md`.
