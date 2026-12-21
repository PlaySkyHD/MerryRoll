## ADDED Requirements

### Requirement: TU-18 Geschicklichkeitsduell am iPad
Während eines Geschicklichkeitsduells MUST das iPad je Duellant den Live-Stand zeigen (Punkte, Punkte je Versuch, „fertig“) sowie „Runde neu starten“ anbieten. Für jeden Duellanten ohne Endergebnis MUST es „Am iPad spielen“ (Übergabe: das iPad zeigt dasselbe Spiel bildschirmfüllend nur für diese Person und sendet Zwischenstände und Ergebnis für sie) und „Punkte eintragen“ (Zahleingabe) anbieten. In der Auflösung MUST es die Punkte beider Duellanten und je Versuch zeigen.

#### Scenario: Ohne Handy
- **WHEN** Mama kein Handy hat
- **THEN** tippt der Host „Am iPad spielen: Mama“, Mama spielt am iPad, und danach zeigt das iPad Mamas Punkte im Live-Stand

#### Scenario: Live-Stand
- **WHEN** Papa am Handy den zweiten Wurf macht
- **THEN** zeigt das iPad Papas neue Punkte ohne Neuladen

### Requirement: TU-19 Anderes Duell am iPad
In Einleitung, Tippzeit und während eines noch nicht entschiedenen Geschicklichkeitsduells MUST das iPad den Knopf „Anderes Duell“ zeigen, der nach Rückfrage das Duell gegen das Reaktionsduell oder das Tischduell tauscht (`SwapDuel`).

#### Scenario: Ersatz wählen
- **WHEN** der Host „Anderes Duell“ und dann „Tischduell“ tippt
- **THEN** zeigt das iPad die Tischduell-Karte mit denselben Duellanten

### Requirement: TU-20 Duelle üben
Die Startseite MUST einen Link „Duelle üben“ zur Seite `/ueben` zeigen. Dort MUST man jedes Geschicklichkeitsspiel allein mit derselben Versuchszahl wie am Abend spielen können, mit „Nochmal“ und „Anderes Spiel“. Die Seite MUST rein lokal laufen: keine Sitzung, keine Befehle an den Server, kein Einfluss auf Spielstand oder Punkte.

#### Scenario: Am iPhone ausprobieren
- **WHEN** Nic am iPhone auf der Startseite „Duelle üben“ und dann „Rodel-Golf“ tippt
- **THEN** gibt es zwei Bahnen Rodel-Golf, danach die Punkte, und „Nochmal“ startet eine neue Runde, ohne dass ein Spiel läuft
