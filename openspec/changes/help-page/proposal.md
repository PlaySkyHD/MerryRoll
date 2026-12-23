## Why

Auf der Startseite fehlt eine einfache Erklärung des Spiels. Die Anleitung liegt nur im Repository. Gewünscht am 23.12.: eine Hilfeseite, die man sich auch vorlesen lassen kann, damit alle am Tisch zuhören können.

## What Changes

- Neue Seite „So geht's“ (`/hilfe`), erreichbar von der Startseite: das Spiel in acht kurzen Abschnitten.
- „Vorlesen“ liest den Text mit der deutschen Stimme des Geräts vor, hebt den aktuellen Satz hervor, lässt sich anhalten und fortsetzen oder bei jedem Abschnitt starten.
- Ohne Sprachausgabe bleibt die Seite lesbar.

## Impact

- Nur Web-Client, keine Änderung an Server, Domain oder Spielstand. Kein Dienst im Internet und keine Audiodatei: Es wird die Sprachausgabe des Browsers benutzt.
