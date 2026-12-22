# Großes Finale auf dem Brett

## Why
Der Abend endet bisher mit einer Tabelle über einem Brett, auf dem nichts passiert. Das Ergebnis soll sich wie ein Finale anfühlen: Alle Figuren kommen vor dem Baum zusammen, die Siegerfiguren jubeln, über dem Dorf steigt ein Feuerwerk auf. Dazu sollen kleine Kamerabewegungen besondere Momente im Spiel betonen.

## What Changes
- Wechselt das Spiel während des Abends in die Phase `Finished`, spielt das 3D-Brett eine etwa elf Sekunden lange Zeremonie, danach öffnet sich die Siegerehrung.
- Antippen oder „Zur Siegerehrung“ überspringt sie jederzeit; „Finale nochmal ansehen“ wiederholt sie.
- Neuladen, 2D-Brett, reduzierte Bewegung, Fehler oder Stillstand: Die Siegerehrung erscheint trotzdem, spätestens über einen Wächter, der nicht an der Bildausgabe hängt.
- Die Kamera rückt bei einer Sechs und bei Glocke, Wichtelmütze und Schneeflocke kurz um wenige Prozent näher.
- Drei neue erzeugte Klänge: Rakete, Feuerwerk, Jubel.

## Non-Goals
- Keine Änderung an Regeln, Wertung, Protokoll, DTOs, Server oder Handys.
- Keine externen Dateien, keine neuen Abhängigkeiten, keine zusätzlichen Renderdurchgänge oder Schattenlichter.

## Impact
- Spec `table-ui` (TU-32, TU-34); Phase `Finished`, keine Befehle betroffen
- Board: `web/src/board3d/**`, `Board3DHost.vue`, `TableGame.vue`, `ResultsPanel.vue`, `web/src/audio/**`, `web/dev/**`
- Abnahme: berührt das Ende der ganzen Partie (T04) nur in der Darstellung; der Abend bleibt ohne 3D und ohne Zeremonie unverändert spielbar
