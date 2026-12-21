## Context

Minispiele laufen heute über `MinigameIntro → GroupInput → GroupReveal → ConfirmMinigame` mit einem `TaskState` je Spiel (`mg1..mg10`). Abgaben (`SubmitAnswer`) umgehen die Versionsprüfung und sind je (taskId, seat) eindeutig. Sterne werden erst bei `ConfirmMinigame` über das Ledger gebucht (`(Reason, SourceId, Seat)` eindeutig). Telefone bekommen nur `PlayerView`, das iPad `BoardView`. Die UI für Duelle entsteht in zwei Folge-Sessions; dieser Change liefert Regeln, Server und den Vertrag.

## Goals / Non-Goals

**Goals:** drei Duelle mit eindeutiger, getesteter Wertung; stabiler, dokumentierter Vertrag für die UI; keine Geheimnisse vor der Rundenauflösung; Abend bleibt ohne Handys spielbar; bestehende Minispiele unverändert.

**Non-Goals:** Vue-UI, serverseitige Reaktionsmessung, neue Phasen.

## Decisions

1. **Keine neuen Phasen.** Duelle nutzen `MinigameIntro`, `GroupInput`, `GroupReveal`. Der Fortschritt innerhalb des Duells steht in `DuelState.Stage`:
   - `Tipping` – `GroupInput` nach `OpenMinigameInput`, Tipps offen (Tipps sind auch schon in `MinigameIntro` erlaubt).
   - `RoundOpen` – eine Runde läuft (Reaktion/Schneeball: Eingaben der Duellanten offen; Tischduell: Duell wird am Tisch gespielt).
   - `BetweenRounds` – letzte Runde aufgelöst, Host startet die nächste.
   - `Decided` – in `GroupReveal`.
   Begründung: Phase-Unions, Pause/Resume, Klänge und Wiederverbindung funktionieren unverändert; die UI verzweigt nur nach `minigame.format`.

2. **Runden-Nummer = Versuchszähler.** Jedes `StartDuelRound` (und jedes `ReplayDuelRound`) erhöht `round` um 1. Damit ist `(taskId, round, seat)` der eindeutige Schlüssel für Eingaben; verspätete Eingaben für alte Runden laufen ins Leere (`WrongRound`) oder sind identische Wiederholungen (angenommen, keine Änderung). Wiederholte Runden („nochmal“) sind einfach neue Runden; Siege werden aus der Rundenhistorie gezählt.

3. **Rundenergebnisse** (`DuelRoundOutcome`): `Win` (mit `winnerSeat`), `NoWinner` (Reaktion: beide Fehlstart oder gleiche ms; Schneeball: beide getroffen oder beide daneben), `Aborted` (Host hat die laufende Runde abgebrochen; ohne Eingaben in der Historie). Reaktionsduell: entschieden bei 2 Rundensiegen (`ReactionWinsNeeded`). Schneeballduell: entschieden beim ersten `Win`; nach 5 `NoWinner`-Runden (`SnowballMaxRounds`) Unentschieden. Ist das Duell entschieden, wechselt der Server sofort nach `GroupReveal`; die Historie trägt alles für die Animation.

4. **Reaktionszeit am Gerät.** `StartDuelRound` zieht `goDelayMs` gleichverteilt aus 2000–5000 ms über `IRandom` und legt ihn in die Runde. Jedes Gerät startet seine Wartezeit beim ersten Empfang der Runde (neue `round`-Nummer) und misst ab dem eigenen „JETZT!“. Der Server vergleicht nur die gemeldeten ms. Wird ein Telefon mitten in der Runde neu verbunden, beginnt seine Wartezeit neu – vertretbar, der Host kann die Runde neu starten.

5. **Schneeball-Regel.** A trifft B genau dann, wenn `A.throw == B.peek`. Positionen `Left`/`Right`/`Top` („Links“/„Rechts“/„Oben“); `throw` bezeichnet die Position des Gegenübers aus Sicht des Werfenden mit denselben Bezeichnungen. Die Spiegelung ist reine Darstellungssache der iPad-Animation.

6. **Eingaben sind endgültig.** Eine Eingabe je (Runde, Platz). Dieselbe Eingabe erneut → angenommen ohne Änderung (idempotent auch bei neuer `commandId`). Eine abweichende Eingabe → `AlreadySubmitted`. Tipps dagegen sind bis zur Sperre änderbar (`tipSeat = null` löscht).

