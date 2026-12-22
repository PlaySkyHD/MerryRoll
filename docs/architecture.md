# Architektur

Ein Prozess (ASP.NET Core, .NET 11) liefert Frontend, REST, SignalR-Hub und speichert in SQLite. Spiellogik ist eine reine C#-Bibliothek.

```
src/
  MerryRoll.Domain/        reine Spiellogik: GameState, Commands, GameEngine, GameRules, Views
  MerryRoll.Server/        ASP.NET Core: Hub, REST, Persistenz (EF Core/SQLite), Content-Loader, QR
tests/
  MerryRoll.Domain.Tests/  xUnit: Regeln, Simulation ganzer Partien
  MerryRoll.Server.Tests/  xUnit: echte SQLite, Idempotenz, Rechte, Neustart
web/                       Vue 3 + Vite: /board (iPad, Three.js) und /play (iPhone)
  e2e/                     Playwright
content/
  default/                 versionierte Beispielinhalte (JSON)
  local/                   eigene Familieninhalte (gitignored), ergänzen/ersetzen default
```

## Domain

`GameEngine.Apply(GameState state, GameCommand cmd, Actor actor, IRandom rng, IClock clock, ContentDeck content) → ApplyResult`

- `ApplyResult` = `Accepted(GameState next, IReadOnlyList<GameEvent> events)` oder `Rejected(ErrorCode, message)`.
- `GameState` ist ein unveränderlicher Record, vollständig als JSON serialisierbar (enthält Deck-Reihenfolgen, Zufallsstand ist **nicht** nötig, weil jeder Wurf über `IRandom` gezogen und im Zustand festgehalten wird).
- `Actor` = `Host` oder `Seat(n)`.
- Keine Statik für Zeit/Zufall. Tests nutzen `ScriptedRandom` (feste Folge) und `FakeClock`.

### Phasen

| Phase | Bedeutung | Zulässige Befehle (Rolle) |
|---|---|---|
| `Lobby` | Spieler, Figuren, Geschenkzahlen | `ConfigurePlayers`, `StartGame` (Host) |
| `AwaitRoll` | aktiver Platz soll würfeln | `Roll` (Host) |
| `ResolveField` | Wurf/Bewegung fertig, Feldaktion offen | `ResolveField` (Host) |
| `MinigameIntro` | Minispiel wird erklärt | `OpenMinigameInput` (Host); Duell: `SubmitDuelTip` |
| `GroupInput` | verdeckte Eingaben laufen | `SubmitAnswer` (Host für jeden Platz, Controller nur eigener Platz), `SetVoteTotals`, `PantomimeTimer`, `CloseInput` (Host); Duell: `SubmitDuelTip`, `StartDuelRound`, `SubmitReaction`, `SubmitSnowball`, `ReplayDuelRound`, `DecideTableDuel` |
| `GroupReveal` | Auflösung + Wertung sichtbar | `ConfirmMinigame`, `ReopenInput` (Host) |
| `GiftOpening` | Bescherung | `ConfirmGift`, `UndoGift`, `FinishGifting` (Host) |
| `MissionReveal` | Missionen aufdecken (freiwillig) | `Continue` (Host) |
| `FinalQuiz` | Ansage des Finales | `Continue` (Host); die 3 Fragen laufen danach über `GroupInput`/`GroupReveal` mit `taskId` `quiz1..3` |
| `Finished` | Siegerehrung, bleibt stehen | – |
| `Paused` | speichert `PreviousPhase` | `Resume` (Host) |

`Pause` ist aus jeder Phase außer `Lobby`/`Finished` zulässig.

Übergänge:

```
Lobby --StartGame--> AwaitRoll
AwaitRoll --Roll--> ResolveField          (Stern/Schnee-Effekte werden sofort gebucht, ResolveField wartet auf „Weiter“)
ResolveField --ResolveField-->
     nächster Platz in Runde   → AwaitRoll
     Runde fertig              → MinigameIntro
MinigameIntro --OpenMinigameInput--> GroupInput
GroupInput --CloseInput--> GroupReveal (Wertung berechnet, noch nicht gebucht)
GroupInput (Duell) --entscheidende Runde / DecideTableDuel / CloseInput--> GroupReveal
GroupReveal --ConfirmMinigame-->
     Runde 1 der Etappe        → AwaitRoll (Runde 2)
     Runde 2                   → GiftOpening (LightsLit = Etappe)
GiftOpening --FinishGifting (alle geöffnet)-->
     Etappe < 5                → AwaitRoll (nächste Etappe)
     Etappe 5                  → MissionReveal (wenn Missionen aktiv) sonst FinalQuiz
MissionReveal --Continue--> FinalQuiz
FinalQuiz --Continue--> GroupInput(quiz1) … GroupReveal(quiz3) --ConfirmMinigame--> Finished
```

