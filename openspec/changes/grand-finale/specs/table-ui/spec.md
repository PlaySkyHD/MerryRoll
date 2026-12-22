## ADDED Requirements

### Requirement: TU-32 Großes Finale auf dem Brett
Wechselt das laufende Spiel zu `Finished`, MUST das 3D-Brett vor der Siegerehrung eine höchstens zwölf Sekunden lange, rein dekorative Zeremonie zeigen, in der alle Siegerfiguren vorn vor dem Baum jubeln. Antippen oder „Zur Siegerehrung“ MUST sie beenden. Nach Neuladen oder erneutem Verbinden, auf dem 2D-Brett und bei `prefers-reduced-motion` MUST die Siegerehrung sofort erscheinen, bei Fehler oder Stillstand spätestens über einen Wächter. „Finale nochmal ansehen“ SHALL sie wiederholen.

#### Scenario: Ende des Abends
- **GIVEN** das iPad zeigt das 3D-Brett in der Phase `FinalQuiz`
- **WHEN** das Spiel zu `Finished` wechselt
- **THEN** versammeln sich die fünf Figuren vor dem Baum, das Feuerwerk steigt auf, und danach öffnet sich die Siegerehrung

#### Scenario: Gleichstand
- **WHEN** zwei Personen gemeinsam gewinnen
- **THEN** stehen beide Figuren vorn in der Mitte und jubeln, und beide Namen erscheinen

#### Scenario: Überspringen
- **WHEN** die Spielleitung während der Zeremonie „Zur Siegerehrung“ tippt
- **THEN** ist die Siegerehrung sofort zu sehen

#### Scenario: Neu geladen
- **WHEN** das iPad in der Phase `Finished` neu lädt oder sich neu verbindet
- **THEN** erscheint die Siegerehrung ohne Zeremonie

#### Scenario: Bild bleibt stehen
- **WHEN** die Zeremonie nicht zu Ende läuft, weil das Brett nicht mehr zeichnet
- **THEN** öffnet der Wächter die Siegerehrung nach höchstens 13 Sekunden

#### Scenario: Reduzierte Bewegung
- **GIVEN** das Gerät verlangt reduzierte Bewegung
- **WHEN** das Spiel endet
- **THEN** erscheint die Siegerehrung sofort, ohne Kamerafahrt, Feuerwerk und Hüpfen

### Requirement: TU-33 Kamera betont besondere Momente
Bei einer Sechs und bei der Landung auf Glocke, Wichtelmütze oder Schneeflocke SHALL die Kamera des 3D-Bretts für etwa eine Sekunde um wenige Prozent näher rücken und in die Ausgangslage zurückkehren. Sie MUST NOT den Ablauf verzögern, die aktive Figur auf dem Bildschirm verschieben oder ein Feld aus dem freien Bereich schieben. Bei `prefers-reduced-motion` MUST sie stillstehen.

#### Scenario: Landung auf der Glocke
- **WHEN** eine Figur auf einem Glockenfeld landet
- **THEN** rückt das Bild kurz näher und liegt danach wieder genau wie vorher

#### Scenario: Figur am Rand
- **WHEN** die Figur auf einem Feld am Bildrand landet
- **THEN** bleiben alle Felder sichtbar, das Bild rückt dafür weniger weit heran
