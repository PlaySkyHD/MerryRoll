# minigames Specification

## Purpose
Die gemeinsamen Minispiele Schätzen, „Wer würde eher?“ und Pantomime sowie die Duelle (Reaktion, Schneeball, Tisch) mit verdeckter Eingabe, eindeutiger Wertung und Rückkehr in den Spielablauf.

## Requirements

### Requirement: MG-01 Ablauf
Jedes Minispiel MUST Einleitung, Eingabe, Auflösung und bestätigte Wertung durchlaufen. Sterne werden erst bei `ConfirmMinigame` und genau einmal gebucht. Die Formate wechseln in fester Reihenfolge ohne wiederholte Karte.

#### Scenario: Doppelte Bestätigung
- **WHEN** `ConfirmMinigame` als Retry zweimal eintrifft
- **THEN** sind die Sterne genau einmal gebucht

### Requirement: MG-02 Verdeckte Abgaben
Jede Person DARF je Aufgabe genau eine Abgabe haben; eine erneute Abgabe vor Eingabeschluss ersetzt die alte. Gleichzeitige Abgaben verschiedener Personen MUST alle angenommen werden. Vor der Auflösung ist öffentlich nur der Abgabestatus sichtbar.

#### Scenario: T06 Fünf gleichzeitige Tipps
- **WHEN** fünf Personen fast gleichzeitig schätzen und eine Person erneut abgibt
- **THEN** liegen genau fünf gültige Tipps vor und die Brettansicht zeigt nur „abgegeben“

### Requirement: MG-03 Schätzfrage
Bei der Schätzfrage MUST alle Tipps mit der kleinsten absoluten Abweichung je 2 Sterne erhalten.

#### Scenario: T07 Gleichstand
- **GIVEN** Lösung 1440 und Tipps 1430 und 1450
- **WHEN** die Eingabe geschlossen wird
- **THEN** gewinnen beide mit Abstand 10 und erhalten je 2 Sterne

#### Scenario: Exakter Tipp
- **WHEN** jemand 1440 tippt
- **THEN** gewinnt nur diese Person

### Requirement: MG-04 Wer würde eher
Alle stimmen verdeckt für eine Person. Öffentlich MUST nur die Stimmensummen je Person erscheinen, nie die Zuordnung. Wer für eine Person mit Höchstzahl gestimmt hat, erhält 2 Sterne; die gewählte(n) Person(en) erhalten keine Punkte. Im Papiermodus trägt der Host die Summen ein und wählt Gewinner optional manuell.

#### Scenario: Mehrheit
- **GIVEN** drei Stimmen für Mama, zwei für Papa
- **WHEN** die Eingabe geschlossen und bestätigt wird
- **THEN** erhalten die drei Stimmenden für Mama außer Mama selbst je 2 Sterne und die Ansicht zeigt nur „Mama 3, Papa 2“

### Requirement: MG-05 Pantomime
Den Begriff MUST nur die darstellende Person sehen. Der Host bedient einen pausierbaren 45-Sekunden-Timer und wählt die erste richtig ratende Person oder „Nicht erraten“. Bei Erfolg erhalten Darsteller und Ratende(r) je 2 Sterne.

#### Scenario: Erraten
- **WHEN** der Host Papa als Ratenden wählt und Nic dargestellt hat
- **THEN** erhalten Nic und Papa je 2 Sterne

### Requirement: MG-06 Schneesturm
Ein angekündigter Schneesturm MUST die Sterne des nächsten Minispiels genau einmal verdoppeln; Würfelbonus, Geschenke und Felder bleiben unverändert. Er tritt höchstens einmal pro Partie auf.

#### Scenario: Verdopplung
- **GIVEN** ein Schneesturm ist angekündigt
- **WHEN** im nächsten Minispiel zwei Personen gewinnen
- **THEN** erhalten beide je 4 Sterne und der Schneesturm ist verbraucht
