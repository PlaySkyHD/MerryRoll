## Why

Viele Aktionskarten nennen eine Zeit („Nenne in 20 Sekunden …“), am iPad läuft aber keine Uhr mit. In der Proberunde am 23.12. kam der Wunsch nach einem Timer und einem Zähler auf der Karte.

## What Changes

- Nennt eine Aktions- oder Erzählkarte eine Zeit in Sekunden oder Minuten, zeigt sie einen Timer mit genau dieser Dauer.
- Der Timer startet erst auf Antippen, zählt sichtbar herunter und tickt in den letzten zehn Sekunden; am Ende „Zeit um!“ mit Glocke.
- Verlangt eine Karte eine Anzahl („Nenne vier Gewürze“), zeigt sie einen Zähler mit − und + zum gemeinsamen Mitzählen. Ist die Anzahl erreicht, hält ein laufender Timer an.
- Timer und Zähler werten nichts: „Geschafft“, „Erzählt“ und „Überspringen“ bleiben jederzeit möglich.

## Impact

- Nur iPad-Client (`web/src/components/table`). Keine Änderung an Domain, Server, Spielstand oder Kartenschema: Dauer und Anzahl stehen im Kartentext und gelten so auch für eigene Karten.
- Nach Neuladen oder Pause stehen Timer und Zähler wieder auf Anfang.
