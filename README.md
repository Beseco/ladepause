<h1 align="center">
<picture>
<source media="(prefers-color-scheme: dark)" srcset="docs/logo/ladepause-dunkel.svg">
<img src="docs/logo/ladepause-hell.svg" alt="Ladepause" width="420">
</picture>
</h1>

<p align="center"><b>Deine eigene Startseite für die Zeit an der Ladesäule:</b><br>ein selbst gehosteter App-Launcher für den Tesla-Browser, läuft auch auf Handy und PC.</p>

<p align="center"><img src="docs/bilder/nachtfahrt.png" alt="Startseite im Design Nachtfahrt, dunkel: links Uhr und Begrüßung, rechts Apps in Bereichen" width="900"></p>

Ladepause sammelt die Webseiten, die du unterwegs brauchst, als große Kacheln an einer Stelle: Ladeplanung, Mediatheken, Musik, Wetter, Nachrichten. Es läuft auf deinem eigenen Server in einem einzigen Container, ohne npm-Pakete und ohne Fremddienste. Privates Projekt ohne Verbindung zu Tesla, Inc.

Die aktuelle Fassung ist im Auto noch nicht erprobt. Welche Seiten dort laufen und ob Vollbild funktioniert, hängt vom Browser des Fahrzeugs ab.

## Was Ladepause kann

- **Apps in Bereichen:** aus dem mitgelieferten Katalog wählen oder eigene Adressen eintragen, auch aus dem Heimnetz. Umsortieren mit Finger oder Maus.
- **Drei Designs:** Nachtfahrt, Polarlicht und Lounge, jeweils hell, dunkel oder automatisch, mit Uhr und Begrüßung.
- **Koppeln per Code:** Ein neues Gerät zeigt sechs Ziffern, ein angemeldetes bestätigt sie. Im Auto muss niemand ein Passwort tippen.
- **Auf allen Geräten gleich:** Apps und Design liegen auf deinem Server. Angemeldete Geräte lassen sich einzeln abmelden.
- **Sicherung:** alles als Datei exportieren und wieder einspielen.

## So sieht es aus

Alle Bilder zeigen Beispiel-Apps mit Platzhalter-Symbolen.

| Polarlicht, hell | Lounge, abends |
| :---: | :---: |
| <img src="docs/bilder/polarlicht.png" alt="Startseite im Design Polarlicht, hell"> | <img src="docs/bilder/lounge.png" alt="Startseite im Design Lounge am Abend, mit gezeichneter Landschaft und Auto an der Ladesäule"> |

<p align="center"><img src="docs/bilder/katalog.png" alt="Katalog zum Hinzufügen von Apps mit Suchfeld" width="700"><br>Apps aus dem Katalog hinzufügen oder eine eigene Adresse eingeben</p>

| Handy: Nachtfahrt | Handy: Polarlicht | Handy: Lounge |
| :---: | :---: | :---: |
| <img src="docs/bilder/handy-nachtfahrt.png" alt="Handy-Ansicht Nachtfahrt, dunkel" width="260"> | <img src="docs/bilder/handy-polarlicht.png" alt="Handy-Ansicht Polarlicht, hell" width="260"> | <img src="docs/bilder/handy-lounge.png" alt="Handy-Ansicht Lounge, nachts" width="260"> |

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

Welcher Stand läuft, steht klein unten auf der Startseite und in den Einstellungen, zum Beispiel „Version 0.3.0 · a1b2c3“. Hinter der Versionsnummer steht eine Kennung, die sich bei jeder Änderung an Ladepause ändert. Ein Tab, der während des Aktualisierens offen war, zeigt „Neue Version, bitte neu laden“; er lädt nicht von selbst neu.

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

## Vollbild

Was der Knopf „Vollbild“ tut, hängt vom Gerät ab:

| Gerät | Verhalten |
| --- | --- |
| Tesla | Umweg über YouTube, dort „Zur Website“ antippen. Ist nicht sicher, ob es ein Tesla ist, fragt Ladepause nach. |
| PC, Android, iPad | Normales Vollbild, derselbe Knopf beendet es wieder. Es endet, sobald du eine App öffnest, das gibt der Browser so vor. |
| iPhone | Dort gibt es für Webseiten kein Vollbild. Ladepause zeigt, wie du es auf den Home-Bildschirm legst. |

Geht im Auto etwas nicht: Unter „Bearbeiten“ → „Einstellungen“ → „Hilfe bei Problemen“ steht, als was sich der Browser meldet und was der Knopf hier tut. Ein Foto davon genügt für die Fehlersuche; die Angaben werden weder gespeichert noch verschickt. Dort liegt auch „Vollbild über YouTube“, falls das Auto nicht erkannt wird.

Unter „Einstellungen“ → „Apps öffnen“ lässt sich je Gerät wählen, ob eine App im selben Tab (Standard) oder in einem neuen aufgeht; der neue Tab öffnet ohne das Vollbild des Knopfs, Ladepause bleibt dahinter offen.

Am PC bleibt das Vollbild des Browsers auch in geöffneten Apps an: F11, am Mac Ctrl + Cmd + F. In den Einstellungen lässt sich der Umweg über YouTube für alle Geräte ein- oder ausschalten.

## Designs

Unter „Bearbeiten“ → „Einstellungen“ stehen drei Designs zur Wahl: Nachtfahrt (Standard), Polarlicht und Lounge, jeweils in Hell und Dunkel. Die Auswahl gilt für alle Geräte und ist in der Sicherung enthalten.

Farben und Anordnung stehen in `public/nachtfahrt.css`, `polarlicht.css` und `lounge.css`, alles Gemeinsame in `public/style.css`.

Das Logo mit allen Größen erzeugt `docs/logo/einbauen.mjs` (braucht Playwright). Es ist selbst gezeichnet, auch der Schriftzug; eine Schriftart ist nicht enthalten.

## Betrieb

- Daten liegen im Volume `ladepause-data` (`config.json`, `sessions.json`, `icons/`).
- In `public/catalog.js` können nach Name und Adresse optional der Tesla-Status (`laeuft`, `teilweise` oder `nicht`) und ein kurzer Hinweis folgen, danach bitte neu bauen.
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
node test/vollbild-browser.mjs
node test/diagnose-browser.mjs
node test/tab-browser.mjs
URL=http://… PASSWORT=… node test/abnahme-browser.mjs
```

Die erste Zeile braucht nur Node. `koppeln-browser` spielt das Koppeln mit zwei Browser-Profilen durch und braucht Playwright und `openssl`. `design-browser` prüft alle drei Designs in Hell und Dunkel (Kontrast, Knopfgrößen, Bedienung); mit einem Teil als Angabe, z. B. `lounge-hell` oder `funktionen`, lassen sich die Teile gleichzeitig ausführen. `vollbild-browser` prüft den Knopf „Vollbild“ auf nachgestellten Geräten, `tab-browser` die Einstellung „Apps öffnen“, `diagnose-browser` den Bereich „Hilfe bei Problemen“.

`abnahme-browser` prüft eine frisch aufgesetzte, leere Installation von außen: Dateien, Anmeldung, Koppeln, Apps, Designs und Sicherung. Es verändert deren Daten und bricht ab, wenn dort schon Apps liegen.

Die Bildschirmfotos oben erzeugt `docs/bilder/erzeugen.mjs` neu (braucht Playwright, nutzt einen eigenen Testserver mit Beispieldaten).

## Lizenz

[MIT](LICENSE): frei nutzen, ändern und weitergeben. Ohne Gewähr.