**Duelle** (`ReactionDuel`, `SnowballDuel`, `TableDuel`) nutzen dieselben Phasen; der Fortschritt steht in `DuelState.Stage`: `Tipping` (Tipps offen) → `RoundOpen` (Runde läuft) → `BetweenRounds` (Runde aufgelöst, Host startet die nächste) → … → `Decided` (in `GroupReveal`). `round` zählt jeden Rundenstart (auch abgebrochene) und ist zusammen mit `taskId` und Platz der Schlüssel jeder Duell-Eingabe. Paarung beim Start des Minispiels: wenigste Duelle, dann wenigste Sterne, dann `IRandom`. Details: `openspec/changes/add-duel-minigames/design.md`.

Sterne werden ausschließlich über `ScoreEntry(seat, amount, reason, sourceId)` gebucht. `sourceId` (Zug-ID, Aufgaben-ID) ist je Grund eindeutig → Doppelbuchung strukturell ausgeschlossen. Punkte sind nie negativ; einzige negative Buchung ist der Schneeball (−1 bei der führenden Person, +1 bei der aktiven, beide mit `fromSeat`). Gründe: `Six`, `Field`, `Elf`, `Snow`, `Minigame` (Minispiel- oder Duellsieg; die Siegerehrung trennt über `GameRules.MinigameKind` in „Minispielsiege“ und „Duellsiege“), `Quiz`, `DuelTip` (richtiger Tipp), `DuelDraw` (Duell unentschieden).

### IDs

- `turnId` = `s{stage}-r{round}-p{seat}` (z. B. `s1-r2-p3`), eindeutig über 50 Züge.
- `taskId` = `mg{n}` (Minispiel 1–10) bzw. `quiz{n}`.
- `giftId` = `g{seat}-{n}` (n = 1..Geschenkzahl).

## Befehle

Umschlag (vom Client, SignalR `Send`; die Sitzung ergibt sich aus der angemeldeten Verbindung):

```json
{ "commandId": "uuid", "expectedVersion": 17, "command": { "type": "Roll", "turnId": "s1-r1-p2" } }
```

| Typ | Payload | Prüfung |
|---|---|---|
| `ConfigurePlayers` | `players: [{name, figure, giftCount}] ×5` | Lobby, Figuren eindeutig, Name 1–20 Zeichen, giftCount 4–6 |
| `StartGame` | – | Lobby |
| `Roll` | `turnId` | AwaitRoll, turnId = aktueller Zug |
| `ResolveField` | `turnId, outcome: Done\|Correct\|Wrong\|Skip, targetSeat?` | ResolveField; Wichtel braucht `targetSeat ≠ aktiv` oder `Skip` |
| `OpenMinigameInput` | `taskId` | MinigameIntro |
| `SubmitAnswer` | `taskId, seat, value` | GroupInput/FinalQuiz-Input, **keine Versionsprüfung**; eine Abgabe je (taskId, seat), erneute Abgabe ersetzt die alte bis `CloseInput` |
| `SetVoteTotals` | `taskId, totals: {seat: count}` | „Wer würde eher?“ im Papiermodus |
| `PantomimeTimer` | `taskId, action: Start\|Pause\|Reset` | Pantomime |
| `CloseInput` | `taskId, pantomimeGuesser?: seat\|null, manualWinners?: seat[]` | GroupInput; berechnet Ergebnis |
| `ReopenInput` | `taskId` | GroupReveal → GroupInput (Korrektur), Abgaben bleiben |
| `ConfirmMinigame` | `taskId` | GroupReveal; bucht Sterne genau einmal |
| `SubmitDuelTip` | `taskId, seat, tipSeat\|null` | Duell, MinigameIntro oder `Tipping`; **keine Versionsprüfung**; Controller nur eigener Platz, Host jeder; `seat` zuschauend, `tipSeat` ein Duellant (`null` löscht); änderbar bis zur Sperre |
| `StartDuelRound` | `taskId` | Host, GroupInput, `Tipping`/`BetweenRounds` (Tischduell nur `Tipping`); sperrt Tipps, `round + 1`, Reaktion: neue Wartezeit 2000–5000 ms |
| `SubmitReaction` | `taskId, round, seat, reactionMs\|null, falseStart` | Reaktionsduell, `RoundOpen`, `round` = aktuelle Runde; **keine Versionsprüfung**; Duellant eigener Platz oder Host; `reactionMs` 0–60000 ohne Fehlstart |
| `SubmitSnowball` | `taskId, round, seat, peek, throw` (`Left\|Right\|Top`) | Schneeballduell, sonst wie `SubmitReaction` |
| `ReplayDuelRound` | `taskId` | Host, Reaktion/Schneeball in `RoundOpen`: Runde als `Aborted` (ohne Eingaben) vermerken und sofort neu starten |
| `DecideTableDuel` | `taskId, winnerSeat\|null` | Host, Tischduell in `Tipping`/`RoundOpen`; `null` = Unentschieden |

