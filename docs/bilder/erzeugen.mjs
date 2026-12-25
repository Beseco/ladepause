// Macht die Bildschirmfotos für die README, nur mit Beispiel-Apps und eigenem Testserver.
// Aufruf: PLAYWRIGHT=/pfad/node_modules/playwright-core/index.mjs node docs/bilder/erzeugen.mjs
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { beispiel } from '../../test/beispiel.mjs';
import { starte, PASSWORT } from '../../test/hilfe.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright');
const hier = dirname(fileURLToPath(import.meta.url));
const QUER = { viewport: { width: 1200, height: 800 } }, HANDY = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
const BILDER = [ // Name, Format, Design, Hell oder Dunkel, Uhrzeit, mit Katalog
  ['nachtfahrt', QUER, 'nachtfahrt', 'dark', '22:10'],
  ['polarlicht', QUER, 'polarlicht', 'light', '13:20'],
  ['lounge', QUER, 'lounge', 'light', '18:45'],
  ['katalog', QUER, 'nachtfahrt', 'dark', '22:10', true],
  ['handy-nachtfahrt', HANDY, 'nachtfahrt', 'dark', '22:10'],
  ['handy-polarlicht', HANDY, 'polarlicht', 'light', '13:20'],
  ['handy-lounge', HANDY, 'lounge', 'dark', '22:10']
];
const s = await starte(), browser = await chromium.launch();
try {
  const { sections } = beispiel(s.data);
  for (const [name, format, design, theme, zeit, katalog] of BILDER) {
    const c = await browser.newContext({ ...format, locale: 'de-DE' }), p = await c.newPage();
    await p.route('**/api/resolve', r => r.fulfill({ json: { icon: null, title: null } })); // kein Zugriff ins Internet
    await p.clock.setFixedTime(new Date(`2026-12-24T${zeit}:00`));
    await p.goto(s.url); await p.fill('#pw', PASSWORT); await p.click('#login button'); await p.waitForSelector('#app:not([hidden])');
    await p.evaluate(async neu => { const c = await (await fetch('/api/config')).json(); const r = await fetch('/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...c, ...neu }) }); if (!r.ok) throw new Error('Speichern: ' + r.status); }, { design, theme, sections });
    await p.reload(); await p.waitForSelector('.tile');
    if (katalog) { await p.click('#edit'); await p.click('#add'); await p.waitForSelector('#d-add[open]'); await p.evaluate(() => document.activeElement.blur()); }
    await p.waitForTimeout(500);
    await p.screenshot({ path: join(hier, name + '.png') }); console.log(name); await c.close();
  }
} finally { await browser.close(); await s.ende(); }
