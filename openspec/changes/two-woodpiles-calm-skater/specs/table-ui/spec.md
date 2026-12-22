## MODIFIED Requirements

### Requirement: TU-27 Bewohner im Winterdorf
Im Winterdorf des 3D-Bretts MUST kleine Wichtel sichtbar ihrem Alltag nachgehen. Sie MUST rein dekorativ sein: Sie DÜRFEN weder Spielstand noch Ablauf oder Dauer von Animationen beeinflussen, kein Feld betreten und keine Eingaben blockieren. Häuser MUST sie durch die geöffnete Tür betreten und verlassen. Der Würfel DARF sie nicht treffen. Sie SHALL sich über eine Sechs freuen. Bei `prefers-reduced-motion` MUST sie stillstehen.

#### Scenario: Warten auf den Wurf
- **WHEN** das Brett auf den nächsten Wurf wartet
- **THEN** laufen, arbeiten und spielen die Wichtel im Dorf weiter

#### Scenario: Der Würfel fliegt
- **WHEN** der Würfel über den Teich geworfen wird
- **THEN** zieht der Eisläufer auf der freien Teichhälfte ruhig weiter, und kein Wichtel wird vom Würfel getroffen

#### Scenario: Reduzierte Bewegung
- **GIVEN** das Gerät verlangt reduzierte Bewegung
- **WHEN** das Brett angezeigt wird
- **THEN** stehen die Wichtel still an ihren Plätzen

#### Scenario: Nach Hause gehen
- **WHEN** ein Wichtel ein Haus erreicht
- **THEN** öffnet sich die Tür, er geht hindurch und sie schließt sich hinter ihm

#### Scenario: Holz hacken
- **WHEN** der Holzhacker zuschlägt
- **THEN** trifft die Axt das Scheit auf dem Klotz, es zerfällt in zwei Hälften, und für den nächsten Schlag stellt er ein neues Scheit auf

#### Scenario: Spur auf dem Eis
- **WHEN** der Eisläufer über den Teich fährt
- **THEN** entsteht die Spur direkt hinter seinen Kufen und verblasst nach wenigen Sekunden
- **AND** bricht sie auch während eines Wurfs nicht ab

#### Scenario: Zwei Holzstapel
- **WHEN** der Holzhacker alle Scheite gespalten hat
- **THEN** trägt er die Hälften zum Stapel mit gespaltenem Holz und holt neue Stämme vom anderen Stapel
