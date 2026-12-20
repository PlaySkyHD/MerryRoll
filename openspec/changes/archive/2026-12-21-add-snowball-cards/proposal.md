## Why

Nic wünscht sich, dass man Sterne auch klauen kann. Damit es am Familienabend nicht kränkt, nur begrenzt: zwei Schneekarten „Schneeball“, die immer die Spitze treffen und damit beim Aufholen helfen (entschieden am 21.12.2026, Variante „Schneeball-Karten“).

## What Changes

- Neue Schneekarten-Wirkung `stealFromLeader`: Die aktive Person nimmt der führenden Person unter den anderen 1 Stern ab – nur wenn diese mehr Sterne hat als die aktive Person; bei Gleichstand trifft es die nächste Person in Zugreihenfolge. Hat niemand mehr Sterne, fliegt der Schneeball ins Leere.
- Zwei bisher wirkungslose Schneekarten („Eiszapfen“, „Schneeflockenzählen“) werden zu „Schneeballtreffer!“ und „Schneeballschlacht“.
- Buchung im Ledger als −1 (Grund Snow, `FromSeat` = aktive Person) und +1 (Grund Snow, `FromSeat` = getroffene Person); Summe bleibt gleich, niemand fällt unter 0.
- iPad zeigt „<Name> nimmt <Name> 1 Stern ab.“ und den Verlust als „−1 ★“.

## Impact

- Domain: `SnowEffectType.StealFromLeader`, `GameEngine.ApplySnow`, `Book` erlaubt negative Beträge.
- Server: `ContentLoader`; Inhalte: `content/default/snow.json`, `content/validate.py`, `content/README.md`.
- Web: `FieldPanel.vue`, `types/views.ts`.
- Doku: `docs/game-design.md`, `docs/spielanleitung.md`, `docs/architecture.md`.
