# Verschlüsselte Adresse für das iPad

## Why
Messung vom 22.12. am echten iPad Pro: Über `http` rechnet Safari etwa achtmal langsamer als über `https`, das 3D-Brett baute sich in 12 statt 2 Sekunden auf. Das iPad soll das Spiel deshalb verschlüsselt öffnen können. Wer aus Gewohnheit die alte Adresse nimmt, soll es merken (Wunsch vom 22.12.).

## What Changes
- Der Server bietet zusätzlich `https` an, wenn Zertifikat und Schlüssel hinterlegt sind. Fehlen sie oder sind sie unbrauchbar, startet er wie bisher nur mit `http`.
- Die Startseite weist unter `http` auf die schnelle Adresse hin, sofern das Gerät sie erreicht.
- Der QR-Code bleibt bei der `http`-Adresse im Heimnetz. Sie funktioniert auch ohne Internet.

## Impact
- Spec `table-ui` (TU-30, TU-31)
- `Program.cs`, `Sessions/{LanAddress,SecureEndpoint}.cs`, `StartView.vue`, `compose.yaml`
- Zertifikat, Schlüssel und Domain liegen nur auf dem Pi, nie im Repository
