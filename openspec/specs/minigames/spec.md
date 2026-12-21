# minigames Specification

## Purpose
Die gemeinsamen Minispiele Schätzen, „Wer würde eher?“ und Pantomime sowie die Duelle (Reaktion, Schneeball, Tisch) mit verdeckter Eingabe, eindeutiger Wertung und Rückkehr in den Spielablauf.

## Requirements

### Requirement: MG-01 Ablauf
Jedes Minispiel MUST Einleitung, Eingabe, Auflösung und bestätigte Wertung durchlaufen. Sterne werden erst bei `ConfirmMinigame` und genau einmal gebucht. Die Formate wechseln in fester Reihenfolge ohne wiederholte Karte.

#### Scenario: Doppelte Bestätigung
- **WHEN** `ConfirmMinigame` als Retry zweimal eintrifft
- **THEN** sind die Sterne genau einmal gebucht

### Requirement: MG-02 Verdeckte Abgaben
Jede Person DARF je Aufgabe genau eine Abgabe haben; eine erneute Abgabe vor Eingabeschluss ersetzt die alte. Gleichzeitige Abgaben verschiedener Personen MUST alle angenommen werden. Vor der Auflösung ist öffentlich nur der Abgabestatus sichtbar.

#### Scenario: T06 Fünf gleichzeitige Tipps
- **WHEN** fünf Personen fast gleichzeitig schätzen und eine Person erneut abgibt
- **THEN** liegen genau fünf gültige Tipps vor und die Brettansicht zeigt nur „abgegeben“

### Requirement: MG-03 Schätzfrage
Bei der Schätzfrage MUST alle Tipps mit der kleinsten absoluten Abweichung je 2 Sterne erhalten.

#### Scenario: T07 Gleichstand
- **GIVEN** Lösung 1440 und Tipps 1430 und 1450
- **WHEN** die Eingabe geschlossen wird
- **THEN** gewinnen beide mit Abstand 10 und erhalten je 2 Sterne

#### Scenario: Exakter Tipp
- **WHEN** jemand 1440 tippt
- **THEN** gewinnt nur diese Person

### Requirement: MG-04 Wer würde eher
Alle stimmen verdeckt für eine Person. Öffentlich MUST nur die Stimmensummen je Person erscheinen, nie die Zuordnung. Wer für eine Person mit Höchstzahl gestimmt hat, erhält 2 Sterne; die gewählte(n) Person(en) erhalten keine Punkte. Im Papiermodus trägt der Host die Summen ein und wählt Gewinner optional manuell.

#### Scenario: Mehrheit
- **GIVEN** drei Stimmen für Mama, zwei für Papa
- **WHEN** die Eingabe geschlossen und bestätigt wird
- **THEN** erhalten die drei Stimmenden für Mama außer Mama selbst je 2 Sterne und die Ansicht zeigt nur „Mama 3, Papa 2“

### Requirement: MG-05 Pantomime
Den Begriff MUST nur die darstellende Person sehen. Der Host bedient einen pausierbaren 45-Sekunden-Timer und wählt die erste richtig ratende Person oder „Nicht erraten“. Bei Erfolg erhalten Darsteller und Ratende(r) je 2 Sterne.

#### Scenario: Erraten
- **WHEN** der Host Papa als Ratenden wählt und Nic dargestellt hat
- **THEN** erhalten Nic und Papa je 2 Sterne

### Requirement: MG-06 Schneesturm
Ein angekündigter Schneesturm MUST die Sterne des nächsten Minispiels genau einmal verdoppeln; Würfelbonus, Geschenke und Felder bleiben unverändert. Er tritt höchstens einmal pro Partie auf.

#### Scenario: Verdopplung
- **GIVEN** ein Schneesturm ist angekündigt
- **WHEN** im nächsten Minispiel zwei Personen gewinnen
- **THEN** erhalten beide je 4 Sterne und der Schneesturm ist verbraucht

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

### Requirement: MG-08 Duell-Paarung
Beim Start eines Duells MUST der Server die zwei Plätze mit den wenigsten bisherigen Duellen wählen; bei Gleichstand die mit weniger Sternen, danach per Zufall über `IRandom`. Die drei anderen Plätze sind Zuschauende.

#### Scenario: Jede Person zweimal
- **WHEN** eine ganze Partie mit fünf Duellen gespielt wird
- **THEN** hat jede Person genau zwei Duelle bestritten

#### Scenario: Weniger Sterne bei Gleichstand
- **GIVEN** alle haben gleich viele Duelle und Platz 3 und Platz 4 haben die wenigsten Sterne
- **WHEN** das Duell beginnt
- **THEN** duellieren sich Platz 3 und Platz 4

### Requirement: MG-09 Duell-Ablauf
Jedes Duell MUST Einleitung, Tipps, Duell, Auflösung und bestätigte Wertung durchlaufen. Der Host startet jede Runde mit `StartDuelRound`. Ist das Duell entschieden, MUST der Server sofort in die Auflösung (`GroupReveal`) wechseln; gebucht wird erst bei `ConfirmMinigame`.

