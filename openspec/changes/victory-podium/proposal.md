## Why

Im großen Finale stehen die Figuren vorn vor dem Baum nebeneinander im Schnee. Wer Zweiter oder Dritter wurde, sieht man erst in der Tabelle. Gewünscht ist ein Podest „wie bei Olympia“ für die Plätze 1, 2 und 3.

## What Changes

- In der Zeremonie wächst vor dem Baum ein Podest aus dem Schnee: Platz 1 in der Mitte und am höchsten, Platz 2 links, Platz 3 rechts, mit Zahl auf Gold, Silber und Bronze.
- Die Figuren landen der Reihe nach: erst Platz 5 und 4 unten im Schnee, dann 3, 2 und zuletzt 1.
- Gleichstand: gleicher Rang heißt gleiche Höhe und gleiche Zahl.
- Dauer, Überspringen, Wächter und Siegerehrung bleiben unverändert.

## Impact

- Nur Darstellung im iPad-Client (`web/src/board3d`), keine Änderung an Domain, Server oder Spielstand. Rang kommt aus `results.standings`.
- Fällt das Podest aus, öffnet wie bisher der Wächter die Siegerehrung.
