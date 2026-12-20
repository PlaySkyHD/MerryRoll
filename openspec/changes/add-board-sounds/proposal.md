## Why

Das Spiel ist stumm. Am Heiligabend fehlt damit die Rückmeldung, die am Tisch ohne Hinschauen funktioniert: dass der Würfel gefallen ist, dass Sterne gebucht wurden, dass die Pantomime-Zeit gleich abläuft. Kurze, weihnachtliche Klänge am iPad (und leise Hinweise am Handy) machen den Abend lebendiger, ohne den Ablauf zu ändern.

## What Changes

- iPad: Klänge zu Ereignissen, die das Brett schon kennt (Würfeln und Landen, jeder Hüpfer, Feldart beim Landen, gebuchte Sterne, Zugwechsel, Minispiel-Start, Eingabe offen, Abgabe eingegangen, Pantomime-Countdown und Zeitende, Auflösung, Bescherung und jedes geöffnete Geschenk, fertige Lichterkette, Pause/Weiter, Schlussfanfare). Alle Klänge werden im Browser per Web Audio API synthetisiert (eigene Motive, keine Audiodateien, keine fremden Melodien).
- iPad-HUD: Lautsprecher-Knopf mit „Ton an“/„Ton aus“, Lautstärke und optionalem, standardmäßig ausgeschaltetem Kaminknistern; Einstellungen bleiben im localStorage.
- iOS-Freigabe: Der Ton startet mit der ersten Berührung (z. B. „Fortsetzen“, „Würfeln“) und wird nach Rückkehr in den Vordergrund fortgesetzt. Vorher gehen Klänge still verloren, ohne Fehler.
- iPhone: höchstens drei kurze, leise Hinweise („du bist dran“, „Eingabe offen“, „Eingabe angekommen“), stummschaltbar im Menü.
- Tests und Automatisierung (`navigator.webdriver`, `?instant`): kein Ton, kein AudioContext; Klänge werden nur protokolliert.
- Keine Server-, Domain- oder DTO-Änderung: die Klänge folgen den bestehenden Ansichten (`BoardView`, `PlayerView`).

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `table-ui`: neue Anforderungen TU-06 bis TU-10 (Klänge am iPad, Stummschalten, iOS-Freigabe, Geheimhaltung, Testmodus).
- `controllers`: neue Anforderung CO-04 (leise Hinweise am Handy).

## Betroffene Bereiche

- Domain, Server, Befehle, DTOs: unverändert.
- Board (web/): neues Modul `web/src/audio/`, `TableGame.vue`, `PantomimeInput.vue`, neuer HUD-Knopf.
- Controller (web/): `PhoneController.vue` (Hinweise, Stummschalter im Menü).
- Betrieb: keine neuen Dateien zur Laufzeit, keine neue Abhängigkeit.
- Phasen: alle; Klänge hängen nur an Phasenwechseln und sichtbaren Zähländerungen.

## Non-Goals

- Hintergrundmusik oder Lieder; Sprachausgabe.
- Eigene Klänge für richtig/falsch vor der Auflösung oder irgendein Klang, der geheime Informationen verrät.
- Neue Server-Ereignisse; Synchronisation des Tons zwischen Geräten.
- Ton auf dem 2D-Brett mit Hüpfer-Takt (2D hat keine Animation; dort nur Wurf, Landung und Feldklang).

## Abnahmetests

T10 (Ton am iPad) bleibt ein Gerätetest (🔒). Automatisch: Vitest für die Zuordnung Ansicht → Klänge, Synthese, Einstellungen und Freigabe-Logik; Playwright prüft am iPad den Ton-Knopf (Zustand bleibt nach Reload) und dass im Testmodus Klänge nur protokolliert werden. T01–T09 und T11 sind nicht betroffen; der Abend bleibt ohne Ton vollständig spielbar.
