## ADDED Requirements

### Requirement: TU-29 Echte Geschenke unter dem Baum
Am 3D-Baum MUST für jedes eingetragene, noch nicht geöffnete Geschenk genau ein Geschenk liegen. Die Geschenke einer Person SHALL beieinanderliegen und das Papier ihrer Figur tragen. Eine Bestätigung MUST genau eines dieser Person entfernen, „Rückgängig“ MUST es zurückbringen. Die Geschenke DÜRFEN weder vom Würfel noch von den Wichteln getroffen werden. Bei `prefers-reduced-motion` erfolgt der Wechsel ohne Animation.

#### Scenario: Spielstart
- **GIVEN** Geschenkzahlen 5, 6, 5, 6, 5
- **WHEN** das Spiel beginnt
- **THEN** liegen 27 Geschenke unter dem Baum

#### Scenario: Geschenk geöffnet
- **WHEN** ein Geschenk bestätigt wird
- **THEN** verschwindet eines dieser Person, und keines schwebt in der Luft

#### Scenario: Letzte Bescherung
- **WHEN** alle Geschenke bestätigt sind
- **THEN** ist der Platz unter dem Baum leer
