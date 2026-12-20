## Context

Das Brett (`TableGame.vue`) bekommt jede Änderung als vollständige `BoardView`; der 3D-Wurf läuft in `board3d/scene.ts` mit festen Zeiten (`TIMING`: Wurf 1,0 s, Halten 0,35 s, je Hüpfer 0,3 s). `rollToAnimate` erkennt einen neuen Wurf genau einmal je `turnId`. Das Handy bekommt `PlayerView`. Es gibt keinen Ton, keine Audiodateien und keine Audio-Bibliothek. Tests laufen in Playwright (Chromium, `navigator.webdriver`) und teils mit `?instant`.

## Goals / Non-Goals

**Goals:** weihnachtliche, eigene Klänge zu bestehenden Ereignissen; iOS-tauglich (Freigabe per Geste, Wiederaufnahme); stumm in Tests; keine Arbeit in der Render-Schleife; kein Einfluss auf Spielablauf oder Geheimhaltung.

**Non-Goals:** Musik, Sprachausgabe, Server-Ereignisse, Audiodateien.

## Decisions

1. **Reine Zuordnung Ansicht → Klänge** (`web/src/audio/cues.ts`): `boardCues(prev, next, timing)` liefert eine Liste `{ sound, at }` (Verzögerung in Sekunden), `phoneCues(prev, next)` die Handy-Hinweise, `countdownCue(prev, now, running)` den Pantomime-Takt. Nur öffentliche, sichtbare Felder werden gelesen (Phase, `lastRoll`, `fieldCard.kind`, Sterne-Summen, `submitted`-Anzahl, `openedCount`, `lightsLit`, `turnId`). Lösungen, `reveal`-Inhalte, Begriffe und Missionen werden nie gelesen. Getestet mit Vitest wie `table/logic.ts`.
   - Erste Ansicht (`prev = null`) und Ansichten ohne neue Version: keine Klänge.
   - Wurf: Zeiten aus einem Profil (`ROLL_TIMING_3D` aus `TIMING`; reduzierte Bewegung und 2D-Brett mit kurzem Profil ohne Hüpfer).
   - Pause/Weiter erzeugen nur ihren eigenen Klang.
2. **Synthese als reine Funktionen** (`synth.ts`): Jeder Klang wird einmal als `Float32Array` aus Sinus-Teiltönen (Glocke mit unharmonischen Partialtönen), Karplus-Strong-Zupfen (Wichtel), gefiltertem Rauschen (Schlitten-Schellen, Schnee-Wusch, Papier, Würfel) und additiven Blechbläser-Tönen (Fanfare, eigene Motive) berechnet. Zufall nur über einen festen Seed (deterministisch testbar). Der Nachhall ist eine erzeugte Impulsantwort für einen `ConvolverNode`. Das Knistern ist eine Schleife aus Rauschen und Knacksern.
3. **Dünne Ausgabe-Schicht** (`output.ts`): Schnittstelle `SoundOutput` (`unlock`, `play(sound, at)`, `cancelScheduled`, `setSettings`, `setAmbient`). `WebAudioOutput` erzeugt den `AudioContext` erst bei der ersten Geste; die Klänge werden beim Öffnen des Bretts bzw. Controllers einzeln per `setTimeout` (40 ms Abstand) mit 32 kHz vorberechnet (nicht in der Render-Schleife), die Nachhall-Impulsantwort in der Abtastrate des Kontexts und spielt `AudioBufferSourceNode`s über Master-Gain → Kompressor; geplante Quellen werden für „Überspringen“ gestoppt. `RecordingOutput` erzeugt keinen Ton und schreibt nur in `window.__soundLog` (Tests).
4. **Freigabe** (`unlock.ts`): Ein Listener in der Capture-Phase für `pointerup`, `touchend`, `click`, `keydown` auf `document` ruft `unlock()` bzw. `resume()` auf (iOS verlangt den Start innerhalb der Geste; ein stiller 1-Sample-Puffer weckt die Ausgabe). `visibilitychange` ruft `resume()` auf, wenn der Kontext `suspended`/`interrupted` ist. Fehler werden geschluckt.
5. **Einstellungen** (`settings.ts`): `localStorage` getrennt für Brett (`merryroll.sound.board`: an, Lautstärke 0,7, Knistern aus) und Handy (`merryroll.sound.phone`: an). Ungültige Werte fallen auf Standard zurück.
6. **Testmodus**: `navigator.webdriver` oder `?instant` → `RecordingOutput`; kein `AudioContext`, keine Timer.
7. **Handy**: gleiche Synthese mit eigener, leiser Lautstärke (0,35) und nur drei Klängen; kein Three.js im Controller-Bundle.

Keine neue Abhängigkeit: Web Audio API ist im Browser vorhanden.

## Risks / Trade-offs

- iOS-Lautlos-Schalter und Bildschirmsperre können Web Audio stummschalten → nur am Gerät prüfbar (T10), in docs/status.md als 🔒 offen.
- Vorberechnung kostet CPU beim Öffnen des Bretts: auf dem Pi 5 (Node) zusammen rund 0,4 s bei 48 kHz, die längste Einzelaufgabe (Fanfare) rund 0,1 s; mit 32 kHz etwa zwei Drittel davon. Auf dem iPad nicht gemessen. Puffer liegen danach als Float32 im Speicher (~4 MB).
- Hüpfer-Klänge folgen dem Zeitplan, nicht der tatsächlichen Animation; bei ruckelnder Darstellung können sie leicht versetzt sein.

## Migration Plan

Rein clientseitig; ohne Ton bleibt alles wie bisher. Rückbau: Ton ausschalten oder Modul entfernen.
