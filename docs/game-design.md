# Game Design – Markforts Weihnachtswelt (Version 1)

Fünf Erwachsene, ein iPad als Spielbrett, optional iPhones. Ziel: 90–120 Minuten Gespräch, gemeinsames Würfelritual, Höhepunkt nach dem letzten Geschenk. Niemand verliert ein Geschenk oder setzt aus.

## Ablauf (Variante C)

```
Lobby → [Etappe 1..5] → MissionReveal → FinalQuiz → Finished

Etappe s:
  Runde 1: 5 Züge (Reihenfolge = Sitzreihenfolge) → Minispiel
  Runde 2: 5 Züge → Minispiel → Lichterkette s leuchtet → Bescherung s
```

- 5 Etappen × 2 Runden × 5 Personen = **50 Züge**, **10 Minispiele**, **5 Bescherungen**.
- Jede Runde beginnt mit Platz 0 (Papa). Nur die Bescherung rotiert den Beginn.
- Ein Zug: Würfeln → Bewegen → Feldaktion → bestätigter Abschluss.

## Zug

| Regel | Wert |
|---|---|
| Würfel | W6, vom Server über `IRandom` |
| Sechs | genau 6 Felder, **+1 Bonusstern**, kein Extrazug |
| Bewegung | Rundweg, `pos = (pos + wurf) mod 24`; Start = Feld 0 |
| Gemeinsame Felder | erlaubt, Figuren werden nebeneinander angeordnet |
| Feldaktion | abhängig vom Zielfeld, s. u.; wird mit „Weiter“ abgeschlossen |

Die Animation folgt dem Serverergebnis und ist keine Voraussetzung für den Fortgang.

## Brett: 24 Felder

Verteilung 8 Stern, 6 Frage, 4 Aktion, 4 Wichtel, 2 Schnee. Feste Reihenfolge, keine zwei gleichen Symbole direkt hintereinander (auch nicht über den Start hinweg):

```
 0 Start/Stern   1 Frage   2 Stern   3 Aktion   4 Wichtel   5 Stern
 6 Frage   7 Schnee   8 Stern   9 Aktion  10 Frage  11 Wichtel
12 Stern  13 Frage  14 Aktion  15 Stern  16 Wichtel  17 Frage
18 Stern  19 Schnee 20 Aktion  21 Stern  22 Frage  23 Wichtel
```

| Feld | Aktion | Sterne |
|---|---|---|
| Stern | sofort | +1 aktiver Platz |
| Frage | Wissensfrage: der Tisch beurteilt „Richtig“ / „Daneben“ / „Überspringen“. „Erzähl mal“-Karte (ohne Lösung): die Person erzählt, nichts zu raten → „Erzählt“ / „Überspringen“ | +1 bei Richtig bzw. Erzählt |
| Aktion | freiwillige Tischaufgabe: „Geschafft“ / „Überspringen“ | +1 bei Geschafft |
| Wichtel | aktiver Platz wählt eine **andere** Person | +1 gewählte Person |
| Schnee | Überraschung aus Deck (z. B. „Stern für alle“, „Schneesturm“, „Schneeball“) | je Karte |

Überspringen ist immer punktneutral. Leeres Deck → Fallback-Karte („Freies Feld – ein Stern“), keine Blockade. Karten werden ohne unmittelbare Wiederholung gezogen (Deck gemischt, erst nach Durchlauf neu gemischt).

**Schneeball** (entschieden 21.12.): Zwei der zwölf Schneekarten. Die aktive Person nimmt der führenden Person unter den anderen 1 Stern ab – nur wenn diese mehr Sterne hat; bei Gleichstand trifft es die nächste in Zugreihenfolge. Sonst fliegt der Schneeball ins Leere. Einzige Stelle, an der jemand einen Stern verliert; nie unter 0.

**Schneesturm** (Annahme A3): Die erste Schneekarte „Schneesturm“ kündigt ihn an. Er verdoppelt die Sterne des **nächsten** Minispiels genau einmal. Einmal pro Partie; danach wird die Karte durch „Stern für alle“ ersetzt. Liegt kein Minispiel mehr vor, verfällt er.

## Minispiele

