# Status

Stand: 21.12.2026 (Duell-Regeln ohne Duell-UI). Legende: ✅ implementiert und automatisch geprüft · 🟡 implementiert, nur teilweise geprüft · ⬜ offen · 🔒 nur am echten Gerät prüfbar.

## Spiellogik (src/MerryRoll.Domain)

| Bereich | Status | Nachweis |
|---|---|---|
| Lobby, Spieler, Figuren eindeutig | ✅ | `TurnTests` |
| Würfeln, Sechs-Bonus, Rundweg (T01, T02) | ✅ | `TurnTests` |
| Feldaktionen inkl. Überspringen, leeres Deck | ✅ | `BoardTests` |
| Runden, Minispiele, Lichter, Bescherung (T03, T04) | ✅ | `RoundTests` |
| Schätzen / Wer würde eher / Pantomime / Schneesturm (T07) | ✅ | `MinigameTests` |
| Missionen, Quiz, Siegerehrung, Pause, Proberunde | ✅ | `FinaleTests` |
| Duelle (Reaktion, Schneeball, Tisch): Paarung, Tipps, Wertung, Unentschieden, Schneesturm, Idempotenz, Notausgang, Geheimhaltung | ✅ | `DuelTests`, `ViewTests.T09_snowball_…`, `ViewTests.Pending_reaction_…` |
| Simulation 8 kompletter Partien mit Seeds (inkl. Duelle mit Zufallseingaben, jede Person genau 2 Duelle) | ✅ | `SimulationTests` |

## Server (src/MerryRoll.Server)

| Bereich | Status | Nachweis |
|---|---|---|
| SQLite-Snapshot + verarbeitete Befehle atomar | ✅ | `ServerTests.T05_…` |
| Idempotenz, Versionsprüfung, Doppel-Wurf (T01) | ✅ | `ServerTests` |
| Gleichzeitige Abgaben, Geheimhaltung (T06) | ✅ | `ServerTests.T06_…` |
| Rollen/Rechte, Missionen/Pantomime privat (T09) | ✅ | `ServerTests.T09_…`, `Pantomime_term_…` |
| Neues Spiel nur mit Bestätigung, Proberunde getrennt | ✅ | `ServerTests.New_game_…` |
| Content-Loader mit Repository-Inhalten (inkl. `tableDuels`) | ✅ | `ServerTests.Health_…` |
| Schneeballduell über den Hub: Tipps, verdeckte Wahl, Auflösung, Wertung | ✅ | `ServerTests.Snowball_duel_round_trip_…` |
| QR-Code / LAN-Adresse | 🟡 | im Container geprüft, Scan mit echtem iPhone offen |

## Frontend (web/)

| Bereich | Status |
|---|---|
| 3D-Brett, 2D-Fallback (Vorschau mit Testdaten) | ✅ 30 Vitest, Screenshots |
| Verbindungsschicht (Reconnect, Retry gleiche commandId) | ✅ 4 Vitest |
| Spielablauf am iPad (Lobby bis Siegerehrung) | ✅ Playwright: komplette Proberunde, Neues-Spiel-Bestätigung, Reload/Fortsetzen, 3D-Brett, Papierabstimmung |
| Duelle am iPad (Change `add-duel-minigames`, Aufgabe 5): Einleitung mit „VS“, Tipps, geteiltes iPad fürs Reaktionsduell, Schneeball-Übergabe mit Animation, Tischduell, Auflösung, Notausgang | 🟡 Vitest `duel.test.ts` (15), Duell-Klänge in `cues.test.ts`; Playwright: Proberunde mit Schneeballduell nur am iPad (3 Runden, Sterne geprüft), Reaktionsduell auf dem geteilten iPad (Fehlstart, Neustart, Notausgang + Korrigieren), kompletter Abend mit allen 5 Duellen (inkl. Tischduell-Unentschieden). 🔒 Touch-Timing und gleichzeitiges Tippen auf dem echten iPad nicht geprüft (Tests tippen nacheinander per CDP-Touch) |
| Controller am iPhone | ✅ Playwright: Beitritt, Abgabe/Ändern, offline/online, belegter Platz, Freigabe, Pantomime nur für Darsteller |
| Kompletter Hauptabend (5 Etappen) über iPad-UI + 2 Handys (SE, 16 Pro Max), Geschenke 5/6/5/6/5, Missionen, Reload, Offline, Pause | ✅ `e2e/evening.spec.ts` (2D-Brett) |
| Handy-Layout auf SE 375×667, 320×568, 15 Pro, 16 Pro Max | ✅ `e2e/phone-sizes.spec.ts` |
| iPad-Layout 1366×1024 (iPad Pro 12,9″) | ✅ Standard-Viewport aller iPad-Tests |
| Optik Abendstimmung, Baum mit 5 Lichterketten | ✅ Screenshots 1366×1024; renderer.info 141 Draw Calls |
| Ton (Change `add-board-sounds`): synthetisierte Klänge am iPad, Ton-Knopf mit Lautstärke/Kaminknistern, leise Handy-Hinweise | 🟡 79 Vitest (Zuordnung, Geheimhaltung, Synthese, Einstellungen, Director); Playwright nur mit Protokoll statt Ton (kein AudioContext, Ton aus bleibt nach Reload); Web-Audio-Weg einmal in Chromium auf dem Pi per Skript geprüft (Wiedergabe ohne Fehler, Abbrechen, Stumm, Knistern, Fortsetzen nach suspend). **Nicht gehört**, nicht am iPad/iPhone geprüft |

