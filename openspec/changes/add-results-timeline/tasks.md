## 1. Regeln und Vertrag (Domain)

- [x] 1.1 Regeltests (xUnit, `ResultsTimelineTests`): Duellsieg vs. Minispielsieg, Tipps richtig, Unentschieden zählt nicht; Zug-Eintrag mit Schneeball (−1/+1), Wichtel-Ziel, Frage falsch; Duell-Eintrag mit Sieger und Tipp-Stern; Korrektur (`ReopenInput`) und `UndoGift` erscheinen nicht; Bescherung mit Geschenken in Reihenfolge; Lichterkette; Quiz mit richtiger Antwort; kein Verlauf vor `Finished`; keine Missionstexte/Stimmen im JSON der Brettansicht; alter Snapshot ohne `timeline` lädt
- [x] 1.2 `GameState.Timeline`/`TimelineEvent`, Einträge in `GameEngine`, `GameRules.MinigameKind`
- [x] 1.3 `Standing` (+`DuelWins`, `DuelTipsCorrect`), `ResultsBlock.Timeline`, `TimelineEntry`/`StarChange`/`GiftView` in `ViewProjector`
- [x] 1.4 Simulation: Verlauf jeder Zufallspartie hat 50 Züge, 10 Minispiele, 5 Lichterketten, 5 Bescherungen, 3 Quizfragen; Summe aller Sternänderungen = Summe der Sterne

## 2. iPad

- [x] 2.1 `types/views.ts` spiegeln
- [x] 2.2 `timeline.ts` (Sätze, Gruppierung, Personenfilter) mit Vitest
- [x] 2.3 `ResultsPanel.vue`: Spalten mit Kopfzeile, Knopf „Ganzen Abend anzeigen“/„Verlauf ausblenden“; `ResultsTimeline.vue` mit Filter
- [x] 2.4 Playwright: `evening.spec.ts` prüft Duellsiege/Tipps, blendet den Verlauf ein, prüft Einträge und Filter, Screenshot 1366×1024

## 3. Doku

- [x] 3.1 `docs/game-design.md`, `docs/spielanleitung.md`, `docs/architecture.md`
- [x] 3.2 `docs/status.md` (Testlauf ehrlich; Gerätetest am echten iPad offen)
