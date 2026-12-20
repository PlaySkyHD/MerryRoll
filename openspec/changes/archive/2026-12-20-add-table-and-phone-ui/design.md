## Entscheidungen

- Eine Client-Schicht `web/src/net/` kapselt SignalR (`withAutomaticReconnect`, erneutes `Attach*` nach Reconnect), Befehlsumschlag mit `crypto.randomUUID()` und Wiederholung derselben commandId bei Netzwerkfehlern.
- Host-Token und Sitzungs-ID liegen im `localStorage` des iPads (`merryroll.host.<kind>`), Geräte-Token im `localStorage` des iPhones. Die Proberunde nutzt einen eigenen Schlüssel.
- Schreibende Knöpfe sind deaktiviert, solange keine Verbindung besteht oder ein Befehl unterwegs ist (verhindert Doppeltipps zusätzlich zur Serverprüfung).
- `StaleVersion` ist kein Fehler für Nutzer: Der Client übernimmt die neue Ansicht und zeigt nichts an.
- Animationen folgen `lastRoll.turnId`; ist die Ansicht beim Laden schon weiter, springt das Brett sofort in den Endzustand.
