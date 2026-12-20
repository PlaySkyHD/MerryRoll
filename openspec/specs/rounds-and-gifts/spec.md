# rounds-and-gifts Specification

## Purpose
Etappen, Runden, Lichterketten und Bescherungen: der gemeinsame Fortschritt des Abends, bei dem jede Person garantiert alle eigenen Geschenke öffnet.

## Requirements

### Requirement: RG-01 Runden und Minispiele
Eine Partie MUST aus 5 Etappen mit je 2 Runden bestehen; in jeder Runde würfelt jede Person genau einmal in Sitzreihenfolge. Nach dem fünften Zug einer Runde MUST genau ein Minispiel beginnen.

#### Scenario: T03 Eine Etappe
- **WHEN** zehn Züge einer Etappe gespielt sind
- **THEN** wurden genau zwei Minispiele gespielt, eine weitere Lichterkette leuchtet und die Bescherung läuft

### Requirement: RG-02 Lichterketten
Nach dem zweiten Minispiel einer Etappe MUST die Lichterkette mit der Nummer der Etappe leuchten, unabhängig vom Punktestand.

#### Scenario: Licht nach Etappe 3
- **WHEN** das zweite Minispiel der Etappe 3 bestätigt ist
- **THEN** leuchten 3 von 5 Lichterketten

### Requirement: RG-03 Bescherung
In jeder Bescherung MUST jede Person ein eigenes Geschenk öffnen; der Beginn rotiert je Etappe um einen Platz. In Etappe 5 öffnen Personen mit 6 Geschenken nach dem ersten Durchgang ihr sechstes. Nur eine bewusste Bestätigung markiert ein Geschenk als geöffnet; die letzte Bestätigung einer Bescherung ist rückgängig machbar.

#### Scenario: Rotation
- **WHEN** die Bescherung der Etappe 2 beginnt
- **THEN** ist die Reihenfolge Platz 1, 2, 3, 4, 0

#### Scenario: T04 Ganze Partie
- **GIVEN** Geschenkzahlen 5, 6, 5, 6, 5
- **WHEN** eine komplette Partie gespielt wird
- **THEN** gab es 50 Züge, 10 Minispiele, 5 Bescherungen und genau 27 bestätigte Geschenke, danach das Finale

#### Scenario: Keine automatische Schließung
- **WHEN** noch nicht alle Geschenke der Bescherung bestätigt sind
- **THEN** wird `FinishGifting` mit `GiftsPending` abgelehnt und es gibt keinen Countdown
