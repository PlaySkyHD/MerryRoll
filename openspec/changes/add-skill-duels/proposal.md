## Why

Die Familie wünscht sich Duelle im Stil kurzer Handy-Geschicklichkeitsspiele (~30 Sekunden, Wischen/Schnippen mit Physik auf dem eigenen iPhone), wie man sie aus iMessage-Spielen kennt – mit eigenen, weihnachtlichen Spielen statt fremder Grafiken oder Namen (entschieden am 21.12.2026 mit Nic). Reaktions- und Tischduell bleiben als Ersatz erhalten, falls ein neues Spiel am Abend hakt.

## What Changes

- Vier neue Duellformate (`TaskKind`) als **Geschicklichkeitsduelle**: **Schneeball-Zielwurf** (`TargetThrow`), **Plätzchen-Schnippen** (`CookieFlick`), **Kugel-Pong** (`BaublePong`), **Rodel-Golf** (`SledGolf`). Beide Duellanten spielen gleichzeitig auf dem eigenen Handy dasselbe Spiel mit denselben Bedingungen (Server-Seed) und einer festen Zahl Versuche; mehr Punkte gewinnt, gleiche Punkte ergeben Unentschieden.
- Neue Minispielreihenfolge (Gruppenspiele bleiben, die fünf Duellplätze werden): Schätzen, **Schneeballduell**, Wer würde eher, **Schneeball-Zielwurf**, Pantomime, **Plätzchen-Schnippen**, Schätzen, **Kugel-Pong**, Pantomime, **Rodel-Golf**. Proberunde: Schneeball-Zielwurf, Schätzen.
- Neue Befehle: `SubmitSkillProgress` (Zwischenstand je Versuch, für die Live-Anzeige am iPad), `SubmitSkillResult` (Endergebnis mit Punkten je Versuch, einmal je Duellant; der Host darf für jeden Duellanten eintragen und korrigieren) und `SwapDuel` (Host: „Anderes Duell“ – tauscht das laufende Duell gegen ein anderes Duellformat; das iPad bietet Reaktionsduell und Tischduell an).
- Wiederverwendet: Paarung, Tipps, Wertung (Sieger +2, richtiger Tipp +1, Unentschieden beide +1, Schneesturm ×2), Buchungsgründe, Duellsiege und Abendverlauf, `StartDuelRound`, `ReplayDuelRound` (neues Spiel mit neuem Seed), `CloseInput` („Ohne Wertung beenden“), `ReopenInput`, `ConfirmMinigame`.
- Ansichten: `DuelBlock.skill` und `PlayerDuelView.skill` (Spiel-ID, Seed, Versuche, Live-Stand beider Duellanten), Rundeneinträge mit Punkten.
- Web: Spiel-Hülle am Handy (Spiel nach ID aus einer Registry), Live-Ansicht, Übergabe-Spiel und Punkteeingabe am iPad, Knopf „Anderes Duell“; erstes echtes Spiel **Schneeball-Zielwurf**. Die drei anderen Spiele entstehen parallel gegen den Vertrag `web/src/components/skill/contract.ts`; bis dahin zeigt die Registry einen deutlich markierten Platzhalter mit Testpunkte-Eingabe.

## Non-Goals

- Keine serverseitige Physik oder Prüfung der Würfe; das Handy meldet Punkte (Familienabend, Vertrauen wie beim Reaktionsduell).
- Keine Fortsetzung eines unterbrochenen Spiels nach Neuladen: das Handy beginnt das Spiel neu (der Host kann Punkte eintragen oder die Runde neu starten).
- Keine Kopie fremder Spiele, Grafiken oder Namen; keine neuen npm-Abhängigkeiten, keine externen Assets.
- Plätzchen-Schnippen, Kugel-Pong und Rodel-Golf selbst sind nicht Teil dieses Changes (parallele Sessions gegen denselben Vertrag).

## Bezug zu den Abnahmetests

- T03/T04: zwei Minispiele je Etappe bleiben; die Simulation spielt Geschicklichkeitsduelle mit Zufallsergebnissen.
- T05/T06: Ergebnisse überspringen die Versionsprüfung, sind je (Runde, Platz) endgültig und idempotent; Neustart lädt den Stand.
- T07: Wertung wie bei allen Duellen inkl. Unentschieden und Schneesturm.
- T08: Handy-lose Duellanten spielen am iPad (Übergabe) oder der Host trägt Punkte ein.
- T09: keine Geheimnisse betroffen; `HostSecretView` bleibt unverändert.
- `web/e2e/evening.spec.ts` spielt den Abend mit den neuen Duellen weiter bis zur Siegerehrung.
- Keine Auswirkung auf T01, T02, T10, T11.

## Capabilities

### New Capabilities

(keine)

### Modified Capabilities

- `minigames`: Reihenfolge, Geschicklichkeitsduelle, Eingaben, Duell tauschen, Schneeball-Zielwurf.
- `controllers`: Geschicklichkeitsduell am Handy.
- `table-ui`: Live-Ansicht, Übergabe-Spiel, Punkteeingabe und „Anderes Duell“ am iPad.

## Impact

- Phasen: keine neuen; Duelle nutzen weiter `MinigameIntro`, `GroupInput` (mit `DuelStage`), `GroupReveal`.
- Domain: `TaskKind`, `GameRules` (Reihenfolge, Versuche, Punktgrenze, `IsSkillDuel`), `DuelState` (`Seed`, `Attempts`, `Progress`), `DuelEntry` (`Score`, `AttemptPoints`), `Commands.cs` (3 Befehle), `GameEngine`, `Views.cs`.
- Server: keine Codeänderung (Befehle laufen über `Send`; der Snapshot trägt neue Felder; alte Spielstände behalten ihre gespeicherte Reihenfolge und laden unverändert).
- Board/Controller: `types/views.ts`, `net/commands.ts`, neu `components/skill/` (Registry, Hülle, Platzhalter, `TargetThrowGame.vue`, `targetThrow.ts`), `PhoneDuel.vue`, `DuelPanel.vue`, e2e-Treiber.
- Betrieb: keine Änderung.
- Doku: `docs/spielanleitung.md`, `docs/game-design.md`, `docs/status.md`.
