## ADDED Requirements

### Requirement: TU-21 Lebendiges Brett
Das 3D-Brett MUST auch in Ruhe leben: Figuren und Umgebung bewegen sich dezent, die aktive Figur am deutlichsten. Diese Bewegung MUST rein dekorativ sein: Sie DARF weder Spielablauf noch Dauer der Würfel- und Hüpfanimation verändern und keine Eingaben blockieren. Bei `prefers-reduced-motion` MUST sie ruhen. Dekoration DARF kein Feld verdecken.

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

### Requirement: TU-22 Flüssige Darstellung
Ruckelt das 3D-Brett dauerhaft, MUST es seine Auflösung von selbst senken, statt den Abend auszubremsen.

#### Scenario: Dauerhaftes Ruckeln
- **WHEN** das Brett mehrere Sekunden lang unter etwa 26 Bilder pro Sekunde bleibt
- **THEN** sinkt die Auflösung stufenweise, höchstens bis zur einfachen Pixeldichte
