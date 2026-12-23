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

### Requirement: TU-16 Kompakte Siegerehrung am iPad
Die Siegerehrung am iPad MUST kompakt starten: Podest und Rangliste aller fünf Personen mit Sternen und den Spalten „Sechsen“, „Minispiele“, „Duelle“, „Tipps“, „Wichtel“ und „Quiz“ unter einer Kopfzeile. Bei 1366×1024 MUST keine Zeile umbrechen oder abgeschnitten werden. Der Verlauf ist zunächst ausgeblendet; der Knopf „Ganzen Abend anzeigen“ blendet ihn ein, „Verlauf ausblenden“ wieder aus. Telefone zeigen weiterhin nur „Siegerehrung“.

#### Scenario: Kompakt
- **WHEN** die Siegerehrung erscheint
- **THEN** ist der Verlauf ausgeblendet und „Ganzen Abend anzeigen“ sichtbar

#### Scenario: Ausblenden
- **WHEN** der Verlauf eingeblendet ist und der Host „Verlauf ausblenden“ tippt
- **THEN** ist die Siegerehrung wieder kompakt

### Requirement: TU-17 Abendverlauf am iPad
Der eingeblendete Verlauf (FR-07) MUST nach Etappe und Runde gruppiert sein, das Abschlussquiz unter „Finale“. Jeder Eintrag MUST Figur und Namen der Hauptperson, einen deutschen Satz und die Sternänderungen als „+n ★ Name“ bzw. „−n ★ Name“ zeigen. Ein Filter MUST „Alle“ oder eine Person wählen lassen und dann nur Einträge mit Beteiligung dieser Person zeigen.

#### Scenario: Verlauf einblenden
- **WHEN** der Host „Ganzen Abend anzeigen“ tippt
- **THEN** erscheinen „Etappe 1“ bis „Etappe 5“ und „Finale“, z. B. „Papa würfelt eine 6: Feld 1 → 7“ mit „+1 ★ Papa“

#### Scenario: Filter je Person
- **WHEN** der Host im Verlauf „Mama“ wählt
- **THEN** zeigt der Verlauf nur Einträge, an denen Mama beteiligt ist, und „Alle“ zeigt wieder alles

### Requirement: TU-18 Geschicklichkeitsduell am iPad
Während eines Geschicklichkeitsduells MUST das iPad je Duellant den Live-Stand zeigen (Punkte, Punkte je Versuch, „fertig“) sowie „Runde neu starten“ anbieten. Für jeden Duellanten ohne Endergebnis MUST es „Am iPad spielen“ (Übergabe: das iPad zeigt dasselbe Spiel bildschirmfüllend nur für diese Person und sendet Zwischenstände und Ergebnis für sie) und „Punkte eintragen“ (Zahleingabe) anbieten. In der Auflösung MUST es die Punkte beider Duellanten und je Versuch zeigen.

#### Scenario: Ohne Handy
- **WHEN** Mama kein Handy hat
- **THEN** tippt der Host „Am iPad spielen: Mama“, Mama spielt am iPad, und danach zeigt das iPad Mamas Punkte im Live-Stand

#### Scenario: Live-Stand
- **WHEN** Papa am Handy den zweiten Wurf macht
- **THEN** zeigt das iPad Papas neue Punkte ohne Neuladen

### Requirement: TU-19 Anderes Duell am iPad
In Einleitung, Tippzeit und während eines noch nicht entschiedenen Geschicklichkeitsduells MUST das iPad den Knopf „Anderes Duell“ zeigen, der nach Rückfrage das Duell gegen ein anderes Duell tauscht (`SwapDuel`): Reaktionsduell, Schneeball-Zielwurf, Plätzchen-Schnippen, Kugel-Pong, Rodel-Golf oder Schneeballduell, ohne das laufende. Das Tischduell MUST NOT angeboten werden.

#### Scenario: Ersatz wählen
- **WHEN** der Host „Anderes Duell“ und dann „Reaktionsduell“ tippt
- **THEN** zeigt das iPad das Reaktionsduell mit denselben Duellanten und Tipps

### Requirement: TU-20 Duelle üben
Die Startseite MUST einen Link „Duelle üben“ zur Seite `/ueben` zeigen. Dort MUST man jedes Geschicklichkeitsspiel allein mit derselben Versuchszahl wie am Abend spielen können, mit „Nochmal“ und „Anderes Spiel“. Die Seite MUST rein lokal laufen: keine Sitzung, keine Befehle an den Server, kein Einfluss auf Spielstand oder Punkte.

