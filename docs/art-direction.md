# Art Direction – Spielbrett (iPad)

Leitbild: verschneites deutsches Weihnachtsdorf als Miniatur auf dem Tisch am Abend – tiefblaue Nacht, warm leuchtende Fenster, Laternen und Lichterketten, Spielzeugfiguren, ruhige Bewegung. Lesbarkeit aus 1–2 m Abstand geht vor Detail.

Umsetzung: `web/src/board3d/` (Three.js + GSAP), 2D-Fallback `web/src/board2d/`, HUD `web/src/components/hud/`.

## Kamera

- Perspektive, FOV 30°, Blick von vorn, ca. 45° erhöht („leicht isometrische“ Tischsicht), keine Kamerafahrten im Spiel.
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

- Kühles Hemisphärenlicht und kühles Mondlicht (einziger Schattenwerfer), weiches warmes Frontlicht, damit Felder und Figuren lesbar bleiben.
- Boden: Schnee um das Brett mondhell, zum Dorfrand hin in Nachtblau verlaufend (Vertex-Farben), Nebel schluckt Hügel und Rand. Der festgetretene Rundweg läuft weich im Schnee aus. Boden, Dachschnee und Hausputz teilen sich eine feine, statische Körnung.
- Fenster, Laternen, Lichterketten: unbeleuchtete (`toneMapped: false`) Materialien plus additive Halos (ein Points-Objekt) und warme Lichtpfützen am Boden (eine InstancedMesh) statt echter Lichter.
- Lesbarkeit zuerst: Schneekappen der Felder und Symbole leuchten leicht in Eigenfarbe; Symbole sind um ~17° zur Kamera geneigt.

Feldsymbole: Stern gold, Frage violett `#7b3fa8`, Aktion rot `#b0283a` (Glocke), Wichtel grün `#2f8a3c` (Wichtelmütze), Schnee blau `#2f6fb5` (Schneeflocke). Keine Geschenksymbole auf dem Brett – Geschenke gibt es nur in der Bescherung.

## Brett und Umgebung

- 24 erhabene, verschneite Steinplatten mit honigfarbener Zierlinie auf einem Superellipsen-Rundweg mit gleichen Abständen; Symbole plastisch, aufrecht zur Kamera, ca. 60 % der Plattenbreite.
- Startfeld: bordeauxfarbener Stein und Wimpel.
- Mitte: Tannenbaum aus sechs unregelmäßigen Ebenen mit verschneiten Zweigspitzen, bunten Kugeln (instanziert), Geschenken auf einem Schneehügel (nur Deko) und 5 Lichterketten (unten = Etappe 1). Unbeleuchtete Birnen bleiben gedämpft sichtbar; leuchtende Ketten strahlen warm mit Halo und funkeln leicht (nicht bei reduzierter Bewegung). Der Stern glimmt immer etwas und strahlt bei 5/5 hell.
- Drumherum: Häuserreihe mit Fachwerk und Schneedächern direkt hinter dem Brett, Kirche mit Turm in der hinteren linken Ecke, Tannen, Laternen, zwei Marktstände mit Lichterketten, ferne Schneehügel, leichter Schneefall. Hohe Objekte nur hinter oder seitlich des Bretts.

Die Fachwerkhäuser haben seitliche Giebel. Auf der vorderen Dachschräge sitzt eine Gaube mit verputzten Seitenwänden und verschneitem Satteldach. Der Anschluss folgt der geneigten Schneeoberfläche. Nur die Außenseite der Fenster leuchtet. Das Fachwerk nutzt die Holztextur der Marktstände. Die Laternen haben vier gerahmte Glasscheiben unter einem dunklen Spitzdach, die Dorftannen unregelmäßige Schneeränder auf allen drei Aststufen.

## Figuren

Die fünf Figuren wirken wie bemalte Holzminiaturen. Ihre Umrisse sollen schon aus 1–2 m Entfernung unterscheidbar sein. Alle lächeln, haben rosige Wangen und dunkle Knopfaugen mit weißen Glanzpunkten. Die runden Köpfe sind leicht zur erhöhten Kamera geneigt. Der flache Lebkuchen trägt sein Gesicht auf der Vorderseite. Auch beim Hüpfen bleibt die Blickrichtung gleich.

