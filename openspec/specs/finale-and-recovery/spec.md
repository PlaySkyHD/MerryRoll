# finale-and-recovery Specification

## Purpose
Abschluss des Abends mit Missionen, Abschlussquiz und Siegerehrung sowie Pause, Wiederaufnahme und eine Proberunde, die den echten Spielstand nie berührt.

## Requirements

### Requirement: FR-01 Abschlussquiz
Nach der fünften Bescherung (und gegebenenfalls der Missionsauflösung) MUST ein Abschlussquiz mit drei Fragen folgen; jede richtige Antwort gibt 1 Stern.

#### Scenario: Quiz
- **WHEN** eine Person zwei von drei Fragen richtig beantwortet
- **THEN** erhält sie 2 Sterne

### Requirement: FR-02 Siegerehrung
Die Siegerehrung MUST alle fünf Personen mit Sternen und mindestens einer Statistik zeigen; höchste Sternzahl gewinnt, Gleichstand ergibt gemeinsame Sieger. Sie bleibt bis zu einer bewussten Aktion sichtbar.

#### Scenario: T07 Gemeinsame Sieger
- **WHEN** zwei Personen mit je 24 Sternen vorne liegen
- **THEN** werden beide als Sieger angezeigt

### Requirement: FR-03 Pause
Der Host MUST jederzeit nach Spielbeginn pausieren können; die vorherige Phase bleibt gespeichert und wird mit `Resume` fortgesetzt.

#### Scenario: Pause während Minispiel
- **WHEN** während der Eingabe pausiert und fortgesetzt wird
- **THEN** sind alle bisherigen Abgaben erhalten

### Requirement: FR-04 Fortsetzen und Neues Spiel
Eine laufende Partie MUST nach Neuladen oder Neustart fortsetzbar sein. Ein neues Spiel DARF eine laufende Partie nur nach ausdrücklicher Bestätigung ersetzen; die alte wird archiviert, nicht gelöscht.

#### Scenario: Neues Spiel ohne Bestätigung
- **WHEN** eine Partie läuft und „Neues Spiel“ ohne Bestätigung angefordert wird
- **THEN** wird abgelehnt mit `ActiveGameExists`

### Requirement: FR-05 Proberunde
Die Proberunde MUST in einer getrennten Sitzung mit festen Beispieldaten, genau einer Etappe und einem Kurzfinale laufen und DARF den echten Spielstand nie verändern.

#### Scenario: Proberunde neben echter Partie
- **GIVEN** eine laufende Hauptpartie
- **WHEN** eine Proberunde gestartet und gespielt wird
- **THEN** ist die Hauptpartie unverändert (gleiche Version)

### Requirement: FR-06 Missionen
Ist die Missionsfunktion aktiv, MUST jede Person eine geheime Mission erhalten, die nur ihr gezeigt wird; vor dem Quiz können Missionen freiwillig aufgedeckt werden, ohne Wertung.

#### Scenario: Mission geheim
- **WHEN** die Brettansicht erzeugt wird
- **THEN** enthält sie keine Missionstexte