Nach Runde 1 und Runde 2 jeder Etappe genau ein Minispiel: je Etappe ein Gruppenspiel und ein Duell (entschieden 21.12., Annahme A4 ersetzt). Reihenfolge fest vorgegeben:

| # | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Format | Schätzen | Schneeballduell | Wer würde eher | Schneeball-Zielwurf | Pantomime | Plätzchen-Schnippen | Schätzen | Kugel-Pong | Pantomime | Rodel-Golf |

Proberunde: Schneeball-Zielwurf, Schätzen. Geändert am 21.12. (Change `add-skill-duels`): Die Duell-Plätze 4, 6, 8, 10 sind jetzt Geschicklichkeitsduelle; Reaktionsduell und die übrigen Duelle bleiben als Ersatz über „Anderes Duell“ (Tischduell seit 21.12. nicht mehr angeboten). Alte Spielstände behalten ihre gespeicherte Reihenfolge.

Jedes Format: Einleitung → Eingabe → Auflösung → Wertung bestätigen → zurück ins Spiel.

- **Schätzfrage:** Alle geben verdeckt eine Zahl ab (Handy oder Papier → Host trägt ein). Kleinste absolute Abweichung gewinnt; alle gleich guten Tipps punkten. **+2** je Gewinner.
- **Wer würde eher?** Alle stimmen verdeckt für eine Person (auch sich selbst). Angezeigt wird nur die Gesamtzahl je Person, nie die Zuordnung. Wer für eine Person mit Höchstzahl gestimmt hat, erhält **+2** (Annahme A2, mit Nic abgestimmt). Die gewählte(n) Person(en) mit Höchstzahl erhalten keine Punkte, auch wenn sie selbst für die Mehrheit gestimmt haben. Papiermodus: Host trägt die Stimmenzahlen je Person ein; dann wird ohne Zuordnung niemandem gutgeschrieben, die Gruppe kann per „Gewinner wählen“ manuell vergeben.
- **Pantomime:** Darsteller rotiert (`PantomimesPlayed mod 5`: Minispiel 5 → Platz 0, 9 → Platz 1; Annahme A5). Nur der Darsteller sieht den Begriff (Handy oder geschützte Übergabe am iPad). iPad zeigt „Jetzt raten!“ mit pausierbarem 45‑s‑Timer. Host wählt die erste richtig ratende Person oder „Nicht erraten“. Bei Erfolg **+2** Darsteller und **+2** Ratende/r.

Schneesturm verdoppelt alle Minispielpunkte dieses einen Spiels (auch Duell und Tipps).

### Duelle

Zwei Personen treten gegeneinander an, die anderen drei schauen zu und tippen.