7. **Versionsprüfung.** `SubmitDuelTip`, `SubmitReaction`, `SubmitSnowball` umgehen sie wie `SubmitAnswer` (gleichzeitige Eingaben dürfen sich nicht gegenseitig verdrängen). `StartDuelRound`, `ReplayDuelRound`, `DecideTableDuel` sind Host-Befehle mit Versionsprüfung, damit ein doppelter Tipp auf „Nächste Runde“ nicht zwei Runden startet.

8. **Paarung beim Start des Minispiels** (in `ResolveField` nach dem letzten Zug): Plätze zuerst mit `IRandom` gemischt, dann stabil nach `DuelsPlayed`, dann Sternen sortiert; die ersten zwei duellieren sich, `seats` aufsteigend. `Player.DuelsPlayed` wird sofort erhöht. Bei 5 Duellen ergibt das zwingend 2 Duelle je Person.

9. **Wertung beim Entscheiden, Buchung bei `ConfirmMinigame`.** `TaskResult.Awards` enthält Sieger (`MinigameStarsPerWinner` = 2), richtige Tipps (`DuelTipStars` = 1) bzw. bei Unentschieden beide Duellanten (`DuelDrawStars` = 1), jeweils × `Multiplier` (Schneesturm). Buchungsgründe: Sieger `Minigame` (zählt als Minispielsieg), Tipp `DuelTip`, Unentschieden `DuelDraw`.

10. **Notausgang und Korrektur.** `CloseInput` beendet ein Duell ohne Wertung (`outcome = Cancelled`; eine offene Runde wird als `Aborted` vermerkt). `ReopenInput` aus `GroupReveal`: bei `Cancelled` zurück in den vorherigen Stand; bei Reaktion/Schneeball wird die entscheidende Runde aus der Historie entfernt (`BetweenRounds`); beim Tischduell wird die Entscheidung gelöscht (`RoundOpen`).

11. **Phone-lose Plätze.** Der Host darf jede Duell-Eingabe für jeden Duellanten senden und jeden Tipp für jeden Zuschauenden. Schneeball: geschützte Übergabe am iPad nach TU-04; das iPad zeigt die Wahl danach nicht mehr. Kein `HostSecretView`-Feld nötig, weil der Server dem Host nichts Geheimes liefern muss. Reaktion: beide tippen auf je eine Hälfte des iPads; das iPad sendet beide Eingaben.

12. **Tischduell-Deck** `tableDuels` (`id`, `title`, `text`, `material?`), beim Spielstart wie alle Decks in den Zustand gemischt; leeres Deck → Fallback „Schnick-Schnack-Schnuck“.

## Vertrag (Kurzfassung)

Befehle (alle mit `taskId`):

| Befehl | Felder | Rolle | Zulässig |
|---|---|---|---|
| `SubmitDuelTip` | `seat, tipSeat \| null` | Controller nur eigener Platz, Host jeder | `MinigameIntro` oder `GroupInput`/`Tipping`; `seat` kein Duellant, `tipSeat` ein Duellant |
| `StartDuelRound` | – | Host | `GroupInput`, `Tipping` oder `BetweenRounds` (Tischduell nur `Tipping`) |
| `SubmitReaction` | `round, seat, reactionMs \| null, falseStart` | Duellant eigener Platz, Host | `GroupInput`/`RoundOpen`, `round` = aktuelle Runde |
| `SubmitSnowball` | `round, seat, peek, throw` | Duellant eigener Platz, Host | wie oben |
| `ReplayDuelRound` | – | Host | Reaktion/Schneeball in `RoundOpen`: Runde abbrechen, sofort neue Runde |
| `DecideTableDuel` | `winnerSeat \| null` | Host | Tischduell in `Tipping` oder `RoundOpen`; `null` = Unentschieden |
| `CloseInput` | – | Host | Duell ohne Wertung beenden |
| `ReopenInput`, `ConfirmMinigame` | – | Host | wie bisher |

Ansichten: siehe `web/src/types/views.ts` (`DuelBlock`, `DuelRound`, `PlayerDuelView`) und docs/architecture.md.

## Risks / Trade-offs

- Lokale Messung ist manipulierbar und von der Gerätelatenz abhängig – für einen Familienabend akzeptiert.
- Unterschiedliche Empfangszeitpunkte der Runde verschieben nur das „JETZT!“, nicht die gemessene Zeit.
- Ein Reaktionsduell kann theoretisch lange `NoWinner` liefern; der Host hat `CloseInput` als Notausgang.
- Bis die Duell-UI existiert, sind Duelle am iPad nur per Notausgang spielbar; der Abend bleibt dadurch spielbar, aber ohne Duellspaß.
