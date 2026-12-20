## Kontext

Vollständige Struktur, Phasen, Befehle, DTOs und Speicherung stehen in `docs/architecture.md`; Regelwerte und Annahmen in `docs/game-design.md`. Dieses Dokument hält nur die Entscheidungen fest.

## Entscheidungen

- **Reine Zustandsmaschine** `GameEngine.Apply(state, command, actor, ports) → Accepted|Rejected`. Zufall (`IRandom`) und Zeit (`IClock`) als Ports. Damit sind T01–T04 und ganze Partien ohne Server testbar.
- **Unveränderlicher Snapshot als JSON** in SQLite statt normalisierter Tabellen. Eine Partie ist klein (< 100 KB); Atomarität über eine Transaktion aus Snapshot + `ProcessedCommand`.
- **Sternbuchung mit `sourceId`**: jede Buchung trägt eine eindeutige Quelle (Zug, Aufgabe, Schneekarte). Die Engine bucht nie zweimal dieselbe Quelle.
- **Versionsprüfung** für alle Befehle außer `SubmitAnswer`; Abgaben sind über (taskId, seat) eindeutig. So gehen gleichzeitige Antworten nicht verloren.
- **Minispiel-Wertung zweistufig**: `CloseInput` berechnet, `ConfirmMinigame` bucht. Die Auflösung lässt sich anzeigen, bevor Punkte fließen.
- **Inhalte** werden beim Start der Partie gemischt und als Deck-Reihenfolge im Zustand gespeichert. Damit sind Neustarts deterministisch und Karten wiederholen sich nicht.

## Risiken

- .NET 11 ist RC: Container-Images `mcr.microsoft.com/dotnet/aspnet:11.0` für ARM64 müssen verfügbar sein; sonst self-contained Publish.
- Spielzeit am Tisch nur durch Generalprobe belegbar (T11).