#### Scenario: Am iPhone ausprobieren
- **WHEN** Nic am iPhone auf der Startseite „Duelle üben“ und dann „Rodel-Golf“ tippt
- **THEN** gibt es zwei Bahnen Rodel-Golf, danach die Punkte, und „Nochmal“ startet eine neue Runde, ohne dass ein Spiel läuft

### Requirement: TU-21 Lebendiges Brett
Das 3D-Brett MUST auch in Ruhe leben: Figuren und Umgebung bewegen sich dezent, die aktive Figur am deutlichsten. Diese Bewegung MUST rein dekorativ sein: Sie DARF weder Spielablauf noch Dauer der Würfel- und Hüpfanimation verändern und keine Eingaben blockieren. Bei `prefers-reduced-motion` MUST sie ruhen. Dekoration DARF kein Feld verdecken.

#### Scenario: Warten auf den Wurf
- **WHEN** das Brett auf den nächsten Wurf wartet
- **THEN** bewegen sich Figuren und Umgebung dezent und die aktive Figur bleibt erkennbar

#### Scenario: Reduzierte Bewegung
- **GIVEN** das Gerät verlangt reduzierte Bewegung
- **WHEN** das Brett angezeigt wird
- **THEN** stehen Figuren und Umgebung still

#### Scenario: Animation überspringen
- **WHEN** die Animation übersprungen wird, während eine Figur hüpft
- **THEN** steht die Figur sofort unverzerrt auf dem Zielfeld

### Requirement: TU-22 Flüssige Darstellung
Ruckelt das 3D-Brett dauerhaft, MUST es seine Auflösung von selbst senken, statt den Abend auszubremsen.

#### Scenario: Dauerhaftes Ruckeln
- **WHEN** das Brett mehrere Sekunden lang unter etwa 26 Bilder pro Sekunde bleibt
- **THEN** sinkt die Auflösung stufenweise, höchstens bis zur einfachen Pixeldichte

### Requirement: TU-23 Figuren in den Duellansichten
Reaktionsduell, Schneeballduell und Live-Stand am iPad MUST die Duellanten mit ihrer Spielfigur und ihrem Namen zeigen. Die Ansichten MUST aus 1–2 m Entfernung erkennen lassen, wer gerade vorn liegt oder die Runde gewonnen hat. Animationen DÜRFEN die Zeitmessung und die Annahme von Eingaben nicht verzögern und keine geheime Wahl verraten.

#### Scenario: Rundensieg
- **WHEN** eine Runde entschieden ist
- **THEN** hebt das iPad die Figur der siegreichen Person deutlich hervor

#### Scenario: Geheime Wahl
- **WHEN** erst eine Person im Schneeballduell gewählt hat
- **THEN** zeigt das iPad nur, dass sie gewählt hat

### Requirement: TU-24 Glaubhafter Würfelwurf
Das 3D-Brett MUST den Würfel von seinem Liegeplatz aufnehmen, werfen und sichtbar ausrollen lassen. Er MUST exakt auf dem vom Server gelieferten Wert liegen bleiben, bevor die Figur losläuft. Der Wurf DARF das Ergebnis nicht beeinflussen. Aufeinanderfolgende Würfe MUST von verschiedenen Seiten kommen und an verschiedenen Plätzen enden. Das Ergebnis MUST zusätzlich als große Zahl über dem Würfel erscheinen, die keine Figur verdeckt.

#### Scenario: Wurf einer Vier
- **WHEN** der Server eine Vier meldet
- **THEN** rollt der Würfel aus, zeigt oben die Vier und darüber erscheint die Zahl 4, danach hüpft die Figur los

#### Scenario: Klang zum Aufprall
- **WHEN** der Würfel mehrmals aufkommt
- **THEN** klackert es bei jedem Aufprall, bei schwächeren leiser

#### Scenario: Animation überspringen
- **WHEN** die Animation während des Wurfs übersprungen wird
- **THEN** liegt der Würfel sofort mit dem gelieferten Wert an seinem Platz und die schwebende Zahl ist verschwunden

#### Scenario: Zweimal die gleiche Zahl
- **WHEN** zwei Personen nacheinander eine Sechs würfeln
- **THEN** kommt der zweite Wurf von der anderen Seite und der Würfel bleibt an einem anderen Platz liegen

