# Würfelwurf mit echter Physik

## Why
Der Würfel tauchte aus dem Nichts auf, drehte sich immer um dieselbe Achse, flog jedes Mal gleich und lag am Ende halb hinter den Figuren. Nic fand die Animation „noch nicht so gut“.

## What Changes
- Der liegende Würfel wird aufgenommen, holt aus und wird geworfen. Aufprall, Kippen und Ausrollen kommen aus einer deterministischen Starrkörper-Simulation.
- Zwölf geprüfte Würfe wechseln sich ab; das Ergebnis bestimmt weiterhin allein der Server.
- Neuer Liegeplatz auf freiem Schnee zwischen zwei Feldern, größerer Würfel, goldene Ergebniszahl.
- Das Klackern folgt jedem Aufprall, leiser bei schwächeren.
- Bis zum ersten Hüpfer vergehen 2,4 s statt 2,05 s. Unverändert: Regeln, 2D-Brett, reduzierte Bewegung.

## Impact
- Spec `table-ui` (neu: TU-24)
- `web/src/board/dieThrow.ts`, `web/src/board3d/`, `web/src/audio/`, `docs/art-direction.md`
