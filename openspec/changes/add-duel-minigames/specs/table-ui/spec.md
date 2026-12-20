## ADDED Requirements

### Requirement: TU-11 Duell-Einleitung und Tipps am iPad
In der Einleitung eines Duells MUST das iPad die beiden Duellanten mit Figur und Namen sowie die Regeln des Formats zeigen. In der Tippzeit MUST es die Tipps der drei Zuschauenden öffentlich zeigen und für jeden zuschauenden Platz einen Tipp eintragen lassen; „Duell starten“ sperrt die Tipps.

#### Scenario: Tipp ohne Handy
- **WHEN** Bruder kein Handy hat und der Host für ihn auf Papa tippt
- **THEN** zeigt das iPad „Bruder tippt auf Papa“

### Requirement: TU-12 Reaktionsduell am iPad
Das iPad MUST je Runde Rundenstand und Eingabestatus zeigen und „Runde starten“ sowie „Runde neu starten“ anbieten. Ohne Telefone MUST es eine geteilte Ansicht mit zwei Hälften bieten, die „Warte …“ und nach `goDelayMs` „JETZT!“ zeigt und für beide Duellanten die Eingaben sendet. Reaktionszeiten erscheinen erst, wenn beide eingegeben haben.

#### Scenario: Ein Handy fehlt
- **WHEN** ein Duellant kein Handy hat
- **THEN** spielen beide auf den zwei Hälften des iPads und das iPad sendet beide Zeiten

#### Scenario: Ergebnis der Runde
- **WHEN** beide eingegeben haben
- **THEN** zeigt das iPad beide Zeiten bzw. „Fehlstart“ und den Rundensieger

### Requirement: TU-13 Schneeballduell am iPad
Das iPad MUST hinter einem Fass die beiden Duellanten und je Runde nur den Status „hat gewählt“ zeigen. Fehlt einem Duellanten das Telefon, MUST der Host die Wahl über die geschützte Übergabe („Nur <Name> schaut hin“) eintragen; danach MUST die Wahl am iPad verdeckt bleiben. Nach der Auflösung zeigt das iPad Auftauchen, Würfe und Treffer der Runde als Animation.

#### Scenario: Übergabe
- **WHEN** Mama kein Handy hat
- **THEN** gibt der Host das iPad an Mama, sie wählt verdeckt, und danach zeigt das iPad nur „Mama hat gewählt“

#### Scenario: Animation
- **WHEN** eine Runde aufgelöst ist
- **THEN** sieht man, wo beide aufgetaucht sind, wohin sie geworfen haben und wer getroffen wurde

### Requirement: TU-14 Tischduell am iPad
Das iPad MUST Titel, Text und gegebenenfalls Material der Tischduell-Karte groß zeigen und die Knöpfe „<Name> gewinnt“ (je Duellant) und „Unentschieden“ anbieten.

#### Scenario: Entscheidung
- **WHEN** der Host „Papa gewinnt“ tippt
- **THEN** zeigt das iPad die Auflösung mit Papa als Sieger

### Requirement: TU-15 Duell-Auflösung am iPad
In der Auflösung eines Duells MUST das iPad Sieger oder Unentschieden, die richtigen Tipps und die Punkte zeigen und „Wertung bestätigen“ sowie „Korrigieren“ (`ReopenInput`) anbieten. Während des Duells MUST „Ohne Wertung beenden“ (`CloseInput`) mit Rückfrage erreichbar sein.

#### Scenario: Auflösung
- **WHEN** Papa gewonnen hat und Nic richtig getippt hat
- **THEN** zeigt das iPad „Papa gewinnt das Duell“, „+2 ★ Papa“ und „+1 ★ Nic“
