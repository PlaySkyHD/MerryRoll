# Art Direction – Spielbrett (iPad)

Leitbild: verschneites deutsches Weihnachtsdorf als Miniatur auf dem Tisch am Abend – tiefblaue Nacht, warm leuchtende Fenster, Laternen und Lichterketten, Spielzeugfiguren, ruhige Bewegung. Lesbarkeit aus 1–2 m Abstand geht vor Detail.

Umsetzung: `web/src/board3d/` (Three.js + GSAP), 2D-Fallback `web/src/board2d/`, HUD `web/src/components/hud/`.

## Kamera

- Perspektive, FOV 30°, Blick von vorn, ca. 45° erhöht („leicht isometrische“ Tischsicht), keine freien Kamerafahrten im Spiel. Ausnahmen: ein kleines Heranrücken in besonderen Momenten (TU-34) und die Siegerehrung (TU-32). Bei `prefers-reduced-motion` bleibt die Kamera stehen.
- Start (Feld 0) vorn Mitte, Zählrichtung nach rechts und hinten herum.
- Der Rundweg wird bei jeder Größe automatisch eingepasst; der Bereich unter dem HTML‑HUD (oben 64 px, unten 172 px) wird freigehalten. Hauptziel ist das iPad Pro 12,9″ (1366×1024 CSS‑px), 1024×768 und 1180×820 müssen ebenfalls passen.
- Freier Platz in der Höhe geht zu 80 % nach oben: hinter dem Brett erscheint die Häuserreihe vollständig; nur die Kirche in der Ecke darf angeschnitten sein.
- Optional `setFocusInset(px)`: Deckt ein offenes Panel mehr als den HUD-Bereich ab, schiebt sich das Bild nur so weit hoch, dass die aktive Figur sichtbar bleibt.
- Der Baum ist so niedrig und so weit vorn, dass er keine hinteren Felder verdeckt.

## Farben

| Rolle | Farbe |
|---|---|
| Tannengrün | `#25693f` / `#1b5232` |
| Bordeaux (Startfeld, Stände, Topf) | `#7a1f2b` |
| Warmgold (Sterne, Lichter, Akzente) | `#e0a526`, Licht `#ffc874` |
| Schneeweiß | `#f4f6fb` |
| Tiefblau (Himmel, Schatten, HUD) | `#14213d`, Nacht `#0c1630`, Nebel `#16244a` |
| Fensterlicht | warmes Gelb `#ffbe57` mit hellem Kern und bernsteinfarbenem Rand |

## Abendstimmung

- Kühles Hemisphären- und Mondlicht (einziger Schattenwerfer) und weiches warmes Frontlicht. Eine kleine prozedurale Nachtumgebung (`environment.ts`, PMREM) sorgt für Reflexe auf Gold, Glas und Lack. Tone Mapping: Neutral, damit die Spielzeugfarben satt bleiben.
- Schnee blauweiß mit Körnung und einzelnen Glitzerpunkten, zum Rand hin nachtblau. Um den Baum liegt ein warmer Schein, der mit jeder leuchtenden Kette wächst.
- Fenster, Laternen, Lichterketten und Feuer: unbeleuchtete Materialien plus additive Halos und warme Lichtpfützen statt echter Lichter.
- Weiche Kontaktschatten unter Figuren und Würfel.
- Lesbarkeit zuerst: Symbole sind zur Kamera geneigt, jede Platte ist in der Farbe ihres Feldes gerahmt.

Feldsymbole: Stern gold, Frage violett `#7b3fa8`, Aktion rot `#b0283a` (Glocke), Wichtel grün `#2f8a3c` (Wichtelmütze), Schnee blau `#2f6fb5` (Schneeflocke). Keine Geschenksymbole auf dem Brett – Geschenke gibt es nur in der Bescherung.

## Brett und Umgebung

