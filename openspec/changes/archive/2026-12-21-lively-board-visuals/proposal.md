# Lebendigeres 3D-Brett

## Why
Das Brett ist gut lesbar, wirkt aber flach: glatter Baumkegel, stumpfes Metall, gleichförmige Häuser und völlig starre Figuren. Nic wünscht sich Modelle und Stimmung „auf der nächsten Stufe“.

## What Changes
- Neue Modelle für Figuren, Baum und Dorf sowie stimmungsvolleres Licht – alles prozedural, ohne fremde Assets.
- Ruhige Umgebungsbewegung (Figuren, Rauch, Lichter) und spürbarere Hüpfer mit Schneewölkchen.
- Entwicklungsseite `web/dev/board.html` mit `web/scripts/boardshots.mjs` für Nahaufnahmen und Messwerte.
- Unverändert: Regeln, Feldsymbole, Kameraführung, Dauer der Würfel- und Hüpfanimation, 2D-Brett.

## Impact
- Spec `table-ui` (neu: TU-21, TU-22)
- `web/src/board3d/`, `docs/art-direction.md`