- **Paarung** (Server): die zwei Plätze mit den wenigsten Duellen, bei Gleichstand weniger Sterne, dann Zufall. Bei 5 Duellen duelliert sich jede Person genau zweimal.
- **Ablauf:** Einleitung (iPad zeigt die beiden und die Regeln) → Tipps der Zuschauenden (Handy oder am iPad für jeden Platz; öffentlich, gesperrt ab der ersten Runde) → Duell → Auflösung → Host bestätigt.
- **Wertung:** Sieger **+2**, jeder richtige Tipp **+1**. Unentschieden: beide Duellanten **+1**, kein Tipp richtig. In der Siegerehrung stehen Duellsiege als eigene Spalte „Duelle“ und richtige Tipps als „Tipps“; „Minispiele“ zählt nur Siege in Gruppen-Minispielen.
- **Reaktionsduell:** Best of 3 (2 Rundensiege). Je Runde zieht der Server eine Wartezeit 2–5 s; das Gerät zeigt „Warte …“, dann „JETZT!“ und misst lokal. Ein Fehlstart → die andere Person gewinnt die Runde; zwei Fehlstarts oder gleiche Zeit → Runde ohne Sieger. Ohne Handy: zwei Hälften am iPad.
- **Schneeballduell hinter dem Fass:** Je Runde wählen beide verdeckt, wo sie auftauchen (Links/Rechts/Oben) und wohin sie werfen (Links/Rechts/Oben aus eigener Sicht). A trifft B, wenn As Wurf = Bs Auftauchen. Genau ein Treffer entscheidet; sonst neue Runde; nach 5 Runden ohne Entscheidung Unentschieden. Ohne Handy: geschützte Übergabe am iPad.
- **Geschicklichkeitsduelle** (GamePigeon-artig, je ~30 s, Wischen auf dem eigenen iPhone): Schneeball-Zielwurf (3 Würfe auf eine Zielscheibe, Ringe 10/5/3/1/0, Wind je Wurf als Pfeil), Plätzchen-Schnippen (3 Plätzchen, Zonen 1/2/3/5, Zuckerfleck rutscht), Kugel-Pong (6 Würfe auf 6 Tassen; Kugeln können vom Rand hinein- oder in die Nachbartasse springen), Rodel-Golf (2 von 6 Bahnen, je höchstens 4 Stöße; nur ein langsamer Schlitten fällt ins Loch, ein zu schneller rauscht drüber; die Zielhilfe zeigt nur die Richtung; Glocken federn zurück). Je Runde zieht der Server einen Seed (beide spielen dieselbe Bahn/denselben Wind) und die Versuchszahl; jeder Versuch bringt 0–100 Punkte. Beide spielen gleichzeitig; das iPad zeigt den Live-Stand (Zwischenstände `SubmitSkillProgress`). Das Endergebnis (`SubmitSkillResult`, Summe der Versuche) zählt einmal; höhere Summe gewinnt, gleiche Summe = Unentschieden. Ohne Handy: Übergabe „Am iPad spielen“; der Host kann Punkte eintragen oder ändern. **Korrigieren** öffnet die Runde wieder mit den bisherigen Ergebnissen.
- **Anderes Duell:** Vor Duellbeginn (oder solange ein Geschicklichkeitsduell nicht entschieden ist) kann der Host auf ein anderes Duell wechseln (Reaktionsduell, die Geschicklichkeitsduelle, Schneeballduell); Paarung und Tipps bleiben. Das Tischduell wird nicht mehr angeboten.
- **Tischduell** (nur noch für alte Spielstände): Karte aus `content/default/tableDuels.json` (z. B. Walnuss-Becherwurf, Plätzchen-Turm), gespielt am Tisch; der Host wählt Sieger oder „Unentschieden“.
- **Notausgang:** Der Host kann eine Runde neu starten oder das Duell ohne Wertung beenden.

## Bescherung

- Nach Lichterkette `s` öffnet jede Person einen gleichmäßigen Anteil: Rest geteilt durch verbleibende Etappen, abgerundet, mindestens **ein** Geschenk. Bei 4 bis 6 Geschenken ist das immer eines. Beginn rotiert: Etappe `s` beginnt bei Platz `(s-1) mod 5`.
- In Etappe 5 öffnet jede Person alle übrigen. Mehrere Geschenke werden in Durchgängen geöffnet (gleiche Reihenfolge), z. B. 12 Geschenke als 2, 2, 2, 3, 3.
- Jede Öffnung wird einzeln mit „Geschenk geöffnet“ bestätigt. Es gibt einen „Rückgängig“-Knopf für die letzte Bestätigung derselben Bescherung.
- Keine Zeitbegrenzung, kein Countdown, kein automatisches Schließen.
- Geschenkfelder auf dem Brett gibt es nicht; nur die Bescherung gibt Geschenke frei.
- Geschenkzahlen pro Person: 4–15, in der Lobby einstellbar, Voreinstellung 5 (A6; bei 4 bleibt Etappe 5 für diese Person leer).

Prüfsumme: Geschenke 5, 6, 5, 6, 5 → 27 bestätigte Öffnungen.

## Finale

1. **MissionReveal** (nur wenn Missionen aktiv): jede Person kann ihre Mission vorlesen; keine Wertung (V1).
2. **FinalQuiz:** 3 Fragen, alle antworten verdeckt (Auswahl/Text), **+1** je richtige Antwort.
3. **Siegerehrung:** höchste Sternzahl gewinnt, Gleichstand = gemeinsame Sieger. Alle fünf mit Sternen und Statistiken (Sechsen, Minispielsiege ohne Duelle, Duellsiege, richtige Duell-Tipps, verschenkte Wichtelsterne, Quiz richtig). Kompakt; „Ganzen Abend anzeigen“ blendet den Abendverlauf ein (jeder Zug, jedes Minispiel/Duell, Lichterketten, Bescherungen, Quizfragen mit allen Sternänderungen, Filter je Person) – nur Öffentliches, keine Missionen, Stimmen oder Lösungen der Feldfragen. Bleibt sichtbar bis zur bewussten Aktion „Zurück zur Startseite“.

