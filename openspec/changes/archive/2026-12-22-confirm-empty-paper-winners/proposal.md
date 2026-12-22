# Rückfrage, wenn bei Papierabstimmung niemand gewinnt

## Why
Bei „Stimmen auf Papier“ tippt die Spielleitung die Gewinner von Hand an. Wird das vergessen oder geht ein Tippen verloren, vergibt „Auflösen“ kommentarlos keine Sterne.

## What Changes
- Neben „Auflösen“ steht, wie viele Gewinner gewählt sind.
- Ist niemand gewählt, fragt das iPad vor dem Auflösen nach.
- Unverändert: Regeln, Wertung, Server und „Zurück zur Eingabe“.

## Impact
- Spec `table-ui` (neu: TU-28)
- `web/src/components/table/GroupInputPanel.vue`, `logic.ts`
