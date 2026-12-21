## Context

Duelle laufen seit `add-duel-minigames` über `MinigameIntro → GroupInput (DuelStage Tipping/RoundOpen/BetweenRounds) → GroupReveal → ConfirmMinigame` mit `DuelState` (Paarung, Tipps, Runden, Ergebnis). Wertung, Buchungsgründe, Duellsiege und Abendverlauf hängen nur an `DuelState.Outcome/WinnerSeat` und `TaskResult.Awards`. Die Geschicklichkeitsspiele selbst laufen vollständig im Browser (Physik, Animation); der Vertrag zwischen Hülle und Spiel steht in `web/src/components/skill/contract.ts` (Props `seed`, `attempts`, `disabled`, `instant`; Events `progress`, `finish`; `mulberry32`).

## Goals / Non-Goals

**Goals:** vier Geschicklichkeitsduelle mit derselben Wertung wie alle Duelle; gleiche Bedingungen für beide (Seed vom Server); Live-Anzeige am iPad; spielbar ohne Handy (Übergabe am iPad oder Punkteeingabe); Notausgang „Anderes Duell“; alte Spielstände laden weiter.

**Non-Goals:** Physik oder Plausibilitätsprüfung auf dem Server, Fortsetzen eines Spiels nach Neuladen, neue Phasen.

## Decisions

1. **Ein Spiel = eine Runde.** `StartDuelRound` öffnet Runde 1 (`RoundOpen`), zieht `Seed` (1 … 2³¹−2) über `IRandom` und setzt `Attempts` aus `GameRules` (Zielwurf 3, Plätzchen 3, Kugel-Pong 6, Rodel-Golf 2 Bahnen). Sind beide Endergebnisse da, wird die Runde aufgelöst und das Duell sofort entschieden: mehr Punkte gewinnt, gleiche Punkte = Unentschieden (`DuelOutcome.Draw`, Runde `NoWinner`). Begründung: ein Spiel dauert ~30 s; ein Stechen wäre nicht fairer als ein Unentschieden mit je 1 Stern.

2. **Ergebnis vom Gerät, endgültig je Runde.** `SubmitSkillResult(taskId, round, seat, score, attemptPoints)` überspringt die Versionsprüfung (wie alle Duell-Eingaben). Gültig: `attemptPoints.Length == Attempts`, jeder Wert 0 … `SkillMaxPointsPerAttempt` (100), `score == Summe`. Ein Controller sendet nur für den eigenen Platz; dieselbe Eingabe erneut wird ohne Änderung angenommen, eine abweichende mit `AlreadySubmitted` abgelehnt; andere Runde → `WrongRound`. Der Host darf für jeden Duellanten senden und ein vorhandenes Ergebnis der offenen Runde ersetzen (Korrektur); außerdem darf er eine leere Versuchsliste senden (Punkteeingabe ohne Einzelwerte, `score` 0 … `Attempts × 100`).

3. **Zwischenstände sind öffentlich.** `SubmitSkillProgress` (gleiche Felder, 0 … `Attempts` Versuche) speichert den letzten Stand je Duellant in `DuelState.Progress` und erscheint sofort in `BoardView` und den `PlayerView`s (Live-Anzeige). Im Spiel gibt es keine verdeckte Wahl wie beim Schneeballduell; beide spielen unabhängig dieselbe Strecke. Ein Zwischenstand nach dem Endergebnis wird ohne Änderung angenommen (Telefone senden in Reihenfolge, aber ein Retry darf keinen Fehler zeigen). Endergebnisse ersetzen den Zwischenstand.

4. **Korrektur.** `ReplayDuelRound` bricht die offene Runde ab (Zwischenstände und Ergebnisse verworfen, Runde `Aborted`) und startet sofort eine neue mit neuem Seed – beide spielen neu. `ReopenInput` aus der Auflösung nimmt die entscheidende Runde zurück: Stufe wieder `RoundOpen` mit derselben Runde, beide Ergebnisse stehen wieder als offen; der Host ersetzt eines per `SubmitSkillResult` (dann wird erneut aufgelöst) oder startet neu. `CloseInput` bleibt der Notausgang ohne Wertung.