## Sternquellen – Erwartungswerte pro Person

| Quelle | ≈ Sterne |
|---|---|
| Sechsen (10 Würfe × 1/6) | 1,7 |
| Felder (10 Züge, ~70 % punkten) | 6–8 |
| Wichtel (erhalten) | ~1,7 |
| Minispiele (5 Gruppenspiele × 2 × ~35 % ≈ 3,5; 2 eigene Duelle × 2 × 50 % = 2; 3 Tipps × 1 × 50 % ≈ 1,5) | ~7 |
| Quiz | 0–3 |

Minispiele und Brett sind etwa gleich gewichtet; das Brett bleibt Stimmung, Minispiele bringen Spannung.

## Zeitbudget

| Teil | Dauer |
|---|---|
| 10 Züge × 35 s | ~6 min |
| 2 Minispiele × 3 min | ~6 min |
| Bescherung (5–6 Geschenke, bei mehr entsprechend länger) | 5–9 min |
| **Etappe** | **17–21 min** |
| 5 Etappen | 85–105 min |
| Einstieg + Finale | 10–15 min |
| **Gesamt** | **~95–120 min** |

Ist es zu lang: zuerst Frage-/Aktionsaufgaben kürzen, dann Minispielzeit. Nie die Auspackzeit.

## Proberunde

Getrennte Sitzung (eigene ID, eigener Spielstand) mit festen Beispielnamen, **1 Etappe** (10 Züge, 2 Minispiele, 1 Bescherung mit je 1 Geschenk) und Kurzfinale (1 Quizfrage). Verändert den echten Spielstand nie.

## Konfiguration

Alle Zahlen stehen in `GameRules` (`src/MerryRoll.Domain/GameRules.cs`): Stages 5, RoundsPerStage 2, BoardSize 24, Feldlayout, BonusStarsOnSix 1, MinigameStarsPerWinner 2, QuizStarsPerCorrect 1, PantomimeSeconds 45, Minigame-Reihenfolge, DuelTipStars 1, DuelDrawStars 1, ReactionWinsNeeded 2, ReactionMinDelayMs 2000, ReactionMaxDelayMs 5000, SnowballMaxRounds 5, TargetThrowAttempts 3, CookieFlickAttempts 3, BaublePongAttempts 6, SledGolfAttempts 2, SkillMaxPointsPerAttempt 100. Änderungen werden hier dokumentiert und mit Tests/Spielzeit begründet.

## Annahmen

| ID | Annahme | Status |
|---|---|---|
| A1 | Runden beginnen immer mit Platz 0; nur Bescherungen rotieren | offen |
| A2 | „Wer würde eher?“: +2 für alle, die für die Mehrheit gestimmt haben | bestätigt (20.12.) |
| A3 | Schneesturm über Schneekarte, gilt für das nächste Minispiel | offen |
| A4 | Feste Minispielreihenfolge, je Etappe ein Gruppenspiel und ein Duell (s. Tabelle) | bestätigt (21.12.) |
| A5 | Pantomime-Darsteller rotiert (`PantomimesPlayed mod 5`, also Platz 0 und 1) | offen |
| A9 | Duelle: Paarung nach wenigsten Duellen/Sternen, Sieger +2, richtiger Tipp +1, Unentschieden je +1 | bestätigt (21.12.) |
| A6 | Geschenke 4–15 zulässig (mindestens 4, genaue Zahl noch offen) | bestätigt (22.12.) |
| A7 | Frage-/Aktionsfelder bewertet der Tisch am iPad | offen |
| A8 | Sechs = genau ein Bonusstern; Geschenke nur bei der Bescherung (kein Sofort-Geschenk wie früher, damit niemand früh leerläuft und der Abend nicht verkürzt) | bestätigt (20.12.) |
