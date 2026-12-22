# session-and-turns Specification

## Purpose
Sitzungen, Spieler und Züge des Familienabends: wer dran ist, wie gewürfelt wird und wie Befehle sicher und genau einmal verarbeitet werden.

## Requirements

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

### Requirement: ST-02 Würfelzug
Würfeln MUST nur der Host im Zustand `AwaitRoll` für den aktuellen Zug können. Der Server zieht den Wert 1–6, bewegt die aktive Figur genau um diesen Wert auf dem Rundweg und führt die Feldaktion des Zielfelds aus.

#### Scenario: T01 Sechs mit Doppeltipp
- **GIVEN** Nic ist dran auf Feld 3 und der nächste Wurf ist 6
- **WHEN** zwei `Roll`-Befehle mit verschiedenen commandIds und derselben erwarteten Version eintreffen
- **THEN** wird genau einmal gewürfelt, Nic steht auf Feld 9, erhält genau einen Bonusstern plus die Feldaktion, und der zweite Befehl wird mit `StaleVersion` abgelehnt
- **AND** nach Abschluss der Feldaktion ist der nächste Platz dran (kein Extrazug)

#### Scenario: Controller würfelt
- **WHEN** ein Controller `Roll` sendet
- **THEN** wird der Befehl mit `Forbidden` abgelehnt

### Requirement: ST-03 Idempotente Befehle
Jeder schreibende Befehl MUST commandId, erwartete Version und die betroffene Zug- oder Aufgaben-ID tragen. Ein wiederholter Befehl mit bekannter commandId MUST das gespeicherte Ergebnis liefern, ohne den Zustand erneut zu ändern.

#### Scenario: Retry nach Verbindungsabbruch
- **WHEN** derselbe `ConfirmGift`-Befehl zweimal gesendet wird
- **THEN** ist das Geschenk einmal geöffnet und beide Antworten sind identisch

#### Scenario: Falscher Zug
- **WHEN** `Roll` mit einer turnId gesendet wird, die nicht der aktuelle Zug ist
- **THEN** wird er mit `WrongTurn` abgelehnt

### Requirement: ST-04 Atomare Speicherung
Zustand, Wertung und verarbeiteter Befehl MUST in einer Transaktion gespeichert sein, bevor eine Bestätigung oder Ansicht verschickt wird.

#### Scenario: T05 Neustart nach Geschenkbestätigung
- **GIVEN** ein Geschenk wurde bestätigt
- **WHEN** der Server neu startet und die Seite neu lädt
- **THEN** sind Spielstand, Sterne und geöffnete Geschenke identisch und der nächste zulässige Schritt ist verfügbar