5. **`SwapDuel(taskId, kind)`** (Host, `MinigameIntro` oder `GroupInput`, Duell noch nicht entschieden): `kind` muss ein anderes Duellformat sein. Paarung, `DuelsPlayed` und Tipps bleiben; Runden, Zwischenstände, Seed und Reaktions-Wartezeit werden verworfen, die Rundennummer zählt weiter (damit alte Eingaben `WrongRound` bzw. `WrongTask` bekommen), Stufe wird `Tipping` und die Tipps sind wieder offen (das Spiel ist ein anderes). Beim Wechsel zum Tischduell wird eine Karte gezogen. Der Abendverlauf und die Duellsiege nutzen das tatsächlich gespielte Format (`TaskState.Kind`); `IsDuelTask` bleibt richtig, weil nur zwischen Duellformaten getauscht wird.

6. **Ansichten.** `SkillDuelView(game, seed, attempts, lanes)` mit `game` = Spiel-ID des Clients (`targetThrow` …), `seed` nur bei offener Runde, `lanes` = je Duellant `seat, score, attemptPoints, finished`. Steht in `DuelBlock.skill` und `PlayerDuelView.skill`. `DuelEntryView`/`DuelSubmissionView` bekommen `score` und `attemptPoints`. `PlayerDuelView.canSubmit` gilt auch für Geschicklichkeitsduelle.

7. **Alte Spielstände.** `GameRules` steckt im Snapshot; alte Partien behalten ihre gespeicherte Reihenfolge. Neue Felder sind optional bzw. leer. Enum-Werte werden nur angehängt (JSON als Zeichenkette).

8. **Web-Registry.** `skill/registry.ts` bildet `SkillGameId → () => import(...)` ab; fehlende Spiele zeigen `SkillPlaceholderGame.vue` (deutlich „Platzhalter – Spiel folgt“, Testpunkte je Versuch). Die Hülle `SkillDuelPlay.vue` lädt das Spiel per `defineAsyncComponent`, sendet `progress` als `SubmitSkillProgress` (Fehler werden ignoriert) und `finish` als `SubmitSkillResult` (mit Wiederholung). Am iPad nutzt die Übergabe dieselbe Hülle mit Host-Rechten.

9. **Schneeball-Zielwurf** (`targetThrow.ts`, rein und getestet): Zielscheibe mit Ringen 10/5/3/1 und 0 daneben; Wurf = Wischen nach oben; Richtung bestimmt die seitliche Ablage, Geschwindigkeit die Höhe (zu schwach → zu tief, zu stark → zu hoch); Wind je Wurf aus dem Seed (seitlicher Versatz, als Pfeil angezeigt). 3 Würfe, max. 30 Punkte. Canvas 2D, Pointer-Events, füllt den Container.

## Vertrag (Kurzfassung)

| Befehl | Felder | Rolle | Zulässig |
|---|---|---|---|
| `SubmitSkillProgress` | `taskId, round, seat, score, attemptPoints[]` | Duellant eigener Platz, Host | `GroupInput`, `RoundOpen`, aktuelle Runde |
| `SubmitSkillResult` | `taskId, round, seat, score, attemptPoints[]` | Duellant eigener Platz (einmal), Host (auch ersetzen, auch ohne Einzelwerte) | wie oben |
| `SwapDuel` | `taskId, kind` | Host | `MinigameIntro`/`GroupInput`, Duell nicht entschieden |

## Risks / Trade-offs

- Gemeldete Punkte sind nicht prüfbar – akzeptiert (Familie, Host kann korrigieren).
- Jeder Zwischenstand ist ein gespeicherter Befehl (≤ 6 je Person und Duell) – auf dem Pi unkritisch.
- Neuladen mitten im Spiel startet das Spiel neu; theoretisch ein zweiter Versuch. Akzeptiert; der Host sieht die Live-Stände.
- Drei Spiele kommen aus parallelen Sessions; bis dahin Platzhalter. Ersatz am Abend: „Anderes Duell“.
