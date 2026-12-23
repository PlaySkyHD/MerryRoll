## ADDED Requirements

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
