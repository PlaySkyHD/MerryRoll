## 1. Regeln (Domain, xUnit zuerst)

- [x] 1.1 Regeltests `DuelTests`: Reihenfolge, Paarung (wenigste Duelle, Sterne, Zufall; jede Person genau zweimal), Tipps (ändern, sperren, Rollen), Wertung inkl. Unentschieden und Schneesturm, Reaktion (Sieg, Fehlstart, doppelter Fehlstart, Gleichstand, zwei Siege), Schneeball (ein Treffer, beide/keiner, 5 Runden → Unentschieden), Tischduell, idempotente/abweichende/verspätete Eingaben, falsche Phase/Rolle, Neustart der Runde, Notausgang, Korrektur
- [x] 1.2 `TaskKind`, `GameRules` (Reihenfolge, Duellwerte), `DuelState`, `Player.DuelsPlayed`, Deck `TableDuels`, Befehle und `ErrorCode`s, `GameEngine`
- [x] 1.3 Ansichten: `MinigameBlock.duel`, `PlayerView.duel`; `ViewTests` für Geheimhaltung (Schneeballwahl, offene Reaktionszeit)
- [x] 1.4 `SimulationTests` spielen Duelle mit Zufallseingaben; bestehende Tests an neue Reihenfolge anpassen

## 2. Server und Inhalte

- [x] 2.1 `ContentLoader` Deck `tableDuels`, `content/default/tableDuels.json` (10 Karten), `content/README.md`, `content/validate.py`
- [x] 2.2 Servertest: Schneeballduell über den Hub (Tipps, Wahlen, Geheimhaltung in Board-/Player-Ansicht, Auflösung, Bestätigung)

## 3. Vertrag Web und Doku

- [x] 3.1 `web/src/types/views.ts`, `web/src/net/commands.ts` spiegeln den Vertrag
- [x] 3.2 Minimale Fallbacks „Duell – Anzeige folgt“ in bestehenden Panels (iPad mit Notausgang, Handy-Hinweis); `npm run typecheck`, `npm test`, `npm run build`, Smoke-Test
- [x] 3.3 docs/game-design.md, docs/architecture.md, docs/status.md

## 4. Handy-UI (Folge-Session)

- [x] 4.1 Tippen am Handy (CO-05)
- [x] 4.2 Reaktionsduell am Handy (CO-06) inkl. Vitest für Messung/Fehlstart
- [x] 4.3 Schneeballduell am Handy (CO-07)
- [x] 4.4 Tischduell und Auflösung am Handy; `PlayerDuelView` um `figures`, `opponentSubmitted`, `card`, `doubled`, `myAward` ergänzt (ViewTests)
- [x] 4.5 Playwright: `e2e/phone.spec.ts` (Schneeballduell mit Tipp, Reaktionsduell mit Fehlstart und veralteter Runde), `e2e/phone-sizes.spec.ts` (Duell-Ansichten auf 375×667, 320×568, 393×852)

## 5. iPad-UI (Folge-Session)

- [x] 5.1 Einleitung und Tipps (TU-11)
- [x] 5.2 Reaktionsduell inkl. geteilter iPad-Ansicht (TU-12)
- [x] 5.3 Schneeballduell mit Übergabe und Animation (TU-13)
- [x] 5.4 Tischduell (TU-14), Auflösung und Notausgang (TU-15)
- [x] 5.5 `e2e/evening.spec.ts` um Duelle erweitern und wieder grün
