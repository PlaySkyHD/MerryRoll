## MODIFIED Requirements

### Requirement: MG-07 Minispielreihenfolge mit Duellen
Die Hauptpartie MUST die zehn Minispiele in dieser Reihenfolge spielen: Schätzen, Schneeballduell, Wer würde eher, Schneeball-Zielwurf, Pantomime, Plätzchen-Schnippen, Schätzen, Kugel-Pong, Pantomime, Rodel-Golf. Die Proberunde MUST Schneeball-Zielwurf und Schätzen spielen. Der Pantomime-Darsteller ist Platz `PantomimesPlayed mod 5`. Ein gespeicherter Spielstand MUST mit der Reihenfolge weiterlaufen, mit der er begonnen wurde.

#### Scenario: Etappe 1
- **WHEN** Runde 1 und Runde 2 der Etappe 1 enden
- **THEN** folgt zuerst ein Schätzspiel und danach ein Schneeballduell

#### Scenario: Etappe 2
- **WHEN** Runde 2 der Etappe 2 endet
- **THEN** folgt der Schneeball-Zielwurf

#### Scenario: Pantomime-Darsteller
- **WHEN** Minispiel 5 und Minispiel 9 beginnen
- **THEN** stellt zuerst Platz 0 und danach Platz 1 dar

#### Scenario: Alter Spielstand
- **GIVEN** ein Spielstand wurde mit der alten Reihenfolge (Reaktionsduell an Platz 4) gespeichert
- **WHEN** der Server ihn lädt und Minispiel 4 beginnt
- **THEN** ist es ein Reaktionsduell

## ADDED Requirements

### Requirement: MG-18 Geschicklichkeitsduelle
Schneeball-Zielwurf (`TargetThrow`), Plätzchen-Schnippen (`CookieFlick`), Kugel-Pong (`BaublePong`) und Rodel-Golf (`SledGolf`) MUST als Duelle mit Paarung, Tipps und Duell-Wertung (MG-08 bis MG-11) laufen. `StartDuelRound` MUST einen Seed über `IRandom` ziehen und die Zahl der Versuche festlegen (3, 3, 6, 3); beide Duellanten bekommen dieselben. Liegen beide Endergebnisse vor, MUST der Server sofort entscheiden: mehr Punkte gewinnt, gleiche Punkte ergeben ein Unentschieden.

#### Scenario: Mehr Punkte gewinnt
- **WHEN** Papa 18 Punkte und Mama 13 Punkte meldet
- **THEN** gewinnt Papa das Duell und die Auflösung beginnt

#### Scenario: Gleichstand
- **WHEN** beide 15 Punkte melden
- **THEN** endet das Duell unentschieden und beide Duellanten erhalten nach der Bestätigung je 1 Stern

#### Scenario: Gleiche Bedingungen
- **WHEN** die Runde startet
- **THEN** zeigen BoardView und beide PlayerViews denselben Seed und dieselbe Zahl Versuche

#### Scenario: Neustart des Servers
- **WHEN** der Server während einer offenen Runde neu startet
- **THEN** sind Seed, Zwischenstände und schon gemeldete Ergebnisse unverändert

### Requirement: MG-19 Endergebnis im Geschicklichkeitsduell
`SubmitSkillResult` MUST nur ein Duellant für den eigenen Platz oder der Host für einen Duellanten senden, nur in `GroupInput` für die offene, aktuelle Runde; sonst `Forbidden`, `InvalidTarget` bzw. `WrongRound`. Die Versionsprüfung entfällt. Ein Controller DARF je Runde genau ein Endergebnis senden: dieselbe Eingabe erneut MUST ohne Änderung angenommen, eine abweichende MUST mit `AlreadySubmitted` abgelehnt werden.

#### Scenario: Retry
- **WHEN** dasselbe Endergebnis mit neuer `commandId` erneut eintrifft
- **THEN** wird es angenommen und nichts ändert sich

#### Scenario: Abweichend
- **WHEN** Papas Telefon nach seinem Endergebnis ein anderes Endergebnis sendet
- **THEN** wird es mit `AlreadySubmitted` abgelehnt

#### Scenario: Zuschauende Person
- **WHEN** eine zuschauende Person ein Ergebnis sendet
- **THEN** wird es mit `Forbidden` abgelehnt

#### Scenario: Alte Runde
- **WHEN** ein Ergebnis für eine abgebrochene Runde eintrifft
- **THEN** wird es mit `WrongRound` abgelehnt

