# board Specification

## Purpose
Der Rundweg mit 24 Feldern und die Wirkung jedes Feldtyps auf Sterne; niemand setzt aus, und nur die Schneeball-Karte verschiebt einen Stern.

## Requirements

### Requirement: BO-01 Rundweg
Das Brett MUST ein geschlossener Rundweg aus 24 Feldern sein (8 Stern, 6 Frage, 4 Aktion, 4 Wichtel, 2 Schnee, nie zwei gleiche direkt hintereinander). Die Zielposition ist (Position + Wurf) mod 24. Mehrere Figuren DÜRFEN auf einem Feld stehen.

#### Scenario: T02 Über den Start
- **GIVEN** eine Figur auf Feld 22
- **WHEN** eine 5 gewürfelt wird
- **THEN** steht sie auf Feld 3

### Requirement: BO-02 Sternfeld
Ein Sternfeld MUST dem aktiven Platz sofort einen Stern geben.

#### Scenario: Stern
- **WHEN** die Figur auf einem Sternfeld landet
- **THEN** erhält der aktive Platz +1 und der Host schließt mit „Weiter“ ab

### Requirement: BO-03 Frage- und Aktionsfeld
Frage- und Aktionsfeld MUST eine Karte aus dem jeweiligen Deck zeigen. Der Host bewertet: Richtig/Geschafft gibt +1, Daneben und Überspringen geben 0. Eine Fragekarte ohne Lösung („Erzähl mal“) MUST am iPad als Erzählaufgabe erscheinen und nur „Erzählt“ (+1) und „Überspringen“ (0) anbieten. Karten wiederholen sich erst, wenn das Deck durchlaufen ist; ein leeres Deck zeigt eine Ersatzkarte.

#### Scenario: Überspringen
- **WHEN** der Host bei einer Aktionskarte „Überspringen“ wählt
- **THEN** bleibt die Sternzahl unverändert und der Zug endet

#### Scenario: Erzähl-mal-Karte
- **GIVEN** die gezogene Fragekarte hat keine Lösung
- **WHEN** der Host „Erzählt“ wählt
- **THEN** erhält der aktive Platz +1 und es wird kein „Daneben“ angeboten

#### Scenario: Leeres Deck
- **GIVEN** das Fragedeck enthält keine gültigen Karten
- **WHEN** eine Figur auf einem Fragefeld landet
- **THEN** wird die Ersatzkarte gezeigt und der Zug lässt sich abschließen

### Requirement: BO-04 Wichtelfeld
Auf einem Wichtelfeld MUST der aktive Platz eine andere Person wählen, die +1 erhält.

#### Scenario: Sich selbst wählen
- **WHEN** der aktive Platz sich selbst als Ziel sendet
- **THEN** wird der Befehl mit `InvalidTarget` abgelehnt

### Requirement: BO-05 Schneefeld
Ein Schneefeld MUST eine Überraschungskarte ziehen und deren Wirkung genau einmal anwenden (z. B. Stern für alle, Stern für die Person(en) mit den wenigsten Sternen, Schneesturm, Schneeball). Nur die Schneeball-Karte DARF einen Stern verschieben: Sie MUST der führenden Person unter den anderen genau so viele Sterne abnehmen, wie die Karte angibt (höchstens so viele, wie diese hat), und sie der aktiven Person gutschreiben – nur wenn die führende Person mehr Sterne hat als die aktive; bei Gleichstand trifft es die nächste Person in Zugreihenfolge. Keine Sternzahl DARF unter 0 fallen.

#### Scenario: Stern für alle
- **WHEN** die Karte „Stern für alle“ gezogen wird
- **THEN** erhalten alle fünf Plätze genau +1

#### Scenario: Schneeball trifft die Spitze
- **GIVEN** Mama hat 1 Stern, alle anderen 0
- **WHEN** Papa eine Schneeball-Karte zieht
- **THEN** hat Mama 0 und Papa 1 Stern, gebucht als −1 und +1 mit Grund Snow

#### Scenario: Schneeball ins Leere
- **GIVEN** niemand hat mehr Sterne als die aktive Person
- **WHEN** sie eine Schneeball-Karte zieht
- **THEN** ändert sich keine Sternzahl und die Karte sagt, dass der Schneeball ins Leere fliegt