#### Scenario: Seite neu geladen
- **WHEN** das iPad nach einem Wurf neu lädt
- **THEN** liegt der Würfel am selben Platz mit demselben Wert

### Requirement: TU-25 Weihnachtsmusik am iPad
Das iPad MUST leise instrumentale, gemeinfreie Weihnachtslieder im Hintergrund spielen, ohne Internet und ohne Audiodateien. Die Musik MUST getrennt vom übrigen Ton abschaltbar und regelbar sein; die Wahl MUST ein Neuladen überstehen. „Ton aus“ MUST sie verstummen lassen. Sie DARF nur von öffentlichen Daten abhängen und den Spielablauf nicht beeinflussen. Handys SHALL keine Musik spielen.

#### Scenario: Musik passt zum Moment
- **WHEN** eine Aufgabe gelesen, geraten oder gespielt wird
- **THEN** ist die Musik leiser als auf dem Brett, und bei Bescherung und Geschicklichkeitsduellen spielt sie ein flottes Lied

#### Scenario: Ruhe
- **WHEN** das Spiel pausiert oder das Reaktionsduell auf „JETZT!“ wartet
- **THEN** schweigt die Musik

#### Scenario: Nur Musik aus
- **WHEN** die Spielleitung „Weihnachtsmusik“ abwählt und die Seite neu lädt
- **THEN** bleibt die Musik aus und die Effekte sind weiter hörbar

### Requirement: TU-26 Räumliches Klangbild
Wichtige Effekte MUST über der Musik klar hörbar sein: Die Musik SHALL dafür kurz zurücktreten. Die Hüpfer einer Figur SHALL in der Tonhöhe ansteigen, sodass die Schritte mitgezählt werden können. Mechanische Klänge (z. B. Würfelklackern) DÜRFEN zufällig leicht variieren, Abgabe- und Auflösungsklänge nicht.

#### Scenario: Auflösung mit Musik
- **WHEN** während eines Liedes eine Auflösung erscheint
- **THEN** wird die Musik für den Auflösungsklang leiser und kehrt danach zurück

### Requirement: TU-27 Bewohner im Winterdorf
Im Winterdorf des 3D-Bretts MUST kleine Wichtel sichtbar ihrem Alltag nachgehen. Sie MUST rein dekorativ sein: Sie DÜRFEN weder Spielstand noch Ablauf oder Dauer von Animationen beeinflussen, kein Feld betreten und keine Eingaben blockieren. Häuser MUST sie durch die geöffnete Tür betreten und verlassen. Der Würfel DARF sie nicht treffen. Sie SHALL sich über eine Sechs freuen. Bei `prefers-reduced-motion` MUST sie stillstehen.

#### Scenario: Warten auf den Wurf
- **WHEN** das Brett auf den nächsten Wurf wartet
- **THEN** laufen, arbeiten und spielen die Wichtel im Dorf weiter

#### Scenario: Der Würfel fliegt
- **WHEN** der Würfel über den Teich geworfen wird
- **THEN** zieht der Eisläufer auf der freien Teichhälfte ruhig weiter, und kein Wichtel wird vom Würfel getroffen

#### Scenario: Reduzierte Bewegung
- **GIVEN** das Gerät verlangt reduzierte Bewegung
- **WHEN** das Brett angezeigt wird
- **THEN** stehen die Wichtel still an ihren Plätzen

#### Scenario: Nach Hause gehen
- **WHEN** ein Wichtel ein Haus erreicht
- **THEN** öffnet sich die Tür, er geht hindurch und sie schließt sich hinter ihm

#### Scenario: Holz hacken
- **WHEN** der Holzhacker zuschlägt
- **THEN** trifft die Axt das Scheit auf dem Klotz, es zerfällt in zwei Hälften, und für den nächsten Schlag stellt er ein neues Scheit auf

#### Scenario: Spur auf dem Eis
- **WHEN** der Eisläufer über den Teich fährt
- **THEN** entsteht die Spur direkt hinter seinen Kufen und verblasst nach wenigen Sekunden
- **AND** bricht sie auch während eines Wurfs nicht ab

#### Scenario: Zwei Holzstapel
- **WHEN** der Holzhacker alle Scheite gespalten hat
- **THEN** trägt er die Hälften zum Stapel mit gespaltenem Holz und holt neue Stämme vom anderen Stapel

