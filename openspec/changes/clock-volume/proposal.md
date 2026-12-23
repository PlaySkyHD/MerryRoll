## Why

Das Ticken von Karten-Timer und Pantomime ist am iPad etwas zu leise, wenn am Tisch geredet wird. Gewünscht am 23.12.: lauter und einstellbar.

## What Changes

- Ticken und Schlussglocke sind ab Werk lauter als bisher.
- Im Ton-Menü gibt es einen eigenen Regler „Uhr“, unabhängig von Musik und übrigen Klängen. Beim Loslassen tickt es zur Probe.

## Impact

- Nur iPad-Client (`web/src/audio`, `SoundControl.vue`). Gespeicherte Ton-Einstellungen bleiben gültig und erhalten den neuen Standardwert.
