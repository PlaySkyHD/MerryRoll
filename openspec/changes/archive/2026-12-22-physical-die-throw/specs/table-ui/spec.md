## ADDED Requirements

### Requirement: TU-24 Glaubhafter Würfelwurf
Das 3D-Brett MUST den Würfel von seinem Liegeplatz aufnehmen, werfen und sichtbar ausrollen lassen. Er MUST exakt auf dem vom Server gelieferten Wert liegen bleiben, bevor die Figur losläuft. Der Wurf DARF das Ergebnis nicht beeinflussen. Aufeinanderfolgende Würfe SHALL verschieden aussehen. Das Ergebnis MUST zusätzlich als große Zahl über dem Würfel erscheinen, die keine Figur verdeckt.

#### Scenario: Wurf einer Vier
- **WHEN** der Server eine Vier meldet
- **THEN** rollt der Würfel aus, zeigt oben die Vier und darüber erscheint die Zahl 4, danach hüpft die Figur los

#### Scenario: Klang zum Aufprall
- **WHEN** der Würfel mehrmals aufkommt
- **THEN** klackert es bei jedem Aufprall, bei schwächeren leiser

#### Scenario: Animation überspringen
- **WHEN** die Animation während des Wurfs übersprungen wird
- **THEN** liegt der Würfel sofort mit dem gelieferten Wert an seinem Platz und die schwebende Zahl ist verschwunden
