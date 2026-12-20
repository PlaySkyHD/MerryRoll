# controllers Specification

## Purpose
iPhones als optionale, geheime Eingabegeräte, die nie zur Voraussetzung für den Spielfortschritt werden.

## Requirements

### Requirement: CO-01 Beitritt
Ein Telefon MUST über QR-Code oder Code + Adresse beitreten und einen freien Platz wählen können. Ein belegter Platz MUST abgelehnt werden, bis die Spielleitung ihn freigibt.

#### Scenario: Doppelte Übernahme
- **WHEN** ein zweites Telefon denselben Platz wählt
- **THEN** erscheint „Dieser Platz ist schon verbunden“

### Requirement: CO-02 Private Eingabe
Das Telefon MUST nur die eigene Eingabe, den eigenen Pantomime-Begriff und die eigene Mission zeigen und erneute Abgaben bis zum Eingabeschluss erlauben.

#### Scenario: Abgabe ändern
- **WHEN** eine Person ihren Tipp ändert
- **THEN** zählt nur der neue Tipp

### Requirement: CO-03 Wiederverbindung
Nach Standby oder Netzverlust MUST das Telefon automatisch neu verbinden und den aktuellen Stand zeigen; ohne Verbindung sind Eingaben deaktiviert mit Hinweis.

#### Scenario: T08 Standby
- **WHEN** ein Telefon während einer Eingabe in Standby geht und zurückkommt
- **THEN** zeigt es den aktuellen Stand und die Runde wurde nicht blockiert