- 24 Holzplatten mit goldenem Zierband und unregelmäßigem Schneerand auf einem Superellipsen-Rundweg mit gleichen Abständen; Emaille-Rahmen in der Feldfarbe mit Goldkante und zarten Strahlen (`tileShading.ts`). Symbole je ein Mesh mit eigener Oberfläche (`tileSymbols.ts`): facettierter Goldstern, glasiertes Fragezeichen, Glocke mit Schleife, Filzmütze mit Fellrand, Eiskristall. Startfeld: bordeauxfarbene Seiten und geschwungener Wimpel an einer Zuckerstange (`tilePennant.ts`). Schneeboden mit Verwehungen und Glitzern (`groundSnow.ts`).
- Mitte: dichte Tanne aus hängenden Zweigen mit dunklem Inneren und Schneelast, Glaskugeln, Glöckchen, Zuckerstangen und Strohsternen, dazu gemusterte Geschenke mit Schleifen: genau so viele, wie noch ungeöffnet sind, je Figur ein eigenes Papier (rot gestreift Weihnachtsmann, grün kariert Elf, Packpapier Rentier, blau mit Sternen Schneemann, creme gepunktet Lebkuchen). 5 Lichterketten (unten = Etappe 1): unbeleuchtet mattes Glas, beleuchtet warm mit Halo und Schein auf den Zweigen. Bei 5/5 bekommt der Stern Strahlen und einen stärkeren Halo.
- Bewohner: elf Wichtel in vier Gestalten (Alte, Kräftige, Frauen mit Zöpfen, Kinder; `residentModels.ts`, `residentProps.ts`) (Skater, Schlittenzieher, Marktleute, Kinder mit Schneeball, Feuerstelle, Holzhacker, Spaziergänger), nur Dekoration. Sie bleiben von Feldern und Würfelbahn fern (`residentLife.ts`). Der Holzhacker hat einen eigenen Ablauf von gut 30 Sekunden, bei dem jedes Scheit verfolgt wird (`woodcutter.ts`): ganze Stämme vom rechten Stapel, gespaltenes Holz auf den linken. Der Eisläufer zieht seine Spur selbst; sie verblasst nach gut vier Sekunden (`skateTrail.ts`). Er bleibt auf der linken Teichhälfte, die kein Wurf erreicht, und fährt deshalb auch beim Würfeln weiter. Häuser betreten sie durch bewegliche Türen (`houses.ts`, `villageDoors.ts`); im Türrahmen werden sie kleiner und flacher, damit Mütze und Körper nicht sichtbar angeschnitten werden.
- Im Rundweg: zwei bestückte Marktstände (Lebkuchen, Punsch), zugefrorener Teich, Feuerkorb mit Bänken, kleine Tannen und Büsche. Baum und Würfelbahn bleiben frei.
- Dahinter: drei Fachwerkhaustypen mit überhängendem Dachschnee, Ziegelkante, Eiszapfen, Schneeverwehungen und Rauch; Verschattung und Fensterschein sind beim Start in die Vertexfarben eingerechnet. Dazu Lichtergirlanden zwischen den Laternen, Kirche hinten links, verschneite Tannen mit hängenden Zweigen, neblige Hügel mit Waldrändern und einem kleinen Weiler. Vorn an den Rändern: Schlitten, zwei Holzstapel, Zäune, Fußspuren. Nichts davon verdeckt Felder.

## Figuren

Die fünf Figuren wirken wie bemalte Holzminiaturen. Ihre Umrisse sollen schon aus 1–2 m Entfernung unterscheidbar sein. Alle lächeln, haben rosige Wangen und dunkle Knopfaugen mit weißen Glanzpunkten. Die runden Köpfe sind leicht zur erhöhten Kamera geneigt. Der flache Lebkuchen trägt sein Gesicht auf der Vorderseite. Auch beim Hüpfen bleibt die Blickrichtung gleich.

