## ADDED Requirements

### Requirement: TU-27 Bewohner im Winterdorf
Im Winterdorf des 3D-Bretts MUST kleine Wichtel sichtbar ihrem Alltag nachgehen. Sie MUST rein dekorativ sein: Sie DÜRFEN weder Spielstand noch Ablauf oder Dauer von Animationen beeinflussen, kein Feld betreten und keine Eingaben blockieren. Sie SHALL dem fliegenden Würfel ausweichen und sich über eine Sechs freuen. Bei `prefers-reduced-motion` MUST sie stillstehen.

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
