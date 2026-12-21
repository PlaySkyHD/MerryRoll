## MODIFIED Requirements

### Requirement: FR-06 Missionen
Ist die Missionsfunktion aktiv, MUST jede Person eine geheime Mission erhalten, die nur ihr gezeigt wird; vor dem Quiz können Missionen freiwillig aufgedeckt werden, ohne Wertung. Ein neuer Hauptabend MUST mit eingeschalteter Missionsfunktion beginnen, die in der Lobby abschaltbar ist; die Proberunde MUST ohne Missionen laufen.

#### Scenario: Mission geheim
- **WHEN** die Brettansicht erzeugt wird
- **THEN** enthält sie keine Missionstexte

#### Scenario: Neuer Abend
- **WHEN** der Host „Neues Spiel“ tippt
- **THEN** ist in der Lobby „Geheime Missionen“ eingeschaltet
