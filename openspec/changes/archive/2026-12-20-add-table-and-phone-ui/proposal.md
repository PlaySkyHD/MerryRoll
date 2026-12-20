## Why

Die Spiellogik und der Server sind fertig. Jetzt muss die Familie den Abend ohne Entwickler bedienen können: am iPad als Spielbrett und Spielleitung, optional mit iPhones als geheimen Eingabegeräten.

## What Changes

- iPad-Abläufe: Startseite (Neues Spiel mit Bestätigung, Fortsetzen, Proberunde), Lobby, Zug, Feldaktion, Minispiele, Bescherung, Missionen, Quiz, Siegerehrung, Pause, Übergabeansicht, QR-Beitritt.
- iPhone-Controller: Beitritt per QR-Code/Code, Platzwahl, private Eingaben, Wiederverbindung.
- Gemeinsame Client-Schicht: SignalR-Verbindung, Befehle mit commandId/Version, Wiederholung, Offline-Hinweis.

## Capabilities

### New Capabilities

- `table-ui`: Bedienung am iPad.
- `controllers`: iPhone-Controller und gemischte Teilnahme.

### Modified Capabilities

Keine.

## Non-Goals

Ton, Musik, Zug-Animation, weitere Minispiele, Editor.

## Abnahmetests

T08, T10 (Browser), Ansichten 1024×768, 1180×820, 390×844 per Playwright; T11 nur am Gerät.
