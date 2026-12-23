# Inhalte – Schema (Version 1)

Verbindlicher Vertrag zwischen den JSON-Inhalten und dem Content-Loader im Server. `content/validate.py` setzt genau dieses Dokument um. Anleitung zum Ergänzen eigener Inhalte: [docs/content-guide.md](../docs/content-guide.md).

## Verzeichnisse

```
content/
  default/<deck>.json   versionierte Standardinhalte, genau eine Datei je Deck
  local/*.json          eigene Familieninhalte (gitignored), beliebige Dateinamen
  photos/               Fotos für eigene Karten (gitignored)
  validate.py           Prüfskript (nur Python-Standardbibliothek)
```

- `content/default/`: Dateiname = Deckname, also `questions.json`, `actions.json`, `snow.json`, `estimate.json`, `wouldRather.json`, `pantomime.json`, `finalQuiz.json`, `missions.json`, `tableDuels.json`, `fallback.json`.
- `content/local/`: alle Dateien `*.json` direkt in diesem Ordner (nicht rekursiv), Verarbeitung in aufsteigender Reihenfolge des Dateinamens (ordinal). Das Ziel-Deck steht im Feld `deck`, nicht im Dateinamen. Mehrere Dateien pro Deck sind erlaubt. Andere Dateien (z. B. `README.md`) werden ignoriert.
- Kodierung: UTF-8 (ein BOM wird toleriert). Standard-JSON ohne Kommentare und ohne nachgestellte Kommas.

## Dateiformat

```json
{ "deck": "questions", "version": 1, "cards": [ { "id": "q-001", ... } ] }
```

| Feld | Typ | Pflicht | Regel |
|---|---|---|---|
| `deck` | string | ja | einer von `questions`, `actions`, `snow`, `estimate`, `wouldRather`, `pantomime`, `finalQuiz`, `missions`, `tableDuels`, `fallback`; in `default/` gleich dem Dateinamen ohne `.json` |
| `version` | integer | ja | genau `1` |
| `cards` | array of object | ja | darf in `local/` leer sein |

Ist eine Datei kein gültiges JSON oder verletzt sie eine Regel dieser Tabelle, wird die **ganze Datei** übersprungen (Fehler). Weitere Felder auf Dateiebene: Warnung, ignoriert.

## Gemeinsame Kartenregeln

Begriffe: **Text** = JSON-String, der nach Trimmen von Leerraum nicht leer ist (der Loader trimmt). **Integer** = JSON-Zahl ohne Nachkommaanteil und ohne Exponent (`1440`, nicht `1440.0`); `true`/`false` sind keine Zahlen.

| Feld | Typ | Pflicht | Regel |
|---|---|---|---|
| `id` | string | ja | stabil, nie umbenennen; Muster `^<präfix>-[a-z0-9]+(-[a-z0-9]+)*$` mit dem Präfix des Decks (Tabelle unten); Ausnahme `fallback`: genau `fb-<forDeck>` |
| `enabled` | boolean | nein | Standard `true`. Bei `false` wird die Karte nicht verwendet; dann wird **nur** `id` geprüft, alle anderen Felder sind optional und werden ignoriert |
| `photo` | string | nein | nur in den Decks, die es unten erlauben; siehe „Fotos“ |

| Deck | Präfix | Beispiel-ID |
|---|---|---|
| `questions` | `q` | `q-001`, `q-fam-001` |
| `actions` | `act` | `act-001` |
| `snow` | `snow` | `snow-001` |
| `estimate` | `est` | `est-001` |
| `wouldRather` | `wr` | `wr-001` |
| `pantomime` | `pan` | `pan-001` |
| `finalQuiz` | `fq` | `fq-001` |
| `missions` | `mis` | `mis-001` |
| `tableDuels` | `td` | `td-001` |
| `fallback` | `fb` | `fb-questions` |

Durch die Präfixe sind IDs über alle Decks hinweg eindeutig.

Unbekannte Felder auf Kartenebene: Warnung, Feld wird ignoriert, Karte bleibt gültig. Verletzt eine Karte eine Pflicht- oder Typregel: Fehler, **nur diese Karte** wird übersprungen.

## Decks

### `questions` – Fragefeld