Duell-Eingaben sind je (Runde, Platz) endgültig: identische Wiederholung → angenommen ohne Änderung (auch nach der Auflösung der Runde); abweichend → `AlreadySubmitted`; andere Runde → `WrongRound`. Bei Duellen beendet `CloseInput` das Duell **ohne Wertung**; `ReopenInput` nimmt die entscheidende Runde bzw. Tischentscheidung zurück.
| `ConfirmGift` | `giftId` | GiftOpening, giftId = nächstes in Reihenfolge |
| `UndoGift` | `giftId` | GiftOpening, nur zuletzt bestätigtes dieser Bescherung |
| `FinishGifting` | – | GiftOpening, alle dieser Bescherung geöffnet |
| `Continue` | – | MissionReveal → FinalQuiz; FinalQuiz → erste Quizfrage (GroupInput) |
| `Pause` / `Resume` | – | s. o. |

Server-Verarbeitung je Sitzung serialisiert (ein `SemaphoreSlim` pro Sitzung):

1. `commandId` schon verarbeitet → gespeichertes Ergebnis zurück (Retry).
2. Rolle prüfen (Host-Token bzw. Geräte-Token → Sitz).
3. `expectedVersion ≠ version` → `Rejected(StaleVersion)` + aktueller Zustand (außer `SubmitAnswer`). Zwei verschiedene `Roll` für denselben Zug: der zweite ist veraltet → nur ein Wurf.
4. `GameEngine.Apply`.
5. In **einer** SQLite-Transaktion: Snapshot (version+1) und `ProcessedCommand` speichern.
6. Erst danach Ansichten an Gruppen senden.

## Ansichten (DTOs)

Getrennt erzeugt durch `ViewProjector`:

- **`BoardView`** (iPad / öffentlich): Phase, Etappe/Runde, Zug, aktiver Platz, Spieler (Name, Figur, Position, Sterne, Geschenke geöffnet/gesamt, verbunden?), letzter Wurf (`value, from, to, isBonus`), Feldkarte (Text der Frage/Aufgabe – öffentlich, da laut vorgelesen; **ohne Lösung**), Minispiel: Format, Frage, Abgabestatus je Platz (`submitted: bool`), Timer; in `GroupReveal` die freigegebenen Tipps (Schätzen), Stimmen-**Summen** (Wer würde eher), Lösung, Gewinner, Punkte. Bescherung: Reihenfolge, Fortschritt. Lichter 0–5. Schneesturm aktiv?
- **`PlayerView`** (Controller eines Sitzes): eigener Name/Figur/Sterne, Phase, ob eigene Eingabe erwartet wird, eigene Abgabe, Pantomime-Begriff **nur** für den Darsteller, eigene Mission.
- **`HostSecretView`** (nur Host, nur auf ausdrückliche Anforderung mit Sitz, für die Übergabeansicht): Pantomime-Begriff bzw. Mission eines Sitzes.
- **Siegerehrung:** `BoardView.results` nur in `Finished`: `standings` (Sterne, Rang, Sechsen, `minigameWins` ohne Duelle, `duelWins`, `duelTipsCorrect`, Wichtel, Quiz), `winners`, `timeline` (Abendverlauf). Der Verlauf stammt aus dem append-only `GameState.Timeline` (`TimelineEvent`: Zug bei `ResolveField`, Minispiel/Duell/Quizfrage bei `ConfirmMinigame`, Lichterkette, Bescherung bei `FinishGifting`); Sternänderungen projiziert `ViewProjector` aus dem Ledger über `sourceId` (inkl. `…:snow`). Nur öffentliche Angaben (keine Missionen, Einzelstimmen, Einzelabgaben, Feldlösungen, Duell-Eingaben). Ältere Snapshots ohne `timeline` laden mit leerem Verlauf.
- **Duelle:** `BoardView.minigame.duel` (`DuelBlock`: Duellanten, Stufe, öffentliche Tipps, Runde, `submitted` je Duellant, `goDelayMs` der offenen Reaktionsrunde, Rundensiege, Historie aufgelöster Runden mit beiden Eingaben und Treffern, Tischduell-Karte, Ergebnis). `PlayerView.duel` (`PlayerDuelView`: Rolle, Gegenüber, `canTip`/`myTip`, `canSubmit`, `goDelayMs`, eigene Eingabe der offenen Runde, `opponentSubmitted` (nur ob, nie was), Figuren der Duellanten, Tischduell-Karte, `doubled`, `myAward` nach der Entscheidung, öffentliche Historie). Typen: `web/src/types/views.ts`.