| Figur | Silhouette und Details |
|---|---|
| Weihnachtsmann | Roter Mantel mit goldener Gürtelschnalle, grüne Fäustlinge, schwarze Stiefel. Unter der rot-weißen Bommelmütze sitzen eine runde Nase, ein Schnurrbart und ein voller weißer Bart. |
| Elf | Schlanke Gestalt mit langer grüner Zipfelmütze, spitzen Ohren, Zackenkragen und Ringelstrümpfen. Goldene Glöckchen an Mütze, Kragen und hochgebogenen Schuhspitzen. |
| Rentier | Vier Hufe, heller Stummelschwanz, große Ohren und verzweigtes Geweih. Der Körper steht in Dreiviertelansicht, die rote Nase zeigt zur Kamera. Am roten Halsband hängt eine Glocke. |
| Schneemann | Drei Schneekugeln, schwarzer Zylinder mit rotem Band, Karottennase, Lächeln aus Kohlestückchen und Kohleknöpfe. Ein Schalende hängt zwischen den verzweigten Stockarmen herab. |
| Lebkuchen | Flach ausgestochene Keksform mit ausgestreckten Armen, roter Fliege und bunten Bonbonknöpfen. Weißer Zuckerguss umrandet die Augen und zeichnet das Lächeln und die Wellen auf Armen und Beinen. |

Die Lackfarben stecken als Vertexfarben in der Geometrie. Die fünf Modelle zusammen ergeben nach dem Verschmelzen 20 Meshes und 14 332 Dreiecke (vorher 24 und 16 564, jeweils ohne Schattenpass).

- Mehrere Figuren auf einem Feld (3D): die aktive Figur (sonst der kleinste Sitz) steht vorn Mitte und etwas größer, die übrigen auf einem Bogen dahinter; Rentier, Lebkuchen und Schneemann bekommen die freien Außenplätze, Weihnachtsmann und Elf stehen hinten. Skalierung 76/64/56/50 % für 2–5 Figuren (`board3d/crowd.ts`). Eine einzelne Figur steht leicht hinter der Feldmitte, damit das Feldsymbol sichtbar bleibt. Hohe Panels heben das Brett per `setFocusInset` an, damit die aktive Figur sichtbar bleibt. Das 2D-Brett nutzt weiter das Zickzack aus `board/layout.ts`.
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
- Genau 1 schattenwerfendes Richtungslicht (Shadow Map 2048), 1 Punktlicht (Baum), 1 schattenloses Frontlicht, sonst Hemisphärenlicht.
- Geteilte Geometrien und Materialien; Platten, Symbole, Häuser, Tannen, Laternen, Stände, Kugeln, Geschenke und Birnen als InstancedMesh; Figurenteile werden je Material zu einem Mesh verschmolzen.
- Gemessen (SwiftShader, `?debug`): vorher 244 Draw Calls / 134 k Dreiecke, nachher 141 Draw Calls / 161 k Dreiecke (jeweils inkl. Schattenpass).
- Materialvergleich in der Proberunde (Chromium/SwiftShader, 1366×1024, DPR 2, reduzierte Bewegung, `?debug`): 141 → 140 Draw Calls, 160 778 → 163 466 Dreiecke, 15 → 19 Texturen. Der Weg ist Teil des feineren Bodengitters. Keine FPS-Messung am iPad.
- Zweite Dorfrunde unter denselben Bedingungen (Proberunde, Brettübersicht, inklusive Schattenpass) mit 140 → 140 Draw Calls, 163 466 → 162 406 Dreiecken und 19 → 20 Texturen. Neu ist nur das Laternenglas mit 32×32 px (rund 5,3 KiB RGBA8 inklusive Mipmaps). Keine zusätzlichen Render-Pässe. Die Bildrate auf dem iPad bleibt offen.
- Farbtexturen mit sRGB und Mipmaps. Größte Kachel 256×256 für die Körnung. Markise und Körnung verwenden zweifache Anisotropie, die Würfelseiten vierfache.
- Schneefall ≤ 600 Partikel (Standard 450).
- Größenänderung über ResizeObserver; bei `webglcontextlost` Wechsel auf das 2D-Brett; `dispose()` gibt Renderer, GPU-Ressourcen, Listener und Tweens frei.
- Three.js liegt in eigenem Chunk und wird nur auf `/board` geladen.

## Assets und Lizenzen

Keine externen Assets: alle Formen, Texturen (Schneekörnung, Plattenränder, Fenster und Turmuhr, Laternenglas, Holzmaserung, Würfelaugen, Markisenstreifen, Schneeflocken, Glanz) entstehen zur Laufzeit per Code bzw. Canvas. Keine Schriftdateien (Systemschriften), keine Downloads zur Laufzeit. Klänge ebenso: Glocken, Schellen, Fanfare, Würfel und Knistern werden beim ersten Gebrauch im Browser aus Sinus-Teiltönen, Karplus-Strong und gefiltertem Rauschen berechnet (`web/src/audio/synth.ts`, eigene Motive, keine Audiodateien, keine fremden Melodien). Bibliotheken: three (MIT), gsap („Standard 'no charge' license“, https://gsap.com/standard-license), vue/vue-router (MIT).
