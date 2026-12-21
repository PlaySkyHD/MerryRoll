## Context

Die Siegerehrung (`ViewProjector.Results`) leitet ihre Statistiken aus `Ledger` und `Rolls` ab. Für einen ausführlichen Verlauf reicht das nicht: Feldergebnisse ohne Stern (falsch, übersprungen), Schneekarten-Texte, Fragen-/Aktionstexte, Duellpaarungen und -ergebnisse, Pantomime-Begriffe, Lösungen der Schätzfragen und Quizfragen werden nach dem Zug bzw. Minispiel verworfen (`s.Field = null`, `s.Task = null`). Der Zustand wird als JSON-Snapshot (`GameState.ToJson`) in SQLite gespeichert.

## Goals / Non-Goals

**Goals:** vollständiger, chronologischer und öffentlicher Verlauf für die Siegerehrung; getrennte, nicht doppelt gezählte Statistik für Duelle; alte Snapshots bleiben ladbar; Domain bleibt rein.

**Non-Goals:** Verlauf während des Spiels, Uhrzeiten, Rückwärtsrekonstruktion für alte Spielstände.

## Decisions

1. **Append-only Protokoll statt reiner Ableitung.** `GameState.Timeline` ist eine Liste von `TimelineEvent`, die der Engine nur anhängt. Geschrieben wird erst, wenn ein Ergebnis endgültig ist:
   - `Turn` bei `ResolveField` (Wurf, Felder, Feldart, Kartentext, Ergebnis, Wichtel-Ziel, Schneekarten-Wirkung),
   - `Minigame` bei `ConfirmMinigame` (Format, Titel/Frage, öffentliche Lösung, Darsteller/Ratende, Duellanten, Rundenstand, Duell-Ergebnis, Sieger, Mehrheit bei „Wer würde eher“, Schneesturm),
   - `Lights` direkt danach, wenn eine Etappe endet,
   - `Gifts` bei `FinishGifting` (alle in dieser Bescherung geöffneten Geschenke in Reihenfolge) – so bleibt `UndoGift` folgenlos für das Protokoll,
   - `Quiz` bei `ConfirmMinigame` jeder Quizfrage.
   `ReopenInput` und `UndoGift` brauchen deshalb kein Zurücknehmen. Begründung: Reihenfolge und Inhalte (Texte, Paarungen) lassen sich nicht aus Ledger/Rolls ableiten.

2. **Sterne nicht doppelt speichern.** Ein Ereignis trägt seine `SourceId` (Zug-ID bzw. Aufgaben-ID). Die Projektion sammelt die Sternänderungen aus dem Ledger: Buchungen mit `SourceId == id` oder `SourceId` beginnend mit `id + ":"` (Schneekarte `…:snow`). Damit stimmen Verlauf und Sternstand per Konstruktion überein.

3. **Nur Öffentliches im Protokoll.** Aufgenommen wird nur, was das iPad während des Abends ohnehin öffentlich gezeigt hat: Kartentexte von Frage-, Aktions- und Schneefeldern, Prompt/Frage der Minispiele, Lösung der Schätzfrage, Pantomime-Begriff (wird bei der Auflösung am iPad gezeigt), richtige Quizantwort (wird bei der Auflösung gezeigt), Duellanten, Rundensiege und Duell-Ergebnis, Tipp-Gewinne. **Nicht** aufgenommen: Antworten der Feldfragen (der Host blendet sie nur bei Bedarf ein), Missionstexte (Brettansicht zeigt sie nie, FR-06), einzelne Stimmen und Abgaben, Duell-Eingaben, `HostSecretView`-Inhalte. Der Verlauf erscheint nur im `ResultsBlock`, also nur in `Finished`; `PlayerView` bekommt ihn nicht.

4. **Kompatibilität.** `Timeline` hat den Standardwert `[]`; ältere Snapshots ohne das Feld laden mit leerem Verlauf. Ein Spielstand, der vor dem Update begonnen wurde, zeigt den Verlauf erst ab dem Update (bewusst keine Rekonstruktion; der echte Abend beginnt nach dem Deploy neu).

5. **Duellsiege vs. Minispielsiege.** `MinigameWins` zählt nur noch `Minigame`-Buchungen aus Gruppen-Minispielen; `DuelWins` zählt `Minigame`-Buchungen aus Duellen; `DuelTipsCorrect` zählt `DuelTip`-Buchungen. Ob eine Aufgabe ein Duell war, ergibt sich aus der festen Reihenfolge: `GameRules.MinigameKind(number)` für `mg<number>` (dieselbe Funktion, die `StartMinigame` nutzt). Damit gelten die Zahlen auch für ältere Snapshots ohne Protokoll. Unentschieden (`DuelDraw`) zählen weder als Sieg noch als Tipp.

6. **Darstellung im Client.** Der Server liefert strukturierte Einträge (Enums, Plätze, Zahlen, öffentliche Texte), der Client formuliert die deutschen Sätze in `timeline.ts` (rein, mit Vitest getestet) und gruppiert nach Etappe und Runde; Abschlussquiz unter „Finale“. Der Personenfilter zeigt alle Einträge, an denen eine Person beteiligt ist (Würfelnde, Ziel, Duellant, Darsteller/Ratende, Sieger, Geschenk, Sternänderung).

7. **Layout.** Die Rangliste bekommt eine Kopfzeile mit Spalten (Sechsen, Minispiele, Duelle, Tipps, Wichtel, Quiz); jede Zelle trägt ein `aria-label` „<Bezeichnung>: <Wert>“. Der Knopf „Ganzen Abend anzeigen“ steht in der Aktionsleiste neben „Zur Startseite“ und wechselt zu „Verlauf ausblenden“. Der Verlauf erscheint unterhalb der Rangliste im scrollbaren Panel-Inhalt und wird beim Einblenden in den sichtbaren Bereich gescrollt; Fokusrahmen nutzen negatives `outline-offset`, damit das Scrollen sie nicht abschneidet.

## Risks / Trade-offs

- Der Snapshot wird größer (≈ 50 Zug- + 10 Minispiel- + 13 weitere Einträge, wenige KB) – unkritisch für SQLite.
- Lange Kartentexte werden im Verlauf in kleinerer Schrift gezeigt; Lesbarkeit am iPad wird per Screenshot geprüft.
