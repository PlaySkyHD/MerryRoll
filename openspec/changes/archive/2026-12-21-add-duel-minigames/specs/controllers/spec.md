## ADDED Requirements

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
