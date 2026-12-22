# Design

**Eingabe statt Video.** Alle vier Spiele sind bei gleichem Startwert deterministisch. Übertragen werden Version, Aufgabe, Spiel, Runde, Versuch, Stoß (nur Rodel-Golf) und zwei oder drei Zahlen. Die Bühne ist die Spielkomponente selbst mit `spectator`, es gibt also keine zweite Zeichnung und keine zweite Physik.

**Flüchtiger Weg.** `ShareShot` ist kein Spielbefehl: keine Speicherung, kein Log, keine Revision. Der Platz kommt aus der Verbindung. Der Server prüft Form, Runde und Duellant, begrenzt die Rate und reicht nur an die Tafel weiter. Das Handy wartet nicht auf eine Antwort.

**Reihenfolge (`ShotBook`).** Zielwurf und jede neue Rodelbahn stehen für sich. Beim Kugel-Pong darf ein Fehlwurf fehlen, beim Plätzchen-Schnippen und innerhalb einer Rodelbahn ist jeder Stoß davor nötig. Fehlt einer, bleibt die Spur bei der einfachen Anzeige, bis die Lage wieder bekannt ist.

**Der Server hat recht.** Solange ein Wurf fliegt, hält die Spur den alten Punktestand zurück, damit nichts verraten wird. Danach gilt immer der Stand des Servers. Weicht das nachgespielte Ergebnis ab, verschwindet die Bühne. Eine Bühne ohne Fortschritt gibt nach 20 Sekunden auf.

**Leistung.** Das 3D-Brett pausiert (`coverBoard`), Bühnen zeichnen nur bei Bewegung und höchstens mit Pixelfaktor 1,5.
