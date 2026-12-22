# Abwechslungsreiche Würfe und echte Haustüren

## Why
Rückmeldung mit Video (22.12.): Der Würfel „würfelt immer gleich“ – gleiche Seite, gleicher Liegeplatz, gleicher Winkel. Und die Wichtel gehen durch die Hauswand, statt die Tür zu öffnen.

## What Changes
- Vier Liegeplätze und zwei Wurfseiten im Wechsel, 24 Würfe mit freien Winkeln; der Würfel wird dort aufgenommen, wo er liegt.
- Der Wurf hängt an Zug und Augenzahl, damit Brett, Ton und eine neu geladene Seite übereinstimmen.
- Haustüren mit beweglichem Türflügel und hellem Flur; Wichtel öffnen sie, gehen hindurch und schließen sie.
- Der Schlittschuhläufer fährt engere Bögen, weil der Würfel am Ufer liegen kann.
- Unverändert: Zufall (Server), Regeln, Dauer der Animation, 2D-Brett.

## Impact
- Spec `table-ui` (TU-24, TU-27)
- `web/src/board/dieThrow.ts`, `web/src/board3d/{dieToss,scene,houses,villageDoors,villageHouses,residentLife,residents}.ts`, `web/src/audio/cues.ts`
