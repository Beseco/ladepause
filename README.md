# Ladepause

Selbst gehosteter App-Launcher für den Tesla-Browser, läuft auch auf Handy und PC. Ein Container, keine npm-Pakete, keine Fremddienste. Privates Projekt ohne Verbindung zu Tesla, Inc.

## Neu installieren

```sh
sudo git clone https://github.com/Beseco/ladepause.git /opt/ladepause
cd /opt/ladepause
sudo cp .env.example .env
sudo chmod 600 .env
sudo nano .env
sudo docker compose up -d --build
curl http://localhost:8080/healthz
```

In der `.env`:

| Eintrag | Bedeutung |
| --- | --- |
| `APP_PASSWORD` | Mindestens 12 Zeichen. Bei `$` oder `#` in einfache Anführungszeichen setzen. |
| `PUBLIC_URL` | Öffentliche Adresse mit `https://`, genau wie im Browser |
| `HOST_PORT` | Port auf dem Server, Standard 8080 |
| `ICONS_ALLOW_PRIVATE` | `1` erlaubt Symbole von internen Adressen |
| `TRUST_CF_IP` | `1` erkennt Absender hinter dem Cloudflare Tunnel, siehe „Betrieb“ |
| `DATA_VOLUME` | Optional: Name eines vorhandenen Docker-Volumes |

Änderungen an der `.env` gelten erst nach `sudo docker compose up -d`, ein `restart` genügt nicht.

## Von der ZIP-Version umsteigen

Übernimmt Passwort, Apps und angemeldete Geräte aus der früheren Installation in `/opt/teslamon`.

```sh
cd /opt/teslamon && sudo docker compose down
sudo git clone https://github.com/Beseco/ladepause.git /opt/ladepause
sudo cp /opt/teslamon/.env /opt/ladepause/.env
echo 'DATA_VOLUME=teslamon_bordstart-data' | sudo tee -a /opt/ladepause/.env
cd /opt/ladepause && sudo docker compose up -d --build
```

- Wurde in der alten `compose.yaml` der Port geändert, zusätzlich `HOST_PORT=...` in die `.env` schreiben.
- `docker compose down` nicht mit `-v` aufrufen, das würde die Daten löschen.
- Die Compose-Warnung, dass das Volume nicht von diesem Projekt angelegt wurde, ist hier unbedenklich.
- Läuft alles, kann der Ordner `/opt/teslamon` weg, das Volume muss bleiben.

## Aktualisieren

```sh
cd /opt/ladepause && sudo git pull && sudo docker compose up -d --build
```

## Cloudflare Tunnel

Im Tunnel einen öffentlichen Hostnamen anlegen, Dienst `http://SERVER-IP:8080`. Der Hostname muss zu `PUBLIC_URL` passen. Cloudflare Access nicht davorschalten, solange der Tesla sich dort nicht anmelden kann.

## Geräte anmelden

**Handy und PC:** Adresse mit `https://` öffnen und das Passwort eingeben. Alternativ mit Code koppeln, genau wie beim Tesla.

**Tesla:**

1. Adresse mit `https://` im Tesla öffnen. Dort erscheint ein sechsstelliger Code.
2. Auf einem bereits angemeldeten Gerät dieselbe Adresse öffnen, „Gerät koppeln“ antippen und den Code eingeben. Der Tesla öffnet Ladepause danach von selbst.
3. Im Tesla die Seite als Lesezeichen speichern und „Vollbild“ antippen, dann auf der YouTube-Seite „Zur Website“.

Gib nur Codes ein, die du selbst gerade auf deinem Gerät siehst.

### Wenn das Koppeln nicht klappt

- Der Code steht immer auf dem neuen Gerät und wird auf dem angemeldeten eingegeben, nie umgekehrt.
- Beide Geräte müssen dieselbe Adresse geöffnet haben, also dieselbe Installation.
- Ein Code gilt 10 Minuten. Nach Ablauf oder einem Neustart des Servers erscheint von selbst ein neuer.

## Designs

Unter „Bearbeiten“ → „Einstellungen“ stehen drei Designs zur Wahl: Nachtfahrt (Standard), Polarlicht und Lounge, jeweils in Hell und Dunkel. Die Auswahl gilt für alle Geräte und ist in der Sicherung enthalten.

Farben und Anordnung stehen in `public/nachtfahrt.css`, `polarlicht.css` und `lounge.css`, alles Gemeinsame in `public/style.css`.

Das Logo mit allen Größen erzeugt `docs/logo/einbauen.mjs` (braucht Playwright). Es ist selbst gezeichnet, auch der Schriftzug; eine Schriftart ist nicht enthalten.

## Betrieb

- Daten liegen im Volume `ladepause-data` (`config.json`, `sessions.json`, `icons/`).
- Neue Katalogeinträge: `public/catalog.js`, danach neu bauen.
- Nach 10 falschen Passwörtern ist die Passwort-Anmeldung für diesen Absender 15 Minuten gesperrt, nach 30 insgesamt für alle. Gekoppelte Geräte laufen weiter.
- Gleichzeitig können 20 Kopplungen je Absender und 50 insgesamt offen sein, jede verfällt nach 10 Minuten.
- Hinter dem Cloudflare Tunnel haben alle dieselbe Absenderadresse. Mit `TRUST_CF_IP=1` zählt die Adresse, die Cloudflare mitschickt. Nur einschalten, wenn der Port nicht aus dem Internet direkt erreichbar ist, sonst lässt sich die Angabe fälschen.
- Ein geändertes Passwort meldet bestehende Geräte nicht ab. Das geht in den Einstellungen.

## Tests

```sh
node --test test/*.test.mjs
export PLAYWRIGHT=/pfad/node_modules/playwright-core/index.mjs
node test/koppeln-browser.mjs
node test/design-browser.mjs
URL=http://… PASSWORT=… node test/abnahme-browser.mjs
```

Die erste Zeile braucht nur Node. `koppeln-browser` spielt das Koppeln mit zwei Browser-Profilen durch und braucht Playwright und `openssl`. `design-browser` prüft alle drei Designs in Hell und Dunkel (Kontrast, Knopfgrößen, Bedienung); mit einem Teil als Angabe, z. B. `lounge-hell` oder `funktionen`, lassen sich die Teile gleichzeitig ausführen.

`abnahme-browser` prüft eine frisch aufgesetzte, leere Installation von außen: Dateien, Anmeldung, Koppeln, Apps, Designs und Sicherung. Es verändert deren Daten und bricht ab, wenn dort schon Apps liegen.
