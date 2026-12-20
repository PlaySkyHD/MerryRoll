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
- **THEN** sendet das Telefon `SubmitReaction` mit `reactionMs = 350` und zeigt „Gesendet – warte auf das Gegenüber“

#### Scenario: Zu früh
- **WHEN** die Person vor „JETZT!“ tippt
- **THEN** sendet das Telefon einen Fehlstart und zeigt „Zu früh!“

### Requirement: CO-07 Schneeballduell am Handy
Das Telefon eines Duellanten MUST je offener Runde zwei verdeckte Auswahlen anbieten, „Wo tauchst du auf?“ und „Wohin wirfst du?“ (je Links/Rechts/Oben), und erst nach beiden Wahlen „Festlegen“ erlauben. Die eigene Wahl DARF nur auf dem eigenen Telefon sichtbar sein; das Telefon des Gegenübers zeigt bis zur Auflösung nur „<Name> hat gewählt“.

#### Scenario: Wahl festlegen
- **WHEN** Papa Links und Oben wählt und „Festlegen“ tippt
- **THEN** zeigt sein Telefon die eigene Wahl und „Warte auf Mama“, Mamas Telefon zeigt nur „Papa hat gewählt“
