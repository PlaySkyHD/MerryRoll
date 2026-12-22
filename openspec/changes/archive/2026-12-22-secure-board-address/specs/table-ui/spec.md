## ADDED Requirements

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
