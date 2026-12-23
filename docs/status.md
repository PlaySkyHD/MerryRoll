# Status

Stand: 21.12.2026 (Geschicklichkeitsduelle mit vier Spielen, Geräuschen und Übungsseite `/ueben` abgeschlossen, Change `add-skill-duels` archiviert; Nic hat die Spiele am iPhone ausprobiert und freigegeben). Legende: ✅ implementiert und automatisch geprüft · 🟡 implementiert, nur teilweise geprüft · ⬜ offen · 🔒 nur am echten Gerät prüfbar.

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
| Siegerehrung: Duellsiege getrennt von Minispielsiegen, Tipps richtig; Abendverlauf (append-only `GameState.Timeline`, nur Öffentliches, erst in `Finished`, alte Snapshots ladbar) – Change `add-results-timeline` | ✅ | `ResultsTimelineTests` (12), `SimulationTests` (Verlauf vollständig, Sterne = Ledger) |
| Geschicklichkeitsduelle (Change `add-skill-duels`): neue Reihenfolge, alte Spielstände, Seed/Versuche je Runde, Zwischenstände, Endergebnis einmalig, Host-Eingabe/-Korrektur, Unentschieden, Korrigieren, Ohne Wertung, Anderes Duell | ✅ | `SkillDuelTests`, `SimulationTests` (inkl. zufälligem Wechsel) |
| Duellspiele, zweite Fassung (Change `duel-games-next-level`): neue Szenen, Physik-Feinschliff, gemeinsame Kopfzeile, Figuren in Reaktions-/Schneeballduell und Live-Stand | 🟡 Vitest (373 gesamt), Playwright komplett, Screenshots SE 375×667 und iPad 1366×1024 angesehen. 🔒 Wischgefühl, Schwierigkeit und Bildrate am echten iPhone/iPad offen |
| Würfelwurf mit Physik (Change `physical-die-throw`): Aufnehmen, Wurf, Ausrollen, Ergebniszahl, Klackern je Aufprall | 🟡 Vitest (415 gesamt), Playwright Tisch und Abend, Bildfolge zweier Würfe angesehen. 🔒 Flüssigkeit und Klang am echten iPad offen |
| Weihnachtsmusik und vollere Klänge (Change `christmas-music`): neun Lieder, Stimmung je Phase, eigener Regler | 🟡 Vitest, Playwright komplett (15, auf dem PC), Pegel und Übergänge im Browser gemessen. 🔒 Klang, Lautstärke und Störfreiheit am echten iPad offen |
| Bewohner im Winterdorf (Change `village-residents`): elf Wichtel mit eigenem Alltag | 🟡 Vitest und Playwright komplett (Wege, Abstände zu Feldern und Würfelbahn), Nahaufnahmen angesehen, 117 Draw Calls. 🔒 Bildrate am echten iPad offen |
| Rückfrage bei Papierabstimmung ohne Gewinner (Change `confirm-empty-paper-winners`, TU-28) | ✅ | Vitest (475 gesamt), Playwright Papierabstimmung 4/4, Tisch und Abend 7/7 (22.12.) |
| Abwechslungsreiche Würfe und echte Haustüren (Change `varied-throws-and-doors`, TU-24/TU-27) | 🟡 | Vitest (526 gesamt), Playwright Tisch und Abend 7/7 (22.12.), Bildfolgen von vier Liegeplätzen und vier Türen angesehen. 🔒 Bildrate und Eindruck am echten iPad offen |
| Holzhacker mit Arbeitsablauf, Eisläufer mit verblassender Spur (Change `woodcutter-work`, TU-27) | 🟡 | Vitest (535 gesamt), Playwright Tisch und Abend (22.12.), Bildfolgen nah und aus der Spielkamera angesehen. 🔒 Eindruck am echten iPad offen |
| Zwei Holzstapel, Eisläufer fährt beim Wurf weiter (Change `two-woodpiles-calm-skater`, TU-27) | 🟡 | Vitest (579 gesamt), Playwright 3D-Brett und Hauptabend, Bildfolgen von Wurf und Holzarbeit angesehen. 🔒 Eindruck am echten iPad offen |
| Großes Finale auf dem 3D-Brett, kleine Kamerabewegungen (Change `grand-finale`, TU-32, TU-34) | 🟡 | Vitest, Playwright Hauptabend und 3D-Brett, Bildfolgen angesehen. 🔒 Bildrate, Klang von Raketen und Jubel am echten iPad offen |
| Timer und Zähler auf Karten (Change `card-timer`, TU-36, TU-37) | 🟡 | Vitest `cardTools.test.ts`; Playwright `card-tools.spec.ts` (starten, zurücksetzen, Zeit um, Klänge, Anhalten bei voller Anzahl). 🔒 Am echten iPad offen |
| Uhr lauter und eigener Regler im Ton-Menü (Change `clock-volume`, TU-38) | 🟡 | Vitest `settings.test.ts`; Playwright `table.spec.ts`. 🔒 Hörprobe am echten iPad offen |
| Hilfeseite „So geht’s“ mit Vorlesen (Change `help-page`, TU-39) | 🟡 | Vitest `narrator.test.ts`; Playwright `help.spec.ts` mit Teststimme. 🔒 Echte Stimme an iPad und iPhone offen |
| Podest für die Plätze 1 bis 3 im Finale (Change `victory-podium`, TU-35) | 🟡 | Vitest mit allen 541 möglichen Ranglisten; auf dem PC ganzer 3D-Abend, Überspringen, Wiederholen, Neuladen und Verbindungsverlust. Beim ersten Start ein kurzer Ruckler (auf dem PC rund 0,1 s). 🔒 Am echten iPad offen |
| Geschicklichkeitsduelle live auf dem iPad (Change `live-duel-replay`, TU-33) | 🟡 | Server-Tests `ShotRelayTests`, Vitest, Playwright `skill.spec.ts` mit simulierten Handys, auch mit Störungen mitten im Wurf (Pause, Neustart, Tausch, Abbruch, Funkpausen, Neuladen, Serverneustart; 23.12. auf dem PC). Nach Neuladen des iPads zeigt Plätzchen-Schnippen für diese Runde nur Punkte. 🔒 Mit echten iPhones und iPad offen |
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
| Geschicklichkeitsduell über den Hub: Live-Stand, Ergebnis, Wertung | ✅ | `ServerTests.Skill_duel_in_the_trial_…` |
| QR-Code / LAN-Adresse | 🟡 | im Container geprüft, Scan mit echtem iPhone offen |

