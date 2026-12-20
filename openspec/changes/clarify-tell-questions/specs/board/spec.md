## MODIFIED Requirements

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