### Requirement: TU-28 Gewinner der Papierabstimmung bestätigen
Sind bei „Wer würde eher …?“ Papierstimmen eingetragen, MUST das iPad neben „Auflösen“ die Zahl der gewählten Gewinner zeigen. Ist niemand gewählt, MUST es vor dem Auflösen nachfragen; Abbrechen MUST zur Auswahl zurückführen, ohne etwas zu verändern.

#### Scenario: Niemand angetippt
- **GIVEN** Papierstimmen sind gespeichert und kein Gewinner ist gewählt
- **WHEN** die Spielleitung „Auflösen“ antippt
- **THEN** fragt das iPad, ob wirklich niemand Sterne bekommt

#### Scenario: Zwei Gewinner gewählt
- **WHEN** zwei Personen als Gewinner angetippt sind
- **THEN** steht dort „2 Gewinner gewählt“ und „Auflösen“ löst ohne Rückfrage auf

### Requirement: TU-29 Echte Geschenke unter dem Baum
Am 3D-Baum MUST für jedes eingetragene, noch nicht geöffnete Geschenk genau ein Geschenk liegen. Die Geschenke einer Person SHALL beieinanderliegen und das Papier ihrer Figur tragen. Eine Bestätigung MUST genau eines dieser Person entfernen, „Rückgängig“ MUST es zurückbringen. Die Geschenke DÜRFEN weder vom Würfel noch von den Wichteln getroffen werden. Bei `prefers-reduced-motion` erfolgt der Wechsel ohne Animation.

#### Scenario: Spielstart
- **GIVEN** Geschenkzahlen 5, 6, 5, 6, 5
- **WHEN** das Spiel beginnt
- **THEN** liegen 27 Geschenke unter dem Baum

#### Scenario: Geschenk geöffnet
- **WHEN** ein Geschenk bestätigt wird
- **THEN** verschwindet eines dieser Person, und keines schwebt in der Luft

#### Scenario: Letzte Bescherung
- **WHEN** alle Geschenke bestätigt sind
- **THEN** ist der Platz unter dem Baum leer

### Requirement: TU-30 Verschlüsselte Adresse
Der Server MUST das Spiel zusätzlich über `https` anbieten, wenn ein gültiges Zertifikat samt Schlüssel hinterlegt ist. Fehlt es oder ist es unbrauchbar, MUST er mit `http` weiterlaufen. Die Adresse im QR-Code SHALL immer die `http`-Adresse im Heimnetz sein, sofern keine feste Adresse eingestellt ist.

#### Scenario: Kaputtes Zertifikat
- **WHEN** der Server mit einer unlesbaren Zertifikatsdatei startet
- **THEN** ist das Spiel über `http` erreichbar

#### Scenario: QR-Code am verschlüsselten iPad
- **WHEN** das iPad das Spiel über `https` geöffnet hat und den QR-Code zeigt
- **THEN** enthält er die `http`-Adresse im Heimnetz

### Requirement: TU-31 Hinweis auf die schnelle Adresse
Ist die Startseite über `http` geöffnet und die verschlüsselte Adresse vom Gerät erreichbar, MUST sie darauf hinweisen, dass das Brett hier langsamer läuft, und einen Knopf zur schnellen Adresse zeigen. Der Hinweis MUST NOT erscheinen, wenn die Adresse nicht erreichbar ist oder auf diesem Gerät ein laufendes Spiel fortgesetzt werden kann.

#### Scenario: Alte Adresse
- **WHEN** das iPad die Startseite über `http` öffnet und die schnelle Adresse antwortet
- **THEN** erscheint der Hinweis mit dem Knopf „Zur schnellen Adresse“

#### Scenario: Laufendes Spiel
- **WHEN** auf dem iPad unter `http` ein Spiel fortgesetzt werden kann
- **THEN** erscheint kein Hinweis

### Requirement: TU-32 Großes Finale auf dem Brett
Wechselt das laufende Spiel zu `Finished`, MUST das 3D-Brett vor der Siegerehrung eine höchstens zwölf Sekunden lange, rein dekorative Zeremonie zeigen, in der alle Siegerfiguren vor dem Baum jubeln. Antippen oder „Zur Siegerehrung“ MUST sie beenden. Nach Neuladen oder erneutem Verbinden, auf dem 2D-Brett und bei `prefers-reduced-motion` MUST die Siegerehrung sofort erscheinen, bei Fehler oder Stillstand spätestens über einen Wächter. „Finale nochmal ansehen“ SHALL sie wiederholen.

