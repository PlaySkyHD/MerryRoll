## ADDED Requirements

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
