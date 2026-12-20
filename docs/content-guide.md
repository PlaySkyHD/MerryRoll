# Eigene Inhalte ergänzen

Kurzanleitung, um eigene Familienfragen, Schätzfragen, Fotos und Missionen einzubauen – ohne Code anzufassen. Das genaue Schema steht in [content/README.md](../content/README.md).

## Grundprinzip

- Standardinhalte liegen in `content/default/` und werden nicht verändert.
- Eigene Inhalte kommen als JSON-Dateien nach `content/local/`, Fotos nach `content/photos/`. Beides ist gitignored und wird nie committet.
- Jede Datei gehört zu genau einem Deck (`"deck": "…"`), Dateiname frei. Mehrere Dateien sind erlaubt.
- Jede Karte braucht eine eindeutige `id` mit dem Präfix des Decks. Für eigene Karten am besten `-fam-` einfügen, dann gibt es keine Überschneidung: `q-fam-001`, `est-fam-001`, `mis-fam-001`.
- Nur Dinge eintragen, die wirklich stimmen – keine geratenen Familienfakten. Die Lösung muss jemand am Tisch bestätigen können.
- Kurz halten: jede Karte muss in höchstens 15 Sekunden vorlesbar sein.

## Familienfragen (Fragefeld)

`content/local/familie-fragen.json`:

```json
{
  "deck": "questions",
  "version": 1,
  "cards": [
    {
      "id": "q-fam-001",
      "kind": "trivia",
      "text": "In welchem Jahr <Ereignis aus der Familie>?",
      "answer": "<hier die geprüfte Lösung>",
      "explanation": "Optionaler Zusatz, der nach der Auflösung angezeigt wird.",
      "photo": "familie/urlaub.jpg"
    },
    {
      "id": "q-fam-002",
      "kind": "prompt",
      "text": "Erzähl mal: Was ist deine liebste Erinnerung an Weihnachten bei uns?"
    }
  ]
}
```

- `kind: "trivia"` braucht eine `answer`. `kind: "prompt"` hat **keine** `answer`; der Tisch entscheidet.
- `photo` ist optional.

## Schätzfragen (Minispiel)

`content/local/familie-schaetzen.json`:

```json
{
  "deck": "estimate",
  "version": 1,
  "cards": [
    {
      "id": "est-fam-001",
      "question": "Wie viele Kilometer sind es von <Ort A> bis <Ort B>?",
      "answer": 0,
      "unit": "Kilometer",
      "explanation": "Laut Routenplaner, kürzeste Strecke."
    }
  ]
}
```

- `answer` ist eine ganze Zahl ohne Komma und ohne Anführungszeichen (`142`, nicht `"142"` und nicht `142.5`). Die `0` oben ist nur ein Platzhalter. Alles in `<…>` durch eigene, geprüfte Angaben ersetzen.
- Nur Zahlen nehmen, die sich nachprüfen lassen.

## „Wer würde eher?“ und Pantomime

```json
{ "deck": "wouldRather", "version": 1, "cards": [
  { "id": "wr-fam-001", "text": "Wer würde eher beim Plätzchenbacken den meisten Teig naschen?" }
] }
```

```json
{ "deck": "pantomime", "version": 1, "cards": [
  { "id": "pan-fam-001", "term": "Den Weihnachtsbaum im Auto nach Hause transportieren." }
] }
```

Fragen bitte immer freundlich – niemand soll bloßgestellt werden.

## Tischduelle

```json
{ "deck": "tableDuels", "version": 1, "cards": [
  { "id": "td-fam-001", "title": "Kurzer Titel", "text": "Regel in ein bis zwei Sätzen.", "material": "was bereitliegen muss (optional)" }
] }
```

Ein Duell für zwei Personen am Tisch, in höchstens zwei Minuten entschieden. Keine Marken.

## Missionen

```json
{ "deck": "missions", "version": 1, "cards": [
  { "id": "mis-fam-001", "text": "Bring jemanden dazu, vom letzten Sommerurlaub zu erzählen." }
] }
```

Missionen sind harmlos und bringen keine Punkte.

## Abschlussquiz

```json
{ "deck": "finalQuiz", "version": 1, "cards": [
  {
    "id": "fq-fam-001",
    "question": "<Frage zur Familie>?",
    "options": ["<richtige Antwort>", "<falsche Antwort>", "<falsche Antwort>"],
    "correctIndex": 0
  }
] }
```

`options` hat 3 oder 4 Antworten. `correctIndex` zählt ab **0**: `0` = erste Antwort, `1` = zweite usw.

## Fotos

1. Foto nach `content/photos/` kopieren, gern in einen Unterordner: `content/photos/familie/urlaub.jpg`.
2. In der Karte `"photo": "familie/urlaub.jpg"` eintragen – ohne `content/photos/` davor.
3. Erlaubt: `.jpg`, `.jpeg`, `.png`, `.webp`. Fotos möglichst klein halten (z. B. ≤ 2000 px Kantenlänge).

Fehlt ein Foto, wird die Karte einfach ohne Bild gezeigt. Fotos gehen in `questions`, `actions`, `estimate`, `wouldRather` und `finalQuiz`.

## Standardkarten ändern oder abschalten

Eine lokale Karte mit derselben ID wie eine Standardkarte ersetzt diese komplett:

```json
{ "deck": "questions", "version": 1, "cards": [
  { "id": "q-013", "enabled": false },
  { "id": "q-016", "kind": "trivia", "text": "<eigene Frage>?", "answer": "<Lösung>" }
] }
```

Achtung: Mindestanzahlen gelten weiter (z. B. 40 Fragen, 8 Schätzfragen, genau eine Schneesturm-Karte).

## Prüfen

Nach jeder Änderung im Projektordner ausführen:

```
python3 content/validate.py
```

- `OK: 0 Fehler` → alles gut, Warnungen (z. B. fehlendes Foto) sind erlaubt.
- `UNGÜLTIG` → die `FEHLER`-Zeilen nennen Datei, Kartennummer und ID. Häufige Ursachen: fehlendes Komma oder Anführungszeichen, Zahl in Anführungszeichen, doppelte ID, falsches Präfix.

Auch mit Fehlern startet das Spiel; ungültige Karten werden dann einfach weggelassen. Danach den Server neu starten, damit er die Inhalte neu lädt.