#### Scenario: Ende des Abends
- **GIVEN** das iPad zeigt das 3D-Brett in der Phase `FinalQuiz`
- **WHEN** das Spiel zu `Finished` wechselt
- **THEN** versammeln sich die fünf Figuren vor dem Baum, das Feuerwerk steigt auf, und danach öffnet sich die Siegerehrung

#### Scenario: Gleichstand
- **WHEN** zwei Personen gemeinsam gewinnen
- **THEN** jubeln beide Figuren gleich hoch auf dem Podest (TU-35), und beide Namen erscheinen

#### Scenario: Überspringen
- **WHEN** die Spielleitung während der Zeremonie „Zur Siegerehrung“ tippt
- **THEN** ist die Siegerehrung sofort zu sehen

#### Scenario: Neu geladen
- **WHEN** das iPad in der Phase `Finished` neu lädt oder sich neu verbindet
- **THEN** erscheint die Siegerehrung ohne Zeremonie

#### Scenario: Bild bleibt stehen
- **WHEN** die Zeremonie nicht zu Ende läuft, weil das Brett nicht mehr zeichnet
- **THEN** öffnet der Wächter die Siegerehrung nach höchstens 13 Sekunden

#### Scenario: Reduzierte Bewegung
- **GIVEN** das Gerät verlangt reduzierte Bewegung
- **WHEN** das Spiel endet
- **THEN** erscheint die Siegerehrung sofort, ohne Kamerafahrt, Feuerwerk und Hüpfen

### Requirement: TU-34 Kamera betont besondere Momente
Bei einer Sechs und bei der Landung auf Glocke, Wichtelmütze oder Schneeflocke SHALL die Kamera des 3D-Bretts für etwa eine Sekunde um wenige Prozent näher rücken und in die Ausgangslage zurückkehren. Sie MUST NOT den Ablauf verzögern, die aktive Figur auf dem Bildschirm verschieben oder ein Feld aus dem freien Bereich schieben. Bei `prefers-reduced-motion` MUST sie stillstehen.

#### Scenario: Landung auf der Glocke
- **WHEN** eine Figur auf einem Glockenfeld landet
- **THEN** rückt das Bild kurz näher und liegt danach wieder genau wie vorher

#### Scenario: Figur am Rand
- **WHEN** die Figur auf einem Feld am Bildrand landet
- **THEN** bleiben alle Felder sichtbar, das Bild rückt dafür weniger weit heran

### Requirement: TU-33 Duelle live auf dem iPad
In einer offenen Runde eines Geschicklichkeitsduells SHALL das iPad jeden Wurf eines Handys gleich nach dem Loslassen groß in der Spur der Person nachspielen. Die Wiedergabe DARF das Spiel nie aufhalten, Punkte MUST allein vom Server kommen. Fehlt ein Wurf oder schlägt die Wiedergabe fehl, MUST die Spur Punkte und Versuche zeigen. Bei `prefers-reduced-motion` erscheint nur das Ergebnis.

#### Scenario: Wurf am Handy
- **WHEN** eine Person am Handy wirft
- **THEN** fliegt derselbe Wurf in ihrer Spur am iPad und endet mit denselben Punkten

#### Scenario: iPad neu geladen
- **WHEN** das iPad mitten im Duell neu lädt
- **THEN** zeigt die Spur Punkte und Versuche, und das Duell läuft weiter

#### Scenario: Fremder Wurf
- **WHEN** ein Handy ohne Platz im Duell oder mit falscher Runde einen Wurf schickt
- **THEN** verwirft der Server ihn und das iPad zeigt nichts davon

#### Scenario: Älteres Handy
- **WHEN** ein Handy keine Würfe überträgt
- **THEN** zeigt die Spur Punkte und Versuche wie bisher

#### Scenario: Letzter Wurf der Runde
- **WHEN** der letzte Wurf die Runde entscheidet, während er am iPad noch fliegt
- **THEN** bleibt die Spur stehen, bis er gelandet und kurz zu lesen ist, höchstens 4 Sekunden, und erst dann erscheint die Auflösung

### Requirement: TU-35 Podest im Finale
Die Zeremonie (TU-32) MUST die Figuren der Ränge 1 bis 3 auf einem Podest vor dem Baum zeigen: Rang 1 am höchsten und in der Mitte, die nächste Person links, die übernächste rechts. Jede Stufe MUST die Zahl ihres Rangs tragen; gleicher Rang bedeutet gleiche Höhe und gleiche Zahl. Alle übrigen Figuren MUST daneben im Schnee stehen. Die Figuren SHALL vom letzten zum ersten Rang landen, gemeinsame Sieger gleichzeitig.