## Frontend (web/)

| Bereich | Status |
|---|---|
| 3D-Brett, 2D-Fallback (Vorschau mit Testdaten) | ✅ 30 Vitest, Screenshots |
| Verbindungsschicht (Reconnect, Retry gleiche commandId) | ✅ 4 Vitest |
| Spielablauf am iPad (Lobby bis Siegerehrung) | ✅ Playwright: komplette Proberunde, Neues-Spiel-Bestätigung, Reload/Fortsetzen, 3D-Brett, Papierabstimmung |
| Duelle am iPad (Change `add-duel-minigames`, Aufgabe 5): Einleitung mit „VS“, Tipps, geteiltes iPad fürs Reaktionsduell, Schneeball-Übergabe mit Animation, Tischduell, Auflösung, Notausgang | 🟡 Vitest `duel.test.ts` (15), Duell-Klänge in `cues.test.ts`; Playwright: Proberunde mit Schneeballduell nur am iPad (3 Runden, Sterne geprüft), Reaktionsduell auf dem geteilten iPad (Fehlstart, Neustart, Notausgang + Korrigieren), kompletter Abend mit allen 5 Duellen (inkl. Tischduell-Unentschieden). 🔒 Touch-Timing und gleichzeitiges Tippen auf dem echten iPad nicht geprüft (Tests tippen nacheinander per CDP-Touch) |
| Geschicklichkeitsduelle (Change `add-skill-duels`): Hülle am Handy, Live-Stand/Übergabe/Punkte eintragen/„Anderes Duell“ am iPad, Schneeball-Zielwurf, Plätzchen-Schnippen, Kugel-Pong, Rodel-Golf, Übungsseite `/ueben` | 🟡 Vitest je Spiel und `registry.test.ts`; Playwright `e2e/skill.spec.ts` (Proberunde, zwei Handys 375×667 + Zuschauer + iPad-Übergabe), `evening.spec.ts` (alle Spiele öffnen am iPad), `practice.spec.ts` (Übungsseite 375×667, Zielwurf bis zum Ende, keine API-Aufrufe). 🔒 Wisch-Gefühl, Schwierigkeit und Dauer am echten iPhone nicht geprüft (Tests werfen per synthetischen Pointer-Events) |
| Controller am iPhone | ✅ Playwright: Beitritt, Abgabe/Ändern, offline/online, belegter Platz, Freigabe, Pantomime nur für Darsteller |
| Kompletter Hauptabend (5 Etappen) über iPad-UI + 2 Handys (SE, 16 Pro Max), Geschenke 5/6/5/6/5, Missionen, Reload, Offline, Pause | ✅ `e2e/evening.spec.ts` (2D-Brett) |
| Siegerehrung mit Statistik-Spalten und einblendbarem Abendverlauf (Filter je Person) | 🟡 Vitest `timeline.test.ts` (15); Playwright: kompletter Abend prüft Duellsiege/Tipps, 73 Verlaufseinträge, Gruppen Etappe 1–5 + Finale, Filter, Ausblenden; Screenshots 1366×1024 angesehen. 🔒 Lesbarkeit und Scrollen am echten iPad offen |
| Handy-Layout auf SE 375×667, 320×568, 15 Pro, 16 Pro Max | ✅ `e2e/phone-sizes.spec.ts` |
| iPad-Layout 1366×1024 (iPad Pro 12,9″) | ✅ Standard-Viewport aller iPad-Tests |
| 3D-Brett 2. Generation (Change `lively-board-visuals`): neue Figuren, Baum, Dorf, Licht, Ruhebewegung, Auflösungsautomatik | 🟡 Vitest (Bewegung, Figuren, Auflösung); Nahaufnahmen und Übersicht 1366×1024 angesehen (Software-Grafik); 98 Draw Calls, 457 k Dreiecke. 🔒 Bildrate am echten iPad offen: `/board?kind=Trial&debug` zeigt sie |
| Echte Geschenke unter dem Baum (Change `real-gift-counts`): 4–15 pro Person, gleichmäßig verteilt, Würfe mit mehr Abstand zum Baum | 🟡 Domain-Tests (Verteilung, Grenzen, alter Spielstand), Vitest `giftPile.test.ts` (genaue Zahl, Stapel, kein Treffer durch Würfel/Wichtel), Öffnen/Rückgängig im Browser geprüft, Bilder mit 20 bis 75 Geschenken angesehen; Playwright 3D-Brett und Hauptabend. 🔒 Am echten iPad nicht geprüft |
| 3D-Brett 3. Generation (reine Optik, 22.12.): Figuren, Felder, Würfel, Schneeboden, Dorf, Tannen, Wichtel, Schatten | 🟡 Vitest (570), Playwright 3D-Brett und Hauptabend, Nahaufnahmen und Übersicht angesehen (Software-Grafik, RTX 3070). Am echten iPad auf einer Messseite über `https`: rund 59 Bilder/s, Aufbau rund 1,7 s; über `http` lädt es deutlich länger (vor den letzten Einsparungen 12,1 s). 🔒 Im laufenden Spiel am iPad nicht geprüft |
| Verschlüsselte Adresse fürs iPad (Change `secure-board-address`): `https` neben `http`, Hinweis auf der Startseite | 🟡 Server-Tests (Zertifikat fehlt, kaputt, abgelaufen, QR-Adresse), Vitest (575), Playwright 3D-Brett und Hauptabend; in Chromium Hinweis, Wechsel und Live-Verbindung (`wss`) mit selbst signiertem Zertifikat geprüft. 🔒 Im Spiel am echten iPad offen |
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
- Geschicklichkeitsduelle am echten iPhone/iPad: Wischen (Stärke, Richtung, kein Scrollen/Zoomen), Lesbarkeit des Winds, Dauer ~30 s
- T11 Etappe am echten iPad mit fünf Personen: Zeit, Lesbarkeit, FPS
- QR-Beitritt im Heim-WLAN

