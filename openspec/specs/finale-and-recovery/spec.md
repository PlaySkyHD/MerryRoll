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
Die Siegerehrung MUST alle fünf Personen mit Sternen und den Statistiken Sechsen, Minispielsiege, Duellsiege, richtige Duell-Tipps, verschenkte Wichtelsterne und richtige Quizantworten zeigen; höchste Sternzahl gewinnt, Gleichstand ergibt gemeinsame Sieger. Minispielsiege MUST nur Gruppen-Minispiele zählen, Duellsiege MUST getrennt gezählt werden. Sie bleibt bis zu einer bewussten Aktion sichtbar.

#### Scenario: T07 Gemeinsame Sieger
- **WHEN** zwei Personen mit je 24 Sternen vorne liegen
- **THEN** werden beide als Sieger angezeigt

#### Scenario: Duellsieg getrennt von Minispielsieg
- **GIVEN** Papa hat eine Schätzfrage und ein Duell gewonnen, Mama hat bei diesem Duell richtig getippt
- **WHEN** die Siegerehrung erzeugt wird
- **THEN** hat Papa 1 Minispielsieg und 1 Duellsieg, Mama 0 Minispielsiege, 0 Duellsiege und 1 richtigen Tipp

#### Scenario: Unentschieden zählt nicht
- **WHEN** ein Duell unentschieden endet
- **THEN** haben beide Duellanten dafür keinen Duellsieg und niemand einen richtigen Tipp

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
Ist die Missionsfunktion aktiv, MUST jede Person eine geheime Mission erhalten, die nur ihr gezeigt wird; vor dem Quiz können Missionen freiwillig aufgedeckt werden, ohne Wertung. Ein neuer Hauptabend MUST mit eingeschalteter Missionsfunktion beginnen, die in der Lobby abschaltbar ist; die Proberunde MUST ohne Missionen laufen.

#### Scenario: Mission geheim
- **WHEN** die Brettansicht erzeugt wird
- **THEN** enthält sie keine Missionstexte

#### Scenario: Neuer Abend
- **WHEN** der Host „Neues Spiel“ tippt
- **THEN** ist in der Lobby „Geheime Missionen“ eingeschaltet

### Requirement: FR-07 Abendverlauf
Der Server MUST während des Spiels ein nur anhängendes Protokoll der öffentlichen Ereignisse führen und in `Finished` im `ResultsBlock` als chronologischen Verlauf ausliefern. Jeder Eintrag MUST Etappe und Runde und die zugehörigen Sternänderungen (auch negative) aus dem Ledger tragen. Einträge entstehen erst bei endgültigem Ergebnis: je Zug bei `ResolveField`, je Minispiel, Duell und Quizfrage bei `ConfirmMinigame`, je Etappenende die Lichterkette, je Bescherung bei `FinishGifting`.

#### Scenario: Zug mit Schneeball
- **GIVEN** Mama hat 1 Stern, alle anderen 0
- **WHEN** Papa auf ein Schneefeld würfelt, die Schneeball-Karte zieht und der Host „Weiter“ tippt
- **THEN** enthält der Verlauf in Etappe 1, Runde 1 einen Zug von Papa mit Augenzahl, Start- und Zielfeld, Feldart, dem Kartentext und den Sternänderungen −1 für Mama und +1 für Papa

#### Scenario: Feldergebnis ohne Stern
- **WHEN** Papa eine Feldfrage falsch beantwortet
- **THEN** enthält der Verlauf den Zug mit Fragetext und Ergebnis `Wrong`, ohne Lösung und ohne Sternänderung

#### Scenario: Duell im Verlauf
- **WHEN** Papa ein Duell gegen Mama gewinnt, Nic richtig getippt hat und der Host bestätigt
- **THEN** enthält der Verlauf das Duell mit beiden Duellanten, Rundenstand, Papa als Sieger, +2 für Papa und +1 für Nic

#### Scenario: Bescherung und Lichterkette
- **WHEN** die erste Etappe endet und alle Geschenke bestätigt sind
- **THEN** enthält der Verlauf die erste Lichterkette und eine Bescherung mit allen fünf Geschenken in Öffnungsreihenfolge

#### Scenario: Abschlussquiz
- **WHEN** eine Quizfrage bestätigt wird
- **THEN** enthält der Verlauf die Frage, die richtige Antwort und die Personen mit richtiger Antwort

#### Scenario: Korrektur erscheint nicht
- **WHEN** der Host eine Auflösung mit „Korrigieren“ zurücknimmt oder ein Geschenk mit „Rückgängig“ und danach anders entscheidet
- **THEN** enthält der Verlauf nur das endgültige Ergebnis

### Requirement: FR-08 Verlauf ohne Geheimnisse
Der Verlauf ist öffentlich und MUST NOT Missionstexte, einzelne Stimmen bei „Wer würde eher“, einzelne Schätz- oder Quizabgaben, Lösungen der Feldfragen, Duell-Eingaben (Reaktionszeiten, Würfe) oder Inhalte der Übergabeansicht enthalten. Vor `Finished` MUST er weder in der Brettansicht noch in einer Spieleransicht erscheinen. Es gibt keinen neuen Befehl; eine wiederholte `commandId` erzeugt keinen zusätzlichen Eintrag.

#### Scenario: Geheimnisse bleiben geheim
- **GIVEN** Missionen sind aktiv und eine „Wer würde eher“-Runde wurde per Telefon abgestimmt
- **WHEN** die Siegerehrung erzeugt wird
- **THEN** enthält die Brettansicht keinen Missionstext und keine einzelne Stimme

#### Scenario: Erst zur Siegerehrung
- **WHEN** die Brettansicht in einer anderen Phase als `Finished` erzeugt wird
- **THEN** enthält sie keinen Verlauf

### Requirement: FR-09 Alte Spielstände mit Verlauf
Ein gespeicherter Zustand ohne Protokoll (ältere Version) MUST nach Neustart fehlerfrei laden und weiterspielbar sein; sein Verlauf beginnt leer und füllt sich ab dem Update. Die Statistiken der Siegerehrung MUST auch ohne Protokoll stimmen.

#### Scenario: Alter Spielstand
- **WHEN** ein gespeicherter Zustand ohne Protokoll geladen und zu Ende gespielt wird
- **THEN** lädt er fehlerfrei, und Duellsiege und Tipps werden aus dem Ledger korrekt gezählt
