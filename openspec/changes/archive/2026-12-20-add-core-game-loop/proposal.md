## Why

Heiligabend 2026 soll die Familie fünf Etappen lang würfeln, spielen und Geschenke öffnen. Dafür braucht es eine vollständige, serverseitig entschiedene Spiellogik, die auch nur mit dem iPad funktioniert und weder Punkte noch Geschenke doppelt vergibt.

## What Changes

- Reine Spiellogik (Zustandsmaschine) für den kompletten Abend: Lobby, 50 Züge, 10 Minispiele (Schätzen, Wer würde eher, Pantomime), 5 Bescherungen, Missionsauflösung, Abschlussquiz, Siegerehrung, Pause.
- Server mit SQLite-Snapshot, idempotenten Befehlen, Host-Rolle und Proberunde.
- Bedienung zunächst vollständig über das iPad (Papiermodus); Controller folgen im Change `add-phone-controllers`.

## Capabilities

### New Capabilities

- `session-and-turns`: Sitzungen, Spieler, Züge, Würfel, Befehlsverarbeitung, Rollen.
- `board`: Rundweg mit 24 Feldern und Feldaktionen.
- `rounds-and-gifts`: Runden, Etappen, Lichterketten, Bescherungen.
- `minigames`: Schätzen, Wer würde eher, Pantomime, Schneesturm.
- `finale-and-recovery`: Missionen, Abschlussquiz, Siegerehrung, Pause, Speicherung, Neustart, Proberunde.

### Modified Capabilities

Keine.

## Non-Goals

- iPhone-Beitritt und private Ansichten (eigener Change).
- 3D-Darstellung (eigene Arbeit unter web/).
- Wertung von Missionen, weitere Minispiele, Editor, Langzeitstatistik.

## Abnahmetests

T01, T02, T03, T04, T05, T07 (Domäne/Server); T06 und T09 teilweise (Abgabe-Idempotenz, Host-Rechte).

## Impact

Neue Projekte `src/MerryRoll.Domain`, `src/MerryRoll.Server`, `tests/*`. Phasen, Befehle und DTOs wie in docs/architecture.md.