| Figur | Silhouette und Details |
|---|---|
| Weihnachtsmann | Roter Mantel, Pelzbesatz, geknickte Bommelmütze, gerillter Vollbart, goldene Gürtelschnalle, grüne Fäustlinge; ein Arm winkt. |
| Elf | Gebogene grüne Zipfelmütze mit Glöckchen, spitze Ohren, Zackenkragen und -saum, Ringelstrümpfe, Zuckerstange in der Hand. |
| Rentier | Durchgehende Brust-Hals-Form, kräftige Schenkel, ein Bein angehoben, verzweigtes Geweih, rote Nase, Halsband mit Glocke. |
| Schneemann | Drei leicht unregelmäßige Schneekugeln, Zylinder mit Stechpalme, Karottennase, gestrickter Schal, winkender Astarm. |
| Lebkuchen | Bauchige Keksform mit dunkler gebackenem Rand, umlaufendem Zuckerguss, Fliege und Bonbonknöpfen; ein Arm winkt. |

Farbe, Rauheit, Glanz und Verschattung stecken als Vertexdaten in der Geometrie, dazu eine gemeinsame 256er-Textur für Filz, Fell, Strick und Krume (`figureSurface.ts`, `figureBake.ts`). Höchstens 2 Meshes je Figur, zusammen unter 85 000 Dreiecke (Test in `figures.test.ts`).

- Mehrere Figuren auf einem Feld (3D): die aktive Figur (sonst der kleinste Sitz) steht vorn Mitte und etwas größer, die übrigen auf einem Bogen dahinter; Rentier, Lebkuchen und Schneemann bekommen die freien Außenplätze, Weihnachtsmann und Elf stehen hinten. Skalierung 76/64/56/50 % für 2–5 Figuren (`board3d/crowd.ts`). Eine einzelne Figur steht leicht hinter der Feldmitte, damit das Feldsymbol sichtbar bleibt. Hohe Panels heben das Brett per `setFocusInset` an, damit die aktive Figur sichtbar bleibt. Das 2D-Brett nutzt weiter das Zickzack aus `board/layout.ts`.
- Aktive Figur: leuchtender goldener Ring mit Funken auf dem Feld.
- Keine kopierten Figuren oder Marken.

## Lesbarkeit und HUD

- HTML über der Szene: Titel oben, Pause oben rechts, unten Spielerleiste (Name, Sterne, Geschenke) und „<Name> ist dran“ mit großem roten „Würfeln“.
- Touch-Ziele ≥ 48 px (Würfeln 64 px), Safe-Area-Ränder, `100dvh`, Querformat.
- Name wird im HUD angezeigt, nicht in 3D – Texte bleiben scharf und zugänglich.

## Bewegung

- Würfel: wird dort aufgenommen, wo er liegt, und zur anderen Seite geworfen: abwechselnd vom Teich und vom Feuer aus, vier Liegeplätze vor dem Baum, jeweils sechs Würfe. Aufprall, Kippen und Reibung stammen aus einer eigenen deterministischen Simulation (`web/src/board/dieThrow.ts`, 24 geprüfte Würfe). Den Wert liefert der Server; die Simulation wird nur passend beschriftet. Danach steht die Zahl in Gold über dem Würfel.
- Ruhebewegung (TU-21): Figuren wiegen sich leicht, die aktive freut sich ab und zu; Rauch, Feuer und Lichter bewegen sich. Hüpfer mit Ausholen, Strecken und federnder Landung, Schneewölkchen und kurz nachgebender Platte (`motion.ts`, `particles.ts`), rein dekorativ.
- Figur hüpft Feld für Feld (0,3 s je Feld), auch über 23 → 0; andere Figuren rücken zusammen.
- Lichterkette: Birnen gehen nacheinander an (≈ 1,4 s je Kette).
- Alles ist überspringbar; ein Sofort-Zustand springt ans Ende. Die Animation folgt dem Server, der Spielablauf wartet nie auf sie.
- `prefers-reduced-motion`: Würfel zeigt das Ergebnis sofort, Figuren gleiten kurz statt zu hüpfen, kein Schneefall, keine Partikel, keine Ruhebewegung.

