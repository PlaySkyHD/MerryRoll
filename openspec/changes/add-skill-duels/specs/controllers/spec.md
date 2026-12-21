## ADDED Requirements

### Requirement: CO-08 Geschicklichkeitsduell am Handy
Ist eine Runde eines Geschicklichkeitsduells offen und hat der Duellant noch kein Endergebnis, MUST sein Telefon das Spiel mit Seed und Versuchen aus der `PlayerView` bildschirmfüllend zeigen (ab 375×667). Es MUST nach jedem Versuch `SubmitSkillProgress` und nach dem letzten Versuch `SubmitSkillResult` senden (bei Verbindungsfehlern wiederholt). Zuschauende MUST den Live-Stand beider sehen. Nach Neuladen beginnt das eigene Spiel von vorn.

#### Scenario: Werfen am Handy
- **WHEN** Papa dreimal wirft und 18 Punkte erreicht
- **THEN** sendet sein Telefon drei Zwischenstände und ein Endergebnis und zeigt „18 Punkte – warte auf Mama …“

#### Scenario: Zuschauen
- **WHEN** Nic zuschaut und Papa den ersten Wurf mit 5 Punkten gemacht hat
- **THEN** zeigt Nics Telefon „Papa: 5 Punkte (1/3)“