#### Scenario: Entscheidung führt zur Auflösung
- **WHEN** die entscheidende Runde aufgelöst ist
- **THEN** ist die Phase `GroupReveal` mit Sieger und Punkten, und die Sterne sind noch nicht gebucht

#### Scenario: Doppelte Bestätigung
- **WHEN** `ConfirmMinigame` als Retry zweimal eintrifft
- **THEN** sind die Duellsterne genau einmal gebucht

### Requirement: MG-10 Tipps der Zuschauenden
Jede zuschauende Person MUST vor Duellbeginn auf einen der beiden Duellanten tippen können, per Telefon für den eigenen Platz oder vom Host am iPad für jeden zuschauenden Platz. Tipps sind öffentlich und bis zum ersten `StartDuelRound` (Tischduell auch `DecideTableDuel`) änderbar; danach MUST jeder weitere Tipp mit `WrongPhase` abgelehnt werden.

#### Scenario: Tipp ändern
- **WHEN** eine zuschauende Person erst auf Papa und dann auf Mama tippt
- **THEN** zählt nur der Tipp auf Mama

#### Scenario: Gesperrt
- **WHEN** nach dem Start der ersten Runde ein Tipp eintrifft
- **THEN** wird er mit `WrongPhase` abgelehnt

#### Scenario: Duellant darf nicht tippen
- **WHEN** ein Duellant tippt oder jemand auf eine zuschauende Person tippt
- **THEN** wird der Tipp mit `InvalidTarget` abgelehnt

### Requirement: MG-11 Duell-Wertung
Der Sieger eines Duells MUST 2 Sterne erhalten und jede zuschauende Person mit richtigem Tipp 1 Stern. Bei Unentschieden MUST jeder Duellant 1 Stern erhalten und kein Tipp gilt als richtig. Ein Schneesturm verdoppelt alle Sterne dieses Duells. Duellsiege zählen in der Siegerehrung als „Duellsiege“ (nicht als „Minispielsiege“), richtige Tipps als „Tipps richtig“.

#### Scenario: Sieg mit Tipps
- **GIVEN** zwei Zuschauende tippen auf Papa, eine auf Mama
- **WHEN** Papa das Duell gewinnt und der Host bestätigt
- **THEN** erhält Papa 2 Sterne, die zwei richtig Tippenden je 1 Stern, sonst niemand

#### Scenario: Unentschieden
- **WHEN** ein Duell unentschieden endet
- **THEN** erhalten beide Duellanten je 1 Stern und niemand für Tipps

#### Scenario: Schneesturm
- **GIVEN** ein Schneesturm ist angekündigt
- **WHEN** das nächste Minispiel ein Duell ist und Papa gewinnt
- **THEN** erhält Papa 4 Sterne und jede richtig tippende Person 2 Sterne

### Requirement: MG-12 Reaktionsduell
Das Reaktionsduell MUST nach zwei Rundensiegen entschieden sein. Je Runde zieht der Server eine Wartezeit von 2000–5000 ms; jedes Gerät misst ab dem eigenen „JETZT!“ und meldet `reactionMs` oder einen Fehlstart. Sind beide Eingaben da, gewinnt bei genau einem Fehlstart die andere Person, sonst die kleinere Zeit; zwei Fehlstarts oder gleiche Zeiten ergeben eine Runde ohne Sieger.

#### Scenario: Schneller gewinnt
- **WHEN** Papa 320 ms und Mama 410 ms meldet
- **THEN** gewinnt Papa die Runde

#### Scenario: Fehlstart
- **WHEN** Papa einen Fehlstart meldet und Mama 900 ms
- **THEN** gewinnt Mama die Runde

#### Scenario: Doppelter Fehlstart oder Gleichstand
- **WHEN** beide einen Fehlstart melden oder beide 300 ms
- **THEN** hat die Runde keinen Sieger und der Host startet eine neue

#### Scenario: Zwei Siege
- **WHEN** Mama ihre zweite Runde gewinnt
- **THEN** ist Mama Siegerin und die Auflösung beginnt

### Requirement: MG-13 Schneeballduell
Im Schneeballduell MUST jeder Duellant je Runde verdeckt wählen, wo er hinter dem Fass auftaucht (Links/Rechts/Oben) und wohin er wirft (Links/Rechts/Oben). Sind beide Wahlen da, trifft A genau dann B, wenn As Wurf gleich Bs Auftauchen ist. Genau ein Treffer entscheidet das Duell; sonst folgt eine neue Runde. Nach fünf Runden ohne Entscheidung endet das Duell unentschieden.

#### Scenario: Ein Treffer
- **WHEN** Papa Links auftaucht und Oben wirft und Mama Oben auftaucht und Rechts wirft
- **THEN** trifft Papa, Mama verfehlt und Papa gewinnt

