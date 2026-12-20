## 1. Domäne

- [x] 1.1 Solution, Domain- und Testprojekt anlegen
- [x] 1.2 Tests T01/T02: Wurf, Sechs-Bonus, Rundweg-Modulo, kein Extrazug
- [x] 1.3 Feldaktionen (Stern, Frage, Aktion, Wichtel, Schnee) inkl. Überspringen und leerem Deck
- [x] 1.4 Runden, Minispiel-Auslösung, Lichter, Bescherung mit Rotation und 6. Geschenk (T03, T04)
- [x] 1.5 Minispiele Schätzen/Wer würde eher/Pantomime inkl. Gleichstand und Schneesturm (T07)
- [x] 1.6 Missionen, Abschlussquiz, Siegerehrung, Pause
- [x] 1.7 Simulation kompletter Partien mit festen Seeds (Endlichkeit, 50 Züge, Geschenke genau einmal, Punkte ≥ 0)

## 2. Server

- [x] 2.1 SQLite-Speicherung (Snapshot + ProcessedCommands), Idempotenz, Versionsprüfung, Sperre pro Sitzung
- [x] 2.2 Host-Token, Sitzungen anlegen/fortsetzen/archivieren, Proberunde getrennt
- [x] 2.3 Content-Loader mit Validierung und Fallbacks
- [x] 2.4 Views (BoardView ohne Geheimnisse), SignalR-Hub, REST, Health
- [x] 2.5 Integrationstests mit echter SQLite: Neustart ohne Doppelwertung (T05), Retry, konkurrierende Abgaben (T06)

## 3. Dokumentation

- [x] 3.1 docs/status.md aktualisieren
