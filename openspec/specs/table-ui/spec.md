# table-ui Specification

## Purpose
Bedienung des ganzen Abends am iPad: jede Ansicht zeigt, wer dran ist, was jetzt passiert und wie es weitergeht.

## Requirements

### Requirement: TU-01 Startseite
Die Startseite MUST „Neues Spiel“, „Fortsetzen“ (nur bei vorhandenem Spielstand) und „Proberunde“ anbieten. „Neues Spiel“ MUST bei laufender Partie eine ausdrückliche Bestätigung verlangen.

#### Scenario: Laufende Partie
- **WHEN** eine Partie läuft und „Neues Spiel“ gewählt wird
- **THEN** erscheint eine Rückfrage und ohne Bestätigung bleibt die Partie unverändert

### Requirement: TU-02 Orientierung
Jede Spielansicht MUST den aktiven Platz mit Namen, Etappe, Runde, Sterne aller Personen und genau eine hervorgehobene nächste Aktion zeigen.

#### Scenario: Würfeln
- **WHEN** Nic dran ist
- **THEN** zeigt das iPad „Nic ist dran“ und einen großen Knopf „Würfeln“

### Requirement: TU-03 Papiermodus
Jede Eingabe eines Minispiels MUST auch am iPad für jeden Platz eintragbar sein, ohne bereits eingegangene Handy-Antworten zu verlieren.

#### Scenario: Zwei Handys fehlen
- **WHEN** drei Personen per Handy und zwei per iPad-Eingabe schätzen
- **THEN** liegen fünf Tipps vor und die Runde lässt sich schließen

### Requirement: TU-04 Übergabeansicht
Geheime Inhalte (Pantomime-Begriff, Mission) MUST am iPad nur nach einer Bestätigung „Nur <Name> schaut hin“ angezeigt und mit einem Knopf wieder verdeckt werden.

#### Scenario: Pantomime ohne Handy
- **WHEN** die darstellende Person kein Handy hat
- **THEN** zeigt das iPad den Begriff erst nach Bestätigung und danach „Jetzt raten!“

### Requirement: TU-05 Fallback ohne WebGL
Ohne WebGL oder nach Kontextverlust MUST eine 2D-Brettansicht mit denselben Bedienelementen erscheinen.

#### Scenario: T10 WebGL fehlt
- **WHEN** der Browser kein WebGL hat
- **THEN** ist das 2D-Brett sichtbar und „Würfeln“ funktioniert