#### Scenario: Beide treffen
- **WHEN** beide treffen oder beide verfehlen
- **THEN** hat die Runde keinen Sieger

#### Scenario: Fünf Runden ohne Entscheidung
- **WHEN** die fünfte Runde ohne Sieger endet
- **THEN** endet das Duell unentschieden

### Requirement: MG-14 Tischduell
Beim Tischduell MUST das iPad eine Karte aus dem Deck `tableDuels` (Titel, Text, optional Material) zeigen; gespielt wird am Tisch. Der Host MUST mit `DecideTableDuel` einen der beiden Duellanten als Sieger oder „Unentschieden“ wählen. Ein leeres Deck ergibt eine Fallback-Karte.

#### Scenario: Host entscheidet
- **WHEN** der Host Mama als Siegerin wählt
- **THEN** beginnt die Auflösung mit Mama als Siegerin

#### Scenario: Unentschieden am Tisch
- **WHEN** der Host „Unentschieden“ wählt
- **THEN** endet das Duell unentschieden

#### Scenario: Leeres Deck
- **WHEN** kein Tischduell geladen ist
- **THEN** zeigt das iPad die Fallback-Karte und das Duell ist spielbar

### Requirement: MG-15 Duell-Eingaben
Duell-Eingaben (`SubmitReaction`, `SubmitSnowball`) MUST nur ein Duellant für den eigenen Platz oder der Host für einen der Duellanten senden, nur für die laufende Runde. Je Runde und Platz gilt genau eine Eingabe: dieselbe Eingabe erneut MUST ohne Änderung angenommen werden, eine abweichende MUST mit `AlreadySubmitted` abgelehnt werden. Eingaben für eine andere Runde MUST mit `WrongRound` abgelehnt werden.

#### Scenario: Retry
- **WHEN** dieselbe Schneeballwahl mit neuer `commandId` erneut eintrifft
- **THEN** wird sie angenommen und nichts ändert sich

#### Scenario: Zuschauende Person
- **WHEN** eine zuschauende Person eine Duell-Eingabe sendet
- **THEN** wird sie mit `Forbidden` abgelehnt

#### Scenario: Alte Runde
- **WHEN** eine Eingabe für eine bereits abgebrochene Runde eintrifft
- **THEN** wird sie mit `WrongRound` abgelehnt

### Requirement: MG-16 Geheimhaltung im Duell
Schneeballwahlen und gemeldete Reaktionszeiten MUST bis zur Auflösung der Runde nur in der `PlayerView` des eingebenden Platzes stehen, nie in der `BoardView`, in der `PlayerView` anderer Plätze oder in Logs. Öffentlich ist bis dahin nur, ob ein Duellant eingegeben hat. Nach der Auflösung trägt die `BoardView` die vollständige Rundenhistorie. Abgebrochene Runden zeigen keine Eingaben.

#### Scenario: T09 Schneeball verdeckt
- **WHEN** Papa seine Wahl abgegeben hat und Mama noch nicht
- **THEN** zeigen BoardView und Mamas PlayerView nur „Papa hat gewählt“, nicht die Wahl

#### Scenario: Nach der Runde
- **WHEN** beide gewählt haben
- **THEN** zeigt die BoardView beide Wahlen und wer getroffen hat

### Requirement: MG-17 Duell-Korrektur und Notausgang
Der Host MUST eine laufende Reaktions- oder Schneeballrunde mit `ReplayDuelRound` abbrechen und sofort neu starten können. `CloseInput` MUST ein Duell ohne Wertung beenden. `ReopenInput` MUST aus der Auflösung die entscheidende Runde bzw. die Tischentscheidung zurücknehmen.

#### Scenario: Runde neu starten
- **WHEN** der Host während einer offenen Reaktionsrunde „Runde neu starten“ wählt
- **THEN** ist die alte Runde als abgebrochen vermerkt und eine neue Runde mit neuer Wartezeit läuft

#### Scenario: Ohne Wertung beenden
- **WHEN** der Host ein Duell mit `CloseInput` beendet und bestätigt
- **THEN** werden keine Sterne gebucht und das Spiel geht weiter

### Requirement: MG-18 Geschicklichkeitsduelle
Schneeball-Zielwurf (`TargetThrow`), Plätzchen-Schnippen (`CookieFlick`), Kugel-Pong (`BaublePong`) und Rodel-Golf (`SledGolf`) MUST als Duelle mit Paarung, Tipps und Duell-Wertung (MG-08 bis MG-11) laufen. `StartDuelRound` MUST einen Seed über `IRandom` ziehen und die Zahl der Versuche festlegen (3, 3, 6, 2); beide Duellanten bekommen dieselben. Liegen beide Endergebnisse vor, MUST der Server sofort entscheiden: mehr Punkte gewinnt, gleiche Punkte ergeben ein Unentschieden.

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
