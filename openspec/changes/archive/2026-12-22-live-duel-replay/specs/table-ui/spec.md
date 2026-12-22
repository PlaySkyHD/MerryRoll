## ADDED Requirements

### Requirement: TU-33 Duelle live auf dem iPad
In einer offenen Runde eines Geschicklichkeitsduells SHALL das iPad jeden Wurf eines Handys gleich nach dem Loslassen groß in der Spur der Person nachspielen. Die Wiedergabe DARF das Spiel nie aufhalten, Punkte MUST allein vom Server kommen. Fehlt ein Wurf oder schlägt die Wiedergabe fehl, MUST die Spur Punkte und Versuche zeigen. Bei `prefers-reduced-motion` erscheint nur das Ergebnis.

#### Scenario: Wurf am Handy
- **WHEN** eine Person am Handy wirft
- **THEN** fliegt derselbe Wurf in ihrer Spur am iPad und endet mit denselben Punkten

#### Scenario: iPad neu geladen
- **WHEN** das iPad mitten im Duell neu lädt
- **THEN** zeigt die Spur Punkte und Versuche, und das Duell läuft weiter

#### Scenario: Fremder Wurf
- **WHEN** ein Handy ohne Platz im Duell oder mit falscher Runde einen Wurf schickt
- **THEN** verwirft der Server ihn und das iPad zeigt nichts davon

#### Scenario: Älteres Handy
- **WHEN** ein Handy keine Würfe überträgt
- **THEN** zeigt die Spur Punkte und Versuche wie bisher

#### Scenario: Letzter Wurf der Runde
- **WHEN** der letzte Wurf die Runde entscheidet, während er am iPad noch fliegt
- **THEN** bleibt die Spur stehen, bis er gelandet und kurz zu lesen ist, höchstens 4 Sekunden, und erst dann erscheint die Auflösung
