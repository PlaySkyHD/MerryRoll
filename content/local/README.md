# content/local – eigene Familieninhalte

Dieser Ordner ist bis auf diese README per `.gitignore` ausgeschlossen. Was hier liegt, wird **nie committet**.

- Jede Datei `*.json` hier ergänzt oder ersetzt Karten aus `content/default/`. Das Ziel-Deck steht im Feld `deck`, der Dateiname ist frei (z. B. `familie-fragen.json`). Dateien werden nach Namen sortiert geladen.
- Gleiches Schema wie die Standardinhalte: siehe [../README.md](../README.md).
- **Neue ID** (z. B. `q-fam-001`): Karte wird ergänzt.
- **Gleiche ID wie eine Standardkarte** (z. B. `q-012`): die Standardkarte wird vollständig ersetzt. `{ "id": "q-012", "enabled": false }` schaltet sie ab.
- Optionales Feld `photo` (in `questions`, `actions`, `estimate`, `wouldRather`, `finalQuiz`): relativer Pfad unter `content/photos/`, z. B. `"photo": "familie/schlitten.jpg"`. Fehlt die Datei, wird die Karte ohne Foto gezeigt – das Spiel läuft weiter. `content/photos/` ist ebenfalls gitignored.
- Ungültige Karten werden beim Start übersprungen und geloggt; das Spiel startet trotzdem.

Prüfen: `python3 content/validate.py`. Anleitung mit Beispielen: [docs/content-guide.md](../../docs/content-guide.md).
