## ADDED Requirements

### Requirement: TU-06 Klänge am iPad
Das iPad MUST zu sichtbaren Spielereignissen kurze, im Browser synthetisierte Klänge abspielen: Würfeln, Würfellandung, jeder Hüpfer, Landung je Feldart (Stern, Frage, Aktion, Wichtel, Schnee), gebuchte Sterne, Zugwechsel, Minispiel-Start, Eingabe offen, Abgabe eingegangen, Pantomime-Countdown (letzte 10 Sekunden) und Zeitende, Auflösung, Bescherung, geöffnetes Geschenk, fertige Lichterkette, Pause, Weiter und Schlussfanfare. Die erste Ansicht nach Laden oder Wiederverbinden MUST stumm bleiben.

#### Scenario: Würfeln auf ein Sternfeld
- **WHEN** Nic eine 3 würfelt und auf einem Sternfeld landet
- **THEN** erklingen nacheinander Würfelrasseln, Würfellandung, drei Hüpfer und das Sternfeld-Glockenspiel, zeitlich passend zur Animation

#### Scenario: Neu laden
- **WHEN** das iPad die Seite neu lädt und den aktuellen Stand empfängt
- **THEN** erklingt kein Klang

#### Scenario: Animation überspringen
- **WHEN** die Spielleitung während des Wurfs „Überspringen“ tippt
- **THEN** verstummen die noch geplanten Hüpfer und der Feldklang erklingt sofort

#### Scenario: Ton ohne Bedeutung für den Ablauf
- **WHEN** der Ton ausgeschaltet ist oder der Browser keinen Ton abspielen kann
- **THEN** läuft das Spiel unverändert weiter und es erscheint kein Fehler

### Requirement: TU-07 Ton-Einstellungen
Das iPad-HUD MUST einen Lautsprecher-Knopf haben, über den der Ton mit „Ton an“/„Ton aus“ geschaltet, die Lautstärke gewählt und ein leises Kaminknistern separat eingeschaltet werden kann. Das Kaminknistern MUST standardmäßig aus sein. Die Einstellungen MUST nach einem Neuladen erhalten bleiben; „Ton aus“ MUST jeden Klang einschließlich des Knisterns sofort stumm schalten.

#### Scenario: Stummschalten bleibt erhalten
- **WHEN** die Spielleitung „Ton aus“ wählt und die Seite neu lädt
- **THEN** ist der Ton weiter aus und der Knopf zeigt „Ton aus“

#### Scenario: Knistern ist aus
- **WHEN** das iPad zum ersten Mal das Brett zeigt
- **THEN** ist der Ton an und das Kaminknistern aus

### Requirement: TU-08 Ton-Freigabe unter iOS
Der Ton MUST mit der ersten Berührung oder Taste auf der Seite freigegeben werden (z. B. „Fortsetzen“, „Würfeln“). Klänge vor der Freigabe MUST ohne Fehler entfallen. Kehrt der Tab in den Vordergrund zurück oder wurde der Ton vom System unterbrochen, MUST er bei Sichtbarkeit oder der nächsten Berührung fortgesetzt werden.

#### Scenario: Erste Berührung
- **WHEN** die Spielleitung auf der Startseite „Fortsetzen“ tippt
- **THEN** ist der Ton freigegeben und der nächste Wurf ist hörbar

#### Scenario: Zurück aus dem Hintergrund
- **WHEN** das iPad gesperrt und wieder entsperrt wird
- **THEN** sind die folgenden Klänge wieder hörbar

### Requirement: TU-09 Keine Geheimnisse im Ton
Kein Klang am iPad MUST von geheimen oder noch nicht aufgelösten Daten abhängen (Lösungen, Stimmen, Begriffe, Missionen). Abgaben MUST unabhängig von Platz und Inhalt denselben Klang erzeugen; die Auflösung MUST unabhängig von Gewinnern und richtigen Antworten gleich klingen.

#### Scenario: Abgabe im Quiz
- **WHEN** im Abschlussquiz eine richtige und eine falsche Antwort eingehen
- **THEN** erklingt beide Male derselbe Abgabe-Klang

#### Scenario: Auflösung
- **WHEN** eine Minispiel-Auflösung mit beliebigen Gewinnern erscheint
- **THEN** erklingt derselbe Auflösungsklang

### Requirement: TU-10 Kein Ton im Testmodus
Bei automatisierten Browsern (`navigator.webdriver`) oder mit `?instant` MUST kein Audio erzeugt werden und kein Klang den Ablauf verzögern; ausgelöste Klänge MUST stattdessen nur für Tests protokolliert werden.

#### Scenario: Playwright
- **WHEN** ein Playwright-Test würfelt
- **THEN** entsteht kein AudioContext und das Protokoll enthält den Würfelklang
