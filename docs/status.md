# Status

Stand: 20.12.2026. Legende: ✅ implementiert und automatisch geprüft · 🟡 implementiert, nur teilweise geprüft · ⬜ offen · 🔒 nur am echten Gerät prüfbar.

## Spiellogik (src/MerryRoll.Domain)

| Bereich | Status | Nachweis |
|---|---|---|
| Lobby, Spieler, Figuren eindeutig | ✅ | `TurnTests` |
| Würfeln, Sechs-Bonus, Rundweg (T01, T02) | ✅ | `TurnTests` |
| Feldaktionen inkl. Überspringen, leeres Deck | ✅ | `BoardTests` |
| Runden, Minispiele, Lichter, Bescherung (T03, T04) | ✅ | `RoundTests` |
| Schätzen / Wer würde eher / Pantomime / Schneesturm (T07) | ✅ | `MinigameTests` |
| Missionen, Quiz, Siegerehrung, Pause, Proberunde | ✅ | `FinaleTests` |
| Simulation 8 kompletter Partien mit Seeds | ✅ | `SimulationTests` |

## Server (src/MerryRoll.Server)

| Bereich | Status | Nachweis |
|---|---|---|
| SQLite-Snapshot + verarbeitete Befehle atomar | ✅ | `ServerTests.T05_…` |
| Idempotenz, Versionsprüfung, Doppel-Wurf (T01) | ✅ | `ServerTests` |
| Gleichzeitige Abgaben, Geheimhaltung (T06) | ✅ | `ServerTests.T06_…` |
| Rollen/Rechte, Missionen/Pantomime privat (T09) | ✅ | `ServerTests.T09_…`, `Pantomime_term_…` |
| Neues Spiel nur mit Bestätigung, Proberunde getrennt | ✅ | `ServerTests.New_game_…` |
| Content-Loader mit Repository-Inhalten | ✅ | `ServerTests.Health_…` |
| QR-Code / LAN-Adresse | 🟡 | nur Code vorhanden, Gerätetest offen |

## Frontend (web/)

| Bereich | Status |
|---|---|
| 3D-Brett, 2D-Fallback (Vorschau mit Testdaten) | ✅ 30 Vitest, Screenshots |
| Verbindungsschicht (Reconnect, Retry gleiche commandId) | ✅ 4 Vitest |
| Spielablauf am iPad (Lobby bis Siegerehrung) | ⬜ |
| Controller am iPhone | ⬜ |
| Playwright-Abläufe | ⬜ |

## Betrieb

| Bereich | Status |
|---|---|
| Docker-Image ARM64 auf dem Pi 5 gebaut (507 MB) | ✅ 20.12., `docker build` |
| Container: /health ok, Healthcheck „healthy“, Spielstand nach `docker restart` erhalten | ✅ 20.12., Test-Volume |
| `compose.yaml` mit host-Netzwerk | 🟡 noch nicht mit `docker compose up` gestartet |

## Gerätetests (🔒, alle offen)

- T08 Mischbetrieb mit echten iPhones, Standby
- T10 WebGL/Ton/Foto auf dem iPad
- T11 Etappe am echten iPad mit fünf Personen: Zeit, Lesbarkeit, FPS
- QR-Beitritt im Heim-WLAN
