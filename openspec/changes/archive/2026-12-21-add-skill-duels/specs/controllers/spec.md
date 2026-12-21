## MODIFIED Requirements

### Requirement: CO-04 Leise Hinweise am Handy
Das Telefon MUST höchstens drei kurze, leise Hinweisklänge spielen: eigener Zug („du bist dran“), neue Eingabe offen und eigene Abgabe angekommen. Ausgenommen sind die Spielgeräusche eines Geschicklichkeitsspiels (CO-09). Klänge MUST erst nach einer Berührung auf dem Telefon möglich sein und im Menü mit „Töne aus“ dauerhaft abschaltbar sein. Kein Klang MUST verraten, ob eine Eingabe richtig ist, wer darstellt oder wer welche Mission hat.

#### Scenario: Eigener Zug
- **WHEN** der Platz des Telefons am Zug ist
- **THEN** spielt das Telefon einen kurzen, leisen Hinweis

#### Scenario: Stumm geschaltet
- **WHEN** die Person im Menü „Töne aus“ gewählt hat und neu lädt
- **THEN** spielt das Telefon keinen Klang mehr

#### Scenario: Pantomime-Begriff
- **WHEN** das Telefon den eigenen Pantomime-Begriff oder eine Mission erhält
- **THEN** erklingt kein Klang

## ADDED Requirements

### Requirement: CO-08 Geschicklichkeitsduell am Handy
Ist eine Runde eines Geschicklichkeitsduells offen und hat der Duellant noch kein Endergebnis, MUST sein Telefon das Spiel mit Seed und Versuchen aus der `PlayerView` bildschirmfüllend zeigen (ab 375×667). Es MUST nach jedem Versuch `SubmitSkillProgress` und nach dem letzten Versuch `SubmitSkillResult` senden (bei Verbindungsfehlern wiederholt). Zuschauende MUST den Live-Stand beider sehen. Nach Neuladen beginnt das eigene Spiel von vorn.

#### Scenario: Werfen am Handy
- **WHEN** Papa dreimal wirft und 18 Punkte erreicht
- **THEN** sendet sein Telefon drei Zwischenstände und ein Endergebnis und zeigt „18 Punkte – warte auf Mama …“

#### Scenario: Zuschauen
- **WHEN** Nic zuschaut und Papa den ersten Wurf mit 5 Punkten gemacht hat
- **THEN** zeigt Nics Telefon „Papa: 5 Punkte (1/3)“

### Requirement: CO-09 Geräusche in Geschicklichkeitsspielen
Die Geschicklichkeitsspiele MUST ihre eigenen Aktionen mit kurzen, selbst erzeugten Geräuschen begleiten (Wurf, Aufprall, Abpraller, Treffer, Fehlwurf, Ende) – am Handy, bei der Übergabe am iPad und auf der Übungsseite. Sie MUST den Toneinstellungen des Geräts folgen („Töne aus“ schaltet sie ab) und dürfen nur das eigene, ohnehin sichtbare Spielgeschehen hörbar machen. Die Übungsseite MUST einen Schalter „Ton an/aus“ zeigen.

#### Scenario: Treffer im Kugel-Pong
- **WHEN** die Kugel in einen Becher fällt
- **THEN** erklingt ein Plumps mit Klirren und danach ein Treffer-Klang

#### Scenario: Töne aus
- **WHEN** am Handy „Töne aus“ gewählt ist
- **THEN** bleiben auch die Spiele stumm