| Feld | Typ | Pflicht | Regel |
|---|---|---|---|
| `kind` | string | ja | `"trivia"` (Wissensfrage mit Lösung) oder `"prompt"` („Erzähl mal“, der Tisch entscheidet) |
| `text` | Text | ja | wird laut vorgelesen und öffentlich angezeigt |
| `answer` | Text | bei `trivia` ja | bei `prompt` **verboten**; geheim bis zur Auflösung |
| `explanation` | Text | nein | Zusatzinfo zur Auflösung |
| `photo` | string | nein | |

### `actions` – Aktionsfeld

| Feld | Typ | Pflicht | Regel |
|---|---|---|---|
| `text` | Text | ja | freiwillige Tischaufgabe, ≤ 30 s |
| `alternative` | Text | nein | leichtere Variante |
| `photo` | string | nein | |

Bei `actions` und `questions` mit `prompt` liest das iPad Hilfen aus dem Text: „20 Sekunden“ oder „1 Minute“ (Zahl in Ziffern, höchstens 5 Minuten) ergibt einen Timer, „Nenne … vier …“ (zwei bis zwölf) einen Zähler.

### `snow` – Schneefeld

| Feld | Typ | Pflicht | Regel |
|---|---|---|---|
| `title` | Text | ja | kurze Überschrift |
| `text` | Text | ja | |
| `effect` | object | ja | siehe unten |

`effect` hat genau die Felder `type` und ggf. `amount` (weitere Felder: Fehler).

| `effect.type` | `amount` | Bedeutung |
|---|---|---|
| `starsAll` | Integer 1–3, Pflicht | alle Personen erhalten `amount` Sterne |
| `starsSelf` | Integer 1–3, Pflicht | aktive Person erhält `amount` Sterne |
| `starsLowest` | Integer 1–3, Pflicht | alle Personen mit der aktuell niedrigsten Sternzahl erhalten `amount` Sterne |
| `stealFromLeader` | Integer 1–3, Pflicht | Schneeball: die aktive Person nimmt der führenden Person (unter den anderen, nur wenn sie mehr Sterne hat; bei Gleichstand die nächste in Zugreihenfolge) `amount` Sterne ab; sonst fliegt der Schneeball ins Leere |
| `blizzard` | verboten | Schneesturm: verdoppelt die Sterne des nächsten Minispiels (einmal pro Partie, Regeln s. docs/game-design.md) |
| `none` | verboten | nur Text, keine Wirkung |

Keine negativen Sterne, kein Sternenklau. Im zusammengeführten Deck (default + local, nur aktive Karten) gibt es **genau eine** `blizzard`-Karte.

### `estimate` – Minispiel Schätzen

| Feld | Typ | Pflicht | Regel |
|---|---|---|---|
| `question` | Text | ja | |
| `answer` | Integer | ja | ≥ 0; geheim bis zur Auflösung |
| `unit` | Text | nein | z. B. `"Minuten"`, wird hinter Tipps und Lösung angezeigt |
| `explanation` | Text | nein | wird bei der Auflösung angezeigt |
| `photo` | string | nein | |

Die Karte `est-001` („Wie viele Minuten hat der 24. Dezember?“, 1440) muss aktiv vorhanden sein.

### `wouldRather` – Minispiel „Wer würde eher?“

| Feld | Typ | Pflicht | Regel |
|---|---|---|---|
| `text` | Text | ja | vollständige Frage, z. B. „Wer würde eher …?“ |
| `photo` | string | nein | |

### `pantomime` – Minispiel Pantomime

| Feld | Typ | Pflicht | Regel |
|---|---|---|---|
| `term` | Text | ja | geheim, nur für den Darsteller |

### `finalQuiz` – Finale

| Feld | Typ | Pflicht | Regel |
|---|---|---|---|
| `question` | Text | ja | |
| `options` | array of Text | ja | 3 oder 4 Einträge, paarweise verschieden (nach Trimmen) |
| `correctIndex` | Integer | ja | 0-basiert, `0 ≤ correctIndex < options.length`; geheim bis zur Auflösung |
| `explanation` | Text | nein | |
| `photo` | string | nein | |

### `missions` – Geheime Missionen

| Feld | Typ | Pflicht | Regel |
|---|---|---|---|
| `text` | Text | ja | harmlos, ohne Wertung; geheim, nur für die eigene Person |

### `tableDuels` – Minispiel Tischduell

| Feld | Typ | Pflicht | Regel |
|---|---|---|---|
| `title` | Text | ja | kurzer Name des Duells, z. B. „Walnuss-Becherwurf“ |
| `text` | Text | ja | Regel in 1–2 Sätzen; wird am iPad groß angezeigt (Hinweis ab 200 Zeichen) |
| `material` | Text | nein | was bereitliegen muss, z. B. „2 Becher, 6 Walnüsse“ |

