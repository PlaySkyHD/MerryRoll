## ADDED Requirements

### Requirement: TU-35 Podest im Finale
Die Zeremonie (TU-32) MUST die Figuren der Ränge 1 bis 3 auf einem Podest vor dem Baum zeigen: Rang 1 am höchsten und in der Mitte, die nächste Person links, die übernächste rechts. Jede Stufe MUST die Zahl ihres Rangs tragen; gleicher Rang bedeutet gleiche Höhe und gleiche Zahl. Alle übrigen Figuren MUST daneben im Schnee stehen. Die Figuren SHALL vom letzten zum ersten Rang landen, gemeinsame Sieger gleichzeitig.

#### Scenario: Klare Rangfolge
- **GIVEN** Mama hat 25, Papa 22, Nic 20, die Schwester 18 und der Bruder 15 Sterne
- **WHEN** die Zeremonie läuft
- **THEN** steht Mama in der Mitte auf der 1, Papa links auf der 2, Nic rechts auf der 3, und Schwester und Bruder stehen außen im Schnee

#### Scenario: Zwei Sieger
- **WHEN** zwei Personen gemeinsam gewinnen und eine dritte Person Rang 3 hat
- **THEN** stehen beide gleich hoch auf Stufen mit der 1 und die dritte Person auf der 3

#### Scenario: Gleichstand auf Rang 3
- **WHEN** zwei Personen gemeinsam Rang 3 haben
- **THEN** bekommen beide eine Stufe mit der 3 in gleicher Höhe

## MODIFIED Requirements

### Requirement: TU-32 Großes Finale auf dem Brett
Wechselt das laufende Spiel zu `Finished`, MUST das 3D-Brett vor der Siegerehrung eine höchstens zwölf Sekunden lange, rein dekorative Zeremonie zeigen, in der alle Siegerfiguren vor dem Baum jubeln. Antippen oder „Zur Siegerehrung“ MUST sie beenden. Nach Neuladen oder erneutem Verbinden, auf dem 2D-Brett und bei `prefers-reduced-motion` MUST die Siegerehrung sofort erscheinen, bei Fehler oder Stillstand spätestens über einen Wächter. „Finale nochmal ansehen“ SHALL sie wiederholen.

#### Scenario: Ende des Abends
- **GIVEN** das iPad zeigt das 3D-Brett in der Phase `FinalQuiz`
- **WHEN** das Spiel zu `Finished` wechselt
- **THEN** versammeln sich die fünf Figuren vor dem Baum, das Feuerwerk steigt auf, und danach öffnet sich die Siegerehrung

#### Scenario: Gleichstand
- **WHEN** zwei Personen gemeinsam gewinnen
- **THEN** jubeln beide Figuren gleich hoch auf dem Podest (TU-35), und beide Namen erscheinen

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
