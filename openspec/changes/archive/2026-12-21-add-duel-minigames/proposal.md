## Why

Bisher spielen bei jedem Minispiel alle fünf gleichzeitig. Für Abwechslung und Spannung am Tisch sollen zwei Personen direkt gegeneinander antreten, während die anderen drei mitfiebern und tippen (entschieden am 21.12.2026 mit Nic). Jede Etappe bekommt damit ein Gruppenspiel und ein Duell.

## What Changes

- Drei neue Minispielformate (`TaskKind`): **Reaktionsduell** (`ReactionDuel`), **Schneeballduell hinter dem Fass** (`SnowballDuel`) und **Tischduell** (`TableDuel`, analog mit Karte).
- Neue feste Minispielreihenfolge (10 Spiele, je Etappe 1 Gruppenspiel + 1 Duell): Schätzen, Schneeballduell, Wer würde eher, Reaktionsduell, Pantomime, Tischduell, Schätzen, Schneeballduell, Pantomime, Reaktionsduell. Proberunde: Schneeballduell, Schätzen. Pantomime-Darsteller bleibt `PantomimesPlayed % 5` (Spiel 5 → Platz 0, Spiel 9 → Platz 1).
- Paarung serverseitig und deterministisch: die zwei Plätze mit den wenigsten Duellen, bei Gleichstand weniger Sterne, dann Zufall (`IRandom`). Jede Person duelliert sich am Abend genau zweimal.
- Ablauf jedes Duells: Einleitung → Tipps der drei Zuschauenden (Handy oder iPad, öffentlich, gesperrt ab Duellbeginn) → Duell in Runden → Auflösung → Host bestätigt. Wertung: Sieger +2, richtiger Tipp +1, Unentschieden beide Duellanten +1 und kein Tipp richtig; Schneesturm verdoppelt alles.
- Neue Befehle: `SubmitDuelTip`, `StartDuelRound`, `SubmitReaction`, `SubmitSnowball`, `ReplayDuelRound`, `DecideTableDuel`; `CloseInput` beendet ein Duell ohne Wertung (Notausgang), `ReopenInput` nimmt die entscheidende Runde bzw. Entscheidung zurück, `ConfirmMinigame` bucht.
- Neue Ansichtsfelder: `MinigameBlock.duel` (öffentlich) und `PlayerView.duel` (Bedienzustand des Platzes). Schneeball-Wahlen und noch offene Reaktionszeiten sind bis zur Rundenauflösung geheim.
- Neues Inhaltsdeck `content/default/tableDuels.json` (10 eigene Karten) mit Fallback-Karte.
- Neue Buchungsgründe `DuelTip` und `DuelDraw`, damit „Minispielsiege“ nur Siege zählt.

## Non-Goals

- Keine Vue-Oberfläche in diesem Change: Handy- und iPad-Ansichten für Duelle bauen zwei Folge-Sessions gegen diesen Vertrag (Aufgaben 4–5 in tasks.md bleiben offen). Bis dahin zeigt die bestehende UI für Duelle nur „Duell – Anzeige folgt“ mit Notausgang.
- Keine serverseitige Zeitmessung der Reaktion; gemessen wird lokal am Gerät.
- Keine Ranglisten, Revanchen oder frei wählbare Duellpaare.

## Capabilities

### New Capabilities

(keine)

### Modified Capabilities

- `minigames`: Duellformate, Paarung, Tipps, Wertung, Geheimhaltung, neue Reihenfolge.
- `controllers`: Tipp- und Duell-Eingaben am Handy.
- `table-ui`: erwartetes Verhalten der Duell-Ansichten am iPad (für die UI-Sessions).

## Impact

- Domain: `GameRules` (Reihenfolge, Duellwerte), `TaskKind`, `GameState` (`DuelState`, `Player.DuelsPlayed`, Deck `TableDuels`), `Commands.cs` (6 Befehle, `ErrorCode.WrongRound`/`AlreadySubmitted`), `GameEngine`, `Views.cs`, `Content.cs`, `ScoreReason`.
- Server: `ContentLoader` (Deck `tableDuels`), Hub unverändert (neue Befehle laufen über `Send`).
- Inhalte: `content/default/tableDuels.json`, `content/README.md`, `content/validate.py`.
- Web: nur Vertrag (`web/src/types/views.ts`, `web/src/net/commands.ts`) und minimale Fallbacks in bestehenden Panels.
- Doku: `docs/game-design.md`, `docs/architecture.md`, `docs/status.md`.
- Abnahmetests: T03 (zwei Minispiele je Etappe), T04 (ganze Partie, Simulation inkl. Duelle), T05/T06 (Speicherung, gleichzeitige Abgaben), T07 (Wertung), T09 (Geheimhaltung) werden um Duellfälle ergänzt. Der komplette Playwright-Abend (`e2e/evening.spec.ts`) schlägt bis zur Duell-UI erwartungsgemäß fehl.
