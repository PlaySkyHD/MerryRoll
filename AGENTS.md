# MerryRoll – Markforts Weihnachtswelt

Familienpartyspiel für Heiligabend 2026: iPad als 3D-Spielbrett, iPhones als geheime Controller, Server auf einem Raspberry Pi 5 im Heim-WLAN. Fachlicher Rahmen und OpenSpec-Regeln: [openspec/config.yaml](openspec/config.yaml). Spielregeln: [docs/game-design.md](docs/game-design.md). Stand: [docs/status.md](docs/status.md).

## Grundregeln

- Fester Termin 24.12.2026: Der Abend muss nach jedem Change spielbar bleiben. Effekte, Musik und Zusatzspiele zuerst opfern.
- Jede Verhaltensänderung läuft über einen OpenSpec-Change (Artefakte auf Deutsch). Regeltests vor der Implementierung (Skill `tdd`).
- UI und Anleitung auf Deutsch, Code und Bezeichner auf Englisch.
- Der Server entscheidet alles; Clients senden Absichten. Spiellogik in `src/MerryRoll.Domain` bleibt frei von ASP.NET, EF Core und Zufall/Zeit-Statik.
- Keine Geheimnisse (Lösungen, Begriffe, Missionen, Tipps) in öffentlichen DTOs, Client-Bundles oder Logs.
- Eigene Familieninhalte (`content/local/`) und Fotos nie committen. Keine erfundenen Familienfakten.
- Keine Pushes, Veröffentlichungen oder Deployments ohne ausdrücklichen Auftrag.
- Gib nichts als geprüft aus, was nicht gemessen oder getestet wurde; Gerätetests getrennt in docs/status.md.

## Skills

Quelle ist `.agents/skills`; `.claude/skills` enthält nur relative Symlinks. Verfügbar: `openspec-propose`, `openspec-explore`, `openspec-apply-change`, `openspec-verify-change`, `openspec-sync-specs`, `openspec-archive-change`, `tdd`, `codebase-design`, `graphify`. Keine Issue-/PR-Lieferkette, keine Skill-Schichten.

Parallele Sessions arbeiten auf getrennten Branches/Worktrees und an getrennten OpenSpec-Changes; Domain-Verträge (`src/MerryRoll.Domain`) nur in einer Session gleichzeitig ändern.

## graphify

Code-Graph unter `graphify-out/` (gitignored). Fehlt `graphify-out/graph.json`, `graphify update .` ausführen (AST-only, ohne API-Kosten). Läuft der Build beim Sitzungsstart noch, vor der ersten Graph-Navigation `python3 .agents/hooks/graphify_session_start.py --wait`. Für Codefragen zuerst `graphify query "<frage>"`, `graphify path "<A>" "<B>"` oder `graphify explain "<konzept>"`; Markdown (Specs, Docs, Skills) direkt mit `git grep` durchsuchen. Nach Codeänderungen `graphify update .`.
