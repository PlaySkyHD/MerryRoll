## ADDED Requirements

### Requirement: TU-39 Hilfeseite mit Vorlesen
Die Startseite MUST auf eine Hilfeseite führen, die Ziel, Zug, Felder, Minispiele, Bescherung und Finale in einfachen Sätzen erklärt. „Vorlesen“ MUST den Text mit der Sprachausgabe des Geräts auf Deutsch vorlesen und den aktuellen Satz hervorheben; Anhalten, Fortsetzen am selben Satz und Start bei jedem Abschnitt MUST möglich sein. Beim Verlassen MUST das Vorlesen enden. Die Seite DARF keinen Spielstand verändern und keine Lösungen enthalten.

#### Scenario: Gemeinsam zuhören
- **WHEN** jemand auf der Startseite „So geht's“ und dann „Vorlesen“ tippt
- **THEN** wird der Text Satz für Satz vorgelesen und der gesprochene Satz ist hervorgehoben

#### Scenario: Anhalten
- **WHEN** „Anhalten“ und danach „Weiterlesen“ getippt wird
- **THEN** beginnt das Vorlesen wieder am Anfang des unterbrochenen Satzes

#### Scenario: Keine Sprachausgabe
- **WHEN** der Browser keine Sprachausgabe hat
- **THEN** fehlen die Knöpfe zum Vorlesen und der Text ist vollständig lesbar
