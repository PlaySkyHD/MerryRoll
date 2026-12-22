# Geschicklichkeitsduelle live auf dem iPad

## Why
Bei den Geschicklichkeitsduellen passiert alles auf zwei kleinen Handys. Am iPad stehen nur Punkte, die anderen drei am Tisch sehen den Wurf nicht und können kaum mitfiebern.

## What Changes
- Das iPad zeigt in jeder Spur eine große Bühne. Gleich nach dem Loslassen läuft dort genau der Wurf, der Schnipser oder der Stoß des Handys ab.
- Das Handy schickt dafür nur die Zahlen des Wurfs, kein Bild. Das iPad rechnet mit derselben Physik und demselben Startwert nach.
- Name, Figur, Punkte, Tipps und Versuche stehen kompakt um die Bühne. „Letzter Wurf!“, Volltreffer und Führungswechsel erscheinen kurz im Kopf der Spur.
- Fehlt ein Wurf oder klappt etwas nicht, zeigt die Spur Punkte und Versuche wie bisher.

## Impact
- Spec `table-ui` (neu TU-33)
- `GameHub.ShareShot`, `web/src/components/skill/**`, `SkillLive.vue`, `DuelPanel.vue`, `web/src/net/**`
- `MerryRoll.Domain`, Datenbank und Spielstände bleiben unverändert