Öffentlich, nichts Geheimes. Gespielt wird am Tisch; die Spielleitung wählt am iPad den Sieger oder „Unentschieden“. Keine Marken, keine Familienfakten.

### `fallback` – Ersatztexte

| Feld | Typ | Pflicht | Regel |
|---|---|---|---|
| `forDeck` | string | ja | eines der neun Spieldecks (nicht `fallback`) |
| `text` | Text | ja | Anzeigetext, wenn das Deck leer ist |

`id` ist genau `fb-<forDeck>`, je Spieldeck höchstens eine aktive Karte. Der Text ist reine Anzeige; welche Sterne ein leeres Feld bringt, entscheidet `GameRules` („Freies Feld – ein Stern“). Fehlt eine Fallback-Karte, nutzt der Server einen eingebauten Text.

## Zusammenführen (default + local)

1. Alle Dateien aus `default/` laden, dann alle aus `local/` in Dateinamen-Reihenfolge.
2. Eine ID darf innerhalb von `default/` nur einmal vorkommen und innerhalb von `local/` (über alle lokalen Dateien) nur einmal. Doppelte ID: Fehler, das erste Vorkommen gilt, spätere werden übersprungen.
3. Eine lokale Karte mit der ID einer Standardkarte desselben Decks **ersetzt** diese vollständig (kein Feld-Merge). So lassen sich Standardkarten ändern oder mit `{ "id": "q-012", "enabled": false }` abschalten.
4. Lokale Karten mit neuer ID werden angehängt.
5. Karten mit `enabled: false` werden entfernt. Was übrig bleibt, ist das Deck.
6. Ist eine lokale Karte ungültig, bleibt eine gleichnamige gültige Standardkarte erhalten.

## Mindestanzahlen

Geprüft am zusammengeführten Deck (nur aktive, gültige Karten).

| Deck | Mindestens (Validator: Fehler) | Spielbedarf pro Partie |
|---|---|---|
| `questions` | 40 | – (6 Fragefelder; Fallback bei leerem Deck) |
| `actions` | 30 | – (4 Aktionsfelder; Fallback) |
| `snow` | 10, davon genau 1 `blizzard` | – (Fallback) |
| `estimate` | 8 | 2 (Minispiele 1, 7) |
| `wouldRather` | 8 | 1 (Minispiel 3) |
| `pantomime` | 8 | 2 (Minispiele 5, 9) |
| `tableDuels` | 4 | 1 (Minispiel 6) |
| `finalQuiz` | 6 | 3 |
| `missions` | 8 | 5 (eine je Person) |
| `fallback` | je Spieldeck 1 | – |

Der Server startet auch bei Unterschreitung (Fehler werden geloggt, leere Decks nutzen den Fallback); das Spiel darf nie blockieren.

## Fotos

- `photo` ist ein relativer Pfad unterhalb von `content/photos/`, mit `/` als Trenner, z. B. `"familie/schlitten-1998.jpg"`.
- Verboten (Fehler, Karte wird übersprungen): führender `/`, `\`, Laufwerksangabe, Segment `..`, leerer String.
- Erlaubte Endungen (Groß-/Kleinschreibung egal): `.jpg`, `.jpeg`, `.png`, `.webp`; andere: Fehler.
- Fehlt die Datei: Warnung, die Karte bleibt gültig und wird **ohne** Foto gezeigt. Eine fehlende Datei darf das Spiel nie stören.
- Erlaubt in `questions`, `actions`, `estimate`, `wouldRather`, `finalQuiz`; in anderen Decks gilt `photo` als unbekanntes Feld (Warnung, ignoriert).

## Hinweise (Warnungen, keine Fehler)

- Vorlesbare Felder (`text`, `question`, `term`, `title`) länger als 160 Zeichen (bei `tableDuels` 200): zu lang zum Vorlesen in ≤ 15 s.
- Unbekannte Felder, fehlende Fotodatei.

## Geheimhaltung

`answer`, `correctIndex`, `explanation` (vor der Auflösung), `term` und Missions-`text` verlassen den Server nur über die in docs/architecture.md beschriebenen Views.

## Prüfen

```
python3 content/validate.py
```

Exitcode `0`: keine Fehler (Warnungen möglich). Exitcode `1`: mindestens ein Fehler. Option `--root <pfad>` prüft ein anderes `content/`-Verzeichnis.
