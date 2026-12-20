## MODIFIED Requirements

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
