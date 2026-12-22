## MODIFIED Requirements

### Requirement: RG-03 Bescherung
In jeder Bescherung MUST jede Person einen gleichmäßigen Anteil ihrer restlichen Geschenke öffnen: Rest geteilt durch verbleibende Etappen, abgerundet, mindestens eines. In Etappe 5 öffnet sie alle übrigen. Geöffnet wird in Durchgängen, niemand ist zweimal dran, bevor alle dran waren. Der Beginn rotiert je Etappe um einen Platz. Nur eine bewusste Bestätigung markiert ein Geschenk als geöffnet; die letzte Bestätigung einer Bescherung ist rückgängig machbar.

#### Scenario: Rotation
- **WHEN** die Bescherung der Etappe 2 beginnt
- **THEN** ist die Reihenfolge Platz 1, 2, 3, 4, 0

#### Scenario: T04 Ganze Partie
- **GIVEN** Geschenkzahlen 5, 6, 5, 6, 5
- **WHEN** eine komplette Partie gespielt wird
- **THEN** gab es 50 Züge, 10 Minispiele, 5 Bescherungen und genau 27 bestätigte Geschenke, danach das Finale

#### Scenario: Keine automatische Schließung
- **WHEN** noch nicht alle Geschenke der Bescherung bestätigt sind
- **THEN** wird `FinishGifting` mit `GiftsPending` abgelehnt und es gibt keinen Countdown

#### Scenario: Viele Geschenke
- **WHEN** eine Person 12 Geschenke hat
- **THEN** öffnet sie in den fünf Bescherungen 2, 2, 2, 3 und 3 Geschenke

#### Scenario: Vier Geschenke
- **WHEN** eine Person 4 Geschenke hat
- **THEN** öffnet sie in den Etappen 1 bis 4 je eines und in Etappe 5 keines