Nie öffentlich: Schätzwerte vor `CloseInput`, Zuordnung von Stimmen (auch nach Auflösung nicht), Lösungen vor Reveal, Missionen, Pantomime-Begriff, Schneeballwahlen und Reaktionszeiten vor der Auflösung der Runde (auch nicht in der `PlayerView` des Gegenübers; abgebrochene Runden zeigen nie Eingaben).

## Sitzungen, Geräte, Sicherheit

- Höchstens eine **Hauptsitzung** (`kind=Main`) und beliebige **Proberunden** (`kind=Trial`, eigene Zeile). Neues Hauptspiel bei laufendem Spiel nur mit ausdrücklicher Bestätigung; altes wird archiviert, nicht gelöscht.
- **Host-Token**: 32 Byte Zufall, bei „Neues Spiel“ erzeugt, im iPad-`localStorage`. Nur der Hash liegt in der DB.
- **Beitrittscode**: 6 Zeichen, im QR-Code (`http://<LAN-IP>:<Port>/play?code=ABC123`). Gibt nur Beitrittsrecht.
- **Geräte-Token**: beim Platz-Übernehmen erzeugt (`POST /api/join {code, seat}`); ein Platz hat höchstens ein Gerät. Host kann Platz freigeben.
- Logs enthalten keine Tokens, Antworten, Lösungen.

## Transport

- REST: `GET /health`, `GET /api/sessions/main` (existiert? Phase, Version), `POST /api/sessions {replaceExisting}` (neu, liefert Host-Token; 409 `ActiveGameExists`), `POST /api/sessions/trial` (gestartete Proberunde), `GET /api/sessions/{id}/join-info` (Header `X-Host-Token`; LAN-URL, Code, QR als SVG, belegte Plätze), `GET /api/join/{code}` (Plätze mit Name/Figur/belegt), `POST /api/join {code, seat}` (Geräte-Token; 409 `SeatTaken`), `POST /api/sessions/{id}/seats/{seat}/release` (Host).
- SignalR `/hub`: `AttachBoard(sessionId, hostToken)`, `AttachController(sessionId, deviceToken)`, `Send(envelope) → CommandResult`, `RequestSecret(seat)` (Host), `ShareShot(shot)` (Handy im offenen Geschicklichkeitsduell; nur zur Ansicht, ohne Punkte, nicht gespeichert, nicht geloggt). Server → Client: `Board(BoardView)`, `Player(PlayerView)`, `Shot(SkillShotView)` (nur an das iPad).
- Wiederverbindung: SignalR `withAutomaticReconnect` + nach jedem Reconnect erneut `Attach*`, das sofort die aktuelle Ansicht liefert. Ohne Verbindung deaktiviert der Client schreibende Knöpfe.

## Speicherung

SQLite unter `/data/merryroll.db` (Volume).

| Tabelle | Spalten |
|---|---|
| `Sessions` | `Id, Kind, JoinCode, HostTokenHash, Version, StateJson, CreatedAt, UpdatedAt, ArchivedAt` |
| `ProcessedCommands` | `SessionId, CommandId, ResultJson, CreatedAt` (PK SessionId+CommandId) |
| `Devices` | `SessionId, Seat, DeviceTokenHash, ClaimedAt` |

Snapshot + Befehl in einer Transaktion, `PRAGMA journal_mode=WAL`. Initialisierung per `EnsureCreated` bzw. Migration beim Start. Backup = Kopie der DB-Datei (`sqlite3 .backup`).

## Inhalte

JSON-Dateien je Deck (`questions`, `actions`, `snow`, `estimate`, `wouldRather`, `pantomime`, `finalQuiz`, `missions`) unter `content/default/` und optional `content/local/`. Jede Karte hat eine stabile `id`. Beim Start validiert (Pflichtfelder, eindeutige IDs, genug Karten für 10 Minispiele); Fehler werden geloggt, ungültige Karten übersprungen, das Spiel startet trotzdem. Lösungen bleiben auf dem Server.
