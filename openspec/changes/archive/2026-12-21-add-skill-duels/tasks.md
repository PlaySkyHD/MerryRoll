## 1. Regeln (Domain, xUnit zuerst)

- [x] 1.1 Regeltests `SkillDuelTests`: Reihenfolge und Proberunde, alte Reihenfolge im Snapshot, Seed/Versuche bei Rundenstart, Live-Stand, Sieg/Unentschieden/Schneesturm, Validierung, Retry/abweichend/alte Runde, Rollen, Host-Eingabe und -Ersatz, Neu spielen, Korrigieren, Notausgang, `SwapDuel` (Tipps bleiben, alte Eingaben abgelehnt, Tischkarte, Verlauf/Duellsiege)
- [x] 1.2 `TaskKind`, `GameRules`, `DuelState`/`DuelEntry`, Befehle, `GameEngine`
- [x] 1.3 Ansichten `SkillDuelView` in `DuelBlock`/`PlayerDuelView`, Punkte in Rundeneinträgen; `ViewTests`
- [x] 1.4 `SimulationTests` spielen Geschicklichkeitsduelle und Tausch; bestehende Tests an neue Reihenfolge anpassen; Servertest über den Hub

## 2. Web-Vertrag und Hülle

- [x] 2.1 `types/views.ts`, `net/commands.ts`
- [x] 2.2 `skill/registry.ts` mit Platzhalter für fehlende Spiele, `SkillDuelPlay.vue` (Hülle), Vitest für Registry/Text
- [x] 2.3 Handy: `PhoneDuel.vue` spielt das Spiel, wartet, zeigt Live-Stand (Zuschauende) und Auflösung
- [x] 2.4 iPad: Live-Ansicht, Übergabe-Spiel, „Punkte eintragen“, „Anderes Duell“, Auflösung mit Punkten

## 3. Schneeball-Zielwurf

- [x] 3.1 `targetThrow.ts` (Wind aus Seed, Flugbahn, Ringe) mit Vitest
- [x] 3.2 `TargetThrowGame.vue` (Canvas, Wischen, Windpfeil, Platsch-Animation, 375×667 bis iPad)

## 4. Prüfung und Doku

- [x] 4.1 Playwright: Zielwurf mit zwei Handys und mit iPad-Übergabe; `duelDriver.ts` erweitert; `evening.spec.ts` grün; Screenshots
- [x] 4.2 `docs/spielanleitung.md`, `docs/game-design.md`, `docs/status.md` (Gerätetests getrennt)
- [x] 4.3 Übungsseite `/ueben` (TU-20) mit Link auf der Startseite, Playwright `practice.spec.ts`
- [x] 4.4 Spielgeräusche (CO-09): `skill.*` in `audio/synth.ts`, Ereignisse aus der Physik (`cookieEvents`, `sledEvents`, `toss().events`) mit Vitest, Ton-Schalter auf `/ueben`, Playwright prüft das Klang-Protokoll
