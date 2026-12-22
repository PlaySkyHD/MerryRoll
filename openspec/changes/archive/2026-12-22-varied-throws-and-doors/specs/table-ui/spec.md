## MODIFIED Requirements

### Requirement: TU-24 Glaubhafter Würfelwurf
Das 3D-Brett MUST den Würfel von seinem Liegeplatz aufnehmen, werfen und sichtbar ausrollen lassen. Er MUST exakt auf dem vom Server gelieferten Wert liegen bleiben, bevor die Figur losläuft. Der Wurf DARF das Ergebnis nicht beeinflussen. Aufeinanderfolgende Würfe MUST von verschiedenen Seiten kommen und an verschiedenen Plätzen enden. Das Ergebnis MUST zusätzlich als große Zahl über dem Würfel erscheinen, die keine Figur verdeckt.

#### Scenario: Wurf einer Vier
- **WHEN** der Server eine Vier meldet
- **THEN** rollt der Würfel aus, zeigt oben die Vier und darüber erscheint die Zahl 4, danach hüpft die Figur los

#### Scenario: Klang zum Aufprall
- **WHEN** der Würfel mehrmals aufkommt
- **THEN** klackert es bei jedem Aufprall, bei schwächeren leiser

#### Scenario: Animation überspringen
- **WHEN** die Animation während des Wurfs übersprungen wird
- **THEN** liegt der Würfel sofort mit dem gelieferten Wert an seinem Platz und die schwebende Zahl ist verschwunden

#### Scenario: Zweimal die gleiche Zahl
- **WHEN** zwei Personen nacheinander eine Sechs würfeln
- **THEN** kommt der zweite Wurf von der anderen Seite und der Würfel bleibt an einem anderen Platz liegen

#### Scenario: Seite neu geladen
- **WHEN** das iPad nach einem Wurf neu lädt
- **THEN** liegt der Würfel am selben Platz mit demselben Wert

### Requirement: TU-27 Bewohner im Winterdorf
Im Winterdorf des 3D-Bretts MUST kleine Wichtel sichtbar ihrem Alltag nachgehen. Sie MUST rein dekorativ sein: Sie DÜRFEN weder Spielstand noch Ablauf oder Dauer von Animationen beeinflussen, kein Feld betreten und keine Eingaben blockieren. Häuser MUST sie durch die geöffnete Tür betreten und verlassen. Sie SHALL dem fliegenden Würfel ausweichen und sich über eine Sechs freuen. Bei `prefers-reduced-motion` MUST sie stillstehen.

#### Scenario: Warten auf den Wurf
- **WHEN** das Brett auf den nächsten Wurf wartet
- **THEN** laufen, arbeiten und spielen die Wichtel im Dorf weiter

#### Scenario: Der Würfel fliegt
- **WHEN** der Würfel über den Teich geworfen wird
- **THEN** ist der Schlittschuhläufer rechtzeitig am Ufer und kein Wichtel wird vom Würfel getroffen

#### Scenario: Reduzierte Bewegung
- **GIVEN** das Gerät verlangt reduzierte Bewegung
- **WHEN** das Brett angezeigt wird
- **THEN** stehen die Wichtel still an ihren Plätzen

#### Scenario: Nach Hause gehen
- **WHEN** ein Wichtel ein Haus erreicht
- **THEN** öffnet sich die Tür, er geht hindurch und sie schließt sich hinter ihm