## Betrieb

| Bereich | Status |
|---|---|
| Docker-Image ARM64 auf dem Pi 5 gebaut (507 MB) | ✅ 20.12., `docker build` |
| Container: /health ok, Healthcheck „healthy“, Spielstand nach `docker restart` erhalten | ✅ 20.12., Test-Volume |
| `docker compose up` mit host-Netzwerk (Port 8098 zum Test) | ✅ 20.12.: /health ok, QR-Link `http://192.168.178.134:…/play?code=…` (LAN statt Docker/Tailscale) |

## Gerätetests (🔒, alle offen)

- T08 Mischbetrieb mit echten iPhones, Standby
- T10 WebGL/Ton/Foto auf dem iPad – Ton: Freigabe mit erstem Tippen, Lautstärke, Klangcharakter, Sperren/Entsperren, Stummschalter; Handy-Hinweise leise und erst nach Tippen
- T11 Etappe am echten iPad mit fünf Personen: Zeit, Lesbarkeit, FPS
- QR-Beitritt im Heim-WLAN

## Letzter Gesamtlauf (20.12., nach Texturen Runde 2 und .NET 11 GA, ohne Parallel-Last)

- `dotnet test` (SDK 11.0.101): Domain 56/56, Server 9/9
- `npm run typecheck`: ok · `npm test`: 166/166 (inkl. Ton)
- `npm run e2e` (iPad 1366×1024): 10/10 in 10,1 min (nach Ton, Erzähl-mal-Karten, Rahmen-Fixes). Davor einmal 9/10: „Wer würde eher …? mit Papierstimmen" rot (Text „je +2 Sterne" fehlte nach dem Auflösen); einzeln danach 10/10 grün (2 + 8 Wiederholungen). Der Test prüft jetzt jedes Gewinner-Antippen einzeln.
- Docker-Image (ARM64, 508 MB) mit .NET 11.0.1-Runtime gebaut; Container auf Testport: healthy, `/` 200. Seit 20.12. läuft `docker compose up -d` auf dem Pi (Port 8080, `restart: unless-stopped`), erreichbar unter http://192.168.178.134:8080.

## Lauf Duell-UI am iPad `add-duel-minigames` Aufgabe 5 (21.12.)

- `npm run typecheck` ok · `npm test` 214/214 · `npm run build` ok
- Playwright (E2E_PORT=5198, Chromium/SwiftShader, 2D-Brett): `table.spec.ts` + `evening.spec.ts` + `smoke.spec.ts` 8/8 in 12,3 min (Abend 4,7 min mit allen 5 Duellen am iPad, Tischduell unentschieden)
- Nicht geprüft: echtes iPad (Touch-Latenz, gleichzeitiges Tippen beider Hälften, `prefers-reduced-motion`, Klänge hörbar)

## Lauf Duell-Regeln `add-duel-minigames` (21.12., Phase 1 ohne UI)

- `dotnet test`: Domain 96/96, Server 10/10 · `python3 content/validate.py` ok (10 Tischduelle)
- `npm run typecheck` ok · `npm test` 171/171 · `npm run build` ok · Playwright `e2e/smoke.spec.ts` 1/1 (E2E_PORT=5197) · `openspec validate --all --strict` ok
- **Nicht gelaufen:** `e2e/evening.spec.ts` und weitere Abend-/Proberunden-Tests – sie scheitern erwartungsgemäß, bis die Duell-UI existiert (Proberunde beginnt jetzt mit einem Schneeballduell).

## Lauf Ton-Change `add-board-sounds` (20.12.)

- `npm run typecheck` ok · `npm test` 166/166 (davon 79 neu für Ton) · `npm run build` ok · `openspec validate --all --strict` ok
- Playwright `table.spec.ts` + `phone.spec.ts` (E2E_PORT=5196): Lauf 1 7/7 (5,8 min, Build vor dem Nachhall-Fix, der nur echtes Web Audio betrifft); Lauf 2 nach dem Fix 6/7 – rot nur der bekannte Papier-Abstimmungstest, einzeln danach 3/3 grün
- Ton selbst nicht gehört; kein Test auf iPad/iPhone

## Bekannte Einschränkungen

- Gesamter Abend automatisch nur auf dem 2D-Brett geprüft (Software-Rendering auf dem Pi zu langsam für 3D über 50 Züge).
- Bei fünf Figuren auf einem Seitenfeld stehen die äußeren leicht neben dem Feld im Schnee; bei zwei Figuren verdeckt eine große vordere Figur Teile des Feldsymbols.

- Papier-Abstimmungstest war einmal rot (1 von 13 Läufen, nur im Gesamtlauf); beim Ton-Change (20.12.) erneut einmal rot im zweiten Lauf von table+phone (gleiche Stelle „je +2 Sterne“), danach einzeln 3/3 grün; Ursache nicht gefunden, vermutlich ein verlorenes Gewinner-Antippen unter Last. Bei der Generalprobe Gewinner antippen (Knopf zeigt „Gewinnt ★") und dann „Auflösen" bewusst prüfen.

## Nächster konkreter Test

Generalprobe laut `docs/spielanleitung.md`: echtes iPad Pro + fünf iPhones im Heim-WLAN, Proberunde mit Zeitmessung (T11), Standby eines Handys (T08), FPS-Eindruck am iPad (T10/T11).
