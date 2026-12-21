## ADDED Requirements

### Requirement: CO-10 Rückmeldung in Geschicklichkeitsspielen
Jedes Geschicklichkeitsspiel MUST nach jedem Versuch sofort zeigen, was passiert ist und wie viele Punkte er brachte. Titel, Versuch und Punktestand MUST genau einmal, in der Kopfzeile, stehen und auf 375 px Breite vollständig lesbar sein. Effekte DÜRFEN weder das Ergebnis noch die Bedingungen verändern; bei reduzierter Bewegung MUST das Spiel ohne sie auskommen.

#### Scenario: Treffer
- **WHEN** ein Versuch Punkte bringt
- **THEN** zeigt das Spiel die Punkte am Ort des Geschehens und die Kopfzeile den neuen Stand

#### Scenario: Gleiche Bedingungen
- **WHEN** beide Duellanten dieselbe Runde spielen
- **THEN** sind Wind, Hindernisse und bewegte Ziele je Versuch für beide gleich
