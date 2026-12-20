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

### Requirement: CO-04 Leise Hinweise am Handy
Das Telefon MUST höchstens drei kurze, leise Hinweisklänge spielen: eigener Zug („du bist dran“), neue Eingabe offen und eigene Abgabe angekommen. Klänge MUST erst nach einer Berührung auf dem Telefon möglich sein und im Menü mit „Töne aus“ dauerhaft abschaltbar sein. Kein Klang MUST verraten, ob eine Eingabe richtig ist, wer darstellt oder wer welche Mission hat.

#### Scenario: Eigener Zug
- **WHEN** der Platz des Telefons am Zug ist
- **THEN** spielt das Telefon einen kurzen, leisen Hinweis

#### Scenario: Stumm geschaltet
- **WHEN** die Person im Menü „Töne aus“ gewählt hat und neu lädt
- **THEN** spielt das Telefon keinen Klang mehr

#### Scenario: Pantomime-Begriff
- **WHEN** das Telefon den eigenen Pantomime-Begriff oder eine Mission erhält
- **THEN** erklingt kein Klang
