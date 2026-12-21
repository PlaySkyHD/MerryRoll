## Why

Nic hat am 21.12.2026 entschieden: Die geheimen Missionen sollen am Abend dabei sein, Tischduelle nicht (kein Material am Tisch). „Anderes Duell“ soll deshalb nur noch Spiele anbieten, die ohne Material laufen.

## What Changes

- Ein neuer Hauptabend startet mit eingeschalteten Missionen (`GameState.NewLobby(..., missions: true)`); der Schalter in der Lobby kann sie weiterhin ausschalten. Die Proberunde bleibt ohne Missionen.
- „Anderes Duell“ bietet statt Reaktions- und Tischduell das Reaktionsduell, die vier Geschicklichkeitsduelle und das Schneeballduell an (ohne das laufende). Das Tischduell wird nicht mehr angeboten; die Domain behält es für alte Spielstände.
- Rodel-Golf-Erklärung am iPad nennt 2 Bahnen (vorher fälschlich 3).

## Non-Goals

- Kein Entfernen des Tischduells aus Domain, Inhalten oder alten Spielständen.

## Bezug zu den Abnahmetests

- T09: Missionen bleiben geheim (unverändert, `ServerTests.T09_…`).
- `ServerTests.New_game_requires_confirmation_…` prüft Missionen an im Hauptabend und aus in der Proberunde; `evening.spec.ts` tauscht das Duell 4 gegen das Reaktionsduell.

## Capabilities

### Modified Capabilities

- `finale-and-recovery`: FR-06 Missionen standardmäßig an.
- `table-ui`: TU-19 Ersatzduelle.