### Requirement: MG-20 Gültige Ergebnisse und Host-Eingabe
Ein Endergebnis MUST genau so viele Versuchspunkte wie Versuche haben, jeder Wert 0 bis 100, Summe gleich `score`; sonst `InvalidAnswer`. Der Host DARF ein vorhandenes Endergebnis der offenen Runde ersetzen und DARF eine leere Versuchsliste mit `score` von 0 bis `Versuche × 100` senden.

#### Scenario: Ungültig
- **WHEN** ein Endergebnis zwei statt drei Versuchspunkte enthält oder die Summe nicht stimmt
- **THEN** wird es mit `InvalidAnswer` abgelehnt

#### Scenario: Host trägt ein
- **WHEN** Mama kein Handy hat und der Host für sie 12 Punkte ohne Einzelwerte einträgt
- **THEN** zählt das als ihr Endergebnis

### Requirement: MG-21 Live-Stand im Geschicklichkeitsduell
`SubmitSkillProgress` (Rollen und Runde wie `SubmitSkillResult`, höchstens so viele Versuchspunkte wie Versuche) MUST den letzten Stand des Duellanten speichern und öffentlich in BoardView und allen PlayerViews zeigen. Ein Zwischenstand nach dem eigenen Endergebnis MUST ohne Änderung angenommen werden. Das Endergebnis ersetzt den Zwischenstand.

#### Scenario: Live-Stand
- **WHEN** Papas Telefon nach dem ersten Wurf `SubmitSkillProgress` mit 5 Punkten sendet
- **THEN** zeigt die BoardView für Papa 5 Punkte und einen von drei Versuchen

### Requirement: MG-22 Korrektur im Geschicklichkeitsduell
`ReplayDuelRound` MUST die offene Runde ohne Wertung verwerfen und sofort eine neue Runde mit neuem Seed öffnen. `ReopenInput` MUST aus der Auflösung zurück in die offene Runde führen, in der beide Endergebnisse wieder als offen gelten; ersetzt der Host danach eines, MUST erneut entschieden werden. `CloseInput` MUST das Duell ohne Wertung beenden.

#### Scenario: Neu spielen
- **WHEN** der Host während des Spiels „Runde neu starten“ wählt
- **THEN** sind Zwischenstände und Ergebnisse verworfen und beide spielen mit neuem Seed

#### Scenario: Korrigieren
- **GIVEN** Papa gewann 18 zu 13
- **WHEN** der Host „Korrigieren“ wählt und Mamas Ergebnis auf 20 setzt
- **THEN** gewinnt Mama das Duell

### Requirement: MG-23 Anderes Duell
Der Host MUST ein noch nicht entschiedenes Duell in `MinigameIntro` oder `GroupInput` mit `SwapDuel` gegen ein anderes Duellformat tauschen können; sonst `WrongPhase`, bei gleichem oder Nicht-Duellformat `InvalidTarget`. Paarung und Tipps MUST erhalten bleiben und die Tipps sind wieder änderbar. Runden und Eingaben des alten Formats MUST verworfen und spätere Eingaben dafür abgelehnt werden.

#### Scenario: Spiel hakt
- **GIVEN** Papa und Mama spielen Plätzchen-Schnippen und Nic hat auf Papa getippt
- **WHEN** der Host „Anderes Duell“ und „Reaktionsduell“ wählt
- **THEN** ist das Duell ein Reaktionsduell zwischen Papa und Mama, Nics Tipp steht noch und der Host startet die erste Runde

#### Scenario: Wertung nach Tausch
- **WHEN** nach dem Tausch zum Tischduell Mama gewinnt und der Host bestätigt
- **THEN** zählt das als Duellsieg und der Abendverlauf zeigt das Tischduell

### Requirement: MG-24 Schneeball-Zielwurf
Im Schneeball-Zielwurf MUST jeder Duellant drei Schneebälle per Wischen nach oben auf eine Zielscheibe werfen. Die Wischrichtung MUST die seitliche Ablage und die Wischgeschwindigkeit die Höhe bestimmen; ein Wind je Wurf aus dem Seed MUST den Ball seitlich versetzen und vorher angezeigt werden. Ein Treffer MUST je nach Ring 10, 5, 3 oder 1 Punkt zählen, daneben 0.

#### Scenario: Volltreffer
- **WHEN** ein Schneeball in der Mitte landet
- **THEN** zählt der Wurf 10 Punkte

#### Scenario: Gleicher Wind
- **WHEN** beide Duellanten denselben Seed haben
- **THEN** haben ihre Würfe Nummer 1 bis 3 jeweils denselben Wind
