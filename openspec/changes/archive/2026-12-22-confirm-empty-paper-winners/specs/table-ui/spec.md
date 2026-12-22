## ADDED Requirements

### Requirement: TU-28 Gewinner der Papierabstimmung bestätigen
Sind bei „Wer würde eher …?“ Papierstimmen eingetragen, MUST das iPad neben „Auflösen“ die Zahl der gewählten Gewinner zeigen. Ist niemand gewählt, MUST es vor dem Auflösen nachfragen; Abbrechen MUST zur Auswahl zurückführen, ohne etwas zu verändern.

#### Scenario: Niemand angetippt
- **GIVEN** Papierstimmen sind gespeichert und kein Gewinner ist gewählt
- **WHEN** die Spielleitung „Auflösen“ antippt
- **THEN** fragt das iPad, ob wirklich niemand Sterne bekommt

#### Scenario: Zwei Gewinner gewählt
- **WHEN** zwei Personen als Gewinner angetippt sind
- **THEN** steht dort „2 Gewinner gewählt“ und „Auflösen“ löst ohne Rückfrage auf
