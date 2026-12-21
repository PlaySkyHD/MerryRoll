## Why

Papa wünscht sich für die Siegerehrung eine eigene Spalte für Duelle und eine ausführliche Timeline des ganzen Abends, die man einblenden kann („man kann die Ansicht ja erstmal kompakt lassen, aber die ausführliche einblendbar“). Heute zeigt die Siegerehrung nur Sterne, Sechsen, Minispielsiege (inklusive Duellsiege), verschenkte Wichtelsterne und Quiz; was im Lauf des Abends passiert ist, lässt sich nicht nachvollziehen, weil der Zustand z. B. Feldergebnisse, Schneekarten-Texte und Duellpaarungen nach dem Zug verwirft.

## What Changes

- Siegerehrung: neue Spalten **Duellsiege** und **Tipps richtig** (richtige Duell-Tipps). **Minispielsiege** zählen ab jetzt nur noch Siege in Gruppen-Minispielen (Schätzfrage, Wer würde eher, Pantomime) – Duellsiege stehen getrennt, nichts wird doppelt gezählt. Die Statistiken stehen in Spalten mit Kopfzeile.
- Neuer öffentlicher **Abendverlauf** (Timeline) im `ResultsBlock`: chronologisch, je Etappe und Runde, mit jedem Zug (Person, Augenzahl, von → nach Feld, Sechser-Bonus, Feldergebnis inkl. Schneekarten-Text, Schneeball „wer wem“, Wichtelstern an wen, Frage richtig/falsch/erzählt), jedem Minispiel und Duell mit Ergebnis, jeder Lichterkette, jeder Bescherung (wer welches Geschenk geöffnet hat) und jeder Abschlussquiz-Frage, jeweils mit den Sternänderungen (+/−).
- Der Server schreibt dafür ein append-only Ereignisprotokoll `GameState.Timeline`, das nur öffentliche Angaben enthält; Sterne kommen weiter aus dem Ledger.
- iPad: Die Siegerehrung bleibt kompakt; „Ganzen Abend anzeigen“ blendet den Verlauf ein (mit Filter je Person), „Verlauf ausblenden“ wieder aus.

## Non-Goals

- Kein Verlauf vor der Siegerehrung (weder auf dem iPad noch auf Telefonen) und keine Anzeige auf Telefonen.
- Keine Missionstexte, keine einzelnen Stimmen bei „Wer würde eher“, keine einzelnen Schätz- oder Quizantworten, keine Lösungen von Feldfragen, keine Duell-Eingaben (Reaktionszeiten, Würfe).
- Keine Uhrzeiten, kein Export/Druck, kein Rückspulen. Kein nachträgliches Erzeugen des Verlaufs für Spielstände aus älteren Versionen.

## Bezug zu den Abnahmetests

- T07 (gemeinsame Sieger) bleibt unverändert gültig; die Siegerehrung zeigt weiter alle fünf mit Sternen und Statistiken.
- Die Ende-zu-Ende-Abendprobe (`web/e2e/evening.spec.ts`) prüft zusätzlich Duellsiege, Tipps und den eingeblendeten Verlauf.
- Keine Auswirkung auf T01–T06, T08–T11 (Spielablauf, Wertung und Wiederaufnahme bleiben gleich).

## Impact

- Betroffene Phasen: nur `Finished` (Anzeige). Das Protokoll wird in `ResolveField`, `ConfirmMinigame` (Minispiel, Duell, Quiz, Lichterkette) und `FinishGifting` geschrieben.
- Befehle: keine neuen, keine geänderten Rechte.
- Domain: `GameState.Timeline`, `TimelineEvent`, `GameEngine` (Protokolleinträge), `GameRules.MinigameKind`, `ViewProjector.Results`.
- DTOs: `Standing` (+`DuelWins`, `DuelTipsCorrect`, geänderte Bedeutung `MinigameWins`), `ResultsBlock` (+`Timeline`), neu `TimelineEntry`, `StarChange`, `GiftView`.
- Server: keine Änderung (Snapshot-JSON trägt das neue Feld; alte Snapshots laden mit leerem Verlauf).
- Board: `ResultsPanel.vue`, neu `ResultsTimeline.vue` und `timeline.ts`; `types/views.ts`.
- Controller und Betrieb: keine Änderung.
- Doku: `docs/game-design.md`, `docs/spielanleitung.md`, `docs/architecture.md`, `docs/status.md`.