#### Scenario: Klare Rangfolge
- **GIVEN** Mama hat 25, Papa 22, Nic 20, die Schwester 18 und der Bruder 15 Sterne
- **WHEN** die Zeremonie läuft
- **THEN** steht Mama in der Mitte auf der 1, Papa links auf der 2, Nic rechts auf der 3, und Schwester und Bruder stehen außen im Schnee

#### Scenario: Zwei Sieger
- **WHEN** zwei Personen gemeinsam gewinnen und eine dritte Person Rang 3 hat
- **THEN** stehen beide gleich hoch auf Stufen mit der 1 und die dritte Person auf der 3

#### Scenario: Gleichstand auf Rang 3
- **WHEN** zwei Personen gemeinsam Rang 3 haben
- **THEN** bekommen beide eine Stufe mit der 3 in gleicher Höhe

### Requirement: TU-36 Timer auf Karten mit Zeitangabe
Nennt der Text einer Aktions- oder Erzählkarte eine Dauer in Sekunden oder Minuten als Zahl, MUST das iPad auf der Karte einen Timer mit dieser Dauer anbieten. Er MUST erst auf Antippen starten, in den letzten zehn Sekunden ticken, am Ende „Zeit um!“ mit einem Klang melden und sich zurücksetzen lassen. Er DARF nichts werten und die Knöpfe der Karte nicht sperren. Wissensfragen und Karten ohne Zeitangabe MUST ohne Timer erscheinen.

#### Scenario: Aktion mit 20 Sekunden
- **WHEN** die Karte „Nenne in 20 Sekunden vier Gewürze“ erscheint und der Timer angetippt wird
- **THEN** zählt er von 20 herunter und zeigt am Ende „Zeit um!“, während die Karte offen bleibt

#### Scenario: Vorher geschafft
- **WHEN** der Timer noch läuft und „Geschafft“ getippt wird
- **THEN** wird die Aktion sofort gewertet und der Timer verstummt

#### Scenario: Karte ohne Zeit
- **WHEN** eine Aktion keine Zeit nennt
- **THEN** erscheint kein Timer

### Requirement: TU-37 Zähler auf Karten mit Anzahl
Verlangt eine Aktions- oder Erzählkarte mit „Nenne“ eine Anzahl von zwei bis zwölf, MUST das iPad einen Zähler mit „−“ und „+“ zeigen, der bei 0 beginnt und bis zu dieser Anzahl zählt. Ist die Anzahl erreicht, MUST ein laufender Timer anhalten; wird sie wieder unterschritten, MUST er weiterlaufen. Der Zähler DARF nichts werten. Karten ohne solche Anzahl MUST ohne Zähler erscheinen.

#### Scenario: Vier Gewürze
- **WHEN** bei „Nenne in 20 Sekunden vier Gewürze“ viermal „+“ getippt wird
- **THEN** zeigt der Zähler „4 von 4“, der Timer hält an und die Karte bleibt bis „Geschafft“ offen

#### Scenario: Verzählt
- **WHEN** danach „−“ getippt wird
- **THEN** zeigt der Zähler „3 von 4“ und der Timer läuft mit der Restzeit weiter

#### Scenario: Andere Zahl im Text
- **WHEN** die Karte „Lobe dein Lieblingsessen in drei Sätzen“ erscheint
- **THEN** erscheint kein Zähler

### Requirement: TU-38 Lautstärke der Uhr
Das Ton-Menü am iPad MUST einen eigenen Regler „Uhr“ für das Ticken und das Zeitende von Karten-Timer und Pantomime haben. Er MUST Musik und übrige Klänge unverändert lassen, beim Loslassen ein Ticken zur Probe spielen und ein Neuladen überstehen. Auf 0 MUST die Uhr stumm sein. „Ton aus“ und die Gesamtlautstärke MUST weiter auch für die Uhr gelten.

#### Scenario: Uhr lauter stellen
- **WHEN** die Spielleitung „Uhr“ nach rechts zieht und loslässt
- **THEN** tickt es einmal lauter und die Musik bleibt gleich laut

#### Scenario: Alte Einstellungen
- **WHEN** auf dem iPad noch Ton-Einstellungen ohne „Uhr“ gespeichert sind
- **THEN** gelten diese weiter und die Uhr hat den Standardwert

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