## Lauf zum Change `add-results-timeline` (21.12.)

- `dotnet build`: 0 Warnungen · `dotnet test`: Domain 110/110, Server 10/10
- `npm run typecheck`: ok · `npx vitest run`: 237/237
- Playwright (E2E_PORT=5193): `evening.spec.ts` (kompletter Abend inkl. Verlauf) und `table.spec.ts`: 7/7 grün in 13,0 min (Abend 4,8 min); `phone*.spec.ts`/`smoke.spec.ts` in diesem Change nicht erneut gelaufen (nicht betroffen). Verlauf-Screenshots unter `/tmp/merryroll-timeline/` angesehen.
- Nicht am echten iPad geprüft.

## Letzter Gesamtlauf (21.12., nach den drei Duellen, ohne Parallel-Last)

- `dotnet test`: Domain 98/98, Server 10/10 (Server einmal 9/10, danach 3× grün – Einzelfall unter Last)
- `npm run typecheck`: ok · `npm test`: 214/214 · `npm run build`: ok · `openspec validate --all --strict`: ok
- `npm run e2e` (iPad 1366×1024 + Handys): 13/13 in 14,4 min, inkl. komplettem Hauptabend mit allen fünf Duellen am iPad, Schneeballduell und Reaktionsduell mit zwei Handys, Reaktionsduell auf geteiltem iPad.
- Duelle: Reaktionszeit, Touch-Latenz und gleichzeitiges Tippen auf echten iPhones/iPad **nicht geprüft** (Generalprobe).

