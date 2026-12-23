## ADDED Requirements

### Requirement: TU-38 Lautstärke der Uhr
Das Ton-Menü am iPad MUST einen eigenen Regler „Uhr“ für das Ticken und das Zeitende von Karten-Timer und Pantomime haben. Er MUST Musik und übrige Klänge unverändert lassen, beim Loslassen ein Ticken zur Probe spielen und ein Neuladen überstehen. Auf 0 MUST die Uhr stumm sein. „Ton aus“ und die Gesamtlautstärke MUST weiter auch für die Uhr gelten.

#### Scenario: Uhr lauter stellen
- **WHEN** die Spielleitung „Uhr“ nach rechts zieht und loslässt
- **THEN** tickt es einmal lauter und die Musik bleibt gleich laut

#### Scenario: Alte Einstellungen
- **WHEN** auf dem iPad noch Ton-Einstellungen ohne „Uhr“ gespeichert sind
- **THEN** gelten diese weiter und die Uhr hat den Standardwert
