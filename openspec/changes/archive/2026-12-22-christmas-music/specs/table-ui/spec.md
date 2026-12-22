## ADDED Requirements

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