## Bekannte Einschränkungen

- Der ganze Abend auf dem 3D-Brett läuft nur mit echter Grafikkarte automatisch (`EVENING_3D=1`, am 23.12. auf dem PC dreimal bis nach dem Finale); auf dem Pi nur auf dem 2D-Brett. Am echten iPad nicht geprüft.
- Pause während eines Geschicklichkeitsduells: Das Handy beginnt danach wieder bei Wurf 1 und überschreibt die bisherigen Würfe. Vor Heiligabend bewusst nicht geändert – in diesen Duellen nicht pausieren.
- Bei fünf Figuren auf einem Seitenfeld stehen die äußeren leicht neben dem Feld im Schnee; bei zwei Figuren verdeckt eine große vordere Figur Teile des Feldsymbols.

- Papier-Abstimmungstest war einmal rot (1 von 13 Läufen, nur im Gesamtlauf); beim Ton-Change (20.12.) erneut einmal rot im zweiten Lauf von table+phone (gleiche Stelle „je +2 Sterne“), danach einzeln 3/3 grün; wahrscheinliche Ursache ist der Schneesturm, der auf +4 verdoppelt (nicht bewiesen); der Test berücksichtigt das seit 22.12. Seit 22.12. zeigt das iPad die Zahl der gewählten Gewinner und fragt ohne Gewinner nach; in vier Läufen danach trat der Fehler nicht auf. Bei der Generalprobe Gewinner antippen (Knopf zeigt „Gewinnt ★") und dann „Auflösen" bewusst prüfen.

## Nächster konkreter Test

Generalprobe laut `docs/spielanleitung.md`: echtes iPad Pro + fünf iPhones im Heim-WLAN, Proberunde mit Zeitmessung (T11), Standby eines Handys (T08), FPS-Eindruck am iPad (T10/T11).