## Performance-Budget (iPad)

- Pixel Ratio Standard `min(devicePixelRatio, 1.5)`, maximal 2.
- Genau 1 schattenwerfendes Richtungslicht (Shadow Map 2048, auf das Brett begrenzt), 1 Punktlicht (Baum), 1 schattenloses Frontlicht, sonst Hemisphärenlicht.
- Geteilte Geometrien und Materialien; Platten, Symbole, Häuser, Tannen, Laternen, Stände, Kugeln, Geschenke und Birnen als InstancedMesh; Figurenteile werden je Material zu einem Mesh verschmolzen.
- Gemessen am 21.12.2026 (SwiftShader, `scripts/boardshots.mjs`, Übersicht, inklusive Schattenpass): vorher 132 Draw Calls / 158 k Dreiecke, nachher 98 Draw Calls / 457 k Dreiecke, je 20 Texturen. Am 22.12.2026 nach der Überarbeitung aller Modelle (reine Optik): vorher 123 Draw Calls / 513 k Dreiecke, nachher 100 / 662 k, 22 Texturen. `/board?kind=Trial&debug` zeigt Bilder pro Sekunde.
- Gemessen am echten iPad Pro 12,9″ am 22.12.2026 (Übersicht in Ruhe, Pixelverhältnis 1,5, eigene Messseite mit demselben Brett-Code): über `https` rund 59 Bilder/s, Aufbau rund 1,7 s. Dafür nutzen Schnee, Nadeln und Wände `matte()` (Lambert statt Standard, optisch kaum unterscheidbar), und die Schattenkarte wird nur jedes zweite Bild erneuert; vorher 42 Bilder/s.
- **Über `http` ist das iPad deutlich langsamer:** eine reine Rechenschleife braucht dort 585 statt 63–82 ms, vermutlich weil Safari unverschlüsselte Seiten ohne JIT ausführt. Vor den Einsparungen: Aufbau 12,1 statt rund 2 s, 40 statt 42 Bilder/s.
- Verdeckt eine Vollbildansicht (Reaktionsduell, Spiel am iPad) das Brett, rendert es nicht (`board/covered.ts`).
- Ruckelt es dauerhaft (unter etwa 26 fps), senkt `quality.ts` die Pixel Ratio schrittweise bis 1.
- Farbtexturen mit sRGB und Mipmaps. Größte Kachel 256×256 für die Körnung. Markise und Körnung verwenden zweifache Anisotropie, die Würfelseiten vierfache.
- Schneefall ≤ 600 Partikel (Standard 450).
- Größenänderung über ResizeObserver; bei `webglcontextlost` Wechsel auf das 2D-Brett; `dispose()` gibt Renderer, GPU-Ressourcen, Listener und Tweens frei.
- Three.js liegt in eigenem Chunk und wird nur auf `/board` geladen.

## Assets und Lizenzen

Keine externen Assets: alle Formen, Texturen (Schneekörnung, Plattenränder, Fenster und Turmuhr, Laternenglas, Holzmaserung, Würfelaugen, Markisenstreifen, Schneeflocken, Glanz) entstehen zur Laufzeit per Code bzw. Canvas. Keine Schriftdateien (Systemschriften), keine Downloads zur Laufzeit. Klänge ebenso: Glocken, Schellen, Fanfare, Würfel und Knistern werden beim ersten Gebrauch im Browser aus Sinus-Teiltönen, Karplus-Strong und gefiltertem Rauschen berechnet (`web/src/audio/synth.ts`, eigene Motive, keine Audiodateien). Die Hintergrundmusik spielt neun gemeinfreie Weihnachtslieder als Noten in eigenen Arrangements (`web/src/audio/songs.ts`, `arrange.ts`), ebenfalls ohne Aufnahmen. Bibliotheken: three (MIT), gsap („Standard 'no charge' license“, https://gsap.com/standard-license), vue/vue-router (MIT).
