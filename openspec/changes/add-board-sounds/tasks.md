## 1. Reine Logik (Vitest zuerst)

- [x] 1.1 Tests für `boardCues`: erste Ansicht stumm, Wurf mit Hüpfern und Feldklang je Feldart, Sterne gebucht, Phasenwechsel, Abgaben, Geschenke, Lichterkette, Pause/Weiter, Finale (TU-06)
- [x] 1.2 Tests für Geheimhaltung: Klänge unabhängig von Lösung, Abgabe-Platz, Gewinnern und richtigen Antworten (TU-09)
- [x] 1.3 Tests für `countdownCue` und `phoneCues` inkl. kein Klang bei Begriff/Mission (CO-04)
- [x] 1.4 Tests für Einstellungen (Standard, Laden, ungültige Werte) und Synthese (Länge, keine NaN, Spitzenwert ≤ 1, deterministisch)
- [x] 1.5 Implementierung `cues.ts`, `settings.ts`, `synth.ts`

## 2. Ausgabe und Freigabe

- [x] 2.1 `SoundOutput`, `WebAudioOutput`, `RecordingOutput`; Tests für Director (Überspringen spielt Feldklang, Testmodus stumm) mit Mock-Ausgabe
- [x] 2.2 Freigabe per Geste und Wiederaufnahme bei `visibilitychange` (TU-08)

## 3. Oberfläche

- [x] 3.1 iPad: Anbindung in `TableGame.vue` und `PantomimeInput.vue`, Lautsprecher-Knopf mit Lautstärke und Kaminknistern (TU-07)
- [x] 3.2 Handy: Hinweise in `PhoneController.vue`, „Töne an/aus“ im Menü (CO-04)
- [x] 3.3 Playwright: Ton-Knopf bleibt nach Reload aus; Klang-Protokoll enthält den Würfelklang (TU-07, TU-10)

## 4. Doku und Prüfung

- [x] 4.1 docs/spielanleitung.md (Ton an/aus), docs/status.md (Gerätetest Ton 🔒 offen)
- [x] 4.2 typecheck, Vitest, Build, Playwright table/phone, `openspec validate --all --strict`
