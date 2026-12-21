## ADDED Requirements

### Requirement: TU-21 Lebendiges Brett
Das 3D-Brett MUST auch in Ruhe leben: Figuren und Umgebung bewegen sich dezent, die aktive Figur am deutlichsten. Diese Bewegung MUST rein dekorativ sein: Sie DARF weder Spielablauf noch Dauer der Würfel- und Hüpfanimation verändern und keine Eingaben blockieren. Bei `prefers-reduced-motion` MUST sie ruhen. Feldsymbole und Figuren MUST aus der Spielkamera auf 1366×1024 erkennbar bleiben; Dekoration DARF kein Feld verdecken.

#### Scenario: Warten auf den Wurf
- **WHEN** das Brett auf den nächsten Wurf wartet
- **THEN** bewegen sich Figuren und Umgebung dezent und die aktive Figur bleibt erkennbar

#### Scenario: Reduzierte Bewegung
- **GIVEN** das Gerät verlangt reduzierte Bewegung
- **WHEN** das Brett angezeigt wird
- **THEN** stehen Figuren und Umgebung still

#### Scenario: Animation überspringen
- **WHEN** die Animation übersprungen wird, während eine Figur hüpft
- **THEN** steht die Figur sofort unverzerrt auf dem Zielfeld
