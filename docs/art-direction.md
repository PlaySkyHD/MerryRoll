# Art Direction – Spielbrett (iPad)

Leitbild: verschneites deutsches Weihnachtsdorf als Miniatur auf dem Tisch. Warmes Licht, Spielzeugfiguren, ruhige Bewegung. Lesbarkeit aus 1–2 m Abstand geht vor Detail.

Umsetzung: `web/src/board3d/` (Three.js + GSAP), 2D-Fallback `web/src/board2d/`, HUD `web/src/components/hud/`.

## Kamera

- Perspektive, FOV 30°, Blick von vorn, ca. 49° erhöht („leicht isometrische“ Tischsicht), keine Kamerafahrten im Spiel.
- Start (Feld 0) vorn Mitte, Zählrichtung nach rechts und hinten herum.
- Der Rundweg wird bei jeder Größe automatisch eingepasst; der Bereich unter dem HTML‑HUD (oben 64 px, unten 104 px) wird freigehalten.
- Der Baum ist so niedrig und so weit vorn, dass er keine hinteren Felder verdeckt.

## Farben

| Rolle | Farbe |
|---|---|
| Tannengrün | `#25693f` / `#1b5232` |
| Bordeaux (Startfeld, Stände, Topf) | `#7a1f2b` |
| Warmgold (Sterne, Lichter, Akzente) | `#e0a526`, Licht `#ffc874` |
| Schneeweiß | `#f4f6fb` |
| Tiefblau (Himmel, Schatten, HUD) | `#14213d`, Nacht `#0c1630` |

Feldsymbole: Stern gold, Frage violett `#7b3fa8`, Aktion rot `#b0283a` (Glocke), Wichtel grün `#2f8a3c` (Wichtelmütze), Schnee blau `#2f6fb5` (Schneeflocke). Keine Geschenksymbole auf dem Brett – Geschenke gibt es nur in der Bescherung.

## Brett und Umgebung

- 24 erhabene, verschneite Steinplatten auf einem Superellipsen-Rundweg mit gleichen Abständen; Symbole plastisch, aufrecht zur Kamera, ca. 60 % der Plattenbreite.
- Startfeld: bordeauxfarbener Stein und Wimpel.
- Mitte: Tannenbaum mit 5 Lichterketten (unten = Etappe 1). Unbeleuchtete Birnen bleiben dunkel sichtbar, damit der Fortschritt lesbar ist; bei 5/5 leuchtet der Stern.
- Drumherum: Fachwerkhäuser, Tannen, Laternen, zwei Marktstände, ferne Schneehügel, leichter Schneefall. Hohe Objekte nur hinter oder seitlich des Bretts.

## Figuren

Fünf Spielzeugfiguren aus Grundkörpern, unterscheidbar schon an der Silhouette:

| Figur | Silhouette |
|---|---|
| Weihnachtsmann | rund, rote Zipfelmütze, weißer Bart |
| Elf | schlank, lange grüne Mütze, spitze Ohren |
| Rentier | vierbeinig, Geweih, rote Nase (3/4‑Ansicht) |
| Schneemann | drei Kugeln, Zylinder, Karottennase |
| Lebkuchen | flach, ausgestreckte Arme, Zuckerguss |

- Mehrere Figuren auf einem Feld stehen nebeneinander im Zickzack (vorn/hinten versetzt) und werden bei 4–5 Figuren auf 68 % verkleinert; keine Figur verdeckt eine andere vollständig.
- Aktive Figur: pulsierender goldener Ring auf dem Feld.
- Keine kopierten Figuren oder Marken.

## Lesbarkeit und HUD

- HTML über der Szene: Titel oben, Pause oben rechts, unten Spielerleiste (Name, Sterne, Geschenke) und „<Name> ist dran“ mit großem roten „Würfeln“.
- Touch-Ziele ≥ 48 px (Würfeln 64 px), Safe-Area-Ränder, `100dvh`, Querformat.
- Name wird im HUD angezeigt, nicht in 3D – Texte bleiben scharf und zugänglich.

## Bewegung

- Würfel: GSAP-Wurf von oben mit Drehung, landet deterministisch auf dem Serverwert (keine Physik), kurzer Puls.
- Figur hüpft Feld für Feld (0,3 s je Feld), auch über 23 → 0; andere Figuren rücken zusammen.
- Lichterkette: Birnen gehen nacheinander an (≈ 1,4 s je Kette).
- Alles ist überspringbar; ein Sofort-Zustand springt ans Ende. Die Animation folgt dem Server, der Spielablauf wartet nie auf sie.
- `prefers-reduced-motion`: Würfel zeigt das Ergebnis sofort, Figuren gleiten kurz statt zu hüpfen, kein Schneefall, kein Ringpulsieren.

## Performance-Budget (iPad)

- Pixel Ratio Standard `min(devicePixelRatio, 1.5)`, maximal 2.
- Genau 1 schattenwerfendes Richtungslicht (Shadow Map 2048), 1 Punktlicht (Baum), sonst Hemisphärenlicht.
- Geteilte Geometrien und Materialien; Platten, Symbole, Häuser, Tannen, Laternen, Stände und Lichterkettenbirnen als InstancedMesh.
- Schneefall ≤ 600 Partikel (Standard 450).
- Größenänderung über ResizeObserver; bei `webglcontextlost` Wechsel auf das 2D-Brett; `dispose()` gibt Renderer, GPU-Ressourcen, Listener und Tweens frei.
- Three.js liegt in eigenem Chunk und wird nur auf `/board` geladen.

## Assets und Lizenzen

Keine externen Assets: alle Formen, Texturen (Würfelaugen, Markisenstreifen, Schneeflocken, Glanz) entstehen zur Laufzeit per Code bzw. Canvas. Keine Schriftdateien (Systemschriften), keine Downloads zur Laufzeit. Bibliotheken: three (MIT), gsap („Standard 'no charge' license“, https://gsap.com/standard-license), vue/vue-router (MIT).
