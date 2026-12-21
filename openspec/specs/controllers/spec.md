# controllers Specification

## Purpose
iPhones als optionale, geheime Eingabegeräte, die nie zur Voraussetzung für den Spielfortschritt werden.

## Requirements

### Requirement: CO-01 Beitritt
Ein Telefon MUST über QR-Code oder Code + Adresse beitreten und einen freien Platz wählen können. Ein belegter Platz MUST abgelehnt werden, bis die Spielleitung ihn freigibt.

#### Scenario: Doppelte Übernahme
- **WHEN** ein zweites Telefon denselben Platz wählt
- **THEN** erscheint „Dieser Platz ist schon verbunden“

### Requirement: CO-02 Private Eingabe
Das Telefon MUST nur die eigene Eingabe, den eigenen Pantomime-Begriff und die eigene Mission zeigen und erneute Abgaben bis zum Eingabeschluss erlauben.

#### Scenario: Abgabe ändern
- **WHEN** eine Person ihren Tipp ändert
- **THEN** zählt nur der neue Tipp

### Requirement: CO-03 Wiederverbindung
Nach Standby oder Netzverlust MUST das Telefon automatisch neu verbinden und den aktuellen Stand zeigen; ohne Verbindung sind Eingaben deaktiviert mit Hinweis.

#### Scenario: T08 Standby
- **WHEN** ein Telefon während einer Eingabe in Standby geht und zurückkommt
- **THEN** zeigt es den aktuellen Stand und die Runde wurde nicht blockiert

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

### Requirement: CO-05 Tippen am Handy
Während der Tippzeit eines Duells MUST das Telefon einer zuschauenden Person die beiden Duellanten mit Namen als Tipp-Knöpfe zeigen, den eigenen Tipp markieren und Änderungen bis zur Sperre erlauben (`PlayerView.duel.canTip`). Telefone der Duellanten MUST stattdessen „Du bist im Duell gegen <Name>“ zeigen.

#### Scenario: Tipp abgeben
- **WHEN** Nic im Duell Papa gegen Mama auf Mama tippt
- **THEN** zeigt Nics Telefon „Dein Tipp: Mama“ und das iPad zeigt Nics Tipp

#### Scenario: Tipp gesperrt
- **WHEN** die erste Duellrunde startet
- **THEN** sind die Tipp-Knöpfe deaktiviert mit Hinweis „Tipps sind gesperrt“

### Requirement: CO-06 Reaktionsduell am Handy
Das Telefon eines Duellanten MUST bei einer neuen offenen Runde „Warte …“ zeigen, nach `goDelayMs` ab Empfang der Runde „JETZT!“ zeigen und die Zeit vom eigenen „JETZT!“ bis zur Berührung als `reactionMs` senden; eine Berührung vor „JETZT!“ MUST als Fehlstart gesendet werden. Je Runde wird genau einmal gesendet.

#### Scenario: Reaktion messen
- **WHEN** die Person 350 ms nach „JETZT!“ tippt
- **THEN** sendet das Telefon `SubmitReaction` mit `reactionMs = 350` und zeigt „350 ms“ und „Gesendet – warte auf <Name> …“

#### Scenario: Zu früh
- **WHEN** die Person vor „JETZT!“ tippt
- **THEN** sendet das Telefon einen Fehlstart und zeigt „Zu früh!“

#### Scenario: Runde läuft schon
- **WHEN** das Telefon eine offene Runde erst nach Neuladen, Wiederverbinden oder aus dem Hintergrund zu sehen bekommt
- **THEN** startet es keine Wartezeit, zeigt „Diese Runde läuft schon – warte auf die nächste“ und wartet auf die nächste Rundennummer (Host: „Runde neu starten“)

### Requirement: CO-07 Schneeballduell am Handy
Das Telefon eines Duellanten MUST je offener Runde zwei verdeckte Auswahlen anbieten, „Wo kommst du raus?“ und „Wohin wirfst du?“ (je Links/Oben/Rechts), und erst nach beiden Wahlen „Werfen!“ erlauben. Die eigene Wahl DARF nur auf dem eigenen Telefon sichtbar sein; das Telefon des Gegenübers zeigt bis zur Auflösung nur „<Name> hat gewählt“.

#### Scenario: Wahl festlegen
- **WHEN** Papa Links und Oben wählt und „Werfen!“ tippt
- **THEN** zeigt sein Telefon die eigene Wahl und „Warte auf Mama …“, Mamas Telefon zeigt nur „Papa hat gewählt“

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

### Requirement: CO-10 Rückmeldung in Geschicklichkeitsspielen
Jedes Geschicklichkeitsspiel MUST nach jedem Versuch sofort zeigen, was passiert ist und wie viele Punkte er brachte. Titel, Versuch und Punktestand MUST genau einmal, in der Kopfzeile, stehen und auf 375 px Breite vollständig lesbar sein. Effekte DÜRFEN weder das Ergebnis noch die Bedingungen verändern; bei reduzierter Bewegung MUST das Spiel ohne sie auskommen.

#### Scenario: Treffer
- **WHEN** ein Versuch Punkte bringt
- **THEN** zeigt das Spiel die Punkte am Ort des Geschehens und die Kopfzeile den neuen Stand

#### Scenario: Gleiche Bedingungen
- **WHEN** beide Duellanten dieselbe Runde spielen
- **THEN** sind Wind, Hindernisse und bewegte Ziele je Versuch für beide gleich
