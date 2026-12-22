# Echte Geschenke unter dem Baum

## Why
Wunsch vom 22.12.: Unter dem Baum sollen so viele Geschenke liegen, wie wirklich da sind. Die genaue Zahl steht noch nicht fest: mindestens 4 pro Person, vielleicht deutlich mehr. Bisher waren höchstens 6 möglich und die 8 Geschenke am 3D-Baum reine Deko.

## What Changes
- In der Lobby sind 4 bis 15 Geschenke pro Person einstellbar.
- Mehr als 5 Geschenke werden gleichmäßig auf die fünf Bescherungen verteilt. Bei 4 bis 6 bleibt der Ablauf wie bisher.
- Am 3D-Baum liegt für jedes noch ungeöffnete Geschenk genau eines, im Papier der jeweiligen Figur. Es verschwindet beim Bestätigen und kommt bei „Rückgängig“ zurück.
- Der Baum steht etwas höher und schmaler, und die Würfe halten mehr Abstand zu ihm.

## Impact
- Specs `session-and-turns` (ST-01), `rounds-and-gifts` (RG-03), `table-ui` (TU-29)
- `GameRules`, `GameEngine.StartGifting`, `GameState.FromJson` (Spielstände mit alter Obergrenze)
- `web/src/board3d/{giftPile,gifts,mound,tree,treeDecor,scene}.ts`, `web/src/board/dieThrow.ts`, Lobby
