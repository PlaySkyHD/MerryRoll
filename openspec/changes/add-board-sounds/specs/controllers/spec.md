## ADDED Requirements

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
