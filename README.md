# Markforts Weihnachtswelt (MerryRoll)

Familienpartyspiel für Heiligabend: das iPad ist das 3D-Spielbrett, iPhones können per QR-Code als geheime Eingabegeräte beitreten. Der Server läuft auf einem Raspberry Pi 5 im Heim-WLAN, ohne Internet.

- Spielregeln: [docs/game-design.md](docs/game-design.md)
- Anleitung für den Familientisch: [docs/spielanleitung.md](docs/spielanleitung.md)
- Eigene Fragen ergänzen: [docs/content-guide.md](docs/content-guide.md)
- Architektur: [docs/architecture.md](docs/architecture.md) · Gestaltung: [docs/art-direction.md](docs/art-direction.md)
- Stand und offene Gerätetests: [docs/status.md](docs/status.md)
- Specs: `openspec/` (OpenSpec, Artefakte auf Deutsch)

## Aufbau

```
src/MerryRoll.Domain   reine Spiellogik (C#, keine Abhängigkeiten)
src/MerryRoll.Server   ASP.NET Core 11: REST, SignalR /hub, SQLite, liefert web/dist aus
web/                   Vue 3 + Vite: /board (iPad, Three.js), /play (iPhone)
content/default        Beispielinhalte (JSON) · content/local: eigene Inhalte (nicht in Git)
tests/                 xUnit (Domäne, Server mit echter SQLite) · web/e2e: Playwright
```

## Entwicklung

Voraussetzungen: .NET SDK 11, Node 24.

```bash
# Server (http://localhost:5080), Daten in src/MerryRoll.Server/data/
dotnet run --project src/MerryRoll.Server --urls http://0.0.0.0:5080

# Frontend mit Hot Reload (http://localhost:5173, Proxy auf den Server)
cd web && npm install && npm run dev
```

## Tests

```bash
dotnet test                         # Domäne + Server (echte SQLite in $TMPDIR)
cd web && npm test                  # Vitest
cd web && npm run typecheck         # vue-tsc
cd web && npm run e2e               # Playwright (startet Server und Vite selbst)
python3 content/validate.py         # Inhalte prüfen
```

## Betrieb auf dem Raspberry Pi (Docker Compose)

```bash
cp .env.example .env               # Port/Adresse bei Bedarf anpassen
docker compose up -d --build       # baut nativ für ARM64 auf dem Pi
docker compose ps                  # Status inkl. Healthcheck
curl http://localhost:8080/health  # {"status":"ok"}
```

- **Netzwerk:** Der Container nutzt `network_mode: host`, damit der Server die echte LAN-Adresse für den QR-Code kennt. Telefone öffnen `http://<Pi-IP>:8080/play`. Falls die erkannte Adresse falsch ist, `MERRYROLL_PUBLIC_URL=http://192.168.x.y:8080` in `.env` setzen.
- **iPad:** `http://<Pi-IP>:8080/` in Safari öffnen, über „Teilen → Zum Home-Bildschirm“ als Vollbild-App ablegen.
- **Schnelle Adresse fürs iPad (`https`):** Safari führt `http`-Seiten deutlich langsamer aus. In `.env` `MERRYROLL_SECURE_URL=https://<eigene-Domain>:8443` und `MERRYROLL_TLS_DIR=<Ordner>` setzen. Im Ordner müssen `fullchain.pem` und `privkey.pem` liegen, lesbar für UID 1654. Die Domain muss im Heimnetz auf den Pi zeigen; die FritzBox braucht dafür eine Ausnahme beim DNS-Rebind-Schutz. Ohne brauchbares Zertifikat läuft nur `http`. Der QR-Code nutzt immer die `http`-Adresse im Heimnetz. Das Spiel gehört zur Adresse, unter der es gestartet wurde: nicht mitten im Abend wechseln.
- **ARM64:** `docker compose build` auf dem Pi baut automatisch für `linux/arm64`. Von einem x86-Rechner aus: `docker buildx build --platform linux/arm64 -t merryroll:latest --load .`
- **Spielstand:** liegt im benannten Volume `merryroll-data` (`/data/merryroll.db`). `docker compose stop`/`restart` behalten ihn. **Nie `docker compose down -v` ausführen** – `-v` löscht das Volume.
- **Eigene Inhalte:** `content/local/` und `content/photos/` werden schreibgeschützt eingebunden; Änderungen gelten ab dem nächsten neuen Spiel.

### Backup und Wiederherstellung

Der Server schreibt alle 5 Minuten automatisch eine konsistente Kopie nach `/data/backups/` im Volume (die neuesten 24 bleiben erhalten). Kein Internet und kein Zusatzwerkzeug nötig.

```bash
# Backups ansehen und auf den Pi kopieren
docker exec merryroll ls -l /data/backups
docker cp merryroll:/data/backups ./backups

# Wiederherstellen einer Kopie
docker compose stop
docker run --rm -v merryroll-data:/data alpine sh -c \
  'cp /data/backups/<DATEI>.db /data/merryroll.db && rm -f /data/merryroll.db-wal /data/merryroll.db-shm && chown 1654:1654 /data/merryroll.db'
docker compose start
```

`alpine` muss dafür einmal vorab (mit Internet) geladen sein: `docker pull alpine`.

Ein neues Spiel archiviert das alte nur (es bleibt in der Datenbank). Gelöscht wird nichts automatisch.
