## MODIFIED Requirements

### Requirement: ST-01 Spieleinrichtung
Eine neue Partie MUST mit fünf Plätzen in fester Sitzreihenfolge starten (Standard Papa, Mama, Nic, Bruder, Schwester). Namen, Figur und Geschenkzahl (4–15) SIND je Platz änderbar; jede der fünf Figuren DARF nur einmal vergeben sein.

#### Scenario: Doppelte Figur
- **WHEN** der Host zwei Plätzen dieselbe Figur zuweist
- **THEN** wird `ConfigurePlayers` mit `DuplicateFigure` abgelehnt und der Zustand bleibt unverändert

#### Scenario: Start
- **WHEN** der Host in der Lobby `StartGame` sendet
- **THEN** ist Phase `AwaitRoll`, Etappe 1, Runde 1, Platz 0 aktiv, alle Figuren auf Feld 0, alle Sterne 0

#### Scenario: Geschenkzahl außerhalb des Bereichs
- **WHEN** der Host 3 oder 16 Geschenke einträgt
- **THEN** wird `ConfigurePlayers` mit `InvalidPayload` abgelehnt
