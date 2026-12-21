# Duellspiele auf der nächsten Stufe

## Why
Die Duellspiele funktionieren, wirken aber teils statisch und schlicht: Der Zielwurf fällt optisch ab, Reaktions- und Schneeballduell bestehen aus Farbflächen und Kreisen, Titel und Punkte stehen am Handy doppelt und abgeschnitten.

## What Changes
- Alle vier Geschicklichkeitsspiele: schönere Szenen, spürbarere Physik, klare Rückmeldung je Versuch.
- Einheitlicher Rahmen: Titel, Versuch und Punkte nur in der Kopfzeile; stimmungsvoller Abschluss.
- Reaktionsduell und Schneeballduell mit Figuren statt Buchstabenkreisen.
- Unverändert: Zahl der Versuche, Punktbereiche, gleiche Bedingungen für beide, Server und Protokoll, Zeitmessung im Reaktionsduell.

## Impact
- Specs `controllers` (neu: CO-10), `table-ui` (neu: TU-23)
- `web/src/components/skill/`, `web/src/components/table/`, `web/src/components/phone/`
